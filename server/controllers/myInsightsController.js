const Member = require("../models/Member");
const Attendance = require("../models/Attendance");
const WorkoutLog = require("../models/WorkoutLog");
const { computeAttendanceStats } = require("../services/attendanceStats");
const { computeInsights } = require("../services/memberInsights");
const { buildCrowdHistory } = require("../services/crowdHistory");

const DAY = 86400000;
const GYM_CACHE_MS = 10 * 60 * 1000;
let gymCache = { at: 0, data: null };

// Average check-ins per hour across the whole gym (last 16 weeks), cached for 10 minutes.
async function gymProfile() {
  if (gymCache.data && Date.now() - gymCache.at < GYM_CACHE_MS) return gymCache.data;
  const h = await buildCrowdHistory();
  const n = h.days.length;
  const sums = new Map(h.hours.map((x) => [x, 0]));
  for (const c of h.counts) sums.set(c.hour, (sums.get(c.hour) || 0) + c.count);
  const data = { days: n, hours: h.hours.map((x) => ({ hour: x, avg: n ? sums.get(x) / n : 0 })) };
  gymCache = { at: Date.now(), data };
  return data;
}

// GET /api/me/attendance?month=2026-10   (member)
exports.getAttendance = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).select("_id");
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    const now = new Date();
    const m = /^(\d{4})-(\d{2})$/.exec(String(req.query.month || ""));
    const year = m ? Number(m[1]) : now.getFullYear();
    const month = m ? Number(m[2]) - 1 : now.getMonth();
    if (month < 0 || month > 11) return res.status(400).json({ message: "Invalid month" });

    const rows = await Attendance.find({ member: member._id, status: "Present" }).select("date checkIn").lean();
    const from = new Date(year, month, 1);
    const to = new Date(year, month + 1, 1);
    const days = rows
      .filter((r) => r.date >= from && r.date < to)
      .map((r) => ({ day: new Date(r.date).getDate(), checkIn: r.checkIn }));

    res.json({ year, month: month + 1, days, stats: computeAttendanceStats(rows.map((r) => r.date), now) });
  } catch (err) {
    next(err);
  }
};

const pad2 = (n) => String(n).padStart(2, "0");
const dayKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

// GET /api/me/attendance/heatmap?weeks=17   (member)
// Returns { from, weeks, days: [{ date, visited, exercises }] } for days that have any activity. `from` is a Monday.
exports.getHeatmap = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).select("_id");
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    const weeks = Math.min(26, Math.max(4, Math.floor(Number(req.query.weeks)) || 17));
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const from = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - (weeks - 1) * 7);

    const [attendance, logs] = await Promise.all([
      Attendance.find({ member: member._id, status: "Present", date: { $gte: from } }).select("date").lean(),
      WorkoutLog.find({ member: member._id, date: { $gte: from } }).select("date").lean(),
    ]);

    const days = new Map();
    const slot = (d) => {
      const key = dayKey(new Date(d));
      if (!days.has(key)) days.set(key, { date: key, visited: false, exercises: 0 });
      return days.get(key);
    };
    attendance.forEach((a) => (slot(a.date).visited = true));
    logs.forEach((l) => (slot(l.date).exercises += 1));

    res.json({ from: dayKey(from), weeks, days: [...days.values()] });
  } catch (err) {
    next(err);
  }
};

// GET /api/me/insights   (member) - consistency, weekly summary, best time, PRs, plateaus
exports.getInsights = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).select("_id joinDate");
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    const now = new Date();
    const [attendance, logs, gym] = await Promise.all([
      Attendance.find({ member: member._id, status: "Present", date: { $gte: new Date(now.getTime() - 70 * DAY) } })
        .select("date checkIn")
        .lean(),
      WorkoutLog.find({ member: member._id, weight: { $gt: 0 }, reps: { $gt: 0 } })
        .select("date exercise weight reps sets rpe")
        .lean(),
      gymProfile().catch(() => null),
    ]);

    res.json(computeInsights({ attendance, logs, joinDate: member.joinDate, gym, now }));
  } catch (err) {
    next(err);
  }
};