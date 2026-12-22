import { useEffect, useState } from "react";

// 36 hand-written exercises (local photos, steps and common mistakes) + 800+ more from the free public-domain
// Free Exercise DB (github.com/yuhonas/free-exercise-db, Unlicense), loaded from /exercises-db.json.
// name | category | main muscles | helping muscles | equipment | level | steps (;) | common mistakes (;)
// Names match the photos in /public/exercises (see ExerciseThumb). Muscle keys match components/MuscleMap.
const ROWS = `
Barbell Row|Strength|back|biceps|Barbell|Intermediate|Stand with feet hip width, hinge forward until your torso is almost parallel to the floor;Grip the bar just outside your knees and keep your back flat;Pull the bar to your lower ribs, squeezing your shoulder blades together;Lower the bar slowly until your arms are straight|Rounding the lower back;Using momentum to swing the bar up
Barbell Squat|Strength|quads|glutes,hamstrings|Barbell|Intermediate|Rest the bar on your upper back, feet shoulder width apart;Brace your core and lift your chest;Sit down and back until your thighs are parallel to the floor;Push through your heels to stand up|Knees caving inward;Heels lifting off the floor
Bench Press|Strength|chest|triceps,shoulders|Barbell|Intermediate|Lie on the bench with feet flat and shoulder blades pinched together;Grip the bar slightly wider than your shoulders and unrack it;Lower the bar to your mid chest under control;Press it back up until your arms are straight|Bouncing the bar off your chest;Lifting your hips off the bench
Bicep Curl|Strength|biceps||Dumbbell|Beginner|Stand tall holding dumbbells with palms facing forward;Keep your elbows tight against your sides;Curl the weights up and squeeze at the top;Lower for 2 to 3 seconds until your arms are straight|Swinging your body to lift the weight;Letting elbows drift forward
Bodyweight Squat|Strength|quads|glutes|Bodyweight|Beginner|Stand with feet shoulder width apart, toes slightly out;Reach your arms forward for balance;Sit back and down, keeping your chest up;Push through your heels to stand|Knees collapsing inward;Leaning too far forward
Burpees|Cardio||quads,chest,abs,shoulders|Bodyweight|Intermediate|From standing, squat and place your hands on the floor;Jump or step your feet back into a plank;Lower your chest to the floor, then push up;Jump your feet in and finish with a small jump|Sagging hips in the plank;Rushing with poor form when tired
Calf Raise|Strength|calves||Bodyweight|Beginner|Stand on the edge of a step with your heels hanging off;Rise as high as you can onto your toes;Pause for one second at the top;Lower your heels below the step slowly|Bouncing instead of controlling the movement;Short range of motion
Chest Fly|Strength|chest|shoulders|Machine|Beginner|Sit with your back flat against the pad, handles at chest height;Keep a slight bend in your elbows;Bring the handles together in front of your chest and squeeze;Open slowly until you feel a stretch|Going too heavy and using your shoulders;Opening the arms too far back
Crunches|Core|abs||Bodyweight|Beginner|Lie on your back with knees bent and feet flat;Place your hands lightly behind your head;Lift your shoulders off the floor by squeezing your abs;Lower back down slowly|Pulling on your neck;Using momentum instead of your abs
Cycling|Cardio|quads,hamstrings,calves||Cardio|Beginner|Set the seat so your knee is slightly bent at the bottom;Sit tall with a relaxed grip on the handles;Start at an easy pace for 3 to 5 minutes;Increase resistance or speed and keep a steady rhythm|Seat set too low;Hunching over the handlebars
Deadlift|Strength|hamstrings,glutes,back|quads|Barbell|Advanced|Stand with the bar over your mid foot, feet hip width apart;Hinge down and grip the bar, back flat, chest up;Push the floor away and keep the bar close to your legs;Stand tall at the top, then lower with control|Rounding your back;Pulling with arms instead of driving with legs
Dips|Strength|triceps|chest,shoulders|Bodyweight|Intermediate|Grip parallel bars and lift yourself with arms straight;Lean slightly forward and keep elbows pointing back;Lower until your upper arms are parallel to the floor;Press up until your arms are straight|Going too deep and straining the shoulders;Flaring the elbows out
Dumbbell Shoulder Press|Strength|shoulders|triceps|Dumbbell|Beginner|Sit or stand with dumbbells at ear height, palms forward;Brace your core and keep your ribs down;Press the weights straight up until your arms are straight;Lower back to ear height slowly|Arching your lower back;Pressing the weights forward instead of up
Face Pull|Strength|shoulders|back|Cable|Beginner|Set a rope at face height and step back with arms extended;Pull the rope towards your face, elbows high;Pull the ends apart and squeeze your rear shoulders;Return slowly with control|Pulling too low;Leaning back to use momentum
Glute Bridge|Strength|glutes|hamstrings|Bodyweight|Beginner|Lie on your back with knees bent and feet flat;Press through your heels to lift your hips;Squeeze your glutes at the top so your body forms a straight line;Lower your hips slowly|Over-arching the lower back;Pushing through your toes
Goblet Squat|Strength|quads|glutes|Dumbbell|Beginner|Hold one dumbbell upright against your chest;Stand with feet slightly wider than your shoulders;Squat down between your knees, keeping your chest up;Drive through your heels to stand|Letting the weight pull you forward;Knees caving in
Hammer Curl|Strength|biceps||Dumbbell|Beginner|Stand tall with dumbbells at your sides, palms facing each other;Keep your elbows fixed to your sides;Curl the weights up without turning your wrists;Lower slowly to full extension|Swinging the torso;Rushing the lowering phase
Hanging Leg Raise|Core|abs||Bodyweight|Advanced|Hang from a bar with your shoulders engaged;Keep your legs together and slightly bend your knees;Raise your legs until your hips curl up;Lower slowly without swinging|Swinging with momentum;Dropping the legs fast
Incline Dumbbell Press|Strength|chest|shoulders,triceps|Dumbbell|Intermediate|Set the bench to a low incline and sit back with dumbbells at chest level;Press the weights up and slightly together;Pause at the top with arms straight;Lower to your upper chest with control|Bench set too steep, which shifts work to shoulders;Letting the dumbbells drift apart
Jumping Jacks|Cardio||shoulders,calves,quads|Bodyweight|Beginner|Stand with feet together and arms at your sides;Jump your feet out while raising your arms overhead;Jump back to the start;Repeat at a steady rhythm|Landing hard on your heels;Not raising your arms fully
Lat Pulldown|Strength|back|biceps|Cable|Beginner|Sit with your thighs secured and grip the bar slightly wider than your shoulders;Lean back slightly and lift your chest;Pull the bar to your upper chest, elbows down and back;Return slowly until your arms are straight|Pulling the bar behind your neck;Leaning back too far
Lateral Raise|Strength|shoulders||Dumbbell|Beginner|Stand with light dumbbells at your sides;Keep a slight bend in your elbows;Raise your arms out to shoulder height;Lower slowly without dropping|Using weights that are too heavy;Shrugging your shoulders up
Leg Curl|Strength|hamstrings||Machine|Beginner|Adjust the pad so it sits just above your heels;Keep your hips pressed down on the seat or bench;Curl your heels towards your glutes and squeeze;Return slowly to the start|Lifting your hips;Using momentum
Leg Extension|Strength|quads||Machine|Beginner|Adjust the seat so your knees line up with the machine pivot;Place your ankles under the pad;Extend your legs until they are straight and squeeze;Lower slowly without letting the stack drop|Locking the knees hard;Swinging with momentum
Leg Press|Strength|quads|glutes,hamstrings|Machine|Beginner|Sit with your back flat and feet shoulder width on the plate;Release the safety handles;Lower the plate until your knees are about 90 degrees;Press back up without locking your knees|Letting your lower back lift off the seat;Locking out the knees
Lunges|Strength|quads,glutes|hamstrings|Bodyweight|Beginner|Stand tall with feet hip width apart;Step forward into a long stride;Lower your back knee towards the floor;Push through your front heel to return|Front knee going far past your toes;Short steps that strain the knee
Mountain Climbers|Core|abs|shoulders,quads|Bodyweight|Beginner|Start in a high plank with hands under your shoulders;Keep your body in a straight line;Drive one knee to your chest, then switch quickly;Keep your hips low and breathe steadily|Hips piking up;Bouncing without control
Overhead Press|Strength|shoulders|triceps|Barbell|Intermediate|Hold the bar at shoulder height, grip just outside your shoulders;Squeeze your glutes and brace your abs;Press the bar straight up, moving your head through at the top;Lower the bar to your shoulders slowly|Leaning back and arching;Pressing the bar out in front
Plank|Core|abs|shoulders|Bodyweight|Beginner|Place your elbows under your shoulders, forearms on the floor;Step your feet back so your body forms a straight line;Squeeze your glutes and abs;Hold while breathing steadily|Sagging hips;Lifting hips too high
Pull-ups|Strength|back|biceps|Bodyweight|Advanced|Grip the bar slightly wider than your shoulders, palms facing away;Start from a full hang with shoulders engaged;Pull your chest towards the bar;Lower slowly until your arms are straight|Kipping or swinging;Half repetitions
Push-ups|Strength|chest|triceps,shoulders|Bodyweight|Beginner|Place hands slightly wider than your shoulders, body in a straight line;Brace your abs and glutes;Lower your chest to the floor, elbows at about 45 degrees;Push back up until your arms are straight|Sagging hips;Flaring the elbows wide
Romanian Deadlift|Strength|hamstrings,glutes|back|Barbell|Intermediate|Stand holding the bar at hip height, knees slightly bent;Push your hips back and slide the bar down your thighs;Lower until you feel a stretch in your hamstrings;Drive your hips forward to stand tall|Rounding your back;Bending the knees too much
Seated Cable Row|Strength|back|biceps|Cable|Beginner|Sit tall with feet on the platform and knees slightly bent;Grip the handle with arms extended;Pull the handle to your belly and squeeze your shoulder blades;Return slowly without leaning forward|Rocking back and forth;Shrugging your shoulders
Skull Crusher|Strength|triceps||Barbell|Intermediate|Lie on a bench holding the bar above your chest with arms straight;Keep your upper arms still;Bend your elbows to lower the bar towards your forehead;Extend your arms to return|Elbows flaring out;Lowering too fast
Treadmill|Cardio|quads,hamstrings,calves||Cardio|Beginner|Start with a 5 minute walking warm-up;Stand tall and look ahead, arms swinging naturally;Increase the speed gradually to your target pace;Slow down for a 3 to 5 minute cool-down|Holding on to the rails;Overstriding
Tricep Pushdown|Strength|triceps||Cable|Beginner|Stand facing the cable with a rope or bar at chest height;Pin your elbows to your sides;Push down until your arms are straight and squeeze;Let the handle rise slowly|Elbows moving forward;Leaning over the weight
`;

