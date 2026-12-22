const Trainer = require("../models/Trainer");
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Attendance = require("../models/Attendance");
const WorkoutPlan = require("../models/WorkoutPlan");
const WorkoutLog = require("../models/WorkoutLog");
const { escapeRegex, getPaging, pageResult } = require("../utils/pagination");
const { effectiveStatus, parseDay } = require("../utils/dates");
const WorkoutSuggestion = require("../models/WorkoutSuggestion");
const DietPlan = require("../models/DietPlan");
const { buildForecast } = require("../services/weightForecast");
const { buildInbox } = require("../services/trainerInbox");

const DAY = 86400000;
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// The logged-in trainer's profile (sends the 404 itself when missing)
async function myTrainer(req, res) {
  const trainer = await Trainer.findOne({ user: req.user._id });
  if (!trainer) res.status(404).json({ message: "Trainer profile not found" });
  return trainer;
}

// Validates the days/exercises sent by the plan form and returns a clean copy, in week order.
function cleanDays(input) {
  if (!Array.isArray(input) || input.length === 0) return { error: "Add at least one workout day" };
  const seen = new Set();
  const days = [];
  for (const d of input) {
    if (!DAY_NAMES.includes(d?.day)) return { error: "Choose a valid day of the week" };
    if (seen.has(d.day)) return { error: `${d.day} is added twice` };
    seen.add(d.day);

    if (!Array.isArray(d.exercises) || d.exercises.length === 0) return { error: `Add at least one exercise on ${d.day}` };
    const exercises = [];
    for (const e of d.exercises) {
      const name = String(e?.name || "").trim();
      const sets = Number(e?.sets);
      const reps = Number(e?.reps);
      if (!name) return { error: `Every exercise on ${d.day} needs a name` };
      if (!Number.isInteger(sets) || sets < 1 || !Number.isInteger(reps) || reps < 1) {
        return { error: `Sets and reps for "${name}" must be whole numbers, 1 or more` };
      }
      exercises.push({ name, sets, reps });
    }
    const focus = String(d.focus || "").trim().slice(0, 40);
    days.push(focus ? { day: d.day, focus, exercises } : { day: d.day, exercises });  }
  days.sort((a, b) => DAY_NAMES.indexOf(a.day) - DAY_NAMES.indexOf(b.day));
  return { days };
}

// Optional start/end dates. Returns { startDate?, endDate? } or { error }.
function cleanDates(body) {
  const out = {};
  for (const key of ["startDate", "endDate"]) {
    if (body[key] === undefined || body[key] === "" || body[key] === null) continue;
    const d = parseDay(String(body[key]));
    if (!d) return { error: `Invalid ${key === "startDate" ? "start" : "end"} date` };
    out[key] = d;
  }
  if (out.startDate && out.endDate && out.endDate < out.startDate) return { error: "End date cannot be before the start date" };
  return out;
}

// GET /api/trainer/members?search=&page=&limit=   (trainer) - members assigned to me
exports.getMyMembers = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const { page, limit, skip } = getPaging(req.query);
    const filter = { trainer: trainer._id };
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(String(req.query.search).trim()), "i");
      filter.$or = [{ name: rx }, { mobile: rx }];
    }

    const [members, total] = await Promise.all([
      Member.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
      Member.countDocuments(filter),
    ]);

    const ids = members.map((m) => m._id);
    const [plans, memberships] = await Promise.all([
      WorkoutPlan.find({ member: { $in: ids }, status: "Active" }).select("member title").lean(),
      Membership.find({ member: { $in: ids }, status: { $ne: "Frozen" }, endDate: { $gte: new Date() } })
        .select("member endDate")
        .lean(),
    ]);
    const planBy = new Map(plans.map((p) => [String(p.member), p.title]));
    const endBy = new Map();
    memberships.forEach((ms) => {
      const k = String(ms.member);
      if (!endBy.has(k) || ms.endDate > endBy.get(k)) endBy.set(k, ms.endDate);
    });

    const rows = members.map((m) => ({
      ...m,
      activePlan: planBy.get(String(m._id)) || null,
      membershipEnds: endBy.get(String(m._id)) || null,
    }));
    res.json(pageResult(rows, total, page, limit));
  } catch (err) {
    next(err);
  }
};

