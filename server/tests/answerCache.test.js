const cache = require("../services/answerCache");

const good = { answer: "42 members", followUps: ["Who is at risk?"], sources: [{ ok: true }] };

test("the same question with different case, spaces and trailing punctuation shares one key", () => {
  expect(cache.key("admin", "  How many   MEMBERS??  ")).toBe(cache.key("admin", "how many members"));
});

test("admin and different members never share saved answers", () => {
  expect(cache.key("admin", "my plan")).not.toBe(cache.key("member:1", "my plan"));
  expect(cache.key("member:1", "my plan")).not.toBe(cache.key("member:2", "my plan"));
});

test("a saved answer comes back flagged as cached with zero token usage", () => {
  const k = cache.key("admin", "q1");
  cache.set(k, good);
  expect(cache.get(k)).toMatchObject({ answer: "42 members", cached: true, usage: { inputTokens: 0, outputTokens: 0 } });
});

test("incomplete or failed answers are never saved", () => {
  const set = (name, result) => { const k = cache.key("admin", name); cache.set(k, result); return cache.get(k); };
  expect(set("no follow ups", { ...good, followUps: [] })).toBeNull();
  expect(set("failed tool", { ...good, sources: [{ ok: false }] })).toBeNull();
  expect(set("cut short", { ...good, answer: "It was cut short here" })).toBeNull();
  expect(set("empty", { answer: "", followUps: ["x"] })).toBeNull();
});

test("entries expire after AI_CACHE_MINUTES", () => {
  process.env.AI_CACHE_MINUTES = "1";
  jest.useFakeTimers().setSystemTime(new Date("2026-10-14T10:00:00Z"));
  const k = cache.key("admin", "expiring");
  cache.set(k, good);
  jest.setSystemTime(new Date("2026-10-14T10:00:30Z"));
  expect(cache.get(k)).not.toBeNull();
  jest.setSystemTime(new Date("2026-10-14T10:01:30Z"));
  expect(cache.get(k)).toBeNull();
  jest.useRealTimers();
  delete process.env.AI_CACHE_MINUTES;
});
