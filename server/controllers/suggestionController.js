const mongoose = require("mongoose");
const Trainer = require("../models/Trainer");
const Member = require("../models/Member");
const WorkoutPlan = require("../models/WorkoutPlan");
const WorkoutLog = require("../models/WorkoutLog");
const WorkoutSuggestion = require("../models/WorkoutSuggestion");
const { recommendForMember, summarize, keyOf } = require("../services/liftRecommender");

const DAY = 86400000;
const LOOKBACK_DAYS = 120;
const ORDER = { Deload: 0, Increase: 1, Maintain: 2 };
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

async function myTrainer(req, res) {
  const trainer = await Trainer.findOne({ user: req.user._id });
  if (!trainer) res.status(404).json({ message: "Trainer profile not found" });
  return trainer;
}

// Re-runs the model for every member of this trainer. A new suggestion is created only when the member has
// logged a new session for that lift; older open ones are expired. "Maintain" is approved automatically.
async function refresh(trainer) {
  const members = await Member.find({ trainer: trainer._id, status: "Active" }).select("_id").lean();
  const meta = { members: members.length, lifts: 0, models: { trend: 0, last: 0 }, error: summarize({ trend: [], last: [], chosen: [] }) };
  if (!members.length) return meta;

  const ids = members.map((m) => m._id);
  const since = new Date(Date.now() - LOOKBACK_DAYS * DAY);
  const [logs, plans, open] = await Promise.all([
    WorkoutLog.find({ member: { $in: ids }, date: { $gte: since }, weight: { $gt: 0 }, reps: { $gt: 0 } })
      .select("member date exercise weight reps sets")
      .lean(),
    WorkoutPlan.find({ member: { $in: ids }, status: "Active" }).sort({ createdAt: -1 }).lean(),
    WorkoutSuggestion.find({ member: { $in: ids }, status: { $in: ["Pending", "Approved"] } }).select("member key basedOn").lean(),
  ]);

  const logsBy = new Map();
  for (const l of logs) {
    const k = String(l.member);
    if (!logsBy.has(k)) logsBy.set(k, []);
    logsBy.get(k).push(l);
  }
  const planBy = new Map();
  for (const p of plans) if (!planBy.has(String(p.member))) planBy.set(String(p.member), p);
  const openBy = new Map(open.map((o) => [`${o.member}|${o.key}`, o]));

  const tests = { trend: [], last: [], chosen: [] };
  const expire = [];
  const create = [];
  for (const m of members) {
    const r = recommendForMember({ logs: logsBy.get(String(m._id)) || [], plan: planBy.get(String(m._id)) });
    tests.trend.push(...r.tests.trend);
    tests.last.push(...r.tests.last);
    tests.chosen.push(...r.tests.chosen);
    for (const rec of r.recs) {
      meta.lifts++;
      meta.models[rec.model]++;
      const cur = openBy.get(`${m._id}|${rec.key}`);
      if (cur && cur.basedOn.getTime() === rec.basedOn.getTime()) continue; // nothing new since last time
      if (cur) expire.push(cur._id);
      const auto = rec.action === "Maintain";
      create.push({ ...rec, member: m._id, trainer: trainer._id, status: auto ? "Approved" : "Pending", auto, decidedAt: auto ? new Date() : undefined });
    }
  }
  meta.error = summarize(tests);

  if (expire.length) await WorkoutSuggestion.updateMany({ _id: { $in: expire } }, { status: "Expired" });
  if (create.length) {
    try {
      await WorkoutSuggestion.insertMany(create, { ordered: false });
    } catch (e) {
      if (e.code !== 11000 && !e.writeErrors?.every((w) => w.code === 11000)) throw e; // duplicates = already decided, ignore
    }
  }
  return meta;
}