// GET /api/trainer/members/:id   (trainer) - one of my members: plan, history, recent logs
exports.getMemberDetail = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const member = await Member.findOne({ _id: req.params.id, trainer: trainer._id }).populate("user", "email");
    if (!member) return res.status(404).json({ message: "Member not found in your list" });

    const now = new Date();
    const since = new Date(now.getTime() - 30 * DAY);
    const [latest, plans, logs, visits] = await Promise.all([
      Membership.find({ member: member._id }).sort({ endDate: -1 }).limit(1).populate("plan", "name"),
      WorkoutPlan.find({ member: member._id }).sort({ createdAt: -1 }).limit(10),
      WorkoutLog.find({ member: member._id }).sort({ date: -1 }).limit(30),
      Attendance.countDocuments({ member: member._id, date: { $gte: since } }),
    ]);

    const ms = latest[0];
    res.json({
      member,
      membership: ms ? { plan: ms.plan?.name, endDate: ms.endDate, status: effectiveStatus(ms, now) } : null,
      activePlan: plans.find((p) => p.status === "Active") || null,
      plans,
      logs,
      visitsLast30Days: visits,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/trainer/plans   { member, title, days, startDate?, endDate? }   (trainer)
// A member has one Active plan at a time: creating a new one completes the old one.
exports.createPlan = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const { member: memberId, title } = req.body;
    if (!memberId) return res.status(400).json({ message: "Member is required" });
    if (!title || !String(title).trim()) return res.status(400).json({ message: "Plan title is required" });

    const member = await Member.findOne({ _id: memberId, trainer: trainer._id });
    if (!member) return res.status(404).json({ message: "Member not found in your list" });

    const { days, error } = cleanDays(req.body.days);
    if (error) return res.status(400).json({ message: error });
    const dates = cleanDates(req.body);
    if (dates.error) return res.status(400).json({ message: dates.error });

    await WorkoutPlan.updateMany({ member: member._id, status: "Active" }, { status: "Completed" });
    const plan = await WorkoutPlan.create({
      member: member._id,
      trainer: trainer._id,
      title: String(title).trim(),
      days,
      startDate: dates.startDate || parseDay(),
      endDate: dates.endDate,
      status: "Active",
    });
    res.status(201).json(plan);
  } catch (err) {
    next(err);
  }
};

// PUT /api/trainer/plans/:id   { title?, days?, startDate?, endDate?, status? }   (trainer, own plans only)
exports.updatePlan = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const plan = await WorkoutPlan.findOne({ _id: req.params.id, trainer: trainer._id });
    if (!plan) return res.status(404).json({ message: "Plan not found" });

    if (req.body.title !== undefined) {
      if (!String(req.body.title).trim()) return res.status(400).json({ message: "Plan title is required" });
      plan.title = String(req.body.title).trim();
    }
    if (req.body.days !== undefined) {
      const { days, error } = cleanDays(req.body.days);
      if (error) return res.status(400).json({ message: error });
      plan.days = days;
    }
    const dates = cleanDates(req.body);
    if (dates.error) return res.status(400).json({ message: dates.error });
    if (dates.startDate) plan.startDate = dates.startDate;
    if (req.body.endDate === "") plan.endDate = undefined;
    else if (dates.endDate) plan.endDate = dates.endDate;

    if (req.body.status !== undefined) {
      if (!["Active", "Completed"].includes(req.body.status)) return res.status(400).json({ message: "Invalid status" });
      if (req.body.status === "Active" && plan.status !== "Active") {
        await WorkoutPlan.updateMany({ member: plan.member, status: "Active", _id: { $ne: plan._id } }, { status: "Completed" });
      }
      plan.status = req.body.status;
    }

    await plan.save();
    res.json(plan);
  } catch (err) {
    next(err);
  }
};

// DELETE /api/trainer/plans/:id   (trainer, own plans only)
exports.deletePlan = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const plan = await WorkoutPlan.findOneAndDelete({ _id: req.params.id, trainer: trainer._id });
    if (!plan) return res.status(404).json({ message: "Plan not found" });
    res.json({ message: "Plan deleted" });
  } catch (err) {
    next(err);
  }
};

