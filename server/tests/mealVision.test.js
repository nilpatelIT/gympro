jest.mock("../services/assistantAgent", () => ({ callGemini: jest.fn(), AiError: class AiError extends Error { constructor(s, m) { super(m); this.status = s; } }, model: () => "test" }));
const { resolveItems, totalsOf, checkImage } = require("../services/mealVision");

test("a dish found in the food table takes its numbers from the table, not from the model", () => {
  const [i] = resolveItems({ isFood: true, items: [{ name: "dal", matchedFood: "Dal", portions: 2, kcal: 9999, protein: 999, carbs: 999, fats: 999, confidence: 0.9 }] });
  expect(i.source).toBe("database");
  expect(i.perPortion.kcal).toBe(130);
  expect(totalsOf([i]).kcal).toBe(260);
});

test("an unknown dish keeps the model's estimate, is labelled estimate and has capped confidence", () => {
  const [i] = resolveItems({ isFood: true, items: [{ name: "Pav bhaji", matchedFood: "", portions: 1, kcal: 400, protein: 10, carbs: 50, fats: 18, confidence: 0.95 }] });
  expect(i.source).toBe("estimate");
  expect(i.confidence).toBeLessThanOrEqual(0.7);
});

test("absurd model numbers are clamped and a non-food photo gives no items", () => {
  const [i] = resolveItems({ isFood: true, items: [{ name: "Mystery", portions: 1, kcal: 99999, protein: -5, carbs: "x", fats: 1e9, confidence: 7 }] });
  expect(i.perPortion.kcal).toBe(2500);
  expect(i.perPortion.protein).toBe(0);
  expect(i.perPortion.fats).toBe(200);
  expect(i.confidence).toBeLessThanOrEqual(0.7);
  expect(resolveItems({ isFood: false, items: [{ name: "Cat", portions: 1, kcal: 1, protein: 1, carbs: 1, fats: 1, confidence: 1 }] })).toEqual([]);
  expect(resolveItems(null)).toEqual([]);
});

test("portions are bounded and at most 8 items are kept", () => {
  const many = Array.from({ length: 12 }, (_, n) => ({ name: `Roti ${n}`, matchedFood: "Roti", portions: 50, kcal: 1, protein: 1, carbs: 1, fats: 1, confidence: 1 }));
  const out = resolveItems({ isFood: true, items: many });
  expect(out).toHaveLength(8);
  expect(out[0].portions).toBe(6);
});

test("uploads are checked for type, content and size", () => {
  expect(() => checkImage("application/pdf", "AAAA")).toThrow(/JPEG/);
  expect(() => checkImage("image/jpeg", "not base64!!")).toThrow(/read/);
  expect(() => checkImage("image/jpeg", "A".repeat(6 * 1024 * 1024))).toThrow(/large/);
  expect(checkImage("image/png", "data:image/png;base64,AAAA")).toBe("AAAA");
});