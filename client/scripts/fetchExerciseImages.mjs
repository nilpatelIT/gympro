// Run once from the client folder:  node scripts/fetchExerciseImages.mjs   (needs internet and Node 18+)
// Downloads two photos (start and end position) per exercise into client/public/exercises/
// Source: github.com/yuhonas/free-exercise-db (public domain). Files are saved as <slug>-0.jpg and <slug>-1.jpg.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const RAW = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises";
const OUT = path.join(process.cwd(), "public", "exercises");

// same rule as exerciseSlug() in the React component
const slug = (name) =>
  name.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// your exercise name -> dataset folder
const MAP = {
  "Barbell Row": "Bent_Over_Barbell_Row",
  "Barbell Squat": "Barbell_Squat",
  "Bench Press": "Barbell_Bench_Press_-_Medium_Grip",
  "Bicep Curl": "Dumbbell_Bicep_Curl",
  "Bodyweight Squat": "Bodyweight_Squat",
  "Calf Raise": "Standing_Calf_Raises",
  "Chest Fly": "Dumbbell_Flyes",
  Crunches: "Crunches",
  "Cycling (minutes)": "Bicycling",
  Deadlift: "Barbell_Deadlift",
  Dips: "Dips_-_Chest_Version",
  "Dumbbell Shoulder Press": "Dumbbell_Shoulder_Press",
  "Face Pull": "Face_Pull",
  "Glute Bridge": "Butt_Lift_Bridge",
  "Goblet Squat": "Goblet_Squat",
  "Hammer Curl": "Hammer_Curls",
  "Hanging Leg Raise": "Hanging_Leg_Raise",
  "Incline Dumbbell Press": "Incline_Dumbbell_Press",
  "Lat Pulldown": "Wide-Grip_Lat_Pulldown",
  "Lateral Raise": "Side_Lateral_Raise",
  "Leg Curl": "Lying_Leg_Curls",
  "Leg Extension": "Leg_Extensions",
  "Leg Press": "Leg_Press",
  Lunges: "Dumbbell_Lunges",
  "Mountain Climbers": "Mountain_Climbers",
  "Overhead Press": "Standing_Military_Press",
  "Plank (seconds)": "Plank",
  "Pull-ups": "Pullups",
  "Push-ups": "Pushups",
  "Romanian Deadlift": "Romanian_Deadlift",
  "Seated Cable Row": "Seated_Cable_Rows",
  "Skull Crusher": "EZ-Bar_Skullcrusher",
  "Treadmill (minutes)": "Jogging_Treadmill",
  "Tricep Pushdown": "Triceps_Pushdown",
};
// Burpees and Jumping Jacks are not in the dataset: add burpees-0.jpg / jumping-jacks-0.jpg yourself (optional).

await mkdir(OUT, { recursive: true });
let saved = 0;
const failed = [];
for (const [name, id] of Object.entries(MAP)) {
  for (const i of [0, 1]) {
    try {
      const res = await fetch(`${RAW}/${id}/${i}.jpg`);
      if (!res.ok) throw new Error(String(res.status));
      await writeFile(path.join(OUT, `${slug(name)}-${i}.jpg`), Buffer.from(await res.arrayBuffer()));
      saved++;
    } catch {
      failed.push(`${name} (${i})`);
    }
  }
}
console.log(`Saved ${saved} images to ${OUT}`);
if (failed.length) console.log("Failed:", failed.join(", "));