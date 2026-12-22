// Weekly coach report for one member. Pure function (no DB).
// Rule-based and explainable: every line comes from the member's own attendance, workout logs, approved
// targets and membership end date. The only forecast is a straight-line trend on each lift's estimated max.
const { computeAttendanceStats, WEEK_GOAL } = require("./attendanceStats");
const { computeInsights } = require("./memberInsights");

const DAY = 86400000;
const round1 = (n) => Math.round(n * 10) / 10;
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayNum = (d) => Math.round(dayStart(new Date(d)).getTime() / DAY);
const ageDays = (today, d) => Math.round((today - dayStart(new Date(d))) / DAY);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
// Epley estimate of the 1-rep max (reps capped at 12 so the estimate stays sensible)
const e1rm = (w, r) => (r <= 1 ? w : w * (1 + Math.min(r, 12) / 30));

// Muscle group of an exercise, from its name. First match wins, so "Leg Press" is Legs, not Push.
const GROUPS = [
  ["Core", /plank|crunch|sit-?up|leg raise|\babs?\b|\bcore\b/i],
  ["Legs", /squat|\bleg\b|lunge|calf|calves|glute|hip thrust|romanian|\brdl\b|hamstring|quad/i],
  ["Pull", /\brow\b|pulldown|pull-?up|chin-?up|\blat\b|curl|face pull|shrug|deadlift/i],
  ["Push", /bench|press|push|\bdip|tricep|\bfly\b|raise|chest|shoulder/i],
];
const groupOf = (name) => (GROUPS.find(([, rx]) => rx.test(name)) || [null])[0];

// logs -> [{ exercise, sessions: [{ day, date, e1rm }] }], one session per day (best set)
function liftSessions(logs) {
  const map = new Map();
  for (const l of logs) {
    const w = Number(l.weight);
    const r = Number(l.reps);
    const name = String(l.exercise || "").trim();
    if (!name || !(w > 0) || !(r > 0)) continue;
    const key = name.toLowerCase();
    if (!map.has(key)) map.set(key, { exercise: name, days: new Map() });
    const date = dayStart(new Date(l.date));
    const day = Math.round(date.getTime() / DAY);
    const e = e1rm(w, r);
    const days = map.get(key).days;
    if (!days.has(day) || e > days.get(day).e1rm) days.set(day, { day, date, e1rm: e });
  }
  return [...map.values()].map((x) => ({ exercise: x.exercise, sessions: [...x.days.values()].sort((a, b) => a.day - b.day) }));
}

// Muscle-group balance: sessions in the last 14 days and days since each group was last trained.
function balanceOf(logs, today) {
  const stats = new Map(GROUPS.map(([g]) => [g, { group: g, days: new Set(), lastDaysAgo: null, names: new Map() }]));
  for (const l of logs) {
    const g = groupOf(String(l.exercise || ""));
    if (!g) continue;
    const s = stats.get(g);
    const age = ageDays(today, l.date);
    if (age < 0) continue;
    if (age <= 13) s.days.add(dayNum(l.date));
    if (s.lastDaysAgo === null || age < s.lastDaysAgo) s.lastDaysAgo = age;
    if (age <= 60) s.names.set(String(l.exercise).trim(), (s.names.get(String(l.exercise).trim()) || 0) + 1);
  }
  return [...stats.values()]
    .filter((s) => s.lastDaysAgo !== null)
    .map((s) => ({
      group: s.group,
      days: s.days.size,
      lastDaysAgo: s.lastDaysAgo,
      exercises: [...s.names].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n),
    }));
}

function fit(points) {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  const b = sxx ? sxy / sxx : 0;
  return { a: my - b * mx, b };
}

// Where each lift's estimated max is heading in 4 weeks if the recent trend continues (capped at +12%).
function projections(lifts, todayNum) {
  const out = [];
  for (const l of lifts) {
    const ss = l.sessions.filter((s) => s.day > todayNum - 56).slice(-6);
    if (ss.length < 4) continue;
    const last = ss[ss.length - 1];
    if (todayNum - last.day > 14 || last.day - ss[0].day < 14) continue;
    const m = fit(ss.map((s) => ({ x: s.day, y: s.e1rm })));
    if (m.b <= 0) continue;
    const target = Math.min(m.a + m.b * (last.day + 28), last.e1rm * 1.12);
    if (target - last.e1rm < 1) continue;
    out.push({ exercise: l.exercise, current: round1(last.e1rm), projected: round1(target), perWeek: round1(m.b * 7), sessions: ss.length });
  }
  return out.sort((a, b) => b.sessions - a.sessions).slice(0, 2);
}

