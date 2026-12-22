const Member = require("../models/Member");
const { runMemberAssistant } = require("../services/memberAssistantAgent");
const { AiError } = require("../services/assistantAgent");
const cache = require("../services/answerCache");
const aiUsage = require("../services/aiUsage");

const MAX_MESSAGES = 10; // the last 10 turns are sent to the model
const MAX_CHARS = 1000;

// The free Gemini key is shared with the owner's assistant, so each member gets a small allowance.
const LIMITS = [
  { windowMs: 10 * 60 * 1000, max: 15, message: "You have asked a lot of questions in a short time. Please wait a few minutes." },
  { windowMs: 24 * 60 * 60 * 1000, max: 40, message: "You have reached today's question limit. Please try again tomorrow." },
];
const DAY_MS = 24 * 60 * 60 * 1000;
const hits = new Map();

// Returns the message to show when the member is over a limit, or null (and records this question).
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

// Keeps only well-formed text turns. Returns null when there is no question to answer.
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

// POST /api/me/assistant/chat   { messages: [{ role, content }] }   (member)
exports.chat = async (req, res, next) => {
  try {
    const history = cleanHistory(req.body.messages);
    if (!history) return res.status(400).json({ message: "Type a question first" });

    // the member comes from the login token, never from the request body
    const member = await Member.findOne({ user: req.user._id }).select("_id name joinDate");
    if (!member) return res.status(404).json({ message: "Member profile not found" });

        // saved answers are kept per member, so nobody ever sees another member's data
    const ck = history.length === 1 ? cache.key(`member:${member._id}`, history[0].content) : null;
    const saved = ck && cache.get(ck);
    if (saved) {
      aiUsage.recordQuestion(true);
      return res.json(saved);
    }

    const blocked = overLimit(String(req.user._id));
    if (blocked) return res.status(429).json({ message: blocked });

    const result = await runMemberAssistant({ _id: member._id, name: member.name, joinDate: member.joinDate }, history);
    aiUsage.recordQuestion(false);
    if (ck) cache.set(ck, result);
    res.json(result);
  } catch (err) {
    if (err instanceof AiError) return res.status(err.status).json({ message: err.message });
    next(err);
  }
};