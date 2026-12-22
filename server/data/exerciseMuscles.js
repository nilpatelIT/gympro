// Which muscle groups each exercise trains: 1 = main muscle, 0.5 = helping muscle.
// Groups: chest, shoulders, biceps, triceps, back, abs, glutes, quads, hamstrings, calves.
const MAP = {
  "barbell row": { back: 1, biceps: 0.5 },
  "barbell squat": { quads: 1, glutes: 0.5, hamstrings: 0.5 },
  "bench press": { chest: 1, triceps: 0.5, shoulders: 0.5 },
  "bicep curl": { biceps: 1 },
  "bodyweight squat": { quads: 1, glutes: 0.5 },
  burpees: { quads: 0.5, chest: 0.5, abs: 0.5, shoulders: 0.5 },
  "calf raise": { calves: 1 },
  "chest fly": { chest: 1, shoulders: 0.5 },
  crunches: { abs: 1 },
  cycling: { quads: 0.5, hamstrings: 0.5, calves: 0.5 },
  deadlift: { hamstrings: 1, glutes: 1, back: 1, quads: 0.5 },
  dips: { triceps: 1, chest: 0.5, shoulders: 0.5 },
  "dumbbell shoulder press": { shoulders: 1, triceps: 0.5 },
  "face pull": { shoulders: 1, back: 0.5 },
  "glute bridge": { glutes: 1, hamstrings: 0.5 },
  "goblet squat": { quads: 1, glutes: 0.5 },
  "hammer curl": { biceps: 1 },
  "hanging leg raise": { abs: 1 },
  "incline dumbbell press": { chest: 1, shoulders: 0.5, triceps: 0.5 },
  "jumping jacks": { shoulders: 0.5, calves: 0.5 },
  "lat pulldown": { back: 1, biceps: 0.5 },
  "lateral raise": { shoulders: 1 },
  "leg curl": { hamstrings: 1 },
  "leg extension": { quads: 1 },
  "leg press": { quads: 1, glutes: 0.5, hamstrings: 0.5 },
  lunges: { quads: 1, glutes: 1, hamstrings: 0.5 },
  "mountain climbers": { abs: 1, shoulders: 0.5, quads: 0.5 },
  "overhead press": { shoulders: 1, triceps: 0.5 },
  plank: { abs: 1, shoulders: 0.5 },
  "pull-ups": { back: 1, biceps: 0.5 },
  "push-ups": { chest: 1, triceps: 0.5, shoulders: 0.5 },
  "romanian deadlift": { hamstrings: 1, glutes: 1, back: 0.5 },
  "seated cable row": { back: 1, biceps: 0.5 },
  "skull crusher": { triceps: 1 },
  treadmill: { quads: 0.5, calves: 0.5, hamstrings: 0.5 },
  "tricep pushdown": { triceps: 1 },
};

const norm = (n) => String(n).toLowerCase().replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();

// Weighted sets per muscle group for logs on or after `since`.
function muscleLoad(logs, since) {
  const load = {};
  for (const l of logs) {
    if (new Date(l.date) < since) continue;
    const w = MAP[norm(l.exercise)];
    if (!w) continue;
    const sets = l.sets || 1;
    for (const [m, f] of Object.entries(w)) load[m] = (load[m] || 0) + sets * f;
  }
  for (const m of Object.keys(load)) load[m] = Math.round(load[m] * 10) / 10;
  return load;
}

module.exports = { muscleLoad };