// Best estimated max in the last 28 days vs the 28 days before.
function monthlyGains(lifts, todayNum) {
  const out = [];
  for (const l of lifts) {
    const recent = l.sessions.filter((s) => s.day > todayNum - 28);
    const before = l.sessions.filter((s) => s.day <= todayNum - 28 && s.day > todayNum - 56);
    if (!recent.length || !before.length) continue;
    const a = Math.max(...recent.map((s) => s.e1rm));
    const b = Math.max(...before.map((s) => s.e1rm));
    if (a - b >= 2 && a >= b * 1.02) out.push({ exercise: l.exercise, gain: round1(a - b), from: round1(b), to: round1(a) });
  }
  return out.sort((a, b) => b.gain - a.gain);
}

// Approved trainer targets the member has not trained yet (same rule as GET /api/workouts/targets).
function countPendingTargets(approved, logs) {
  const latest = new Map();
  for (const l of logs) {
    const k = String(l.exercise || "").trim().toLowerCase();
    const d = dayStart(new Date(l.date)).getTime();
    if (d > (latest.get(k) || 0)) latest.set(k, d);
  }
  const seen = new Set();
  let n = 0;
  for (const r of [...approved].sort((a, b) => new Date(b.decidedAt || 0) - new Date(a.decidedAt || 0))) {
    if (seen.has(r.key)) continue;
    seen.add(r.key);
    if ((latest.get(r.key) || 0) <= dayStart(new Date(r.basedOn)).getTime()) n++;
  }
  return n;
}

const HEADLINE = {
  "Getting started": "Welcome. Let's build your routine.",
  "Strong week": "Strong week. Keep the rhythm going.",
  "On track": "You are close to your weekly goal.",
  "Slipping": "A quieter week. Let's get you moving.",
  "Back to it": "No visits this week. A short session restarts it.",
};

