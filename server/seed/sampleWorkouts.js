// Usage: npm run seed:workouts   (run AFTER npm run seed:sample)
// Gives the 30 sample members ~10 weeks of workout logs that line up with their attendance days:
// lifts that keep improving, lifts that stalled, and a few uneven ones, so the AI suggestions and
// plateau alerts have something real to work on. Also assigns a trainer to sample members who have none
// and creates an active Push/Pull/Legs plan for each. Safe to re-run: it replaces the previous sample logs.
require("dotenv").config();
const mongoose = require("mongoose");
const Member = require("../models/Member");
const Trainer = require("../models/Trainer");
const Attendance = require("../models/Attendance");
const WorkoutLog = require("../models/WorkoutLog");
const WorkoutPlan = require("../models/WorkoutPlan");
const WorkoutSuggestion = require("../models/WorkoutSuggestion");

const MOBILES = Array.from({ length: 30 }, (_, i) => `9000000${String(i + 1).padStart(3, "0")}`);
const DAYS_BACK = 75;
const DAY = 86400000;

// [exercise, starting kg for an average man, sets, reps]
const SPLIT = {
  Push: [["Bench Press", 50, 3, 8], ["Overhead Press", 30, 3, 10], ["Incline Dumbbell Press", 20, 3, 10], ["Tricep Pushdown", 25, 3, 12]],
  Pull: [["Lat Pulldown", 45, 3, 10], ["Barbell Row", 40, 3, 8], ["Seated Cable Row", 40, 3, 10], ["Bicep Curl", 12.5, 3, 12]],
  Legs: [["Barbell Squat", 60, 3, 8], ["Leg Press", 120, 3, 10], ["Romanian Deadlift", 50, 3, 10], ["Leg Curl", 30, 3, 12]],
};
const TYPES = Object.keys(SPLIT);
const PLAN_DAYS = [["Monday", "Push"], ["Wednesday", "Pull"], ["Friday", "Legs"]];
const round25 = (n) => Math.max(2.5, Math.round(n / 2.5) * 2.5);

const makeRng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Pure function (no DB). members: [{ _id, gender, trainer }]   attendance: [{ member, date, checkIn }]
function build({ members, attendance, now = new Date() }) {
  const rng = makeRng(77);
  const since = new Date(now.getTime() - DAYS_BACK * DAY);
  const logs = [];
  const plans = [];

  for (const m of members) {
    const visits = attendance
      .filter((a) => String(a.member) === String(m._id) && a.date >= since)
      .sort((a, b) => a.date - b.date);
    if (visits.length < 6) continue;

    const level = (m.gender === "Female" ? 0.6 : 1) * (0.75 + rng() * 0.5);
    const style = {}; // how each lift behaves for this member
    const seen = {};
    for (const type of TYPES) {
      for (const [name] of SPLIT[type]) {
        const r = rng();
        style[name] = r < 0.7 ? "progress" : r < 0.85 ? "plateau" : "noisy";
        seen[name] = 0;
      }
    }

    visits.forEach((v, k) => {
      const type = TYPES[k % TYPES.length];
      const when = new Date(v.checkIn.getTime() + 30 * 60000);
      for (const [name, start, sets, reps] of SPLIT[type]) {
        const j = seen[name]++;
        const base = round25(start * level);
        const rate = Math.min(0.8, Math.max(0.3, (0.03 * base) / 2.5)); // plate steps gained per session
        let w;
        let r = reps;
        if (style[name] === "progress") {
          w = base + 2.5 * Math.floor(j * rate);
          if (rng() < 0.1) r = reps - 1 - Math.floor(rng() * 2);
        } else if (style[name] === "plateau") {
          w = base + 2.5 * Math.floor(Math.min(j, 4) * rate);
          if (j > 4 && rng() < 0.4) r = reps - 1;
        } else {
          w = base + 2.5 * Math.floor(j * rate * 0.5) + (rng() < 0.5 ? 0 : 2.5) * (rng() < 0.5 ? -1 : 1);
        }
        logs.push({ member: m._id, date: when, exercise: name, sets, reps: r, weight: round25(w), createdAt: when, updatedAt: when });
      }
    });

    if (m.trainer) {
      plans.push({
        member: m._id,
        trainer: m.trainer,
        title: "Push Pull Legs",
        startDate: since,
        status: "Active",
        days: PLAN_DAYS.map(([day, type]) => ({
          day,
          focus: type,
          exercises: SPLIT[type].map(([name, , sets, reps]) => ({ name, sets, reps })),
        })),
      });
    }
  }
  return { logs, plans };
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const members = await Member.find({ mobile: { $in: MOBILES } }).select("_id name gender trainer");
  if (!members.length) throw new Error("No sample members found. Run `npm run seed:sample` first.");

  // sample members without a trainer get one, so suggestions have someone to approve them
  const trainers = await Trainer.find({ status: "Active" }).select("_id");
  if (!trainers.length) console.log("No trainers found: create a trainer first, otherwise nobody can approve suggestions.");
  else {
    let i = 0;
    for (const m of members) {
      if (!m.trainer) {
        m.trainer = trainers[i++ % trainers.length]._id;
        await Member.updateOne({ _id: m._id }, { trainer: m.trainer });
      }
    }
  }

  const ids = members.map((m) => m._id);
  await Promise.all([
    WorkoutLog.deleteMany({ member: { $in: ids } }),
    WorkoutPlan.deleteMany({ member: { $in: ids } }),
    WorkoutSuggestion.deleteMany({ member: { $in: ids } }),
  ]);

  const attendance = await Attendance.find({ member: { $in: ids }, status: "Present" }).select("member date checkIn").lean();
  const data = build({ members: members.map((m) => m.toObject()), attendance });
  await WorkoutLog.insertMany(data.logs);
  if (data.plans.length) await WorkoutPlan.insertMany(data.plans);
  console.log(`Inserted ${data.logs.length} workout logs and ${data.plans.length} workout plans for the sample members.`);
  console.log("Next: log in as a trainer and open AI suggestions.");
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Workout seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { build };