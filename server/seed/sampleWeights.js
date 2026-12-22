// Usage: npm run seed:weights   (run AFTER npm run seed:sample)
// Gives sample clients 1 to 9 about 8 weeks of weigh-ins and a goal weight, one story each.
require("dotenv").config();
const mongoose = require("mongoose");
const Member = require("../models/Member");

const DAY = 86400000;
// [mobile, start kg, end kg, goal kg, goal type, height cm, story]
const STORIES = [
  ["9000000001", 84, 79.8, 72, "Lose fat", 176, "losing steadily"],
  ["9000000002", 62, 64.4, 68, "Build muscle", 174, "gaining steadily"],
  ["9000000003", 90, 88.5, 80, "Lose fat", 180, "very slow loss"],
  ["9000000004", 76, 77.6, 70, "Lose fat", 172, "going the wrong way"],
  ["9000000005", 78, 78, 74, "Lose fat", 175, "stuck"],
  ["9000000006", 96, 86.5, 80, "Lose fat", 178, "losing too fast"],
  ["9000000007", 58, 59.2, 65, "Build muscle", 170, "slow gain"],
  ["9000000008", 72, 70.9, 71, "Lose fat", 173, "almost at goal"],
  ["9000000009", 70, 70.4, null, "Maintain", 171, "no goal set"],
];

// small repeatable wobble so the line looks like real weigh-ins
const wobble = (i) => [0.3, -0.2, 0.4, -0.3, 0.1, -0.4, 0.2, -0.1, 0.3][i % 9];

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const now = Date.now();
  let done = 0;
  for (const [mobile, from, to, goal, goalType, height, story] of STORIES) {
    const m = await Member.findOne({ mobile });
    if (!m) continue;
    const n = 8; // one weigh-in every 8 days, oldest first
    const metrics = Array.from({ length: n }, (_, i) => {
      const w = from + ((to - from) * i) / (n - 1) + (i === n - 1 ? 0 : wobble(i));
      const weight = Math.round(w * 10) / 10;
      return { date: new Date(now - (n - 1 - i) * 8 * DAY), weight, height, bmi: Math.round((weight / (height / 100) ** 2) * 10) / 10 };
    });
    m.bodyMetrics = metrics;
    m.goalWeight = goal || undefined;
    m.dietProfile = { ...(m.dietProfile?.toObject?.() || {}), height, weight: to, goal: goalType, foodType: m.dietProfile?.foodType || "Vegetarian", updatedAt: new Date() };
    await m.save();
    done++;
    console.log(`${m.name}: ${story}`);
  }
  console.log(`Weigh-ins added for ${done} members.`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Weight seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}