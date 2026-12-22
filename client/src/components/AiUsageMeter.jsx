import { useEffect, useState } from "react";
import api from "../services/api";

// Owner-only: today's Gemini calls against the daily limit, plus how many answers came from the saved copy.
export default function AiUsageMeter() {
  const [u, setU] = useState(null);

  useEffect(() => {
    const load = () =>
      api
        .get("/assistant/usage")
        .then((res) => setU(res.data))
        .catch(() => {});
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  if (!u) return null;
  const pct = Math.min(100, Math.round((u.calls / u.limit) * 100));
  const tone = pct >= 90 ? "bad" : pct >= 70 ? "warn" : "";

  return (
    <div className={`ai-meter ${tone}`} title="Gemini calls today against the daily limit. One question can use several calls.">
      <div className="ai-meter-top">
        <span>AI usage today</span>
        <b>
          {u.calls} / {u.limit} calls
        </b>
      </div>
      <div className="ai-meter-bar" role="img" aria-label={`${pct}% of today's AI calls used`}>
        <i style={{ width: `${pct}%` }} />
      </div>
      <small>
        {u.questions} questions · {u.cacheHits} from saved answers · {(u.inputTokens + u.outputTokens).toLocaleString("en-IN")} tokens
      </small>
    </div>
  );
}