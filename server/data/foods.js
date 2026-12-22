// Common Indian foods, per typical portion (approximate values). diet: v = vegetarian, e = contains egg, n = non-vegetarian.
// roles: which part of a meal the food can fill. mults: portion multiples the planner may choose from.
const F = (name, unit, kcal, protein, carbs, fats, diet, roles, mults = [1, 1.5, 2]) => ({ name, unit, kcal, protein, carbs, fats, diet, roles, mults });

module.exports = [
  // breakfast mains
  F("Poha", "1 plate, 150 g", 250, 5, 45, 6, "v", ["bmain"], [1, 1.5]),
  F("Upma", "1 bowl", 230, 6, 38, 6, "v", ["bmain"], [1, 1.5]),
  F("Besan chilla", "2 pieces", 240, 12, 28, 8, "v", ["bmain"]),
  F("Moong dal chilla", "2 pieces", 200, 14, 26, 4, "v", ["bmain"]),
  F("Oats with milk", "1 bowl, 40 g oats + 200 ml milk", 300, 12, 40, 9, "v", ["bmain"], [1, 1.5]),
  F("Idli with sambar", "3 idli + sambar", 220, 8, 42, 2, "v", ["bmain"]),
  F("Thepla", "2 pieces", 180, 6, 26, 6, "v", ["bmain"]),
  F("Dhokla", "4 pieces", 160, 7, 22, 4, "v", ["bmain", "snack"], [1, 1.5]),
  F("Paneer bhurji", "100 g paneer", 300, 18, 6, 22, "v", ["bmain", "curry"], [0.5, 1, 1.5]),
  F("Egg bhurji", "2 eggs", 200, 13, 3, 15, "e", ["bmain", "curry"]),
  F("Boiled eggs", "2 eggs", 155, 13, 1, 11, "e", ["bmain", "snack"]),
  // lunch / dinner mains
  F("Dal", "1 bowl", 130, 8, 18, 3, "v", ["curry"]),
  F("Rajma", "1 bowl", 210, 11, 32, 5, "v", ["curry"], [1, 1.5]),
  F("Chole", "1 bowl", 220, 11, 33, 6, "v", ["curry"], [1, 1.5]),
  F("Soya chunks curry", "1 bowl, 30 g dry soya", 190, 17, 14, 7, "v", ["curry"]),
  F("Palak paneer", "1 bowl", 260, 12, 9, 20, "v", ["curry"], [1, 1.5]),
  F("Moong usal", "1 bowl", 170, 11, 26, 2, "v", ["curry"], [1, 1.5]),
  F("Kadhi", "1 bowl", 150, 6, 12, 8, "v", ["curry"], [1]),
  F("Egg curry", "2 eggs", 230, 14, 6, 16, "e", ["curry"], [1, 1.5]),
  F("Grilled chicken breast", "100 g", 165, 31, 0, 4, "n", ["curry"]),
  F("Chicken curry", "1 bowl, 150 g", 240, 25, 6, 13, "n", ["curry"], [1, 1.5]),
  F("Fish curry", "1 bowl", 200, 22, 4, 10, "n", ["curry"], [1, 1.5]),
  // carbs
  F("Roti", "1 medium roti", 100, 3, 18, 2, "v", ["carb"], [2, 3, 4]),
  F("Bajra rotla", "1 rotla", 110, 3, 20, 2, "v", ["carb"], [2, 3]),
  F("Rice", "1 cup cooked, 150 g", 200, 4, 44, 0, "v", ["carb"], [1, 1.5, 2]),
  F("Khichdi", "1 bowl", 230, 8, 40, 4, "v", ["carb"], [1, 1.5]),
  // sides
  F("Cucumber tomato salad", "1 plate", 40, 2, 8, 0, "v", ["side"], [1]),
  F("Curd", "1 bowl, 150 g", 90, 5, 7, 5, "v", ["side", "extra"], [1]),
  F("Buttermilk", "1 glass", 40, 2, 5, 1, "v", ["side", "extra"], [1]),
  F("Mixed vegetable sabzi", "1 bowl", 110, 3, 12, 6, "v", ["side"], [1]),
  // extras and snacks
  F("Milk", "1 glass, 250 ml", 145, 8, 12, 7, "v", ["extra"], [1]),
  F("Banana", "1 medium", 105, 1, 27, 0, "v", ["extra", "snack"], [1, 2]),
  F("Apple", "1 medium", 80, 0, 21, 0, "v", ["snack"], [1]),
  F("Whey protein shake", "1 scoop in water", 120, 24, 3, 2, "v", ["extra", "snack"], [1]),
  F("Roasted chana", "30 g", 110, 6, 18, 2, "v", ["snack"], [1, 2]),
  F("Peanuts", "30 g", 170, 7, 5, 14, "v", ["snack"], [1]),
  F("Mixed nuts", "20 g", 120, 4, 4, 10, "v", ["snack"], [1]),
  F("Makhana", "1 bowl, 20 g", 70, 2, 14, 1, "v", ["snack"], [1, 2]),
  F("Sprouts salad", "1 bowl", 150, 10, 24, 1, "v", ["snack"], [1, 1.5]),
  F("Paneer cubes", "50 g", 140, 9, 2, 11, "v", ["snack"], [1, 2]),
];