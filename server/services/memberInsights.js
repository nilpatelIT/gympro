// Automatic member insights from attendance + workout logs. Pure function (no DB).
// Everything here is rule-based and explainable: no manual entry by the member.
const { dateKey } = require("./attendanceStats");

const DAY = 86400000;
const WEEK_GOAL = 3; // visits per 7 days
const BLOCKS = 8; // consistency looks at the last 8 blocks of 7 days
const PLATEAU_DAYS = 21; // no improvement for this long = plateau

const round1 = (n) => Math.round(n * 10) / 10;
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const ageDays = (today, d) => Math.round((today - dayStart(new Date(d))) / DAY);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const keyToDate = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
// Epley estimate of the 1-rep max (reps capped at 12 so the estimate stays sensible)
const est1RM = (w, r) => (r <= 1 ? w : w * (1 + Math.min(r, 12) / 30));

// ---------- lifts: sessions per exercise ----------
function sessionsByExercise(logs) {
  const map = new Map();
  for (const l of logs) {
    const w = Number(l.weight);
    const r = Number(l.reps);
    const name = String(l.exercise || "").trim();
    if (!name || !(w > 0) || !(r > 0)) continue;
    const key = name.toLowerCase();
    if (!map.has(key)) map.set(key, { exercise: name, days: new Map() });
    const days = map.get(key).days;
    const day = dateKey(new Date(l.date));
    const s = days.get(day) || { date: dayStart(new Date(l.date)), best: 0, reps: 0, rpe: [] };
    const e = est1RM(w, r);
    if (e > s.best) {
      s.best = e;
      s.reps = r;
    }
    if (l.rpe) s.rpe.push(Number(l.rpe));
    days.set(day, s);
  }
  return [...map.values()].map((ex) => ({
    exercise: ex.exercise,
    sessions: [...ex.days.values()].sort((a, b) => a.date - b.date),
  }));
}

// New personal records + plateau alerts + summary of top lifts
function liftInsights(exercises, today) {
  const events = [];
  const plateaus = [];
  const lifts = [];

  for (const ex of exercises) {
    const ss = ex.sessions;
    let best = 0;
    let lastImproveIdx = 0;
    ss.forEach((s, i) => {
      if (s.best > best + 0.05) {
        if (i > 0) events.push({ exercise: ex.exercise, date: s.date, est1RM: round1(s.best), previous: round1(best) });
        best = s.best;
        lastImproveIdx = i;
      }
    });

    lifts.push({
      exercise: ex.exercise,
      sessions: ss.length,
      first: round1(ss[0].best),
      best: round1(best),
      change: round1(best - ss[0].best),
    });

    const after = ss.slice(lastImproveIdx + 1);
    const sinceImprove = ageDays(today, ss[lastImproveIdx].date);
    const trainedRecently = ageDays(today, ss[ss.length - 1].date) <= 14;
    if (ss.length >= 4 && after.length >= 2 && sinceImprove >= PLATEAU_DAYS && trainedRecently) {
      const recent = ss.slice(-3);
      const rpes = recent.flatMap((s) => s.rpe);
      const avgRpe = rpes.length ? mean(rpes) : null;
      const avgReps = mean(recent.map((s) => s.reps));
      let reason;
      let tip;
      if (avgRpe !== null && avgRpe >= 9) {
        reason = `Recent sets felt very hard (average effort ${round1(avgRpe)} out of 10).`;
        tip = "Take a lighter week (about 10% less weight), then build back up.";
      } else if (avgReps <= 5) {
        reason = `Your best sets are mostly low reps (about ${Math.round(avgReps)}).`;
        tip = "Try a higher-rep block (8 to 10 reps) at a slightly lighter weight.";
      } else {
        reason = "No improvement in your last few sessions.";
        tip = "Add a small amount of weight (about 2.5 kg) or one extra set, or switch to a variation of this lift.";
      }
      plateaus.push({ exercise: ex.exercise, best: round1(best), daysSinceImprovement: sinceImprove, sessionsSince: after.length, reason, tip });
    }
  }

  const recentPRs = events
    .filter((e) => ageDays(today, e.date) <= 14)
    .sort((a, b) => b.date - a.date)
    .slice(0, 6);

  return {
    events,
    recentPRs,
    plateaus: plateaus.sort((a, b) => b.daysSinceImprovement - a.daysSinceImprovement).slice(0, 4),
    lifts: lifts.sort((a, b) => b.sessions - a.sessions).slice(0, 6),
  };
}

