const MAX_MESSAGES = 60;
const MAX_CHARS = 6000;

function cleanMessages(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw.slice(-MAX_MESSAGES)) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") continue;
    const content = m.content.trim().slice(0, MAX_CHARS);
    if (!content) continue;
    const msg = { role: m.role, content };
    if (m.role === "assistant") {
      if (Array.isArray(m.sources)) msg.sources = m.sources.slice(0, 12).map((s) => ({ label: String(s?.label || "").slice(0, 120), ok: s?.ok !== false }));
      if (m.usage) msg.usage = { inputTokens: Number(m.usage.inputTokens) || 0, outputTokens: Number(m.usage.outputTokens) || 0 };
      if (m.cached) msg.cached = true;
      if (Array.isArray(m.followUps)) msg.followUps = m.followUps.filter((q) => typeof q === "string").slice(0, 3).map((q) => q.slice(0, 90));
    }
    out.push(msg);
  }
  return out;
}

const titleOf = (messages) => {
  const first = messages.find((m) => m.role === "user")?.content || "New chat";
  return first.replace(/\s+/g, " ").slice(0, 60);
};

module.exports = { cleanMessages, titleOf, MAX_MESSAGES };