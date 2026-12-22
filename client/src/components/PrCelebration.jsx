import { useEffect, useMemo, useState } from "react";
import "../styles/stage4.css";

// A "NEW PR" card with confetti. The workout log form fires:
//   window.dispatchEvent(new CustomEvent("gympro:pr", { detail: pr }))
// when the server says a set beat the member's previous best. Mounted once in Layout for members.
export default function PrCelebration() {
  const [pr, setPr] = useState(null);

  useEffect(() => {
    const onPr = (e) => setPr(e.detail || null);
    window.addEventListener("gympro:pr", onPr);
    return () => window.removeEventListener("gympro:pr", onPr);
  }, []);

  // closes itself after 7 seconds
  useEffect(() => {
    if (!pr) return;
    const t = setTimeout(() => setPr(null), 7000);
    return () => clearTimeout(t);
  }, [pr]);

  // random confetti pieces, chosen once per celebration
  const pieces = useMemo(
    () =>
      pr
        ? Array.from({ length: 28 }, (_, i) => ({
            id: i,
            left: Math.round(Math.random() * 100),
            delay: Math.round(Math.random() * 400),
            dur: 1400 + Math.round(Math.random() * 900),
            drift: Math.round(Math.random() * 120 - 60),
            hue: i % 4,
          }))
        : [],
    [pr]
  );

  if (!pr) return null;
  const gain = Math.round((pr.est1RM - pr.previous) * 10) / 10;

  return (
    <div className="prc" role="status" aria-live="polite">
      <div className="prc-burst" aria-hidden="true">
        {pieces.map((p) => (
          <i key={p.id} className={`c${p.hue}`} style={{ left: `${p.left}%`, animationDelay: `${p.delay}ms`, animationDuration: `${p.dur}ms`, "--drift": `${p.drift}px` }} />
        ))}
      </div>
      <div className="prc-card">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
        </svg>
        <div className="prc-eyebrow">New personal record</div>
        <div className="prc-title">{pr.exercise}</div>
        <div className="prc-set">
          {pr.weight} kg × {pr.reps}
        </div>
        <p className="prc-note">
          Estimated max {pr.est1RM} kg, up {gain} kg from {pr.previous} kg.
        </p>
        <button type="button" className="btn ghost" onClick={() => setPr(null)}>
          Nice
        </button>
      </div>
    </div>
  );
}