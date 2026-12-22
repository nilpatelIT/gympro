// Usage: npm run seed:outreach   (run AFTER npm run seed:sample, with the Python service running)
// Logs about 12 past win-back attempts (2 to 24 days ago) for sample members who are at medium or high risk.
// Whether each one "worked" is not set here: it is worked out from the members' attendance and payments.
// Sample rows start with "[sample]" in the message. Safe to re-run: it removes the previous sample rows first.
require("dotenv").config();
const mongoose = require("mongoose");
const ChurnOutreach = require("../models/ChurnOutreach");
const { scoreAll, MlDown } = require("../services/churnScoring");

const TAG = "[sample]";
const DAY = 86400000;
const MOBILES = new Set(Array.from({ length: 30 }, (_, i) => `9000000${String(i + 1).padStart(3, "0")}`));

const makeRng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Pure function (no DB). scored: output of scoreAll()
function build(scored, now = new Date()) {
  const rng = makeRng(11);
  return scored
    .filter((m) => MOBILES.has(m.mobile) && m.riskLevel !== "Low")
    .slice(0, 12)
    .map((m) => ({
      member: m.memberId,
      channel: rng() < 0.8 ? "WhatsApp" : "Call",
      message: `${TAG} Win-back message`,
      riskScore: m.riskScore,
      riskLevel: m.riskLevel,
      renewalValue: m.renewalValue,
      sentAt: new Date(now.getTime() - (2 + Math.floor(rng() * 23)) * DAY),
    }));
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  let scored;
  try {
    scored = await scoreAll();
  } catch (e) {
    if (e instanceof MlDown) throw new Error("The Python service is not running. Start it (cd ml, python app.py) and try again.");
    throw e;
  }
  await ChurnOutreach.deleteMany({ message: new RegExp(`^\\${TAG}`) });
  const rows = build(scored);
  if (!rows.length) throw new Error("No sample members at medium or high risk. Run `npm run seed:sample` first.");
  await ChurnOutreach.insertMany(rows);
  console.log(`Inserted ${rows.length} sample win-back attempts.`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Outreach seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { build };