import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import Modal from "../../components/Modal";
import MealList from "../../components/MealList";
import "../../styles/suggestions.css";
import "../../styles/meals.css";

const TABS = ["Pending", "Approved", "Rejected"];
const NUMS = [["calories", "kcal"], ["protein", "Protein g"], ["carbs", "Carbs g"], ["fats", "Fats g"]];

function EditDialog({ plan, busy, onSave, onClose }) {
  const [meals, setMeals] = useState(plan.meals.map((m) => ({ ...m })));
  const set = (i, k, v) => setMeals(meals.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
  return (
    <Modal title={`Edit meals: ${plan.member?.name}`} wide onClose={onClose}>
      {meals.map((m, i) => (
        <div key={i} className="meal-edit-row">
          <strong>{m.type}</strong>
          <textarea value={m.items} maxLength={400} onChange={(e) => set(i, "items", e.target.value)} aria-label={`${m.type} foods`} />
          <div className="meal-edit-nums">
            {NUMS.map(([k, label]) => (
              <label key={k}>
                {label}
                <input type="number" min="0" max="5000" value={m[k]} onChange={(e) => set(i, k, e.target.value)} />
              </label>
            ))}
          </div>
        </div>
      ))}
      <div className="dialog-foot">
        <button className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn" disabled={busy} onClick={() => onSave(meals)}>Save and approve</button>
      </div>
    </Modal>
  );
}

export default function MealPlans() {
  const [tab, setTab] = useState("Pending");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, showNotice] = useNotice();

  const load = () => {
    setError("");
    api
      .get("/trainer/meal-plans", { params: { status: tab } })
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, [tab]);

  const run = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      setEditing(null);
      showNotice(msg);
      load();
    } catch (err) {
      showNotice(errMsg(err));
    }
    setBusy(false);
  };
  const decide = (p, decision, meals) =>
    run(() => api.post(`/trainer/meal-plans/${p._id}/decision`, { decision, meals }), decision === "Approved" ? `Approved the plan for ${p.member?.name}` : "Plan rejected");
  const regenerate = (p) => run(() => api.post(`/trainer/meal-plans/${p._id}/regenerate`), "New foods drafted");

  if (error && !data)
    return (
      <div className="panel">
        <p className="empty">{error} <button className="link-btn" onClick={load}>Try again</button></p>
      </div>
    );
  if (!data) return <div className="splash">Loading…</div>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>AI meal plans</h1>
          <p>The AI drafts a daily plan from each member's body details, goal and gym visits. Members only see it after you approve it.</p>
        </div>
      </div>
      {notice && <div className="notice" role="status">{notice}</div>}

      <section className="panel">
        <div className="panel-head">
          <h2>Plans</h2>
        </div>
        <div className="sg-tabs">
          {TABS.map((t) => (
            <button key={t} className={`btn${t === tab ? "" : " ghost"}`} onClick={() => setTab(t)}>
              {t} ({data.counts[t]})
            </button>
          ))}
        </div>
        {data.plans.length === 0 ? (
          <p className="empty">{tab === "Pending" ? "Nothing to review. Drafts appear when your members set up their details." : `No ${tab.toLowerCase()} plans.`}</p>
        ) : (
          data.plans.map((p) => {
            const b = p.basis || {};
            return (
              <div key={p._id} style={{ borderTop: "1px solid #e7ece8" }}>
                <div className="meal-plan-head">
                  <div>
                    <h3>{p.member?.name}</h3>
                    <small>
                      {b.weight} kg · {b.height} cm · {b.goal} · {b.foodType} · trains about {b.visitsPerWeek} times a week
                    </small>
                    <small>
                      Target {p.targets.calories} kcal, protein {p.targets.protein} g, carbs {p.targets.carbs} g, fats {p.targets.fats} g
                      {p.edited ? " · edited by you" : ""}
                    </small>
                  </div>
                  {tab === "Pending" && (
                    <div className="sg-actions">
                      <button className="btn" disabled={busy} onClick={() => decide(p, "Approved")}>Approve</button>
                      <button className="btn ghost" disabled={busy} onClick={() => setEditing(p)}>Edit meals</button>
                      <button className="btn ghost" disabled={busy} onClick={() => regenerate(p)}>New foods</button>
                      <button className="link-btn danger" disabled={busy} onClick={() => decide(p, "Rejected")}>Reject</button>
                    </div>
                  )}
                </div>
                <MealList meals={p.meals} targets={p.targets} />
                {b.notes?.length > 0 && <p className="pg-note">{b.notes.join(" ")}</p>}
              </div>
            );
          })
        )}
      </section>

      {data.waiting.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2>Waiting for the member</h2>
          </div>
          <p className="pg-note">These members have not entered their height, weight and goal yet: {data.waiting.map((m) => m.name).join(", ")}.</p>
        </section>
      )}

      {editing && <EditDialog plan={editing} busy={busy} onClose={() => setEditing(null)} onSave={(meals) => decide(editing, "Approved", meals)} />}
    </>
  );
}