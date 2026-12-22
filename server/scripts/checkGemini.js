// Run:  npm run check:ai      (uses the same .env / environment variables as the server)
// Tells you, in plain words, whether the Gemini key works and which configured models answer.
require("dotenv").config();

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const key = process.env.GEMINI_API_KEY;
const first = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
const backups = (process.env.GEMINI_FALLBACK_MODELS || "gemini-2.5-flash-lite,gemini-2.5-flash").split(",").map((m) => m.trim()).filter(Boolean);
const chain = [...new Set([first, ...backups])];

(async () => {
  if (!key) return console.log("FAIL  GEMINI_API_KEY is not set.");
  const list = await fetch(`${BASE}/models?pageSize=200`, { headers: { "x-goog-api-key": key } }).catch(() => null);
  if (!list) return console.log("FAIL  Could not reach Google. Check the internet connection.");
  if (list.status === 400 || list.status === 403) return console.log(`FAIL  Key rejected (${list.status}). Make a new key at aistudio.google.com and update GEMINI_API_KEY.`);
  const names = new Set(((await list.json().catch(() => ({}))).models || []).map((m) => m.name.replace("models/", "")));

  let working = 0;
  for (const m of chain) {
    if (names.size && !names.has(m)) {
      console.log(`MISSING  ${m}  (not offered to this key; fix the name in GEMINI_MODEL / GEMINI_FALLBACK_MODELS)`);
      continue;
    }
    const r = await fetch(`${BASE}/models/${encodeURIComponent(m)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Reply with the word ok." }] }] }),
    }).catch(() => null);
    if (r && r.ok) { working++; console.log(`OK       ${m}`); }
    else console.log(`FAIL     ${m}  (${r ? r.status : "no response"}${r && r.status === 503 ? ", overloaded right now" : ""}${r && r.status === 429 ? ", quota reached" : ""})`);
  }
  console.log(working ? `\n${working} of ${chain.length} models working. The assistant will use them in this order.` : "\nNo model answered. The assistant will show errors until one works.");
  if (names.size) console.log(`\nModels your key can use include: ${[...names].filter((n) => /flash|pro/.test(n) && !/image|tts|embed|live|audio/.test(n)).slice(0, 12).join(", ")}`);
})();