// GET /api/trainer/suggestions?status=Pending|Approved|Rejected   (trainer)
exports.listSuggestions = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;
    const model = await refresh(trainer);

    const status = ["Pending", "Approved", "Rejected"].includes(req.query.status) ? req.query.status : "Pending";
    const [rows, grouped] = await Promise.all([
      WorkoutSuggestion.find({ trainer: trainer._id, status }).populate("member", "name mobile").sort({ updatedAt: -1 }).limit(300).lean(),
      WorkoutSuggestion.aggregate([{ $match: { trainer: trainer._id } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);
    rows.sort(
      (a, b) =>
        (a.member?.name || "").localeCompare(b.member?.name || "") || ORDER[a.action] - ORDER[b.action] || a.exercise.localeCompare(b.exercise)
    );
    const by = Object.fromEntries(grouped.map((g) => [g._id, g.n]));
    res.json({ suggestions: rows, counts: { Pending: by.Pending || 0, Approved: by.Approved || 0, Rejected: by.Rejected || 0 }, model });
  } catch (err) {
    next(err);
  }
};

// POST /api/trainer/suggestions/:id/decision   { decision: "Approved" | "Rejected", targetWeight? }   (trainer)
exports.decide = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Suggestion not found" });
    const s = await WorkoutSuggestion.findOne({ _id: req.params.id, trainer: trainer._id });
    if (!s) return res.status(404).json({ message: "Suggestion not found" });
    if (s.status === "Expired") return res.status(400).json({ message: "The member has logged a newer session, so this suggestion is out of date" });

    const { decision } = req.body;
    if (!["Approved", "Rejected"].includes(decision)) return res.status(400).json({ message: "Decision must be Approved or Rejected" });

    if (decision === "Approved" && req.body.targetWeight !== undefined && req.body.targetWeight !== "") {
      const w = Number(req.body.targetWeight);
      if (!Number.isFinite(w) || w < 0 || w > 1000) return res.status(400).json({ message: "Weight must be between 0 and 1000 kg" });
      if (w !== s.targetWeight) {
        s.targetWeight = Math.round(w * 2) / 2;
        s.edited = true;
      }
    }
    s.status = decision;
    s.auto = false;
    s.decidedAt = new Date();
    await s.save();
    res.json(await WorkoutSuggestion.findById(s._id).populate("member", "name mobile"));
  } catch (err) {
    next(err);
  }
};

// POST /api/trainer/suggestions/approve-all   { memberId? }   (trainer) - approves every pending suggestion (of one member)
exports.approveAll = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;
    const filter = { trainer: trainer._id, status: "Pending" };
    if (req.body.memberId) {
      if (!mongoose.isValidObjectId(req.body.memberId)) return res.status(400).json({ message: "Invalid member" });
      filter.member = req.body.memberId;
    }
    const r = await WorkoutSuggestion.updateMany(filter, { $set: { status: "Approved", decidedAt: new Date() } });
    res.json({ approved: r.modifiedCount });
  } catch (err) {
    next(err);
  }
};

// GET /api/workouts/targets   (member) - approved targets that still apply (no newer log for that lift)
exports.getMyTargets = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).select("_id");
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    const rows = await WorkoutSuggestion.find({ member: member._id, status: "Approved" }).sort({ decidedAt: -1 }).lean();
    if (!rows.length) return res.json({ targets: [] });

    const logs = await WorkoutLog.find({ member: member._id, date: { $gte: new Date(Date.now() - LOOKBACK_DAYS * DAY) } })
      .select("date exercise")
      .lean();
    const latest = new Map();
    for (const l of logs) {
      const k = keyOf(l.exercise);
      const d = dayStart(new Date(l.date)).getTime();
      if (d > (latest.get(k) || 0)) latest.set(k, d);
    }

    const seen = new Set();
    const targets = [];
    for (const r of rows) {
      if (seen.has(r.key)) continue;
      seen.add(r.key);
      if ((latest.get(r.key) || 0) > dayStart(new Date(r.basedOn)).getTime()) continue; // already trained since
      targets.push({
        exercise: r.exercise,
        key: r.key,
        action: r.action,
        lastWeight: r.lastWeight,
        lastReps: r.lastReps,
        targetWeight: r.targetWeight,
        targetReps: r.targetReps,
        targetSets: r.targetSets,
        reason: r.reason,
        confidence: r.confidence,
        edited: r.edited,
      });
    }
    res.json({ targets });
  } catch (err) {
    next(err);
  }
};