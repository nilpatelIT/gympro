// Usage: npm run seed:templates
// Adds the built-in workout templates trainers can assign in one click.
// Safe to re-run: templates are matched by title and updated, never duplicated.
require("dotenv").config();
const mongoose = require("mongoose");
const WorkoutTemplate = require("../models/WorkoutTemplate");

const ex = (name, sets, reps) => ({ name, sets, reps });
const day = (d, focus, exercises) => ({ day: d, focus, exercises });

// ---- reusable day blocks ----
const PUSH = [ex("Bench Press", 4, 8), ex("Incline Dumbbell Press", 3, 10), ex("Overhead Press", 3, 8), ex("Lateral Raise", 3, 12), ex("Tricep Pushdown", 3, 12)];
const PULL = [ex("Barbell Row", 4, 8), ex("Lat Pulldown", 3, 10), ex("Seated Cable Row", 3, 10), ex("Face Pull", 3, 15), ex("Bicep Curl", 3, 12)];
const LEGS = [ex("Barbell Squat", 4, 8), ex("Romanian Deadlift", 3, 10), ex("Leg Press", 3, 12), ex("Leg Curl", 3, 12), ex("Calf Raise", 4, 15)];

const PUSH_ADV = [ex("Bench Press", 5, 6), ex("Overhead Press", 4, 8), ex("Incline Dumbbell Press", 4, 10), ex("Chest Fly", 3, 12), ex("Lateral Raise", 4, 15), ex("Dips", 3, 10), ex("Tricep Pushdown", 3, 12)];
const PULL_ADV = [ex("Deadlift", 4, 5), ex("Pull-ups", 4, 8), ex("Barbell Row", 4, 8), ex("Seated Cable Row", 3, 12), ex("Face Pull", 4, 15), ex("Bicep Curl", 3, 12), ex("Hammer Curl", 3, 12)];
const LEGS_ADV = [ex("Barbell Squat", 5, 6), ex("Romanian Deadlift", 4, 8), ex("Leg Press", 4, 12), ex("Lunges", 3, 12), ex("Leg Curl", 3, 12), ex("Calf Raise", 5, 15), ex("Hanging Leg Raise", 3, 12)];

const FULL_A = [ex("Leg Press", 3, 12), ex("Bench Press", 3, 10), ex("Lat Pulldown", 3, 12), ex("Overhead Press", 3, 10), ex("Plank (seconds)", 3, 30)];
const FULL_B = [ex("Goblet Squat", 3, 12), ex("Incline Dumbbell Press", 3, 10), ex("Seated Cable Row", 3, 12), ex("Lateral Raise", 3, 12), ex("Crunches", 3, 15)];

const CUT_UPPER = [ex("Bench Press", 3, 12), ex("Lat Pulldown", 3, 12), ex("Overhead Press", 3, 12), ex("Bicep Curl", 3, 12), ex("Tricep Pushdown", 3, 12), ex("Treadmill (minutes)", 1, 15)];
const CUT_LOWER = [ex("Barbell Squat", 3, 12), ex("Romanian Deadlift", 3, 12), ex("Lunges", 3, 12), ex("Calf Raise", 3, 15), ex("Plank (seconds)", 3, 30), ex("Cycling (minutes)", 1, 15)];

const HOME_A = [ex("Push-ups", 3, 10), ex("Bodyweight Squat", 3, 15), ex("Lunges", 3, 10), ex("Glute Bridge", 3, 15), ex("Plank (seconds)", 3, 30)];
const HOME_B = [ex("Push-ups", 3, 12), ex("Bodyweight Squat", 3, 20), ex("Mountain Climbers", 3, 20), ex("Crunches", 3, 15), ex("Jumping Jacks", 3, 30)];
const HOME_CUT_1 = [ex("Burpees", 3, 10), ex("Jumping Jacks", 3, 30), ex("Bodyweight Squat", 3, 20), ex("Push-ups", 3, 12), ex("Plank (seconds)", 3, 30)];
const HOME_CUT_2 = [ex("Mountain Climbers", 3, 20), ex("Lunges", 3, 12), ex("Glute Bridge", 3, 15), ex("Crunches", 3, 20), ex("Jumping Jacks", 3, 30)];