// GET /api/trainer/summary   (trainer) - numbers and short lists for the trainer Home
exports.getSummary = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const now = new Date();
    const members = await Member.find({ trainer: trainer._id }).select("name").lean();
    const ids = members.map((m) => m._id);
    const nameBy = new Map(members.map((m) => [String(m._id), m.name]));

    const [memberships, plans, visits, pendingSuggestions, pendingMealPlans] = await Promise.all([
      Membership.find({ member: { $in: ids }, status: { $ne: "Frozen" }, startDate: { $lte: now }, endDate: { $gte: now } })
        .select("member endDate")
        .lean(),
      WorkoutPlan.find({ member: { $in: ids }, status: "Active" }).select("member").lean(),
      Attendance.aggregate([
        { $match: { member: { $in: ids }, status: { $ne: "Absent" } } },
        {
          $group: {
            _id: "$member",
            last: { $max: "$date" },
            week: { $sum: { $cond: [{ $gte: ["$date", new Date(now.getTime() - 7 * DAY)] }, 1, 0] } },
          },
        },
      ]),
      WorkoutSuggestion.countDocuments({ trainer: trainer._id, status: "Pending" }),
      DietPlan.countDocuments({ trainer: trainer._id, status: "Pending" }),
    ]);

    const endBy = new Map();
    memberships.forEach((ms) => {
      const k = String(ms.member);
      if (!endBy.has(k) || ms.endDate > endBy.get(k)) endBy.set(k, ms.endDate);
    });
    const planned = new Set(plans.map((p) => String(p.member)));
    const visitBy = new Map(visits.map((v) => [String(v._id), v]));
    const cut14 = now.getTime() - 14 * DAY;
    const active = [...endBy.keys()];
    const item = (id, extra) => ({ _id: id, name: nameBy.get(id), ...extra });
    const top = (list) => ({ count: list.length, items: list.slice(0, 5) });

    const expiring = active
      .filter((id) => endBy.get(id).getTime() - now.getTime() <= 7 * DAY)
      .sort((a, b) => endBy.get(a) - endBy.get(b))
      .map((id) => item(id, { endDate: endBy.get(id), daysLeft: Math.max(0, Math.ceil((endBy.get(id) - now) / DAY)) }));
    const noPlan = active.filter((id) => !planned.has(id)).map((id) => item(id, {}));
    const inactive = active
      .filter((id) => {
        const v = visitBy.get(id);
        return !v || v.last.getTime() < cut14;
      })
      .sort((a, b) => (visitBy.get(a)?.last?.getTime() || 0) - (visitBy.get(b)?.last?.getTime() || 0))
      .map((id) => item(id, { lastVisit: visitBy.get(id)?.last || null }));

    res.json({
      trainerName: trainer.name,
      totals: {
        members: ids.length,
        active: active.length,
        visitsThisWeek: visits.reduce((s, v) => s + v.week, 0),
      },
      pending: { suggestions: pendingSuggestions, mealPlans: pendingMealPlans },
      expiring: top(expiring),
      noPlan: top(noPlan),
      inactive: top(inactive),
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/trainer/inbox   (trainer) - members who need attention today, most urgent first
exports.getInbox = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const now = new Date();
    const members = await Member.find({ trainer: trainer._id, status: "Active" }).select("name bodyMetrics goalWeight").lean();
    const ids = members.map((m) => m._id);

    const [memberships, plans, visits, logs] = await Promise.all([
      Membership.find({ member: { $in: ids }, status: { $ne: "Frozen" }, startDate: { $lte: now }, endDate: { $gte: now } }).select("member endDate").lean(),
      WorkoutPlan.find({ member: { $in: ids }, status: "Active" }).select("member").lean(),
      Attendance.aggregate([
        { $match: { member: { $in: ids }, status: { $ne: "Absent" } } },
        { $group: { _id: "$member", last: { $max: "$date" }, month: { $sum: { $cond: [{ $gte: ["$date", new Date(now.getTime() - 30 * DAY)] }, 1, 0] } } } },
      ]),
      WorkoutLog.find({ member: { $in: ids }, date: { $gte: new Date(now.getTime() - 28 * DAY) } }).select("member exercise weight reps date").lean(),
    ]);

    const endBy = new Map();
    memberships.forEach((ms) => {
      const k = String(ms.member);
      if (!endBy.has(k) || ms.endDate > endBy.get(k)) endBy.set(k, ms.endDate);
    });
    const logsBy = new Map();
    logs.forEach((l) => {
      const k = String(l.member);
      if (!logsBy.has(k)) logsBy.set(k, []);
      logsBy.get(k).push(l);
    });
    const forecastBy = new Map(members.map((m) => [String(m._id), buildForecast({ bodyMetrics: m.bodyMetrics, goalWeight: m.goalWeight, now })]));

    const items = buildInbox({
      members,
      endBy,
      lastVisit: new Map(visits.map((v) => [String(v._id), v.last])),
      visits30: new Map(visits.map((v) => [String(v._id), v.month])),
      planned: new Set(plans.map((p) => String(p.member))),
      logsBy,
      forecastBy,
      now,
    });
    res.json({ total: members.length, items });
  } catch (err) {
    next(err);
  }
};