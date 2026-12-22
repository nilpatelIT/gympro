const Member = require("../models/Member");
const WorkoutPlan = require("../models/WorkoutPlan");
const WorkoutLog = require("../models/WorkoutLog");

const est1RM = (w, r) => (r <= 1 ? w : w * (1 + Math.min(r, 12) / 30)); // same formula as the insights page
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const round1 = (n) => Math.round(n * 10) / 10;

const DAY = 86400000;

const myMember = async (req, res) => {
  const member = await Member.findOne({ user: req.user._id });
  if (!member) res.status(404).json({ message: "Member profile not found" });
  return member;
};

// GET /api/workouts/plan   (member) - my active plan from my trainer (or null)
exports.getMyPlan = async (req, res, next) => {
  try {
    const member = await myMember(req, res);
    if (!member) return;
    const plan = await WorkoutPlan.findOne({ member: member._id, status: "Active" })
      .sort({ createdAt: -1 })
      .populate("trainer", "name");
    res.json({ plan: plan || null });
  } catch (err) {
    next(err);
  }
};

// GET /api/workouts/logs?days=30   (member) - my recent logs, newest first
exports.getMyLogs = async (req, res, next) => {
  try {
    const member = await myMember(req, res);
    if (!member) return;
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 365);
    const since = new Date(Date.now() - days * DAY);
    const logs = await WorkoutLog.find({ member: member._id, date: { $gte: since } })
      .sort({ date: -1 })
      .limit(200);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
};

// POST /api/workouts/logs   { exercise, sets, reps, weight? }   (member)
// POST /api/workouts/logs   { exercise, sets, reps, weight? }   (member)
// Replies with the saved log plus `pr`: null, or { exercise, weight, reps, est1RM, previous } when this set beats
// every earlier weighted set of the same exercise (a first-ever entry is not a record, there is nothing to beat).
exports.addLog = async (req, res, next) => {
  try {
    const member = await myMember(req, res);
    if (!member) return;

    const exercise = String(req.body.exercise || "").trim();
    const sets = Number(req.body.sets);
    const reps = Number(req.body.reps);
    const hasWeight = req.body.weight !== undefined && req.body.weight !== "" && req.body.weight !== null;
    const weight = hasWeight ? Number(req.body.weight) : undefined;

    if (!exercise) return res.status(400).json({ message: "Exercise is required" });
    if (!Number.isInteger(sets) || sets < 1 || sets > 50) return res.status(400).json({ message: "Sets must be a whole number from 1 to 50" });
    if (!Number.isInteger(reps) || reps < 1 || reps > 1000) return res.status(400).json({ message: "Reps must be a whole number from 1 to 1000" });
    if (hasWeight && (!Number.isFinite(weight) || weight < 0 || weight > 1000)) {
      return res.status(400).json({ message: "Weight must be between 0 and 1000 kg" });
    }

    // personal record check, done BEFORE saving so the new set is not compared with itself
    let pr = null;
    if (hasWeight && weight > 0) {
      const earlier = await WorkoutLog.find({
        member: member._id,
        exercise: new RegExp(`^${escapeRegex(exercise)}$`, "i"),
        weight: { $gt: 0 },
        reps: { $gt: 0 },
      })
        .select("weight reps")
        .lean();
      if (earlier.length) {
        const best = Math.max(...earlier.map((l) => est1RM(l.weight, l.reps)));
        const now = est1RM(weight, reps);
        if (now > best + 0.05) pr = { exercise, weight, reps, est1RM: round1(now), previous: round1(best) };
      }
    }

    const log = await WorkoutLog.create({ member: member._id, date: new Date(), exercise, sets, reps, weight });
    res.status(201).json({ ...log.toObject(), pr });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/workouts/logs/:id   (member, own logs only)
exports.deleteLog = async (req, res, next) => {
  try {
    const member = await myMember(req, res);
    if (!member) return;
    const log = await WorkoutLog.findOneAndDelete({ _id: req.params.id, member: member._id });
    if (!log) return res.status(404).json({ message: "Log not found" });
    res.json({ message: "Log removed" });
  } catch (err) {
    next(err);
  }
};