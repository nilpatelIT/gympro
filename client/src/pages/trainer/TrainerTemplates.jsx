import { useEffect, useMemo, useState } from "react";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import Modal from "../../components/Modal";
import Field from "../../components/Field";
import ConfirmDialog from "../../components/ConfirmDialog";
import { COMMON_EXERCISES, EQUIPMENT, GOALS, LEVELS } from "../../components/PlanBuilder";
import { useLibrary } from "../../data/exercises";
import "../../styles/workout.css";
import "../../styles/templates.css";

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const byWeek = (a, b) => WEEK.indexOf(a.day) - WEEK.indexOf(b.day);
const exerciseCount = (t) => t.days.reduce((n, d) => n + d.exercises.length, 0);
const blankExercise = () => ({ name: "", sets: 3, reps: 10 });

// Create or edit one template. tpl = existing own template (edit) or a copy/blank (create).
function TemplateEditor({ tpl, onSaved, onCancel }) {
  const editing = !!tpl?._id;
  const { items } = useLibrary();
  const names = useMemo(() => [...new Set([...COMMON_EXERCISES, ...items.map((x) => x.name)])], [items]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    title: tpl?.title || "",
    description: tpl?.description || "",
    goal: tpl?.goal || "General fitness",
    level: tpl?.level || "Beginner",
    equipment: tpl?.equipment || "Gym",
  });
  const [days, setDays] = useState(
    tpl?.days?.length ? tpl.days.map((d) => ({ day: d.day, focus: d.focus || "", exercises: d.exercises.map((e) => ({ ...e })) })) : []
  );
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const unused = WEEK.filter((w) => !days.some((d) => d.day === w));

  const upDay = (day, fn) => setDays((list) => list.map((d) => (d.day === day ? fn(d) : d)));
  const addDay = (day) => setDays((list) => [...list, { day, focus: "", exercises: [blankExercise()] }].sort(byWeek));
  const setEx = (day, i, k, v) => upDay(day, (d) => ({ ...d, exercises: d.exercises.map((e, j) => (j === i ? { ...e, [k]: v } : e)) }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!days.length) return setError("Add at least one workout day");
    setBusy(true);
    const payload = {
      ...f,
      days: days.map((d) => ({ day: d.day, focus: d.focus.trim(), exercises: d.exercises.map((x) => ({ name: x.name.trim(), sets: Number(x.sets), reps: Number(x.reps) })) })),
    };
    try {
      if (editing) await api.put(`/trainer/templates/${tpl._id}`, payload);
      else await api.post("/trainer/templates", payload);
      onSaved(editing ? "Template updated" : "Template saved");
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      {error && <div className="form-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      <div className="form-grid">
        <Field label="Template name" full>
          <input value={f.title} onChange={set("title")} placeholder="e.g. Push Pull Legs, 5 days" required autoFocus />
        </Field>
        <Field label="Goal">
          <select value={f.goal} onChange={set("goal")}>{GOALS.map((g) => <option key={g}>{g}</option>)}</select>
        </Field>
        <Field label="Level">
          <select value={f.level} onChange={set("level")}>{LEVELS.map((g) => <option key={g}>{g}</option>)}</select>
        </Field>
        <Field label="Equipment">
          <select value={f.equipment} onChange={set("equipment")}>{EQUIPMENT.map((g) => <option key={g}>{g}</option>)}</select>
        </Field>
        <Field label="Short description (optional)" full>
          <input value={f.description} maxLength={200} onChange={set("description")} />
        </Field>
      </div>

      <datalist id="tpl-exercise-names">{names.map((n) => <option key={n} value={n} />)}</datalist>

      {days.map((d) => (
        <section key={d.day} className="builder-day">
          <header>
            <div className="day-head-left">
              <strong>{d.day}</strong>
              <input className="focus-input" value={d.focus} maxLength={40} onChange={(e) => upDay(d.day, (x) => ({ ...x, focus: e.target.value }))} placeholder="Focus, e.g. Push" aria-label="Day focus" />
            </div>
            <button type="button" className="link-btn danger" onClick={() => setDays((l) => l.filter((x) => x.day !== d.day))}>Remove day</button>
          </header>
          <div className="builder-ex-head"><span>Exercise</span><span>Sets</span><span>Reps</span><span /></div>
          {d.exercises.map((x, i) => (
            <div key={i} className="builder-ex">
              <input list="tpl-exercise-names" value={x.name} onChange={(e) => setEx(d.day, i, "name", e.target.value)} placeholder="Exercise name" aria-label="Exercise name" required />
              <input type="number" min="1" max="50" value={x.sets} onChange={(e) => setEx(d.day, i, "sets", e.target.value)} aria-label="Sets" required />
              <input type="number" min="1" max="1000" value={x.reps} onChange={(e) => setEx(d.day, i, "reps", e.target.value)} aria-label="Reps" required />
              <button type="button" className="icon-btn" disabled={d.exercises.length === 1} aria-label="Remove exercise" onClick={() => upDay(d.day, (y) => ({ ...y, exercises: y.exercises.filter((_, j) => j !== i) }))}>×</button>
            </div>
          ))}
          <button type="button" className="btn ghost add-ex" onClick={() => upDay(d.day, (y) => ({ ...y, exercises: [...y.exercises, blankExercise()] }))}>Add exercise</button>
        </section>
      ))}

      {unused.length > 0 && (
        <>
          <p className="muted" style={{ marginTop: 16 }}>{days.length ? "Add another day:" : "Pick the training days:"}</p>
          <div className="day-picker">
            {unused.map((w) => <button type="button" key={w} className="btn ghost" onClick={() => addDay(w)}>+ {w.slice(0, 3)}</button>)}
          </div>
        </>
      )}

      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Save template"}</button>
      </div>
    </form>
  );
}

// Pick one of the trainer's members and give them the template as their workout plan.
function AssignDialog({ tpl, onDone, onCancel }) {
  const [members, setMembers] = useState(null);
  const [memberId, setMemberId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/trainer/members", { params: { limit: 100 } }).then((r) => setMembers(r.data.data)).catch((err) => setError(errMsg(err)));
  }, []);
  const chosen = members?.find((m) => m._id === memberId);

  const assign = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/trainer/plans", { member: memberId, title: tpl.title, days: tpl.days });
      onDone(`"${tpl.title}" assigned to ${chosen?.name || "member"}`);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <form className="tp-assign" onSubmit={assign}>
      {error && <div className="form-error" role="alert">{error}</div>}
      {members === null && !error && <p className="muted">Loading your members…</p>}
      {members && members.length === 0 && <p className="muted">You have no assigned members yet.</p>}
      {members && members.length > 0 && (
        <Field label="Give this plan to">
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} required autoFocus>
            <option value="">Choose a member</option>
            {members.map((m) => <option key={m._id} value={m._id}>{m.name}{m.activePlan ? ` (has: ${m.activePlan})` : ""}</option>)}
          </select>
        </Field>
      )}
      {chosen?.activePlan && <p className="muted" style={{ margin: 0 }}>{chosen.name}'s current plan "{chosen.activePlan}" will be marked completed.</p>}
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn" disabled={busy || !memberId}>{busy ? "Assigning…" : "Assign plan"}</button>
      </div>
    </form>
  );
}

