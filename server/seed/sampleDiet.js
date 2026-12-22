// Usage: npm run seed:diet   (run AFTER npm run seed:sample and npm run seed:workouts)
// Gives the 30 sample members a diet profile and an AI-drafted meal plan. Most are already approved so the
// member page has something to show; the rest stay Pending so you can try the trainer's approval.
// Members without a trainer only get a profile. Safe to re-run.
require("dotenv").config();
const mongoose = require("mongoose");
const Member = require("../models/Member");
const Attendance = require("../models/Attendance");
const DietPlan = require("../models/DietPlan");
const { buildMealPlan } = require("../services/mealPlanner");

const MOBILES = Array.from({ length: 30 }, (_, i) => `9000000${String(i + 1).padStart(3, "0")}`);
const DAY = 86400000;

const makeRng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const members = await Member.find({ mobile: { $in: MOBILES } });
  if (!members.length) throw new Error("No sample members found. Run `npm run seed:sample` first.");
  await DietPlan.deleteMany({ member: { $in: members.map((m) => m._id) } });

  const rng = makeRng(31);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  let approved = 0;
  let pending = 0;
  for (const [i, m] of members.entries()) {
    const female = m.gender === "Female";
    const profile = {
      height: Math.round((female ? 150 : 164) + rng() * (female ? 18 : 20)),
      weight: Math.round((female ? 48 : 60) + rng() * (female ? 24 : 30)),
      goal: pick(["Lose fat", "Build muscle", "Build muscle", "Maintain"]),
      foodType: rng() < 0.55 ? "Vegetarian" : rng() < 0.45 ? "Eggetarian" : "Non-vegetarian",
      avoid: "",
      updatedAt: new Date(),
    };
    await Member.updateOne({ _id: m._id }, { dietProfile: profile });
    if (!m.trainer) continue;

    const visits = (await Attendance.countDocuments({ member: m._id, status: "Present", date: { $gte: new Date(Date.now() - 28 * DAY) } })) / 4;
    const out = buildMealPlan({ profile, gender: m.gender, dob: m.dob, visitsPerWeek: visits });
    if (out.error) continue;
    const ok = i % 5 < 3;
    await DietPlan.create({
      member: m._id, trainer: m.trainer, meals: out.meals, targets: out.targets, basis: out.basis,
      status: ok ? "Approved" : "Pending", decidedAt: ok ? new Date() : undefined, startDate: ok ? new Date() : undefined,
    });
    ok ? approved++ : pending++;
  }
  console.log(`Meal plans created: ${approved} approved, ${pending} waiting for the trainer.`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Diet seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}