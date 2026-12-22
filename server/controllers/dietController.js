const mongoose = require("mongoose");
const Member = require("../models/Member");
const Trainer = require("../models/Trainer");
const Attendance = require("../models/Attendance");
const DietPlan = require("../models/DietPlan");
const { buildMealPlan, GOALS, FOOD_TYPES } = require("../services/mealPlanner");

const DAY = 86400000;
const round1 = (n) => Math.round(n * 10) / 10;

// visits per week over the last 4 weeks: this is what sets the activity level (no form for it)
async function visitsPerWeek(memberId) {
  const n = await Attendance.countDocuments({ member: memberId, status: "Present", date: { $gte: new Date(Date.now() - 28 * DAY) } });
  return n / 4;
}

// Drafts a new plan for a member (older Pending drafts expire). Returns { plan } | { skip: true } | { message }.
async function createDraft(member, variant = 0) {
  const trainerId = member.trainer?._id || member.trainer;
  const p = member.dietProfile;
  if (!trainerId || !p?.height || !p?.weight) return { skip: true };
  const out = buildMealPlan({ profile: p, gender: member.gender, dob: member.dob, visitsPerWeek: await visitsPerWeek(member._id), variant });
  if (out.error) return { message: out.error };
  await DietPlan.updateMany({ member: member._id, status: "Pending" }, { status: "Expired" });
  const plan = await DietPlan.create({ member: member._id, trainer: trainerId, meals: out.meals, targets: out.targets, basis: out.basis, variant, status: "Pending" });
  return { plan };
}

// What the member's meal plan page needs
async function payload(member) {
  const plans = await DietPlan.find({ member: member._id }).sort({ createdAt: -1 }).limit(10).lean();
  const approved = plans.filter((p) => p.status === "Approved").sort((a, b) => new Date(b.decidedAt || 0) - new Date(a.decidedAt || 0))[0];
  const pending = plans.find((p) => p.status === "Pending");
  const prof = member.dietProfile;
  return {
    profile: prof?.height ? { height: prof.height, weight: prof.weight, goal: prof.goal, foodType: prof.foodType, avoid: prof.avoid || "" } : null,
    hasTrainer: !!member.trainer,
    trainerName: member.trainer?.name || null,
    plan: approved ? { meals: approved.meals, targets: approved.targets, basis: approved.basis, edited: approved.edited, decidedAt: approved.decidedAt } : null,
    pending: pending ? { createdAt: pending.createdAt } : null,
    rejected: plans[0]?.status === "Rejected",
  };
}

// GET /api/me/diet   (member)
exports.getDiet = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).populate("trainer", "name");
    if (!member) return res.status(404).json({ message: "Member profile not found" });
    res.json(await payload(member));
  } catch (err) {
    next(err);
  }
};

// PUT /api/me/diet-profile   { height, weight, goal, foodType, avoid? }   (member)
// Saves the details and drafts a new plan for the trainer to approve. The current approved plan stays until then.
exports.saveProfile = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).populate("trainer", "name");
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    const b = req.body;
    const height = Number(b.height);
    const weight = Number(b.weight);
    if (!Number.isFinite(height) || height < 120 || height > 230) return res.status(400).json({ message: "Height must be between 120 and 230 cm" });
    if (!Number.isFinite(weight) || weight < 30 || weight > 250) return res.status(400).json({ message: "Weight must be between 30 and 250 kg" });
    if (!GOALS[b.goal]) return res.status(400).json({ message: "Choose a goal" });
    if (!FOOD_TYPES[b.foodType]) return res.status(400).json({ message: "Choose a food preference" });

    const prevWeight = member.dietProfile?.weight;
    member.dietProfile = { height: round1(height), weight: round1(weight), goal: b.goal, foodType: b.foodType, avoid: String(b.avoid || "").trim().slice(0, 100), updatedAt: new Date() };
    if (prevWeight !== member.dietProfile.weight) {
      member.bodyMetrics.push({ weight: member.dietProfile.weight, height: member.dietProfile.height, bmi: round1(weight / (height / 100) ** 2) });
    }
    await member.save();

    const d = await createDraft(member);
    if (d.message) return res.status(400).json({ message: d.message });
    res.json(await payload(member));
  } catch (err) {
    next(err);
  }
};

// ---------------- trainer side ----------------

