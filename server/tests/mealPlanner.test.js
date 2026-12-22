const { buildMealPlan } = require("../services/mealPlanner");
const FOODS = require("../data/foods");

const NOW = new Date(2026, 9, 14);
const base = { gender: "Male", dob: new Date(1999, 0, 1), visitsPerWeek: 4, now: NOW, profile: { height: 175, weight: 75, goal: "Maintain", foodType: "Non-vegetarian", avoid: "" } };
const plan = (over = {}) => buildMealPlan({ ...base, ...over, profile: { ...base.profile, ...(over.profile || {}) } });
const foodNamesIn = (p) => p.meals.map((m) => m.items).join(" + ");

test("members under 18 get no plan", () => {
  expect(plan({ dob: new Date(2010, 0, 1) }).error).toMatch(/18/);
});

test("BMR uses Mifflin-St Jeor and the activity factor comes from real visits per week", () => {
  const p = plan(); // age 27 on 2026-10-14
  expect(p.basis.age).toBe(27);
  const bmr = 10 * 75 + 6.25 * 175 - 5 * 27 + 5; // 1713.75 for a 27-year-old man, 175 cm, 75 kg
  expect(p.basis.bmr).toBe(Math.round(bmr));
  expect(p.basis.activityFactor).toBe(1.55); // 4 visits a week = moderate
  expect(p.basis.tdee).toBe(Math.round(bmr * 1.55)); // multiplied before rounding
});

test.each([
  [0, 1.2],
  [2, 1.375],
  [4, 1.55],
  [6, 1.725],
])("%i visits a week -> activity factor %f", (visits, factor) => {
  expect(plan({ visitsPerWeek: visits }).basis.activityFactor).toBe(factor);
});

test("goal changes calories and protein: lose fat < maintain < build muscle", () => {
  const lose = plan({ profile: { goal: "Lose fat" } }).targets;
  const keep = plan({ profile: { goal: "Maintain" } }).targets;
  const build = plan({ profile: { goal: "Build muscle" } }).targets;
  expect(lose.calories).toBeLessThan(keep.calories);
  expect(keep.calories).toBeLessThan(build.calories);
  expect(lose.protein).toBeGreaterThan(keep.protein); // 2.0 g/kg vs 1.6 g/kg
});

test("calories never drop below a safe floor, and the plan says so", () => {
  const p = plan({ gender: "Female", visitsPerWeek: 0, profile: { height: 150, weight: 45, goal: "Lose fat" } });
  expect(p.targets.calories).toBeGreaterThanOrEqual(1200);
  expect(p.basis.notes.join(" ")).toMatch(/safe minimum|body weight is already low/i);
});

test("an underweight member asking to lose fat is switched to maintain", () => {
  const p = plan({ profile: { height: 180, weight: 52, goal: "Lose fat" } }); // BMI ~16
  expect(p.basis.goal).toBe("Maintain");
  expect(p.basis.notes.join(" ")).toMatch(/low for your height/i);
});

test("a missing date of birth assumes age 25 and tells the member", () => {
  const p = plan({ dob: undefined });
  expect(p.basis.age).toBe(25);
  expect(p.basis.notes.join(" ")).toMatch(/age 25 was assumed/);
});

test("macro targets add up to the calorie target (within rounding)", () => {
  const t = plan().targets;
  expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fats * 9 - t.calories)).toBeLessThan(15);
});

test("the day has 4 meals and lands close to the calorie target", () => {
  const p = plan();
  expect(p.meals.map((m) => m.type)).toEqual(["Breakfast", "Lunch", "Snack", "Dinner"]);
  expect(Math.abs(p.basis.totals.calories - p.targets.calories) / p.targets.calories).toBeLessThan(0.15);
});

test("vegetarians never get egg or non-veg foods", () => {
  const nonVeg = FOODS.filter((f) => f.diet !== "v").map((f) => f.name);
  for (let variant = 0; variant < 6; variant++) {
    const text = foodNamesIn(plan({ variant, profile: { foodType: "Vegetarian" } }));
    nonVeg.forEach((name) => expect(text).not.toContain(name));
  }
});

test("foods on the member's avoid list never appear", () => {
  const veg = plan({ profile: { foodType: "Vegetarian" } });
  const firstFood = FOODS.find((f) => foodNamesIn(veg).includes(f.name));
  const again = plan({ profile: { foodType: "Vegetarian", avoid: firstFood.name } });
  expect(foodNamesIn(again)).not.toContain(firstFood.name);
});

test("same inputs give the same plan; a different variant gives a different one", () => {
  expect(plan({ variant: 2 })).toEqual(plan({ variant: 2 }));
  const plans = new Set([0, 1, 2, 3, 4].map((v) => foodNamesIn(plan({ variant: v }))));
  expect(plans.size).toBeGreaterThan(1);
});

test("avoiding everything returns a helpful error instead of crashing", () => {
  const everything = FOODS.map((f) => f.name.split(" ")[0]).join(",");
  expect(plan({ profile: { foodType: "Vegetarian", avoid: everything } }).error).toMatch(/Not enough foods/);
});
