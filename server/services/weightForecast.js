// Predicts when a member reaches their goal weight from their own weigh-ins (straight-line trend).
const DAY = 86400000;
const iso = (d) => new Date(d).toLocaleDateString("en-CA");
const r1 = (n) => Math.round(n * 10) / 10;
const SAFE_PACE = { lose: 0.5, gain: 0.25 }; // kg per week that is realistic and healthy

// least-squares slope in kg per day
function slopePerDay(points) {
  const t0 = points[0].t;
  const xs = points.map((p) => (p.t - t0) / DAY);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = points.reduce((a, p) => a + p.w, 0) / points.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (points[i].w - my);
    den += (x - mx) ** 2;
  });
  return den ? num / den : 0;
}

function buildForecast({ bodyMetrics = [], goalWeight, now = new Date() }) {
  const all = bodyMetrics
    .filter((b) => b.weight > 0 && b.date)
    .map((b) => ({ t: new Date(b.date).getTime(), w: b.weight }))
    .sort((a, b) => a.t - b.t);
  const recent = all.filter((p) => p.t >= now.getTime() - 90 * DAY);
  const history = all.slice(-40).map((p) => ({ date: iso(p.t), weight: p.w }));
  const current = all.length ? all[all.length - 1].w : null;
  const base = { current, goalWeight: goalWeight || null, history };

  if (!goalWeight) return { ...base, status: "no_goal", message: "Set a goal weight to see your forecast." };
  if (recent.length < 3 || recent[recent.length - 1].t - recent[0].t < 10 * DAY)
    return { ...base, status: "need_data", message: "Log your weight 3 times over at least 10 days and the forecast appears." };

  const diff = goalWeight - current;
  if (Math.abs(diff) < 0.5) return { ...base, status: "reached", message: `You are at your goal of ${goalWeight} kg.` };

  const dir = diff < 0 ? "lose" : "gain";
  const perDay = slopePerDay(recent);
  const pace = r1(perDay * 7); // kg per week, signed
  const sameWay = (dir === "lose" && perDay < 0) || (dir === "gain" && perDay > 0);
  const flat = Math.abs(pace) < 0.1;
  const status = flat ? "flat" : sameWay ? "on_track" : "wrong_way";

  const lastDate = new Date(all[all.length - 1].t);
  const addDays = (n) => new Date(lastDate.getTime() + n * DAY);
  let eta = null;
  if (status === "on_track") {
    const days = diff / perDay;
    if (days <= 730) eta = addDays(Math.ceil(days));
  }
  const safe = SAFE_PACE[dir] / 7; // kg per day
  const safeDays = Math.ceil(Math.abs(diff) / safe);
  const betterEta = addDays(safeDays);

  // chart: history plus two dotted projection lines
  const horizon = Math.min(Math.max(eta ? (eta - lastDate) / DAY : 0, safeDays, 28), 365);
  const steps = 10;
  const series = history.map((h) => ({ date: h.date, weight: h.weight }));
  series[series.length - 1].pace = current;
  series[series.length - 1].better = current;
  for (let i = 1; i <= steps; i++) {
    const d = Math.round((horizon / steps) * i);
    const row = { date: iso(addDays(d)) };
    if (status === "on_track") {
      const w = current + perDay * d;
      row.pace = r1(dir === "lose" ? Math.max(goalWeight, w) : Math.min(goalWeight, w));
    }
    row.better = r1(dir === "lose" ? Math.max(goalWeight, current - safe * d) : Math.min(goalWeight, current + safe * d));
    series.push(row);
  }

  return {
    ...base,
    status,
    direction: dir,
    pacePerWeek: pace,
    eta: eta ? iso(eta) : null,
    betterEta: iso(betterEta),
    betterPace: SAFE_PACE[dir],
    tooFast: dir === "lose" && Math.abs(pace) > Math.max(1, current * 0.01),
    series,
    message: null,
  };
}

module.exports = { buildForecast };