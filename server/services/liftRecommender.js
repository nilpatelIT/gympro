// AI workout recommender: predicts the next target weight for each lift from a member's own history.
//
// For every lift it compares two models on the member's PAST sessions (rolling backtest, never on data it trained on):
//   trend - straight-line regression of the estimated 1-rep max over the last 6 sessions
//   last  - "repeat the last session"
// The model with the lower average error (MAE, in kg) is used. The predicted 1-rep max is turned back into a
// working weight for the target reps, rounded to 2.5 kg plates and capped at +5% per session for safety.
// A plateau (no new best for 3+ weeks) gives a deload suggestion instead. Every suggestion still needs trainer approval.
const DAY = 86400000;
const WINDOW = 6; // sessions used to fit the trend
const MIN_SESSIONS = 3;
const STEP = 2.5; // smallest plate jump (kg)
const PLATEAU_DAYS = 21;
const STALE_DAYS = 28; // lift not trained for this long: no suggestion

const keyOf = (s) => String(s || "").trim().toLowerCase();
const round1 = (n) => Math.round(n * 10) / 10;
const roundStep = (n) => Math.round(n / STEP) * STEP;
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayNum = (d) => Math.round(dayStart(new Date(d)).getTime() / DAY);
// Epley estimate of the 1-rep max (reps capped at 12 so the estimate stays sensible)
const e1rm = (w, r) => (r <= 1 ? w : w * (1 + Math.min(r, 12) / 30));
const weightFor = (oneRm, reps) => (reps <= 1 ? oneRm : oneRm / (1 + Math.min(reps, 12) / 30));

// logs -> Map(key -> { exercise, sessions: [{ date, day, e1rm, weight, reps, sets }] }), one session per day (best set)
function sessionsOf(logs) {
  const map = new Map();
  for (const l of logs) {
    const w = Number(l.weight);
    const r = Number(l.reps);
    const key = keyOf(l.exercise);
    if (!key || !(w > 0) || !(r > 0)) continue;
    if (!map.has(key)) map.set(key, { exercise: String(l.exercise).trim(), days: new Map() });
    const days = map.get(key).days;
    const day = dayNum(l.date);
    const e = e1rm(w, r);
    const cur = days.get(day);
    if (!cur || e > cur.e1rm) days.set(day, { date: dayStart(new Date(l.date)), day, e1rm: e, weight: w, reps: r, sets: Number(l.sets) || 3 });
  }
  return new Map([...map].map(([k, v]) => [k, { exercise: v.exercise, sessions: [...v.days.values()].sort((a, b) => a.day - b.day) }]));
}

function fit(points) {
  const mx = mean(points.map((p) => p.x));
  const my = mean(points.map((p) => p.y));
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  const b = sxx ? sxy / sxx : 0;
  return { a: my - b * mx, b };
}
const predict = (m, x) => m.a + m.b * x;
const trainOn = (ss) => fit(ss.map((s) => ({ x: s.day, y: s.e1rm })));

// Predict each session from the sessions before it, with both models. Returns absolute errors in kg.
function backtest(ss) {
  const trend = [];
  const last = [];
  for (let i = 3; i < ss.length; i++) {
    const train = ss.slice(Math.max(0, i - WINDOW), i);
    trend.push(Math.abs(predict(trainOn(train), ss[i].day) - ss[i].e1rm));
    last.push(Math.abs(train[train.length - 1].e1rm - ss[i].e1rm));
  }
  return { trend, last };
}

