import { useEffect, useState } from "react";
import api, { errMsg } from "../services/api";
import ConfirmDialog from "./ConfirmDialog";
import { EQUIPMENT, GOALS, LEVELS } from "./PlanBuilder";
import "../styles/workout.css";

const exerciseCount = (t) => t.days.reduce((n, d) => n + d.exercises.length, 0);

// Pick a ready-made (or saved) template for a member. Shown inside a <Modal wide>.
//   onAssigned(msg)   plan created straight from the template
//   onCustomize(tpl)  open the builder pre-filled with the template
//   onScratch()       open an empty builder
export default function TemplatePicker({ memberId, hasActivePlan, onAssigned, onCustomize, onScratch }) {
  const [filters, setFilters] = useState({ search: "", goal: "", level: "", equipment: "", days: "" });
  const [templates, setTemplates] = useState(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    let alive = true;
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    const timer = setTimeout(
      () => {
        api
          .get("/trainer/templates", { params })
          .then((res) => {
            if (!alive) return;
            setTemplates(res.data.templates);
            setError("");
          })
          .catch((err) => alive && setError(errMsg(err)));
      },
      filters.search ? 250 : 0
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [filters]);

  const assign = async (t) => {
    setBusyId(t._id);
    setError("");
    try {
      await api.post("/trainer/plans", { member: memberId, title: t.title, days: t.days });
      onAssigned(`"${t.title}" assigned`);
    } catch (err) {
      setError(errMsg(err));
      setBusyId(null);
    }
  };

  const filtered = Object.values(filters).some(Boolean);

  return (
    <>
      <div className="tpl-top-row">
        <p className="muted" style={{ margin: 0 }}>
          Pick a ready-made plan. Assign it as it is, or customize it first.
          {hasActivePlan && " The member's current plan will be marked completed."}
        </p>
        <button type="button" className="btn ghost" onClick={onScratch}>
          Start from scratch
        </button>
      </div>

      <div className="tpl-filters">
        <input type="search" value={filters.search} onChange={set("search")} placeholder="Search templates" aria-label="Search templates" />
        <select value={filters.goal} onChange={set("goal")} aria-label="Goal">
          <option value="">Any goal</option>
          {GOALS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select value={filters.level} onChange={set("level")} aria-label="Level">
          <option value="">Any level</option>
          {LEVELS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select value={filters.days} onChange={set("days")} aria-label="Days per week">
          <option value="">Any days/week</option>
          {[2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n} days/week
            </option>
          ))}
        </select>
        <select value={filters.equipment} onChange={set("equipment")} aria-label="Equipment">
          <option value="">Gym or home</option>
          {EQUIPMENT.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="form-error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      {templates === null && !error && <p className="empty">Loading templates…</p>}
      {templates && templates.length === 0 && (
        <p className="empty">
          {filtered
            ? "No template matches these filters. Try removing one, or start from scratch."
            : "No templates yet. Ask the admin to run `npm run seed:templates`, or start from scratch."}
        </p>
      )}

      <div className="tpl-list">
        {(templates || []).map((t) => (
          <article key={t._id} className="tpl-card">
            <div className="tpl-title-row">
              <h3>{t.title}</h3>
              {t.mine && <span className="badge active">Yours</span>}
            </div>
            <div className="tpl-tags">
              <span className="tpl-tag">{t.goal}</span>
              <span className="tpl-tag">{t.level}</span>
              <span className="tpl-tag">{t.equipment}</span>
              <span className="tpl-tag">{t.daysPerWeek} days/week</span>
              <span className="tpl-tag">{exerciseCount(t)} exercises</span>
            </div>
            {t.description && <p className="tpl-desc">{t.description}</p>}

            {openId === t._id && (
              <div className="tpl-preview">
                {t.days.map((d) => (
                  <div key={d.day}>
                    <strong>
                      {d.day}
                      {d.focus ? ` · ${d.focus}` : ""}
                    </strong>
                    <ul>
                      {d.exercises.map((e, i) => (
                        <li key={i}>
                          {e.name} <span className="ex-target">{e.sets} × {e.reps}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            <div className="tpl-actions">
              <button type="button" className="btn" onClick={() => assign(t)} disabled={busyId !== null}>
                {busyId === t._id ? "Assigning…" : "Assign"}
              </button>
              <button type="button" className="btn ghost" onClick={() => onCustomize(t)} disabled={busyId !== null}>
                Customize
              </button>
              <button type="button" className="link-btn" onClick={() => setOpenId(openId === t._id ? null : t._id)}>
                {openId === t._id ? "Hide exercises" : "View exercises"}
              </button>
              {t.mine && (
                <button type="button" className="link-btn danger" onClick={() => setDeleting(t)}>
                  Delete
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {deleting && (
        <ConfirmDialog
          title="Delete template"
          message={`Delete your template "${deleting.title}"? Plans already given to members are not affected.`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/trainer/templates/${deleting._id}`);
            setTemplates((list) => list.filter((x) => x._id !== deleting._id));
            setDeleting(null);
          }}
        />
      )}
    </>
  );
}