// Scores members with the churn model (Python service) and adds the rupee value at stake.
const { buildChurnFeatures } = require("./churnFeatures");
const { mlHeaders } = require("./mlHeaders");

const ML_URL = process.env.ML_URL || "http://127.0.0.1:8000";
const r2 = (n) => Math.round(n * 100) / 100;

class MlDown extends Error {}

async function mlPost(path, body, ms = 70000) {
  let r;
  try {
    r = await fetch(`${ML_URL}${path}`, {
      method: "POST",
      headers: mlHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ms),
    });
  } catch (e) {
    throw new MlDown("ML service is not reachable");
  }
  if (!r.ok) throw new MlDown(`ML service replied ${r.status}`);
  return r.json();
}

// Every member with a running or recently expired membership, scored. Not sorted.
// expectedLoss = churn probability x what a renewal is worth (the amount of their latest membership).
async function scoreAll(now = new Date()) {
  const rows = await buildChurnFeatures(now);
  if (rows.length === 0) return [];
  const { predictions } = await mlPost("/predict", { members: rows.map((m) => ({ id: String(m.memberId), features: m.features })) });
  const byId = new Map(predictions.map((p) => [p.id, p]));
  return rows.map((m) => {
    const p = byId.get(String(m.memberId));
    const renewalValue = m.renewalValue || 0;
    return { ...m, riskScore: p.riskScore, riskLevel: p.riskLevel, factors: p.factors, renewalValue, expectedLoss: r2(p.riskScore * renewalValue) };
  });
}

module.exports = { scoreAll, mlPost, MlDown };