async function myTrainer(req, res) {
  const trainer = await Trainer.findOne({ user: req.user._id });
  if (!trainer) res.status(404).json({ message: "Trainer profile not found" });
  return trainer;
}

// Members who set up their details before getting this trainer have no draft yet: make one.
async function ensureDrafts(trainer) {
  const members = await Member.find({ trainer: trainer._id, status: "Active", "dietProfile.height": { $exists: true } });
  if (!members.length) return;
  const have = new Set((await DietPlan.distinct("member", { member: { $in: members.map((m) => m._id) } })).map(String));
  for (const m of members) if (!have.has(String(m._id))) await createDraft(m);
}

function cleanMeals(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 8) return { error: "A plan needs 1 to 8 meals" };
  const meals = [];
  for (const m of input) {
    const type = String(m?.type || "").trim().slice(0, 30);
    const items = String(m?.items || "").trim().slice(0, 400);
    if (!type || !items) return { error: "Every meal needs a name and its foods" };
    const nums = {};
    for (const k of ["calories", "protein", "carbs", "fats"]) {
      const n = Number(m[k]);
      if (!Number.isFinite(n) || n < 0 || n > 5000) return { error: `${k} must be between 0 and 5000` };
      nums[k] = Math.round(n);
    }
    meals.push({ type, items, ...nums });
  }
  return { meals };
}

// GET /api/trainer/meal-plans?status=Pending|Approved|Rejected   (trainer)
exports.listMealPlans = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;
    await ensureDrafts(trainer);

    const status = ["Pending", "Approved", "Rejected"].includes(req.query.status) ? req.query.status : "Pending";
    const [rows, grouped, waiting] = await Promise.all([
      DietPlan.find({ trainer: trainer._id, status }).populate("member", "name mobile gender").sort({ updatedAt: -1 }).limit(100).lean(),
      DietPlan.aggregate([{ $match: { trainer: trainer._id } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
      Member.find({ trainer: trainer._id, status: "Active", "dietProfile.height": { $exists: false } }).select("name").sort({ name: 1 }).limit(50).lean(),
    ]);
    const by = Object.fromEntries(grouped.map((g) => [g._id, g.n]));
    res.json({ plans: rows, counts: { Pending: by.Pending || 0, Approved: by.Approved || 0, Rejected: by.Rejected || 0 }, waiting });
  } catch (err) {
    next(err);
  }
};

// POST /api/trainer/meal-plans/:id/decision   { decision: "Approved" | "Rejected", meals? }   (trainer)
exports.decideMealPlan = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Meal plan not found" });
    const plan = await DietPlan.findOne({ _id: req.params.id, trainer: trainer._id });
    if (!plan) return res.status(404).json({ message: "Meal plan not found" });
    if (plan.status !== "Pending") return res.status(400).json({ message: "This plan has already been decided or replaced" });

    const { decision } = req.body;
    if (!["Approved", "Rejected"].includes(decision)) return res.status(400).json({ message: "Decision must be Approved or Rejected" });

    if (decision === "Approved") {
      if (req.body.meals !== undefined) {
        const { meals, error } = cleanMeals(req.body.meals);
        if (error) return res.status(400).json({ message: error });
        plan.meals = meals;
        plan.edited = true;
      }
      plan.startDate = new Date();
      await DietPlan.updateMany({ member: plan.member, status: "Approved", _id: { $ne: plan._id } }, { status: "Expired" });
    }
    plan.status = decision;
    plan.decidedAt = new Date();
    await plan.save();
    res.json(await DietPlan.findById(plan._id).populate("member", "name mobile gender").lean());
  } catch (err) {
    next(err);
  }
};

// POST /api/trainer/meal-plans/:id/regenerate   (trainer) - a different set of foods for the same targets
exports.regenerateMealPlan = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Meal plan not found" });
    const plan = await DietPlan.findOne({ _id: req.params.id, trainer: trainer._id, status: "Pending" });
    if (!plan) return res.status(404).json({ message: "Pending meal plan not found" });
    const member = await Member.findOne({ _id: plan.member, trainer: trainer._id });
    if (!member) return res.status(404).json({ message: "Member not found in your list" });

    const d = await createDraft(member, (plan.variant || 0) + 1);
    if (!d.plan) return res.status(400).json({ message: d.message || "Could not create a new draft" });
    res.json(await DietPlan.findById(d.plan._id).populate("member", "name mobile gender").lean());
  } catch (err) {
    next(err);
  }
};