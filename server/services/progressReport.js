const WorkoutLog = require("../models/WorkoutLog");
const Attendance = require("../models/Attendance");
const { muscleLoad } = require("../data/exerciseMuscles");

const DAY = 86400000;
const iso = (d) => new Date(d).toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
const round1 = (n) => Math.round(n * 10) / 10;
// Epley estimate of the one-rep max from a set (reps capped at 12 so high-rep sets do not inflate it)
const e1rm = (w, r) => w * (1 + Math.min(Math.max(r || 1, 1), 12) / 30);

const mondayOf = (d) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

async function buildProgress(memberId, now = new Date()) {
  const [logs, visits] = await Promise.all([
    WorkoutLog.find({ member: memberId, date: { $gte: new Date(now.getTime() - 120 * DAY) } }).sort({ date: 1 }).lean(),
    Attendance.find({ member: memberId, date: { $gte: new Date(now.getTime() - 84 * DAY) }, status: { $ne: "Absent" } })
      .select("date")
      .lean(),
  ]);

  // best estimated 1RM per exercise per day
  const byLift = new Map();
  for (const l of logs) {
    if (!(l.weight > 0)) continue;
    const key = l.exercise.trim().toLowerCase();
    if (!byLift.has(key)) byLift.set(key, { exercise: l.exercise.trim(), days: new Map() });
    const lift = byLift.get(key);
    const day = iso(l.date);
    const est = e1rm(l.weight, l.reps);
    const cur = lift.days.get(day);
    if (!cur || est > cur.e1rm) lift.days.set(day, { date: day, e1rm: round1(est), weight: l.weight, reps: l.reps || 1 });
  }
  const lifts = [...byLift.values()]
    .map((x) => {
      const points = [...x.days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
      return {
        exercise: x.exercise,
        points,
        best: Math.max(...points.map((p) => p.weight)),
        change: round1(points[points.length - 1].e1rm - points[0].e1rm),
      };
    })
    .filter((x) => x.points.length >= 2)
    .sort((a, b) => b.points.length - a.points.length)
    .slice(0, 8);

  // volume (sets x reps x kg) for the last 8 weeks, weeks start on Monday
  const thisMonday = mondayOf(now);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(thisMonday);
    start.setDate(start.getDate() - 7 * (7 - i));
    return { start, week: start.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), volume: 0 };
  });
  for (const l of logs) {
    const t = new Date(l.date);
    const idx = weeks.findIndex((w, i) => t >= w.start && (i === 7 || t < weeks[i + 1].start));
    if (idx >= 0) weeks[idx].volume += (l.sets || 1) * (l.reps || 1) * (l.weight || 0);
  }
  const weeklyVolume = weeks.map((w) => ({ week: w.week, volume: Math.round(w.volume) }));

  return {
    lifts,
    weeklyVolume,
    visitDays: [...new Set(visits.map((v) => iso(v.date)))],
    summary: {
      sessions: new Set(logs.map((l) => iso(l.date))).size,
      totalVolume: weeklyVolume.reduce((s, w) => s + w.volume, 0),
      muscles: { week: muscleLoad(logs, new Date(now.getTime() - 7 * DAY)), month: muscleLoad(logs, new Date(now.getTime() - 30 * DAY)) },
    },
  };
}

module.exports = { buildProgress };