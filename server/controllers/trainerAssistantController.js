const Trainer = require("../models/Trainer");
const { runTrainerAssistant } = require("../services/trainerAssistantAgent");
const { AiError } = require("../services/assistantAgent");
const cache = require("../services/answerCache");
const aiUsage = require("../services/aiUsage");

const MAX_MESSAGES = 10;
const MAX_CHARS = 1000;

// The free Gemini key is shared with the owner's and members' assistants, so each trainer gets a small allowance.
const LIMITS = [
  { windowMs: 10 * 60 * 1000, max: 20, message: "You have asked a lot of questions in a short time. Please wait a few minutes." },
  { windowMs: 24 * 60 * 60 * 1000, max: 60, message: "You have reached today's question limit. Please try again tomorrow." },
];
const DAY_MS = 24 * 60 * 60 * 1000;
const hits = new Map();

function overLimit(userId) {
  const now = Date.now();
  const recent = (hits.get(userId) || []).filter((t) => now - t < DAY_MS);
  for (const l of LIMITS) {
    if (recent.filter((t) => now - t < l.windowMs).length >= l.max) {
      hits.set(userId, recent);
      return l.message;
    }
  }
  recent.push(now);
  hits.set(userId, recent);
  return null;
}

function cleanHistory(raw) {
  if (!Array.isArray(raw)) return null;
  const turns = [];
  for (const m of raw) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") continue;
    const content = m.content.trim().slice(0, MAX_CHARS);
    if (!content) continue;
    const prev = turns[turns.length - 1];
    if (prev && prev.role === m.role) prev.content = `${prev.content}\n${content}`.slice(0, MAX_CHARS);
    else turns.push({ role: m.role, content });
  }
  while (turns.length && turns[0].role !== "user") turns.shift();
  const last = turns.slice(-MAX_MESSAGES);
  while (last.length && last[0].role !== "user") last.shift();
  return last.length && last[last.length - 1].role === "user" ? last : null;
}

// POST /api/trainer/assistant/chat   { messages: [{ role, content }] }   (trainer)
exports.chat = async (req, res, next) => {
  try {
    const history = cleanHistory(req.body.messages);
    if (!history) return res.status(400).json({ message: "Type a question first" });

    // the trainer comes from the login token, never from the request body
    const trainer = await Trainer.findOne({ user: req.user._id }).select("_id name");
    if (!trainer) return res.status(404).json({ message: "Trainer profile not found" });

    // saved answers are kept per trainer, so nobody ever sees another trainer's data
    const ck = history.length === 1 ? cache.key(`trainer:${trainer._id}`, history[0].content) : null;
    const saved = ck && cache.get(ck);
    if (saved) {
      aiUsage.recordQuestion(true);
      return res.json(saved);
    }

    const blocked = overLimit(String(req.user._id));
    if (blocked) return res.status(429).json({ message: blocked });

    const result = await runTrainerAssistant({ _id: trainer._id, name: trainer.name }, history);
    aiUsage.recordQuestion(false);
    if (ck) cache.set(ck, result);
    res.json(result);
  } catch (err) {
    if (err instanceof AiError) return res.status(err.status).json({ message: err.message });
    next(err);
  }
};