const Member = require("../models/Member");
const MealLog = require("../models/MealLog");
const DietPlan = require("../models/DietPlan");
const { analyzePhoto, totalsOf } = require("../services/mealVision");
const { AiError } = require("../services/assistantAgent");

const MEAL_TYPES = ["Breakfast", "Lunch", "Snack", "Dinner"];
const today = () => new Date().toLocaleDateString("en-CA");

// small per-member allowance: the free Gemini key is shared with the assistants
const hits = new Map();
const overLimit = (id) => {
  const now = Date.now();
  const recent = (hits.get(id) || []).filter((t) => now - t < 24 * 3600 * 1000);
  const tooMany = recent.filter((t) => now - t < 10 * 60 * 1000).length >= 8 || recent.length >= 25;
  if (!tooMany) recent.push(now);
  hits.set(id, recent);
  return tooMany;
};

const me = (req) => Member.findOne({ user: req.user._id });
const fail = (err, res, next) => (err instanceof AiError ? res.status(err.status).json({ message: err.message }) : next(err));

// POST /api/me/meal-photo   { mimeType, data }  -> items the member can still edit. Nothing is saved.
exports.analyze = async (req, res, next) => {
  try {
    const member = await me(req);
    if (!member) return res.status(404).json({ message: "Member profile not found" });
    if (overLimit(String(member._id))) return res.status(429).json({ message: "You have scanned a lot of photos. Please try again later." });
    res.json(await analyzePhoto(req.body?.mimeType, req.body?.data));
  } catch (err) {
    fail(err, res, next);
  }
};

// POST /api/me/meal-log   { mealType, items: [...], fromPhoto }
exports.save = async (req, res, next) => {
  try {
    const member = await me(req);
    if (!member) return res.status(404).json({ message: "Member profile not found" });
    const { mealType, items } = req.body || {};
    if (!MEAL_TYPES.includes(mealType)) return res.status(400).json({ message: "Choose Breakfast, Lunch, Snack or Dinner" });
    if (!Array.isArray(items) || items.length < 1 || items.length > 12) return res.status(400).json({ message: "Add 1 to 12 foods" });

    const clean = [];
    for (const i of items) {
      const name = String(i?.name || "").trim().slice(0, 60);
      const portions = Number(i?.portions);
      if (!name || !Number.isFinite(portions) || portions <= 0 || portions > 10) return res.status(400).json({ message: "Each food needs a name and a portion between 0 and 10" });
      const pp = {};
      for (const [k, max] of [["kcal", 2500], ["protein", 200], ["carbs", 400], ["fats", 200]]) {
        const v = Number(i?.perPortion?.[k]);
        if (!Number.isFinite(v) || v < 0 || v > max) return res.status(400).json({ message: `${k} looks wrong for ${name}` });
        pp[k] = v;
      }
      clean.push({ name, unit: String(i.unit || "").slice(0, 60), portions, perPortion: pp, source: i.source === "database" ? "database" : "estimate" });
    }
    const log = await MealLog.create({ member: member._id, day: today(), mealType, items: clean, totals: totalsOf(clean), fromPhoto: !!req.body.fromPhoto });
    res.status(201).json(log);
  } catch (err) {
    next(err);
  }
};

// GET /api/me/meal-log   -> today's meals, the running total and the approved targets
exports.today = async (req, res, next) => {
  try {
    const member = await me(req);
    if (!member) return res.status(404).json({ message: "Member profile not found" });
    const logs = await MealLog.find({ member: member._id, day: today() }).sort({ createdAt: 1 }).lean();
    const plan = await DietPlan.findOne({ member: member._id, status: "Approved" }).sort({ decidedAt: -1 }).lean();
    const total = logs.reduce((t, l) => ({ kcal: t.kcal + l.totals.kcal, protein: t.protein + l.totals.protein, carbs: t.carbs + l.totals.carbs, fats: t.fats + l.totals.fats }), { kcal: 0, protein: 0, carbs: 0, fats: 0 });
    res.json({ day: today(), logs, total, targets: plan?.targets || null });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/me/meal-log/:id
exports.remove = async (req, res, next) => {
  try {
    const member = await me(req);
    if (!member) return res.status(404).json({ message: "Member profile not found" });
    const r = await MealLog.deleteOne({ _id: req.params.id, member: member._id });
    if (!r.deletedCount) return res.status(404).json({ message: "Meal not found" });
    res.json({ ok: true });
  } catch (err) {
    if (err.name === "CastError") return res.status(404).json({ message: "Meal not found" });
    next(err);
  }
};