const TEMPLATES = [
  {
    title: "Beginner Full Body (3-Day)", goal: "General fitness", level: "Beginner", equipment: "Gym",
    description: "Simple full-body sessions three times a week. Best first plan for a new member.",
    days: [day("Monday", "Full body A", FULL_A), day("Wednesday", "Full body B", FULL_B), day("Friday", "Full body A", FULL_A)],
  },
  {
    title: "Beginner Muscle Gain (3-Day Push/Pull/Legs)", goal: "Muscle gain", level: "Beginner", equipment: "Gym",
    description: "One push, one pull and one leg day each week with moderate volume.",
    days: [
      day("Monday", "Push", [ex("Bench Press", 3, 10), ex("Incline Dumbbell Press", 3, 10), ex("Overhead Press", 3, 10), ex("Tricep Pushdown", 3, 12)]),
      day("Wednesday", "Pull", [ex("Lat Pulldown", 3, 10), ex("Seated Cable Row", 3, 10), ex("Face Pull", 3, 15), ex("Bicep Curl", 3, 12)]),
      day("Friday", "Legs", [ex("Leg Press", 3, 12), ex("Goblet Squat", 3, 12), ex("Leg Curl", 3, 12), ex("Calf Raise", 3, 15)]),
    ],
  },
  {
    title: "Fat Loss (4-Day Strength + Cardio)", goal: "Fat loss", level: "Beginner", equipment: "Gym",
    description: "Upper/lower weights with a short cardio finisher to keep the calorie burn up.",
    days: [day("Monday", "Upper + cardio", CUT_UPPER), day("Tuesday", "Lower + cardio", CUT_LOWER), day("Thursday", "Upper + cardio", CUT_UPPER), day("Friday", "Lower + cardio", CUT_LOWER)],
  },
  {
    title: "Upper/Lower Split (4-Day)", goal: "Muscle gain", level: "Intermediate", equipment: "Gym",
    description: "Each muscle group trained twice a week. Good balance of volume and recovery.",
    days: [
      day("Monday", "Upper A", [ex("Bench Press", 4, 8), ex("Barbell Row", 4, 8), ex("Overhead Press", 3, 10), ex("Lat Pulldown", 3, 10), ex("Bicep Curl", 3, 12), ex("Tricep Pushdown", 3, 12)]),
      day("Tuesday", "Lower A", [ex("Barbell Squat", 4, 8), ex("Romanian Deadlift", 3, 10), ex("Leg Press", 3, 12), ex("Leg Curl", 3, 12), ex("Calf Raise", 4, 15)]),
      day("Thursday", "Upper B", [ex("Incline Dumbbell Press", 4, 10), ex("Seated Cable Row", 4, 10), ex("Lateral Raise", 3, 15), ex("Pull-ups", 3, 8), ex("Hammer Curl", 3, 12), ex("Skull Crusher", 3, 12)]),
      day("Friday", "Lower B", [ex("Deadlift", 3, 5), ex("Lunges", 3, 12), ex("Leg Extension", 3, 12), ex("Leg Curl", 3, 12), ex("Hanging Leg Raise", 3, 12)]),
    ],
  },
  {
    title: "Push Pull Legs (6-Day)", goal: "Muscle gain", level: "Intermediate", equipment: "Gym",
    description: "Classic PPL run twice a week. For members who can train six days.",
    days: [day("Monday", "Push", PUSH), day("Tuesday", "Pull", PULL), day("Wednesday", "Legs", LEGS), day("Thursday", "Push", PUSH), day("Friday", "Pull", PULL), day("Saturday", "Legs", LEGS)],
  },
  {
    title: "Body-Part Split (5-Day)", goal: "Muscle gain", level: "Intermediate", equipment: "Gym",
    description: "One muscle group per day: chest, back, shoulders, legs, arms.",
    days: [
      day("Monday", "Chest", [ex("Bench Press", 4, 8), ex("Incline Dumbbell Press", 3, 10), ex("Chest Fly", 3, 12), ex("Dips", 3, 10), ex("Push-ups", 2, 15)]),
      day("Tuesday", "Back", [ex("Deadlift", 3, 5), ex("Pull-ups", 3, 8), ex("Barbell Row", 4, 8), ex("Seated Cable Row", 3, 12), ex("Face Pull", 3, 15)]),
      day("Wednesday", "Shoulders", [ex("Overhead Press", 4, 8), ex("Lateral Raise", 4, 15), ex("Dumbbell Shoulder Press", 3, 10), ex("Face Pull", 3, 15)]),
      day("Thursday", "Legs", LEGS),
      day("Friday", "Arms", [ex("Bicep Curl", 4, 10), ex("Hammer Curl", 3, 12), ex("Skull Crusher", 4, 10), ex("Tricep Pushdown", 3, 12), ex("Crunches", 3, 15)]),
    ],
  },
  {
    title: "Strength 5x5 (3-Day)", goal: "Strength", level: "Intermediate", equipment: "Gym",
    description: "Heavy compound lifts, alternating two workouts. Add weight whenever all sets are done.",
    days: [
      day("Monday", "Workout A", [ex("Barbell Squat", 5, 5), ex("Bench Press", 5, 5), ex("Barbell Row", 5, 5)]),
      day("Wednesday", "Workout B", [ex("Barbell Squat", 5, 5), ex("Overhead Press", 5, 5), ex("Deadlift", 1, 5)]),
      day("Friday", "Workout A", [ex("Barbell Squat", 5, 5), ex("Bench Press", 5, 5), ex("Barbell Row", 5, 5)]),
    ],
  },
  {
    title: "Advanced Push Pull Legs (6-Day, High Volume)", goal: "Muscle gain", level: "Advanced", equipment: "Gym",
    description: "Higher volume PPL with heavy compounds and extra accessory work.",
    days: [day("Monday", "Push", PUSH_ADV), day("Tuesday", "Pull", PULL_ADV), day("Wednesday", "Legs", LEGS_ADV), day("Thursday", "Push", PUSH_ADV), day("Friday", "Pull", PULL_ADV), day("Saturday", "Legs", LEGS_ADV)],
  },
  {
    title: "Home Beginner (3-Day, No Equipment)", goal: "General fitness", level: "Beginner", equipment: "Home",
    description: "Bodyweight only. Works for members who train at home.",
    days: [day("Monday", "Full body A", HOME_A), day("Wednesday", "Full body B", HOME_B), day("Friday", "Full body A", HOME_A)],
  },
  {
    title: "Home Fat Loss (4-Day, No Equipment)", goal: "Fat loss", level: "Beginner", equipment: "Home",
    description: "Bodyweight circuits that keep the heart rate up.",
    days: [day("Monday", "Circuit 1", HOME_CUT_1), day("Tuesday", "Circuit 2", HOME_CUT_2), day("Thursday", "Circuit 1", HOME_CUT_1), day("Friday", "Circuit 2", HOME_CUT_2)],
  },
];

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  let created = 0;
  let updated = 0;
  for (const t of TEMPLATES) {
    let doc = await WorkoutTemplate.findOne({ title: t.title, isDefault: true });
    if (doc) {
      doc.set({ ...t, isDefault: true });
      updated++;
    } else {
      doc = new WorkoutTemplate({ ...t, isDefault: true });
      created++;
    }
    await doc.save(); // runs validation and sets daysPerWeek
  }
  console.log(`Workout templates ready: ${created} added, ${updated} updated`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Template seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { TEMPLATES };