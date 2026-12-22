// The daily Gemini counters must survive a restart, or every deploy hands out a fresh free-tier budget.
const mockStore = {};
jest.mock("../models/AiUsageDay", () => ({
  updateOne: jest.fn(async (q, u) => { mockStore[q.day] = { ...(mockStore[q.day] || {}), ...u.$set, day: q.day }; }),
  findOne: jest.fn((q) => ({ lean: async () => mockStore[q.day] || null })),
}));

const fresh = () => {
  let mod;
  jest.isolateModules(() => { mod = require("../services/aiUsage"); }); // a new module = a "restarted" server
  return mod;
};

beforeEach(() => { for (const k of Object.keys(mockStore)) delete mockStore[k]; process.env.GEMINI_DAILY_LIMIT = "5"; });

test("counts calls, questions, cache hits and tokens", () => {
  const u = fresh();
  u.recordCall(); u.recordCall();
  u.recordQuestion(false); u.recordQuestion(true);
  u.addTokens({ promptTokenCount: 100, candidatesTokenCount: 40 });
  expect(u.snapshot()).toMatchObject({ calls: 2, questions: 2, cacheHits: 1, inputTokens: 100, outputTokens: 40, limit: 5, remaining: 3 });
});

test("overBudget turns on at the daily limit", () => {
  const u = fresh();
  for (let i = 0; i < 4; i++) u.recordCall();
  expect(u.overBudget()).toBe(false);
  u.recordCall();
  expect(u.overBudget()).toBe(true);
});

test("counters are saved and come back after a restart", async () => {
  const before = fresh();
  before.recordCall(); before.recordCall(); before.recordCall();
  before.recordQuestion(false);
  await before.flush();

  const after = fresh(); // restart: memory is empty again
  expect(after.snapshot().calls).toBe(0);
  await after.load();
  expect(after.snapshot()).toMatchObject({ calls: 3, questions: 1, remaining: 2 });
});

test("a restart cannot be used to dodge the limit", async () => {
  const a = fresh();
  for (let i = 0; i < 5; i++) a.recordCall();
  await a.flush();
  const b = fresh();
  await b.load();
  expect(b.overBudget()).toBe(true);
});

test("yesterday's counters are not loaded today", async () => {
  mockStore["2000-01-01"] = { day: "2000-01-01", calls: 99, questions: 9, cacheHits: 0, inputTokens: 0, outputTokens: 0 };
  const u = fresh();
  await u.load();
  expect(u.snapshot().calls).toBe(0);
});

test("a database failure while saving or loading never breaks the AI features", async () => {
  const model = require("../models/AiUsageDay");
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  model.updateOne.mockRejectedValueOnce(new Error("atlas down"));
  model.findOne.mockImplementationOnce(() => ({ lean: async () => { throw new Error("atlas down"); } }));
  const u = fresh();
  u.recordCall();
  await expect(u.flush()).resolves.toBeUndefined();
  await expect(u.load()).resolves.toBeUndefined();
  expect(u.snapshot().calls).toBe(1);
  spy.mockRestore();
});
