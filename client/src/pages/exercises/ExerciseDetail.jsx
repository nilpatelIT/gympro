import { Link, useLocation, useParams } from "react-router-dom";
import { useLibrary, MUSCLE_LABEL, mainLabel } from "../../data/exercises";
import ExPic from "../../components/ExPic";
import "../../styles/exerciselib.css";

// Same body shapes as components/MuscleMap, coloured by role: main muscle = full colour, helping = lighter.
function Body({ view, role }) {
  const fill = (k) => ({ className: "xd-m", style: { fill: role[k] === "main" ? "var(--accent)" : role[k] === "help" ? "color-mix(in srgb, var(--accent) 38%, var(--line))" : "var(--line)" } });
  const pair = (k, xs, p) => xs.map((cx) => <ellipse key={k + cx} {...fill(k)} cx={cx} {...p} />);
  return (
    <svg viewBox="0 0 200 390" role="img" aria-label={view === "front" ? "Front of the body" : "Back of the body"}>
      <g className="mm-base">
        <circle cx="100" cy="28" r="18" />
        <rect x="92" y="44" width="16" height="16" rx="6" />
        <path d="M64 66 Q100 58 136 66 L142 96 L136 130 L128 190 L72 190 L64 130 L58 96 Z" />
        <rect x="36" y="78" width="22" height="96" rx="11" />
        <rect x="142" y="78" width="22" height="96" rx="11" />
        <rect x="66" y="186" width="32" height="190" rx="16" />
        <rect x="102" y="186" width="32" height="190" rx="16" />
      </g>
      {pair("shoulders", [62, 138], { cy: 80, rx: 14, ry: 13 })}
      {view === "front" ? (
        <>
          {pair("chest", [85, 115], { cy: 98, rx: 17, ry: 14 })}
          {pair("biceps", [47, 153], { cy: 112, rx: 8, ry: 24 })}
          <rect {...fill("abs")} x="88" y="118" width="24" height="60" rx="9" />
          {pair("quads", [82, 118], { cy: 236, rx: 14, ry: 46 })}
        </>
      ) : (
        <>
          <path {...fill("back")} d="M74 72 Q100 64 126 72 L132 112 L120 150 Q100 158 80 150 L68 112 Z" />
          {pair("triceps", [47, 153], { cy: 112, rx: 8, ry: 24 })}
          {pair("glutes", [86, 114], { cy: 176, rx: 15, ry: 14 })}
          {pair("hamstrings", [82, 118], { cy: 250, rx: 14, ry: 40 })}
          {pair("calves", [82, 118], { cy: 330, rx: 10, ry: 34 })}
        </>
      )}
    </svg>
  );
}

export default function ExerciseDetail() {
  const { slug } = useParams();
  const base = useLocation().pathname.split("/").slice(0, 3).join("/");
  const { items, loading } = useLibrary();
  const ex = items.find((e) => e.slug === slug);

  if (!ex && loading) return <div className="xl-empty">Loading exercise…</div>;
  if (!ex) {
    return (
      <div className="xl-empty">
        Exercise not found. <Link to={base}>Back to the library</Link>
      </div>
    );
  }

  const role = {};
  ex.helping.forEach((m) => (role[m] = "help"));
  ex.main.forEach((m) => (role[m] = "main")); // main wins if listed in both
  const similar = items.filter((o) => o.slug !== ex.slug && o.main.some((m) => ex.main.includes(m))).slice(0, 4);

  return (
    <>
      <Link to={base} className="xd-back">← All exercises</Link>

      <div className="xd-head">
        <h1>{ex.name}</h1>
        <div className="xd-tags">
          <span className="xl-pill">{ex.category}</span>
          <span className="xl-pill">{ex.equipment}</span>
          <span className={`xl-pill lv-${ex.level}`}>{ex.level}</span>
        </div>
      </div>

      <div className="xd-grid">
        <section className="panel xd-photos">
          <div className="xd-pair">
            <figure><ExPic imgs={ex.imgs} size={260} /><figcaption>Start to end position</figcaption></figure>
          </div>
        </section>

        <section className="panel xd-muscles">
          <h2>Muscles worked</h2>
          <div className="xd-bodies">
            <figure><Body view="front" role={role} /><figcaption>Front</figcaption></figure>
            <figure><Body view="back" role={role} /><figcaption>Back</figcaption></figure>
          </div>
          <ul className="xd-legend">
            <li><i className="lg-main" /> Main: <b>{mainLabel(ex)}</b></li>
            {ex.helping.length > 0 && <li><i className="lg-help" /> Helping: <b>{ex.helping.map((m) => MUSCLE_LABEL[m]).join(", ")}</b></li>}
          </ul>
        </section>
      </div>

      <div className={`xd-grid${ex.mistakes.length ? "" : " one"}`}>
        <section className="panel">
          <h2>How to do it</h2>
          <ol className="xd-steps">{ex.steps.map((t) => <li key={t}>{t}</li>)}</ol>
        </section>
        {ex.mistakes.length > 0 && (
          <section className="panel">
            <h2>Common mistakes</h2>
            <ul className="xd-mistakes">{ex.mistakes.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        )}
      </div>

      {similar.length > 0 && (
        <section className="panel">
          <h2>Similar exercises</h2>
          <div className="xd-similar">
            {similar.map((o) => (
              <Link key={o.slug} to={`${base}/${o.slug}`} className="xl-card">
                <ExPic imgs={o.imgs} size={110} />
                <strong>{o.name}</strong>
                <span className="xl-meta">{o.equipment}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}