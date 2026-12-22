// Builds the trainer's daily "who needs me" list. One card per member, with every reason and a suggested action.
const DAY = 86400000;
const e1rm = (w, r) => w * (1 + Math.min(Math.max(r || 1, 1), 12) / 30);

// A lift is stalled when it was done on 4+ days in the last 4 weeks and its 3 newest sessions never beat the older best.
function stalledLift(logs) {
  const byLift = new Map();
  for (const l of logs) {
    if (!(l.weight > 0)) continue;
    const key = l.exercise.trim().toLowerCase();
    const day = new Date(l.date).toDateString();
    const lift = byLift.get(key) || { name: l.exercise.trim(), days: new Map() };
    lift.days.set(day, Math.max(lift.days.get(day) || 0, e1rm(l.weight, l.reps)));
    byLift.set(key, lift);
  }
  for (const lift of byLift.values()) {
    const vals = [...lift.days.entries()].sort((a, b) => new Date(a[0]) - new Date(b[0])).map((x) => x[1]);
    if (vals.length < 4) continue;
    const newest = vals.slice(-3);
    const older = vals.slice(0, -3);
    if (Math.max(...newest) <= Math.max(...older) + 0.01) return lift.name;
  }
  return null;
}

// Maps are keyed by String(memberId). endBy = end date of the membership running now.
function buildInbox({ members, endBy, lastVisit, visits30, planned, logsBy, forecastBy, now = new Date() }) {
  const out = [];
  for (const m of members) {
    const id = String(m._id);
    const reasons = [];
    const add = (score, text, action) => reasons.push({ score, text, action });

    const end = endBy.get(id);
    const last = lastVisit.get(id);
    const sinceVisit = last ? Math.floor((now - last) / DAY) : null;

    if (end) {
      const left = Math.ceil((end - now) / DAY);
      if (left <= 7) add(left <= 3 ? 50 : 40, left <= 0 ? "Membership ends today" : `Membership ends in ${left} ${left === 1 ? "day" : "days"}`, "Ask them to renew before it lapses");
    }
    if (end && (visits30.get(id) || 0) >= 6 && sinceVisit !== null && sinceVisit >= 8) add(45, `Regular member, but no visit for ${sinceVisit} days`, "Send a friendly check-in message");
    else if (end && (sinceVisit === null || sinceVisit >= 14)) add(35, sinceVisit === null ? "Has never visited" : `No visit for ${sinceVisit} days`, "Call or message to bring them back");
    if (end) {
      const lift = stalledLift(logsBy.get(id) || []);
      if (lift) add(30, `${lift} has not improved in 3 sessions`, "Change reps, add a deload or swap the variation");
      if (!planned.has(id)) add(25, "No active workout plan", "Assign a plan from the template library");
    }
    if (forecastBy.get(id)?.status === "wrong_way") add(20, "Weight is moving away from the goal", "Review their meal plan and calories");

    if (!reasons.length) continue;
    reasons.sort((a, b) => b.score - a.score);
    const score = Math.min(100, reasons.reduce((s, r, i) => s + (i === 0 ? r.score : r.score * 0.5), 0));
    out.push({ _id: m._id, name: m.name, score: Math.round(score), level: score >= 60 ? "High" : score >= 35 ? "Medium" : "Low", reasons: reasons.map(({ text, action }) => ({ text, action })) });
  }
  return out.sort((a, b) => b.score - a.score);
}

module.exports = { buildInbox };