// Saved answers for repeated first questions. In memory, expires after AI_CACHE_MINUTES (default 10).
const ttl = () => (Number(process.env.AI_CACHE_MINUTES) || 10) * 60 * 1000;
const MAX_ENTRIES = 200;
const store = new Map();

const normalize = (q) =>
  String(q)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[?.!\s]+$/g, "")
    .trim();

// scope keeps answers apart: "admin" or "member:<id>"
exports.key = (scope, question) => `${scope}|${normalize(question)}`;

exports.get = (k) => {
  const hit = store.get(k);
  if (!hit) return null;
  if (Date.now() - hit.at > ttl()) {
    store.delete(k);
    return null;
  }
  return { ...hit.value, cached: true, usage: { inputTokens: 0, outputTokens: 0 } };
};

exports.set = (k, result) => {
  // only clean, complete answers are saved
  if (!result?.answer || !result.followUps?.length) return;
  if (result.sources?.some((x) => !x.ok)) return;
  if (result.answer.includes("was cut short")) return;
  if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value); // drop the oldest
  store.set(k, { at: Date.now(), value: { answer: result.answer, followUps: result.followUps, sources: result.sources } });
};