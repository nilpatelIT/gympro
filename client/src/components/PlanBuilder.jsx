import { useState } from "react";
import api, { errMsg } from "../services/api";
import { inputDate, todayInput } from "../utils/format";
import Field from "./Field";
import "../styles/workout.css";

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const byWeek = (a, b) => WEEK.indexOf(a.day) - WEEK.indexOf(b.day);

export const GOALS = ["Fat loss", "Muscle gain", "Strength", "General fitness"];
export const LEVELS = ["Beginner", "Intermediate", "Advanced"];
export const EQUIPMENT = ["Gym", "Home"];

export const COMMON_EXERCISES = [
  "Barbell Squat", "Goblet Squat", "Bodyweight Squat", "Leg Press", "Leg Extension", "Lunges", "Romanian Deadlift", "Deadlift",
  "Leg Curl", "Calf Raise", "Glute Bridge",
  "Bench Press", "Incline Dumbbell Press", "Chest Fly", "Push-ups", "Overhead Press", "Dumbbell Shoulder Press", "Lateral Raise",
  "Pull-ups", "Lat Pulldown", "Barbell Row", "Seated Cable Row", "Face Pull",
  "Bicep Curl", "Hammer Curl", "Tricep Pushdown", "Skull Crusher", "Dips",
  "Plank (seconds)", "Crunches", "Hanging Leg Raise", "Mountain Climbers", "Burpees", "Jumping Jacks",
  "Treadmill (minutes)", "Cycling (minutes)",
];

const blankExercise = () => ({ name: "", sets: 3, reps: 10 });