export default function TrainerTemplates() {
  const [filters, setFilters] = useState({ search: "", goal: "", level: "", equipment: "", days: "" });
  const [mineOnly, setMineOnly] = useState(false);
  const [templates, setTemplates] = useState(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [editor, setEditor] = useState(null); // { tpl }
  const [assigning, setAssigning] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [notice, showNotice] = useNotice();
  const [reload, setReload] = useState(0);

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    let alive = true;
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    const timer = setTimeout(() => {
      api.get("/trainer/templates", { params }).then((r) => alive && (setTemplates(r.data.templates), setError(""))).catch((err) => alive && setError(errMsg(err)));
    }, filters.search ? 250 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [filters, reload]);

  const shown = (templates || []).filter((t) => !mineOnly || t.mine);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Workout templates</h1>
          <p>Ready-made plans plus your own. Give one to a member in a click, or copy and change it.</p>
        </div>
        <button className="btn" onClick={() => setEditor({ tpl: null })}>New template</button>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      <div className="tp-bar">
        <input type="search" value={filters.search} onChange={set("search")} placeholder="Search templates" aria-label="Search templates" />
        <select value={filters.goal} onChange={set("goal")} aria-label="Goal"><option value="">Any goal</option>{GOALS.map((g) => <option key={g}>{g}</option>)}</select>
        <select value={filters.level} onChange={set("level")} aria-label="Level"><option value="">Any level</option>{LEVELS.map((g) => <option key={g}>{g}</option>)}</select>
        <select value={filters.days} onChange={set("days")} aria-label="Days per week"><option value="">Any days/week</option>{[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} days/week</option>)}</select>
        <select value={filters.equipment} onChange={set("equipment")} aria-label="Equipment"><option value="">Gym or home</option>{EQUIPMENT.map((g) => <option key={g}>{g}</option>)}</select>
        <label className="tp-mine"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> Mine only</label>
      </div>

      {error && <div className="form-error" role="alert" style={{ marginBottom: 12 }}>{error}</div>}
      {templates === null && !error && <div className="splash">Loading…</div>}
      {templates && <p className="tp-count">{shown.length} {shown.length === 1 ? "template" : "templates"}</p>}
      {templates && shown.length === 0 && (
        <div className="tp-empty">
          {mineOnly && !Object.values(filters).some(Boolean) ? "You have not saved any templates yet. Create one, or copy a ready-made plan." : "No template matches these filters."}
        </div>
      )}

      <div className="tp-grid">
        {shown.map((t) => (
          <article key={t._id} className={`tp-card${t.mine ? " mine" : ""}`}>
            <div className="tp-head">
              <h3>{t.title}</h3>
              {t.mine && <span className="tp-badge">Yours</span>}
            </div>
            <div className="tp-tags">
              <span className="tp-tag">{t.goal}</span><span className="tp-tag">{t.level}</span><span className="tp-tag">{t.equipment}</span>
            </div>
            {t.description && <p className="tp-desc">{t.description}</p>}
            <div className="tp-week" aria-label={`Trains on ${t.days.map((d) => d.day).join(", ")}`}>
              {WEEK.map((w) => <span key={w} className={t.days.some((d) => d.day === w) ? "on" : ""}>{w.slice(0, 1)}</span>)}
            </div>
            <div className="tp-meta">{t.daysPerWeek} days/week · {exerciseCount(t)} exercises</div>

            {openId === t._id && (
              <div className="tp-days">
                {t.days.map((d) => (
                  <div key={d.day}>
                    <strong>{d.day}{d.focus ? ` · ${d.focus}` : ""}</strong>
                    <ul>{d.exercises.map((e, i) => <li key={i}>{e.name}<span>{e.sets} × {e.reps}</span></li>)}</ul>
                  </div>
                ))}
              </div>
            )}

            <div className="tp-actions">
              <button className="btn" onClick={() => setAssigning(t)}>Assign</button>
              {t.mine ? (
                <button className="btn ghost" onClick={() => setEditor({ tpl: t })}>Edit</button>
              ) : (
                <button className="btn ghost" onClick={() => setEditor({ tpl: { ...t, _id: undefined, title: `${t.title} (copy)` } })}>Copy &amp; edit</button>
              )}
              <button className="link-btn" onClick={() => setOpenId(openId === t._id ? null : t._id)}>{openId === t._id ? "Hide exercises" : "View exercises"}</button>
              {t.mine && <button className="link-btn danger" onClick={() => setDeleting(t)}>Delete</button>}
            </div>
          </article>
        ))}
      </div>

      {editor && (
        <Modal wide title={editor.tpl?._id ? "Edit template" : editor.tpl ? "Copy template" : "New template"} onClose={() => setEditor(null)}>
          <TemplateEditor tpl={editor.tpl} onCancel={() => setEditor(null)} onSaved={(m) => { setEditor(null); showNotice(m); setReload((n) => n + 1); }} />
        </Modal>
      )}
      {assigning && (
        <Modal title={`Assign "${assigning.title}"`} onClose={() => setAssigning(null)}>
          <AssignDialog tpl={assigning} onCancel={() => setAssigning(null)} onDone={(m) => { setAssigning(null); showNotice(m); }} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete template"
          message={`Delete your template "${deleting.title}"? Plans already given to members are not affected.`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/trainer/templates/${deleting._id}`);
            setTemplates((l) => l.filter((x) => x._id !== deleting._id));
            setDeleting(null);
            showNotice("Template deleted");
          }}
        />
      )}
    </>
  );
}