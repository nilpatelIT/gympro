import { useState } from "react";

const MUSCLES = [
  ["chest", "Chest"],
  ["shoulders", "Shoulders"],
  ["biceps", "Biceps"],
  ["triceps", "Triceps"],
  ["back", "Back"],
  ["abs", "Abs"],
  ["glutes", "Glutes"],
  ["quads", "Quads"],
  ["hamstrings", "Hamstrings"],
  ["calves", "Calves"],
];
const LABEL = Object.fromEntries(MUSCLES);

// Neutral body outline shared by both views
const Base = () => (
  <g className="mm-base">
    <circle cx="100" cy="28" r="18" />
    <rect x="92" y="44" width="16" height="16" rx="6" />
    <path d="M64 66 Q100 58 136 66 L142 96 L136 130 L128 190 L72 190 L64 130 L58 96 Z" />
    <rect x="36" y="78" width="22" height="96" rx="11" />
    <rect x="142" y="78" width="22" height="96" rx="11" />
    <rect x="66" y="186" width="32" height="190" rx="16" />
    <rect x="102" y="186" width="32" height="190" rx="16" />
  </g>
);

function Body({ view, r, tip }) {
  const pair = (key, xs, props) =>
    xs.map((cx) => (
      <ellipse key={`${key}${cx}`} {...r(key)} cx={cx} {...props}>
        <title>{tip(key)}</title>
      </ellipse>
    ));

  return (
    <svg viewBox="0 0 200 390" role="img" aria-label={view === "front" ? "Front of the body" : "Back of the body"}>
      <Base />
      {pair("shoulders", [62, 138], { cy: 80, rx: 14, ry: 13 })}
      {view === "front" ? (
        <>
          {pair("chest", [85, 115], { cy: 98, rx: 17, ry: 14 })}
          {pair("biceps", [47, 153], { cy: 112, rx: 8, ry: 24 })}
          <rect {...r("abs")} x="88" y="118" width="24" height="60" rx="9">
            <title>{tip("abs")}</title>
          </rect>
          {pair("quads", [82, 118], { cy: 236, rx: 14, ry: 46 })}
        </>
      ) : (
        <>
          <path {...r("back")} d="M74 72 Q100 64 126 72 L132 112 L120 150 Q100 158 80 150 L68 112 Z">
            <title>{tip("back")}</title>
          </path>
          {pair("triceps", [47, 153], { cy: 112, rx: 8, ry: 24 })}
          {pair("glutes", [86, 114], { cy: 176, rx: 15, ry: 14 })}
          {pair("hamstrings", [82, 118], { cy: 250, rx: 14, ry: 40 })}
          {pair("calves", [82, 118], { cy: 330, rx: 10, ry: 34 })}
        </>
      )}
    </svg>
  );
}

export default function MuscleMap({ muscles }) {
  const [range, setRange] = useState("week");
  const load = muscles?.[range] || {};
  const max = Math.max(0, ...Object.values(load));
  const fillOf = (k) =>
    load[k] > 0 ? `color-mix(in srgb, var(--accent) ${Math.round(15 + 85 * (load[k] / max))}%, var(--line))` : "var(--line)";
  const r = (k) => ({ className: "mm-r", style: { fill: fillOf(k) } });
  const tip = (k) => `${LABEL[k]}: ${load[k] || 0} sets`;

  const ranked = MUSCLES.map(([k, label]) => ({ k, label, v: load[k] || 0 })).sort((a, b) => b.v - a.v);
  const idle = MUSCLES.filter(([k]) => !(muscles?.week?.[k] > 0)).map(([, l]) => l);

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Muscles worked</h2>
        <div className="pc-chips" role="group" aria-label="Time range" style={{ margin: 0 }}>
          <button type="button" className="pc-chip" aria-pressed={range === "week"} onClick={() => setRange("week")}>
            This week
          </button>
          <button type="button" className="pc-chip" aria-pressed={range === "month"} onClick={() => setRange("month")}>
            Last 30 days
          </button>
        </div>
      </div>
      <div className="pc-body">
        <div className="mm">
          <div className="mm-figs">
            <figure>
              <Body view="front" r={r} tip={tip} />
              <figcaption>Front</figcaption>
            </figure>
            <figure>
              <Body view="back" r={r} tip={tip} />
              <figcaption>Back</figcaption>
            </figure>
          </div>
          <ul className="mm-list">
            {ranked.map((m) => (
              <li key={m.k}>
                <span>{m.label}</span>
                <span className="mm-bar">
                  <i style={{ width: max ? `${(m.v / max) * 100}%` : 0 }} />
                </span>
                <b>{m.v}</b>
              </li>
            ))}
          </ul>
        </div>
        <p className="pc-note">
          {idle.length ? `Not trained in the last 7 days: ${idle.join(", ")}.` : "Every muscle group was trained in the last 7 days."} Numbers are
          weighted sets: the main muscle counts 1 per set, helping muscles count ½.
        </p>
      </div>
    </section>
  );
}