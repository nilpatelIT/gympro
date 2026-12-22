const { runAssistant, AiError } = require("../services/assistantAgent");
const cache = require("../services/answerCache");
const aiUsage = require("../services/aiUsage");

const MAX_MESSAGES = 12; // the last 12 turns are sent to the model
const MAX_CHARS = 2000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_QUESTIONS = 20; // per admin per 10 minutes, so a stuck loop or a leaked login cannot run up the bill
const hits = new Map();

function tooMany(userId) {
  const now = Date.now();
  const recent = (hits.get(userId) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_QUESTIONS) {
    hits.set(userId, recent);
    return true;
  }
  recent.push(now);
  hits.set(userId, recent);
  return false;
}

// Keeps only well-formed text turns. Returns null when there is no question to answer.
function cleanHistory(raw) {
  if (!Array.isArray(raw)) return null;
  const turns = [];
  for (const m of raw) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") continue;
    const content = m.content.trim().slice(0, MAX_CHARS);
    if (!content) continue;
    const prev = turns[turns.length - 1];
    if (prev && prev.role === m.role) prev.content = `${prev.content}\n${content}`.slice(0, MAX_CHARS); // same speaker twice: merge
    else turns.push({ role: m.role, content });
  }
  while (turns.length && turns[0].role !== "user") turns.shift(); // must start with the owner's question
  const last = turns.slice(-MAX_MESSAGES);
  while (last.length && last[0].role !== "user") last.shift();
  return last.length && last[last.length - 1].role === "user" ? last : null;
}

// POST /api/assistant/chat   { messages: [{ role, content }] }   (admin)
exports.chat = async (req, res, next) => {
  try {
    const history = cleanHistory(req.body.messages);
    if (!history) return res.status(400).json({ message: "Type a question first" });

    // a repeated first question is answered from the saved copy: no Gemini call and no rate-limit hit
    const ck = history.length === 1 ? cache.key("admin", history[0].content) : null;
    const saved = ck && cache.get(ck);
    if (saved) {
      aiUsage.recordQuestion(true);
      return res.json(saved);
    }

    if (tooMany(String(req.user._id))) return res.status(429).json({ message: "That is a lot of questions in a short time. Please wait a few minutes." });

    const result = await runAssistant(history);
    aiUsage.recordQuestion(false);
    if (ck) cache.set(ck, result);
    res.json(result);
  } catch (err) {
    if (err instanceof AiError) return res.status(err.status).json({ message: err.message });
    next(err);
  }
};

// GET /api/assistant/usage   (admin) - today's AI usage for the meter
exports.usage = (req, res) => res.json(aiUsage.snapshot());