// Streaks, weekly goal and badges from a member's attendance dates. Pure function (no DB).
const DAY = 86400000;
const WEEK_GOAL = 3; // visits per week that count towards the weekly streak
const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const weekStart = (d) => {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7)); // Monday
  return r;
};

const BADGES = [
  { id: "v1", label: "First visit", ok: (s) => s.total >= 1 },
  { id: "v10", label: "10 visits", ok: (s) => s.total >= 10 },
  { id: "v25", label: "25 visits", ok: (s) => s.total >= 25 },
  { id: "v50", label: "50 visits", ok: (s) => s.total >= 50 },
  { id: "v100", label: "100 visits", ok: (s) => s.total >= 100 },
  { id: "s3", label: "3-day streak", ok: (s) => s.longestStreak >= 3 },
  { id: "s7", label: "7-day streak", ok: (s) => s.longestStreak >= 7 },
  { id: "s14", label: "14-day streak", ok: (s) => s.longestStreak >= 14 },
  { id: "w4", label: "4-week streak", ok: (s) => s.bestWeekStreak >= 4 },
];

function computeAttendanceStats(dates, now = new Date()) {
  const keys = new Set(dates.map((d) => dateKey(new Date(d))));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // current day streak: counts back from today (or yesterday if not visited yet today)
  let cur = new Date(today);
  if (!keys.has(dateKey(cur))) cur.setDate(cur.getDate() - 1);
  let currentStreak = 0;
  while (keys.has(dateKey(cur))) {
    currentStreak++;
    cur.setDate(cur.getDate() - 1);
  }

  // longest day streak
  let longestStreak = 0;
  let run = 0;
  let prev = null;
  for (const k of [...keys].sort()) {
    const day = fromKey(k);
    run = prev && Math.round((day - prev) / DAY) === 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    prev = day;
  }

  // weeks (Mon-Sun) with at least WEEK_GOAL visits
  const weekCounts = new Map();
  for (const k of keys) {
    const wk = dateKey(weekStart(fromKey(k)));
    weekCounts.set(wk, (weekCounts.get(wk) || 0) + 1);
  }
  const thisWeek = weekCounts.get(dateKey(weekStart(today))) || 0;
  let w = weekStart(today);
  if (thisWeek < WEEK_GOAL) w.setDate(w.getDate() - 7); // this week still in progress
  let weekStreak = 0;
  while ((weekCounts.get(dateKey(w)) || 0) >= WEEK_GOAL) {
    weekStreak++;
    w.setDate(w.getDate() - 7);
  }
  let bestWeekStreak = 0;
  let wr = 0;
  let pw = null;
  for (const wk of [...weekCounts.keys()].sort()) {
    if (weekCounts.get(wk) < WEEK_GOAL) {
      wr = 0;
      pw = null;
      continue;
    }
    const d = fromKey(wk);
    wr = pw && Math.round((d - pw) / DAY) === 7 ? wr + 1 : 1;
    bestWeekStreak = Math.max(bestWeekStreak, wr);
    pw = d;
  }

  const monthPrefix = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const thisMonth = [...keys].filter((k) => k.startsWith(monthPrefix)).length;

  const stats = { total: keys.size, thisMonth, thisWeek, weekGoal: WEEK_GOAL, currentStreak, longestStreak, weekStreak, bestWeekStreak };
  stats.badges = BADGES.map((b) => ({ id: b.id, label: b.label, earned: b.ok(stats) }));
  return stats;
}

module.exports = { computeAttendanceStats, dateKey, WEEK_GOAL };