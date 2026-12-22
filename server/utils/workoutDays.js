// Shared by workout plans and workout templates.
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const GOALS = ["Fat loss", "Muscle gain", "Strength", "General fitness"];
const LEVELS = ["Beginner", "Intermediate", "Advanced"];
const EQUIPMENT = ["Gym", "Home"];

// Validates the days/exercises sent by a form and returns a clean copy, in week order.
// Each day may have an optional short "focus" label (e.g. "Push").
function cleanDays(input) {
  if (!Array.isArray(input) || input.length === 0) return { error: "Add at least one workout day" };
  const seen = new Set();
  const days = [];
  for (const d of input) {
    if (!DAY_NAMES.includes(d?.day)) return { error: "Choose a valid day of the week" };
    if (seen.has(d.day)) return { error: `${d.day} is added twice` };
    seen.add(d.day);

    if (!Array.isArray(d.exercises) || d.exercises.length === 0) return { error: `Add at least one exercise on ${d.day}` };
    const exercises = [];
    for (const e of d.exercises) {
      const name = String(e?.name || "").trim();
      const sets = Number(e?.sets);
      const reps = Number(e?.reps);
      if (!name) return { error: `Every exercise on ${d.day} needs a name` };
      if (!Number.isInteger(sets) || sets < 1 || !Number.isInteger(reps) || reps < 1) {
        return { error: `Sets and reps for "${name}" must be whole numbers, 1 or more` };
      }
      exercises.push({ name, sets, reps });
    }
    const focus = String(d.focus || "").trim().slice(0, 40);
    days.push(focus ? { day: d.day, focus, exercises } : { day: d.day, exercises });
  }
  days.sort((a, b) => DAY_NAMES.indexOf(a.day) - DAY_NAMES.indexOf(b.day));
  return { days };
}

module.exports = { DAY_NAMES, GOALS, LEVELS, EQUIPMENT, cleanDays };