export const MUSCLE_LABEL = {
  chest: "Chest", back: "Back", shoulders: "Shoulders", biceps: "Biceps", triceps: "Triceps", forearms: "Forearms", abs: "Abs",
  glutes: "Glutes", quads: "Quads", hamstrings: "Hamstrings", calves: "Calves", hips: "Hips", neck: "Neck",
};
export const MUSCLES = Object.keys(MUSCLE_LABEL);
export const LEVEL_ORDER = { Beginner: 1, Intermediate: 2, Advanced: 3 };
export const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export const mainLabel = (e) => (e.main.length ? e.main.map((m) => MUSCLE_LABEL[m]).join(" + ") : "Full body");

const CDN = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises";
const list = (s) => (s ? s.split(",") : []);
const CURATED = ROWS.trim().split("\n").map((line) => {
  const [name, category, main, helping, equipment, level, steps, mistakes] = line.split("|");
  const slug = slugOf(name);
  return { name, slug, category, main: list(main), helping: list(helping), equipment, level, steps: steps.split(";"), mistakes: mistakes.split(";"), imgs: [`/exercises/${slug}-0.jpg`, `/exercises/${slug}-1.jpg`] };
});

// Curated ones win when a name exists in both. Compact keys in the json: n name, c category, m main, h helping, e equipment, l level, s steps, i image folder, p photo count.
const norm = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, "");
function merge(db) {
  const have = new Set(CURATED.map((e) => norm(e.name)));
  const slugs = new Set(CURATED.map((e) => e.slug));
  const extra = [];
  for (const x of db) {
    if (have.has(norm(x.n))) continue;
    let slug = slugOf(x.n);
    for (let k = 2; slugs.has(slug); k++) slug = `${slugOf(x.n)}-${k}`;
    slugs.add(slug);
    extra.push({ name: x.n, slug, category: x.c, main: x.m, helping: x.h, equipment: x.e, level: x.l, steps: x.s.map((t) => String(t).replace(/<[^>]*>/g, "").replace(/\s*li>\s*$/i, "").trim()), mistakes: [], imgs: Array.from({ length: x.p }, (_, i) => `${CDN}/${x.i}/${i}.jpg`) });
  }
  return [...CURATED, ...extra];
}

let cache = CURATED;
let pending = null;
export function loadLibrary() {
  if (!pending) {
    pending = fetch("/exercises-db.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad response"))))
      .then((db) => (cache = merge(db)))
      .catch(() => { pending = null; return cache; }); // offline or missing file: keep the 36 curated ones and retry next time
  }
  return pending;
}

// The curated exercises show instantly; the big list is added as soon as the file arrives.
export function useLibrary() {
  const [items, setItems] = useState(cache);
  const [loading, setLoading] = useState(cache === CURATED);
  useEffect(() => {
    let on = true;
    loadLibrary().then((l) => { if (on) { setItems(l); setLoading(false); } });
    return () => { on = false; };
  }, []);
  return { items, loading };
}