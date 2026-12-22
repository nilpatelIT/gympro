import "../styles/suggestions.css";

const LABEL = { Increase: "Go heavier", Maintain: "Hold weight", Deload: "Lighter week" };

// Targets approved by the trainer (AI-suggested). Shown at the top of My workout.
export default function TargetsCard({ targets }) {
  if (!targets.length) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Your targets for next session</h2>
      </div>
      <ul className="tg-list">
        {targets.map((t) => (
          <li key={t.key}>
            <strong>{t.exercise}</strong> <span className={`sg-tag t-${t.action.toLowerCase()}`}>{LABEL[t.action]}</span>
            <div className="tg-goal">
              {t.targetWeight} kg × {t.targetSets} × {t.targetReps}
            </div>
            <small className="ins-sub">
              Last time: {t.lastWeight} kg × {t.lastReps}. {t.reason}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}