// attendance: [{ date, checkIn }] (all visits)   logs: [{ date, exercise, weight, reps, sets, rpe }] (last ~90 days)
// approved: [{ key, basedOn, decidedAt }]   daysToExpiry: number | null (latest membership)
function buildCoachReport({ attendance, logs, joinDate, approved = [], daysToExpiry = null, now = new Date() }) {
  const today = dayStart(now);
  const todayNum = Math.round(today.getTime() / DAY);
  const stats = computeAttendanceStats(attendance.map((a) => a.date), now);
  const ins = computeInsights({ attendance: attendance.filter((a) => ageDays(today, a.date) <= 70), logs, joinDate, gym: null, now });
  const w = ins.weekly;
  const lifts = liftSessions(logs);
  const balance = balanceOf(logs, today);

  // ---- level ----
  const joined = joinDate ? ageDays(today, joinDate) : 999;
  const visits = w.visits;
  const level =
    (attendance.length === 0 && logs.length === 0) || joined < 7
      ? "Getting started"
      : visits >= WEEK_GOAL
        ? "Strong week"
        : visits === WEEK_GOAL - 1
          ? "On track"
          : visits >= 1
            ? "Slipping"
            : "Back to it";

  // ---- summary sentence ----
  const parts = [`${plural(visits, "gym visit")} in the last 7 days (goal ${WEEK_GOAL})`];
  if (w.workoutDays) parts.push(`${plural(w.workoutDays, "workout")} logged`);
  if (w.volume) {
    const change = w.prevVolume > 0 ? Math.round(((w.volume - w.prevVolume) / w.prevVolume) * 100) : null;
    parts.push(`${w.volume.toLocaleString("en-IN")} kg lifted${change === null ? "" : ` (${change >= 0 ? "+" : ""}${change}% vs the week before)`}`);
  }
  const summary = `${parts.join(", ")}.`;

  // ---- wins ----
  const wins = [];
  if (visits >= WEEK_GOAL) wins.push({ title: "Weekly goal reached", text: `${plural(visits, "visit")} in 7 days.` });
  if (stats.currentStreak >= 3) wins.push({ title: `${stats.currentStreak}-day streak`, text: "Days in a row at the gym, counting back from your latest visit." });
  else if (stats.weekStreak >= 2) wins.push({ title: `${stats.weekStreak}-week streak`, text: `${WEEK_GOAL}+ visits a week, ${stats.weekStreak} weeks running.` });
  for (const p of ins.recentPRs.filter((x) => ageDays(today, x.date) <= 7).slice(0, 2)) {
    wins.push({ title: "New personal record", text: `${p.exercise}: ${p.est1RM} kg estimated max, up from ${p.previous} kg.` });
  }
  const gain = monthlyGains(lifts, todayNum)[0];
  if (gain) wins.push({ title: `${gain.exercise} is getting stronger`, text: `Estimated max is up ${gain.gain} kg compared with the month before (${gain.from} to ${gain.to} kg).` });
  if (w.prevVolume > 0 && w.volume >= w.prevVolume * 1.1) wins.push({ title: "More weight lifted", text: `Up ${Math.round(((w.volume - w.prevVolume) / w.prevVolume) * 100)}% on the week before.` });

  // ---- focus (most important first, at most 3) ----
  const focus = [];
  const add = (priority, item) => focus.push({ priority, ...item });

  if (daysToExpiry !== null && daysToExpiry <= 7) {
    add(1, {
      title: daysToExpiry < 0 ? `Your plan ended ${plural(-daysToExpiry, "day")} ago` : daysToExpiry === 0 ? "Your plan ends today" : `Your plan ends in ${plural(daysToExpiry, "day")}`,
      text: "Renew on your Home page so your routine does not break.",
      action: "renew",
    });
  }
  if (visits < WEEK_GOAL && level !== "Getting started") {
    const need = WEEK_GOAL - visits;
    add(2, {
      title: `${plural(need, "more visit")} to reach ${WEEK_GOAL} a week`,
      text: visits === 0 ? "Even a 30-minute session restarts your routine." : "Pick your next sessions now so they do not slip.",
      action: null,
    });
  }
  if (w.workoutDays >= 6) {
    add(2, { title: "Plan a rest day", text: `You logged workouts on ${w.workoutDays} of the last 7 days. Muscle grows during recovery.`, action: null });
  }
  const pending = countPendingTargets(approved, logs);
  if (pending > 0) add(3, { title: `${plural(pending, "new target")} from your trainer`, text: "Your trainer approved new weights for your next session.", action: "workout" });

  const active = balance.filter((b) => b.group !== "Core");
  const trainedLately = new Set(logs.filter((l) => ageDays(today, l.date) <= 13).map((l) => dayNum(l.date))).size;
  const missed = active.filter((b) => b.days === 0 && b.lastDaysAgo >= 10).sort((a, b) => b.lastDaysAgo - a.lastDaysAgo)[0];
  if (missed && trainedLately >= 2) {
    add(4, { title: `Time for a ${missed.group.toLowerCase()} day`, text: `You have not trained ${missed.group.toLowerCase()} for ${missed.lastDaysAgo} days. Add a ${missed.group.toLowerCase()} day to keep your training balanced.`, action: "workout" });
  }
  if (ins.plateaus[0]) {
    const p = ins.plateaus[0];
    add(5, { title: `${p.exercise} has stalled`, text: `${p.reason} ${p.tip}`, action: "workout" });
  }
  focus.sort((a, b) => a.priority - b.priority);

  // ---- what to train next ----
  const next = [...balance].filter((b) => b.group !== "Core" && b.lastDaysAgo >= 2).sort((a, b) => b.lastDaysAgo - a.lastDaysAgo)[0];

  return {
    level,
    headline: HEADLINE[level],
    summary,
    numbers: {
      visits,
      goal: WEEK_GOAL,
      workoutDays: w.workoutDays,
      volume: w.volume,
      prevVolume: w.prevVolume,
      currentStreak: stats.currentStreak,
      weekStreak: stats.weekStreak,
      consistency: ins.consistency.score,
      consistencyLabel: ins.consistency.label,
    },
    wins: wins.slice(0, 4),
    focus: focus.slice(0, 3).map(({ priority, ...rest }) => rest),
    balance: balance.map(({ exercises, ...rest }) => rest),
    nextUp: next ? { group: next.group, lastDaysAgo: next.lastDaysAgo, exercises: next.exercises } : null,
    projections: projections(lifts, todayNum),
    hasLogs: lifts.length > 0,
  };
}

module.exports = { buildCoachReport, groupOf, countPendingTargets };