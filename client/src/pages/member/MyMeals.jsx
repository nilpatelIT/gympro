import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import Field from "../../components/Field";
import MealList from "../../components/MealList";
import "../../styles/meals.css";

const GOALS = ["Lose fat", "Maintain", "Build muscle"];
const FOODS = ["Vegetarian", "Eggetarian", "Non-vegetarian"];
const fmt = (n) => Number(n).toLocaleString("en-IN");

function ProfileForm({ initial, busy, error, onSave, onCancel }) {
  const [f, setF] = useState({ height: initial?.height ?? "", weight: initial?.weight ?? "", goal: initial?.goal ?? "Build muscle", foodType: initial?.foodType ?? "Vegetarian", avoid: initial?.avoid ?? "" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="meal-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(f);
      }}
    >
      {error && <div className="form-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      <div className="form-grid">
        <Field label="Height (cm)">
          <input type="number" min="120" max="230" step="0.5" value={f.height} onChange={set("height")} required />
        </Field>
        <Field label="Weight (kg)">
          <input type="number" min="30" max="250" step="0.1" value={f.weight} onChange={set("weight")} required />
        </Field>
        <Field label="Goal">
          <select value={f.goal} onChange={set("goal")}>
            {GOALS.map((g) => <option key={g}>{g}</option>)}
          </select>
        </Field>
        <Field label="Food preference">
          <select value={f.foodType} onChange={set("foodType")}>
            {FOODS.map((g) => <option key={g}>{g}</option>)}
          </select>
        </Field>
        <Field label="Foods to avoid (optional)" hint="Comma separated, e.g. peanut, paneer" full>
          <input value={f.avoid} maxLength={100} onChange={set("avoid")} />
        </Field>
      </div>
      <div className="dialog-foot">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>}
        <button className="btn" disabled={busy}>{busy ? "Working out your plan…" : "Create my plan"}</button>
      </div>
    </form>
  );
}

export default function MyMeals() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, showNotice] = useNotice();

  const load = () => {
    setError("");
    api
      .get("/me/diet")
      .then((res) => setD(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, []);

  const save = async (form) => {
    setBusy(true);
    setFormError("");
    try {
      const res = await api.put("/me/diet-profile", form);
      setD(res.data);
      setEditing(false);
      showNotice(res.data.hasTrainer ? "Saved. Your trainer will review the new plan." : "Details saved.");
    } catch (err) {
      setFormError(errMsg(err));
    }
    setBusy(false);
  };

  if (error)
    return (
      <div className="panel">
        <p className="empty">{error} <button className="link-btn" onClick={load}>Try again</button></p>
      </div>
    );
  if (!d) return <div className="splash">Loading…</div>;

  const { plan, profile } = d;
  const b = plan?.basis;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Meal plan</h1>
          <p>Your daily calories and meals, worked out by AI and approved by your trainer</p>
        </div>
        {profile && !editing && <button className="btn ghost" onClick={() => setEditing(true)}>Update my details</button>}
      </div>
      {notice && <div className="notice" role="status">{notice}</div>}

      {(!profile || editing) && (
        <section className="panel">
          <div className="panel-head">
            <h2>{profile ? "Update your details" : "Tell us a little about you"}</h2>
          </div>
          <p className="pg-note">One quick form. Your activity level is taken from your gym visits, so you do not enter it.</p>
          <ProfileForm initial={profile} busy={busy} error={formError} onSave={save} onCancel={profile ? () => setEditing(false) : null} />
        </section>
      )}

      {profile && !d.hasTrainer && <div className="meal-banner">You do not have a trainer yet. A trainer approves every plan, so ask the gym to assign one.</div>}
      {d.pending && (
        <div className="meal-banner">
          {plan ? "A new plan is waiting for your trainer's approval. Your current plan stays until then." : "Your plan is ready and waiting for your trainer's approval."}
        </div>
      )}
      {d.rejected && !d.pending && !plan && <div className="meal-banner">Your trainer did not approve the last draft. Update your details or speak to your trainer.</div>}

      {plan && (
        <>
          <div className="stat-strip macro-strip" style={{ marginBottom: 20 }}>
            <div className="stat"><b>{fmt(plan.targets.calories)}</b><span>Calories a day</span><small>{b.goal}</small></div>
            <div className="stat"><b>{plan.targets.protein} g</b><span>Protein</span><small>{b.proteinPerKg} g per kg</small></div>
            <div className="stat"><b>{plan.targets.carbs} g</b><span>Carbs</span><small>for energy</small></div>
            <div className="stat"><b>{plan.targets.fats} g</b><span>Fats</span><small>about 25% of calories</small></div>
          </div>

          <section className="panel">
            <div className="panel-head">
              <h2>Today's meals</h2>
            </div>
            <MealList meals={plan.meals} targets={plan.targets} />
            <p className="pg-note">{plan.edited ? "Your trainer adjusted this plan. " : "Approved by your trainer. "}Portions are approximate. This is general guidance, not medical advice. See a doctor if you have a health condition.</p>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Why this plan</h2>
            </div>
            <ol className="why-list">
              <li>Resting calories (BMR) for {b.weight} kg, {b.height} cm, age {b.age}: <strong>{fmt(b.bmr)} kcal</strong></li>
              <li>Activity from your gym visits ({b.visitsPerWeek} a week, {b.activity}) × {b.activityFactor}: <strong>{fmt(b.tdee)} kcal</strong> a day</li>
              <li>Goal {b.goal}{b.adjustPct ? ` (${b.adjustPct > 0 ? "+" : ""}${b.adjustPct}%)` : ""}: <strong>{fmt(plan.targets.calories)} kcal</strong></li>
              <li>Protein {b.proteinPerKg} g per kg: <strong>{plan.targets.protein} g</strong>. Fats about 25% of calories. Carbs fill the rest.</li>
              <li>Foods are picked from a {b.foodType.toLowerCase()} list so each meal comes close to its share of your targets.</li>
            </ol>
            {b.notes?.length > 0 && <ul className="why-list">{b.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          </section>
        </>
      )}
    </>
  );
}