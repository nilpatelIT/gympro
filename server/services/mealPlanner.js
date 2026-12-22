// AI meal planner: works out a member's daily calorie and macro targets, then SEARCHES a food database
// for the combination of Indian foods that best matches the targets for each meal.
//   1. Mifflin-St Jeor equation gives the resting calories (BMR).
//   2. The activity level comes from how often the member really visits the gym (attendance), not from a form.
//   3. Goal (lose fat / maintain / build muscle) adjusts calories and sets the protein target per kg of body weight.
//   4. For each meal, every combination of foods and portion sizes is scored against that meal's share of the
//      targets, and the lowest-cost one wins. The member's food preference and "avoid" list filter the foods first.
// It is a draft: a trainer must approve it before the member sees it.
const FOODS = require("../data/foods");

const GOALS = {
  "Lose fat": { adjust: 0.85, gPerKg: 2.0 },
  Maintain: { adjust: 1, gPerKg: 1.6 },
  "Build muscle": { adjust: 1.1, gPerKg: 1.8 },
};
const ONCE_A_DAY = new Set(["Whey protein shake"]); // supplements: at most one a day
const FOOD_TYPES = { Vegetarian: ["v"], Eggetarian: ["v", "e"], "Non-vegetarian": ["v", "e", "n"] };
const SLOTS = [
  { type: "Breakfast", share: 0.25, parts: [{ role: "bmain" }, { role: "extra", optional: true }] },
  { type: "Lunch", share: 0.35, parts: [{ role: "curry" }, { role: "carb" }, { role: "side", optional: true }] },
  { type: "Snack", share: 0.12, parts: [{ role: "snack" }, { role: "snack", optional: true }] },
  { type: "Dinner", share: 0.28, parts: [{ role: "curry" }, { role: "carb" }, { role: "side", optional: true }] },
];

const round = (n) => Math.round(n);
const round1 = (n) => Math.round(n * 10) / 10;
const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
const makeRng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const ageOf = (dob, now) => {
  if (!dob) return null;
  const d = new Date(dob);
  let a = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) a--;
  return a;
};

// activity level from real gym visits per week
function activityOf(v) {
  if (v < 1) return { factor: 1.2, label: "Little exercise" };
  if (v < 3) return { factor: 1.375, label: "Light (1 to 3 visits a week)" };
  if (v < 5) return { factor: 1.55, label: "Moderate (3 to 5 visits a week)" };
  return { factor: 1.725, label: "Very active (5+ visits a week)" };
}

function* combos(lists, i = 0, acc = []) {
  if (i === lists.length) {
    yield acc;
    return;
  }
  for (const o of lists[i]) yield* combos(lists, i + 1, o ? [...acc, o] : acc);
}

const fmtMult = (m) => (m === 0.5 ? "½" : m === 1.5 ? "1½" : String(m));
const itemText = ({ f, m }) => (m === 1 ? `${f.name} (${f.unit})` : `${fmtMult(m)} × ${f.name} (${f.unit})`);

// Picks the food combination for one meal with the lowest cost against that meal's targets.
function planSlot(slot, foods, target, rng, usedMains) {
  const lists = slot.parts.map((part) => {
    const opts = [];
    for (const f of foods) {
      if (!f.roles.includes(part.role)) continue;
      if ((part.role === "curry" || part.role === "carb" || ONCE_A_DAY.has(f.name)) && usedMains.has(f.name)) continue; // no repeated dish, carb or second shake in a day
      for (const m of f.mults) opts.push({ f, m });
    }
    if (part.optional) opts.push(null);
    return opts;
  });

  let best = null;
  for (const combo of combos(lists)) {
    if (new Set(combo.map((o) => o.f.name)).size !== combo.length) continue;
    const t = { kcal: 0, protein: 0, carbs: 0, fats: 0 };
    for (const { f, m } of combo) {
      t.kcal += f.kcal * m;
      t.protein += f.protein * m;
      t.carbs += f.carbs * m;
      t.fats += f.fats * m;
    }
    const cost =
      Math.abs(t.kcal - target.kcal) / target.kcal +
      1.6 * Math.max(0, target.protein - t.protein) / target.protein +
      0.25 * Math.max(0, t.protein - 1.4 * target.protein) / target.protein +
      0.6 * Math.max(0, t.fats - 1.35 * target.fats) / target.fats +
      rng() * 0.04; // small random tie-break so "Regenerate" gives a different but equally good plan
    if (!best || cost < best.cost) best = { cost, combo, t };
  }
  return best;
}