// Create or edit a workout plan for one member. Shown inside a <Modal wide>.
//   plan    = existing plan to edit
//   prefill = { title, days } copied from a template (creates a NEW plan, trainer can tweak first)
export default function PlanBuilder({ memberId, plan, prefill, onSaved, onCancel }) {
  const isEdit = !!plan;
  const source = plan || prefill;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(source?.title || "");
  const [startDate, setStartDate] = useState(plan?.startDate ? inputDate(plan.startDate) : todayInput());
  const [endDate, setEndDate] = useState(plan?.endDate ? inputDate(plan.endDate) : "");
  const [days, setDays] = useState(
    source?.days?.length
      ? source.days.map((d) => ({ day: d.day, focus: d.focus || "", exercises: d.exercises.map((e) => ({ ...e })) }))
      : []
  );
  const [saveTpl, setSaveTpl] = useState(false);
  const [tplGoal, setTplGoal] = useState("General fitness");
  const [tplLevel, setTplLevel] = useState("Beginner");
  const [tplEquip, setTplEquip] = useState("Gym");

  const unusedDays = WEEK.filter((w) => !days.some((d) => d.day === w));

  const addDay = (day) => setDays((list) => [...list, { day, focus: "", exercises: [blankExercise()] }].sort(byWeek));
  const removeDay = (day) => setDays((list) => list.filter((d) => d.day !== day));
  const changeDay = (from, to) => setDays((list) => list.map((d) => (d.day === from ? { ...d, day: to } : d)).sort(byWeek));
  const setFocus = (day, focus) => setDays((list) => list.map((d) => (d.day === day ? { ...d, focus } : d)));
  const addExercise = (day) =>
    setDays((list) => list.map((d) => (d.day === day ? { ...d, exercises: [...d.exercises, blankExercise()] } : d)));
  const removeExercise = (day, i) =>
    setDays((list) => list.map((d) => (d.day === day ? { ...d, exercises: d.exercises.filter((_, k) => k !== i) } : d)));
  const setExercise = (day, i, key, value) =>
    setDays((list) =>
      list.map((d) =>
        d.day === day ? { ...d, exercises: d.exercises.map((e, k) => (k === i ? { ...e, [key]: value } : e)) } : d
      )
    );

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (days.length === 0) return setError("Add at least one workout day");
    if (days.some((d) => d.exercises.length === 0)) return setError("Every day needs at least one exercise");

    setBusy(true);
    const cleanDays = days.map((d) => ({
      day: d.day,
      focus: d.focus.trim(),
      exercises: d.exercises.map((x) => ({ name: x.name, sets: Number(x.sets), reps: Number(x.reps) })),
    }));
    const payload = { title, startDate, endDate: endDate || (isEdit ? "" : undefined), days: cleanDays };
    try {
      if (isEdit) await api.put(`/trainer/plans/${plan._id}`, payload);
      else await api.post("/trainer/plans", { ...payload, member: memberId });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
      return;
    }

    // the plan is saved; saving the template is a bonus and must not undo it
    let msg = isEdit ? "Workout plan updated" : "Workout plan assigned";
    if (saveTpl) {
      try {
        await api.post("/trainer/templates", { title, goal: tplGoal, level: tplLevel, equipment: tplEquip, days: cleanDays });
        msg += " and saved as a template";
      } catch (err) {
        msg += `, but the template was not saved: ${errMsg(err)}`;
      }
    }
    onSaved(msg);
  };

  return (
    <form onSubmit={submit}>
      {error && (
        <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div className="form-grid">
        <Field label="Plan title" full>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Fat loss, 4 days" required autoFocus />
        </Field>
        <Field label="Starts">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </Field>
        <Field label="Ends (optional)">
          <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
      </div>

      <datalist id="exercise-names">
        {COMMON_EXERCISES.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      {days.map((d) => (
        <section key={d.day} className="builder-day">
          <header>
            <div className="day-head-left">
              <select className="day-select" value={d.day} onChange={(e) => changeDay(d.day, e.target.value)} aria-label="Day of the week">
                {[d.day, ...unusedDays].sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b)).map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
              <input
                className="focus-input"
                value={d.focus}
                maxLength={40}
                onChange={(e) => setFocus(d.day, e.target.value)}
                placeholder="Focus, e.g. Push"
                aria-label="Day focus"
              />
            </div>
            <button type="button" className="link-btn danger" onClick={() => removeDay(d.day)}>
              Remove day
            </button>
          </header>
          <div className="builder-ex-head">
            <span>Exercise</span>
            <span>Sets</span>
            <span>Reps</span>
            <span />
          </div>
          {d.exercises.map((x, i) => (
            <div key={i} className="builder-ex">
              <input
                list="exercise-names"
                value={x.name}
                onChange={(e) => setExercise(d.day, i, "name", e.target.value)}
                placeholder="Exercise name"
                aria-label="Exercise name"
                required
              />
              <input type="number" min="1" max="50" value={x.sets} onChange={(e) => setExercise(d.day, i, "sets", e.target.value)} aria-label="Sets" required />
              <input type="number" min="1" max="1000" value={x.reps} onChange={(e) => setExercise(d.day, i, "reps", e.target.value)} aria-label="Reps" required />
              <button
                type="button"
                className="icon-btn"
                onClick={() => removeExercise(d.day, i)}
                disabled={d.exercises.length === 1}
                aria-label="Remove exercise"
              >
                ×
              </button>
            </div>
          ))}
          <button type="button" className="btn ghost add-ex" onClick={() => addExercise(d.day)}>
            Add exercise
          </button>
        </section>
      ))}

      {unusedDays.length > 0 && (
        <>
          <p className="muted" style={{ marginTop: 16 }}>
            {days.length === 0 ? "Pick the days this member trains:" : "Add another day:"}
          </p>
          <div className="day-picker">
            {unusedDays.map((w) => (
              <button type="button" key={w} className="btn ghost" onClick={() => addDay(w)}>
                + {w.slice(0, 3)}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="tpl-save">
        <label className="tpl-check">
          <input type="checkbox" checked={saveTpl} onChange={(e) => setSaveTpl(e.target.checked)} />
          Also save this as a reusable template
        </label>
        {saveTpl && (
          <div className="form-grid">
            <Field label="Goal">
              <select value={tplGoal} onChange={(e) => setTplGoal(e.target.value)}>
                {GOALS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </Field>
            <Field label="Level">
              <select value={tplLevel} onChange={(e) => setTplLevel(e.target.value)}>
                {LEVELS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </Field>
            <Field label="Equipment">
              <select value={tplEquip} onChange={(e) => setTplEquip(e.target.value)}>
                {EQUIPMENT.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </Field>
          </div>
        )}
      </div>

      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : isEdit ? "Save changes" : "Assign plan"}
        </button>
      </div>
    </form>
  );
}