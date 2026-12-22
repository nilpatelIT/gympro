import "../styles/meals.css";

// The meals of one plan plus the day total. Used on the member page and in the trainer's review.
export default function MealList({ meals, targets }) {
  const sum = (k) => meals.reduce((s, m) => s + (Number(m[k]) || 0), 0);
  const kcal = sum("calories");
  const pct = targets?.calories ? Math.min(100, Math.round((kcal / targets.calories) * 100)) : 0;
  return (
    <>
      <div className="meal-grid">
        {meals.map((m, i) => (
          <article key={m.type} className="meal-card">
            <span className="meal-no" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
            <div className="meal-body">
              
              <h3>{m.type}</h3>
              <p>{m.items}</p>
              <div className="meal-macros">
                <span>Protein <b>{m.protein} g</b></span>
                <span>Carbs <b>{m.carbs} g</b></span>
                <span>Fats <b>{m.fats} g</b></span>
              </div>
            </div>
            <div className="meal-kcal">
              <b>{m.calories}</b>
              <span>kcal</span>
            </div>
          </article>
        ))}
      </div>
      <div className="meal-total">
        {targets?.calories > 0 && (
          <div className="meal-bar" role="img" aria-label={`${pct}% of the daily calorie target`}>
            <i style={{ width: `${pct}%` }} />
          </div>
        )}
        <p>
          Day total: <strong>{kcal} kcal</strong>, protein {sum("protein")} g, carbs {sum("carbs")} g, fats {sum("fats")} g
          {targets ? ` (target ${targets.calories} kcal, protein ${targets.protein} g)` : ""}.
        </p>
      </div>
    </>
  );
}