// profile: { height (cm), weight (kg), goal, foodType, avoid }   gender: "Male" | "Female" | "Other"
function buildMealPlan({ profile, gender, dob, visitsPerWeek = 0, variant = 0, now = new Date() }) {
  const notes = [];
  const age = ageOf(dob, now);
  if (age !== null && age < 18) return { error: "Meal plans are for members aged 18 and over. Please speak to your trainer." };
  const ageUsed = age ?? 25;
  if (age === null) notes.push("Date of birth is not set, so age 25 was assumed. Add it in My profile for a better estimate.");

  const { height, weight } = profile;
  let goal = GOALS[profile.goal] ? profile.goal : "Maintain";
  const bmi = weight / (height / 100) ** 2;
  if (bmi < 18.5 && goal === "Lose fat") {
    goal = "Maintain";
    notes.push("Your body weight is already low for your height, so the plan keeps your weight steady instead of cutting calories.");
  }

  const bmr = 10 * weight + 6.25 * height - 5 * ageUsed + (gender === "Male" ? 5 : gender === "Female" ? -161 : -78);
  const activity = activityOf(visitsPerWeek);
  const tdee = bmr * activity.factor;
  const floor = gender === "Male" ? 1500 : 1200;
  const calories = Math.max(floor, round((tdee * GOALS[goal].adjust) / 10) * 10);
  if (calories === floor) notes.push(`Calories were kept at a safe minimum of ${floor}.`);
  const protein = round(Math.min(weight * GOALS[goal].gPerKg, (0.35 * calories) / 4));
  const fats = round((0.25 * calories) / 9);
  const carbs = Math.max(0, round((calories - protein * 4 - fats * 9) / 4));
  const targets = { calories, protein, carbs, fats };

  // food pool: diet type first, then the member's "avoid" words
  const allowed = FOOD_TYPES[profile.foodType] || FOOD_TYPES.Vegetarian;
  const avoid = String(profile.avoid || "").toLowerCase().split(/[,;\n]+/).map((s) => s.trim()).filter((s) => s.length >= 3);
  const foods = FOODS.filter((f) => allowed.includes(f.diet) && !avoid.some((w) => f.name.toLowerCase().includes(w)));

  // Plan the day, then check the total against the target and re-plan with corrected meal targets (up to 3 passes).
  const rng = makeRng(variant * 7919 + 13);
  let best = null;
  let scale = 1;
  for (let pass = 0; pass < 3; pass++) {
    const used = new Set();
    const meals = [];
    for (const slot of SLOTS) {
      const target = { kcal: calories * slot.share * scale, protein: protein * slot.share * scale, fats: fats * slot.share * scale };
      const pick = planSlot(slot, foods, target, rng, used);
      if (!pick) return { error: "Not enough foods are left after your food preference and avoid list. Remove some items from your avoid list." };
      pick.combo.forEach(({ f }) => (f.roles.includes("curry") || f.roles.includes("carb") || ONCE_A_DAY.has(f.name)) && used.add(f.name));
      meals.push({
        type: slot.type,
        items: pick.combo.map(itemText).join(" + "),
        calories: round(pick.t.kcal),
        protein: round(pick.t.protein),
        carbs: round(pick.t.carbs),
        fats: round(pick.t.fats),
      });
    }
    const total = sum(meals, "calories");
    const gap = Math.abs(total - calories) / calories;
    if (!best || gap < best.gap) best = { meals, gap };
    if (gap <= 0.04) break;
    scale = Math.min(1.25, Math.max(0.8, scale * (calories / total)));
  }
  const meals = best.meals;

  return {
    targets,
    meals,
    basis: {
      age: ageUsed,
      height,
      weight,
      bmi: round1(bmi),
      goal,
      foodType: profile.foodType,
      bmr: round(bmr),
      activity: activity.label,
      activityFactor: activity.factor,
      visitsPerWeek: round1(visitsPerWeek),
      tdee: round(tdee),
      adjustPct: round((GOALS[goal].adjust - 1) * 100),
      proteinPerKg: round1(protein / weight),
      totals: { calories: sum(meals, "calories"), protein: sum(meals, "protein"), carbs: sum(meals, "carbs"), fats: sum(meals, "fats") },
      notes,
    },
  };
}

module.exports = { buildMealPlan, GOALS, FOOD_TYPES };