// Daily AI usage counters. A "call" is one request to Gemini. One question can use several calls (one per tool round).
// Counters live in memory (fast, synchronous) and are saved to MongoDB a few seconds after each change,
// then loaded again at startup, so a restart or a Render sleep does not hand out a fresh daily budget.
const AiUsageDay = require("../models/AiUsageDay");

const limit = () => Number(process.env.GEMINI_DAILY_LIMIT) || 200;
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
const fresh = () => ({ calls: 0, questions: 0, cacheHits: 0, inputTokens: 0, outputTokens: 0 });

let day = today();
let s = fresh();
let timer = null;

const roll = () => {
  if (today() !== day) {
    day = today();
    s = fresh();
  }
};

const save = async () => {
  if (timer) clearTimeout(timer);
  timer = null;
  try {
    await AiUsageDay.updateOne({ day }, { $set: { ...s, expireAt: new Date(Date.now() + 3 * 24 * 3600 * 1000) } }, { upsert: true });
  } catch (err) {
    console.error("[aiUsage] save failed:", err.message);
  }
};
const touch = () => {
  if (timer) return;
  timer = setTimeout(save, 3000);
  if (timer.unref) timer.unref();
};

// call once at startup, after the database is connected
exports.load = async () => {
  try {
    const doc = await AiUsageDay.findOne({ day: today() }).lean();
    if (doc) {
      day = doc.day;
      s = { calls: doc.calls || 0, questions: doc.questions || 0, cacheHits: doc.cacheHits || 0, inputTokens: doc.inputTokens || 0, outputTokens: doc.outputTokens || 0 };
    }
  } catch (err) {
    console.error("[aiUsage] load failed:", err.message);
  }
};
exports.flush = save; // used on shutdown so the last few seconds are not lost

exports.overBudget = () => {
  roll();
  return s.calls >= limit();
};
exports.recordCall = () => {
  roll();
  s.calls += 1;
  touch();
};
exports.addTokens = (meta) => {
  roll();
  s.inputTokens += meta?.promptTokenCount || 0;
  s.outputTokens += meta?.candidatesTokenCount || 0;
  touch();
};
exports.recordQuestion = (cached) => {
  roll();
  s.questions += 1;
  if (cached) s.cacheHits += 1;
  touch();
};
exports.snapshot = () => {
  roll();
  return { date: day, ...s, limit: limit(), remaining: Math.max(0, limit() - s.calls) };
};