// ---------- consistency score (0-100) ----------
function consistency(attendance, joinDate, today) {
  const keys = new Set(attendance.map((a) => dateKey(new Date(a.date))));
  const joined = joinDate ? ageDays(today, joinDate) : 999;
  if (joined < 14) {
    return { score: null, label: "Too early to score", tip: "Your score appears after your first two weeks.", weeks: [], weekGoal: WEEK_GOAL };
  }

  const usable = Math.max(2, Math.min(BLOCKS, Math.floor(joined / 7))); // do not penalise weeks before joining
  const blocks = Array(usable).fill(0);
  let lastAge = null;
  for (const k of keys) {
    const age = ageDays(today, keyToDate(k));
    if (age < 0) continue;
    if (lastAge === null || age < lastAge) lastAge = age;
    const b = Math.floor(age / 7);
    if (b < usable) blocks[b]++;
  }

  const goalWeeks = blocks.filter((c) => c >= WEEK_GOAL).length;
  const activeWeeks = blocks.filter((c) => c >= 1).length;
  const recency = lastAge === null ? 0 : Math.max(0, 1 - Math.max(0, lastAge - 1) / 13); // 1 = visited yesterday/today, 0 = 14+ days ago
  const score = Math.round(50 * (goalWeeks / usable) + 20 * (activeWeeks / usable) + 30 * recency);
  const label = score >= 80 ? "Excellent" : score >= 60 ? "Good" : score >= 40 ? "Building up" : "Getting started";

  let tip;
  if (lastAge === null) tip = "No visits recorded yet. Your first session starts your score.";
  else if (lastAge >= 7) tip = `Your last visit was ${lastAge} days ago. A short session today gets you back on track.`;
  else if (goalWeeks / usable < 0.5) tip = `You reached ${WEEK_GOAL} visits in ${goalWeeks} of the last ${usable} weeks. Aim for ${WEEK_GOAL} a week.`;
  else tip = "Strong routine. Keep your weekly visits steady.";

  return { score, label, tip, weeks: [...blocks].reverse(), weekGoal: WEEK_GOAL };
}

// ---------- this week vs last week ----------
function weeklySummary(attendance, logs, prEvents, today) {
  const mk = () => ({ visits: new Set(), workoutDays: new Set(), volume: 0 });
  const cur = mk();
  const prev = mk();
  const bucket = (age) => (age >= 0 && age <= 6 ? cur : age >= 7 && age <= 13 ? prev : null);

  for (const a of attendance) {
    const b = bucket(ageDays(today, a.date));
    if (b) b.visits.add(dateKey(new Date(a.date)));
  }
  for (const l of logs) {
    const w = Number(l.weight);
    const r = Number(l.reps);
    if (!(w > 0) || !(r > 0)) continue;
    const b = bucket(ageDays(today, l.date));
    if (b) {
      b.workoutDays.add(dateKey(new Date(l.date)));
      b.volume += (Number(l.sets) || 1) * r * w;
    }
  }
  return {
    visits: cur.visits.size,
    prevVisits: prev.visits.size,
    workoutDays: cur.workoutDays.size,
    prevWorkoutDays: prev.workoutDays.size,
    volume: Math.round(cur.volume),
    prevVolume: Math.round(prev.volume),
    prs: prEvents.filter((p) => ageDays(today, p.date) <= 6).length,
  };
}

// ---------- best time to train (member's usual hour vs the gym's crowd) ----------
function bestTime(attendance, gym, today) {
  if (!gym || gym.days < 10) return null;
  const counts = new Map();
  let n = 0;
  for (const a of attendance) {
    if (ageDays(today, a.date) > 56) continue;
    const h = new Date(a.checkIn).getHours();
    counts.set(h, (counts.get(h) || 0) + 1);
    n++;
  }
  if (n < 4) return null;

  const usual = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  const crowd = new Map(gym.hours.map((h) => [h.hour, h.avg]));
  if (!crowd.has(usual)) return null;

  const peak = Math.max(...gym.hours.map((h) => h.avg), 0.1);
  const usualAvg = crowd.get(usual);
  const level = usualAvg >= 0.66 * peak ? "Busy" : usualAvg >= 0.33 * peak ? "Moderate" : "Quiet";

  // look for a quieter hour within 2 hours of the member's usual time
  const better = [usual - 2, usual - 1, usual + 1, usual + 2]
    .filter((h) => crowd.has(h))
    .sort((a, b) => crowd.get(a) - crowd.get(b) || Math.abs(a - usual) - Math.abs(b - usual))[0];
  const saving = usualAvg > 0 && better !== undefined ? Math.round((1 - crowd.get(better) / usualAvg) * 100) : 0;
  const suggest = better !== undefined && saving >= 25;

  return {
    usualHour: usual,
    usualCrowd: round1(usualAvg),
    level,
    betterHour: suggest ? better : null,
    betterCrowd: suggest ? round1(crowd.get(better)) : null,
    savingPct: suggest ? saving : 0,
  };
}

// attendance: [{ date, checkIn }]   logs: [{ date, exercise, weight, reps, sets, rpe }]
// gym: { days, hours: [{ hour, avg }] } or null
function computeInsights({ attendance, logs, joinDate, gym, now = new Date() }) {
  const today = dayStart(now);
  const lifts = liftInsights(sessionsByExercise(logs), today);
  return {
    consistency: consistency(attendance, joinDate, today),
    weekly: weeklySummary(attendance, logs, lifts.events, today),
    bestTime: bestTime(attendance, gym, today),
    recentPRs: lifts.recentPRs,
    plateaus: lifts.plateaus,
    lifts: lifts.lifts,
    hasLogs: lifts.lifts.length > 0,
  };
}

module.exports = { computeInsights };