function recommendLift(ex, planTarget, now) {
  const ss = ex.sessions;
  const n = ss.length;
  const tests = backtest(ss);
  if (n < MIN_SESSIONS) return { rec: null, tests };
  const lastS = ss[n - 1];
  if (dayNum(now) - lastS.day > STALE_DAYS) return { rec: null, tests };

  const maeT = tests.trend.length ? mean(tests.trend) : null;
  const maeL = tests.last.length ? mean(tests.last) : null;
  const model = maeT !== null && maeL !== null && maeT >= maeL ? "last" : "trend";
  const mae = model === "trend" ? maeT : maeL;

  const win = ss.slice(-WINDOW);
  const fitted = trainOn(win);
  const gaps = ss.slice(-6).map((s, i, a) => (i ? s.day - a[i - 1].day : null)).filter((g) => g !== null);
  const gap = Math.min(7, Math.max(2, Math.round(median(gaps))));
  const predicted = model === "trend" ? predict(fitted, lastS.day + gap) : lastS.e1rm;
  const perWeek = fitted.b * 7;

  let best = 0;
  let bestIdx = 0;
  ss.forEach((s, i) => {
    if (s.e1rm > best + 0.05) {
      best = s.e1rm;
      bestIdx = i;
    }
  });
  const sinceBest = dayNum(now) - ss[bestIdx].day;
  const after = n - 1 - bestIdx;
  const plateau = n >= 4 && after >= 2 && sinceBest >= PLATEAU_DAYS;

  const reps = planTarget?.reps ?? lastS.reps;
  const sets = planTarget?.sets ?? lastS.sets;
  const lastW = lastS.weight;
  let target;
  let action;
  let reason;

  if (plateau) {
    target = Math.max(STEP, roundStep(lastW * 0.9));
    if (target >= lastW) target = lastW;
    action = "Deload";
    reason = `No new best for ${sinceBest} days (${after} sessions). A lighter week, about 10% less weight, helps recovery and breaks the plateau.`;
  } else if (planTarget && lastS.reps < planTarget.reps) {
    target = lastW;
    action = "Maintain";
    reason = `Last session was ${lastS.reps} reps and the plan asks for ${planTarget.reps}. Hit every rep at ${lastW} kg before adding weight.`;
  } else {
    const cap = roundStep(lastW + Math.max(STEP, 0.05 * lastW));
    target = Math.max(lastW, Math.min(roundStep(weightFor(predicted, reps)), cap));
    if (target > lastW + 0.01) {
      action = "Increase";
      reason =
        `Estimated max went from ${round1(win[0].e1rm)} to ${round1(lastS.e1rm)} kg over ${win.length} sessions (${perWeek >= 0 ? "+" : ""}${round1(perWeek)} kg a week). ` +
        `The model predicts ${round1(predicted)} kg next time, so ${target} kg is a safe step.`;
    } else {
      action = "Maintain";
      reason =
        model === "last"
          ? "Progress on this lift is uneven. Repeating the last session predicted past sessions better than a trend, so the weight stays."
          : "The trend is flat right now. Keep the weight and aim for cleaner, controlled reps.";
    }
  }

  const rel = mae !== null ? mae / lastS.e1rm : null;
  const confidence = n >= 5 && rel !== null && rel <= 0.04 ? "High" : n >= 4 ? "Medium" : "Low";

  return {
    tests,
    rec: {
      exercise: ex.exercise,
      key: keyOf(ex.exercise),
      action,
      lastWeight: lastW,
      lastReps: lastS.reps,
      lastSets: lastS.sets,
      targetWeight: target,
      targetReps: reps,
      targetSets: sets,
      current1RM: round1(lastS.e1rm),
      predicted1RM: round1(predicted),
      model,
      maeKg: mae !== null ? round1(mae) : null,
      confidence,
      sessions: n,
      reason,
      basedOn: lastS.date,
    },
  };
}

// logs: [{ date, exercise, weight, reps, sets }]   plan: a WorkoutPlan (optional) for target sets/reps
function recommendForMember({ logs, plan, now = new Date() }) {
  const planT = new Map();
  for (const d of plan?.days || []) for (const e of d.exercises || []) planT.set(keyOf(e.name), { sets: e.sets, reps: e.reps });
  const recs = [];
  const tests = { trend: [], last: [], chosen: [] };
  for (const [key, ex] of sessionsOf(logs)) {
    const r = recommendLift(ex, planT.get(key), now);
    tests.trend.push(...r.tests.trend);
    tests.last.push(...r.tests.last);
    if (r.rec) {
      recs.push(r.rec);
      tests.chosen.push(...(r.rec.model === "trend" ? r.tests.trend : r.tests.last)); // error of the model actually used
    }
  }
  return { recs, tests };
}

const summarize = (t) => ({
  tests: t.trend.length,
  maeTrend: t.trend.length ? round1(mean(t.trend)) : null,
  maeLast: t.last.length ? round1(mean(t.last)) : null,
  maeChosen: t.chosen.length ? round1(mean(t.chosen)) : null,
});

module.exports = { recommendForMember, summarize, keyOf };