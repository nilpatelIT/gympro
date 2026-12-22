import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import { fmtDate } from "../../utils/format";
import PlanView from "../../components/PlanView";
import { COMMON_EXERCISES } from "../../components/PlanBuilder";
import "../../styles/workout.css";
import TargetsCard from "../../components/TargetsCard";
import EmptyState from "../../components/EmptyState";

const isToday = (d) =>
  new Date(d).toDateString() === new Date().toDateString();

// One row of inputs that saves a single exercise entry.
// fixedName = exercise from the plan.
function LogForm({
  fixedName,
  defaultSets,
  defaultReps,
  defaultWeight,
  onLogged,
}) {
  const [name, setName] = useState(fixedName || "");
  const [sets, setSets] = useState(defaultSets ?? 3);
  const [reps, setReps] = useState(defaultReps ?? 10);
  const [weight, setWeight] = useState(defaultWeight ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      const res = await api.post("/workouts/logs", {
        exercise: name,
        sets: Number(sets),
        reps: Number(reps),
        weight,
      });

      if (res.data?.pr) {
        window.dispatchEvent(
          new CustomEvent("gympro:pr", {
            detail: res.data.pr,
          })
        );
      }

      if (!fixedName) setName("");

      setWeight("");
      onLogged(`Logged ${name}`);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className={`log-form${fixedName ? "" : " with-name"}`}>
        {!fixedName && (
          <label>
            Exercise
            <input
              list="my-exercise-names"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
        )}

        <label>
          Sets
          <input
            type="number"
            min="1"
            max="50"
            value={sets}
            onChange={(e) => setSets(e.target.value)}
            required
          />
        </label>

        <label>
          Reps
          <input
            type="number"
            min="1"
            max="1000"
            value={reps}
            onChange={(e) => setReps(e.target.value)}
            required
          />
        </label>

        <label>
          Weight (kg)
          <input
            type="number"
            min="0"
            max="1000"
            step="0.5"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder="optional"
          />
        </label>

        <button className="btn" disabled={busy}>
          {busy ? "…" : "Log"}
        </button>
      </div>

      {error && (
        <div
          className="form-error"
          role="alert"
          style={{ marginTop: 8 }}
        >
          {error}
        </div>
      )}
    </form>
  );
}

export default function MyWorkout() {
  const [plan, setPlan] = useState(undefined); // undefined = loading, null = no plan
  const [logs, setLogs] = useState([]);
  const [targets, setTargets] = useState([]);
  const [error, setError] = useState("");
  const [notice, showNotice] = useNotice();

  const load = () => {
    setError("");

    Promise.all([
      api.get("/workouts/plan"),
      api.get("/workouts/logs", { params: { days: 60 } }),
      api
        .get("/workouts/targets")
        .catch(() => ({ data: { targets: [] } })),
    ])
      .then(([p, l, t]) => {
        setPlan(p.data.plan);
        setLogs(l.data.logs);
        setTargets(t.data.targets);
      })
      .catch((err) => setError(errMsg(err)));
  };

  useEffect(load, []);

  const afterLog = (msg) => {
    showNotice(msg);

    api
      .get("/workouts/logs", { params: { days: 60 } })
      .then((res) => setLogs(res.data.logs))
      .catch(() => {});
  };

  const remove = async (log) => {
    try {
      await api.delete(`/workouts/logs/${log._id}`);

      setLogs((list) =>
        list.filter((l) => l._id !== log._id)
      );
    } catch (err) {
      showNotice(errMsg(err));
    }
  };

  if (error)
    return (
      <div className="panel">
        <p className="empty">
          {error}{" "}
          <button className="link-btn" onClick={load}>
            Try again
          </button>
        </p>
      </div>
    );

  if (plan === undefined)
    return <div className="splash">Loading…</div>;

  const targetFor = (name) =>
    targets.find(
      (t) => t.key === name.trim().toLowerCase()
    );

  const doneToday = (exercise) =>
    logs.find(
      (l) =>
        isToday(l.date) &&
        l.exercise.trim().toLowerCase() ===
          exercise.trim().toLowerCase()
    );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>My workout</h1>

          <p>
            {plan
              ? `${plan.title}${
                  plan.trainer?.name
                    ? ` · set by ${plan.trainer.name}`
                    : ""
                }`
              : "Your trainer's plan appears here. You can still log your own exercises below."}
          </p>
        </div>
      </div>

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}

      <datalist id="my-exercise-names">
        {COMMON_EXERCISES.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      {/* Workout Targets */}
      <TargetsCard targets={targets} />

      {plan ? (
        <section className="panel">
          <PlanView
            plan={plan}
            renderExercise={(e) => {
              const done = doneToday(e.name);
              const t = targetFor(e.name);

              return (
                <>
                  {done && (
                    <span className="done-tag">
                      ✓ Logged today: {done.sets} × {done.reps}
                      {done.weight != null
                        ? ` @ ${done.weight} kg`
                        : ""}
                    </span>
                  )}

                  {t && !done && (
                    <span className="done-tag">
                      Target: {t.targetWeight} kg × {t.targetReps}
                    </span>
                  )}

                  <LogForm
                    fixedName={e.name}
                    defaultSets={t?.targetSets ?? e.sets}
                    defaultReps={t?.targetReps ?? e.reps}
                    defaultWeight={t?.targetWeight}
                    onLogged={afterLog}
                  />
                </>
              );
            }}
          />
        </section>
      ) : (
        <section className="panel no-plan">
          <EmptyState icon="dumbbell" title="No workout plan yet">Ask your trainer to create one for you.</EmptyState>
        </section>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>Log another exercise</h2>
        </div>

        <div style={{ padding: "0 20px 20px" }}>
          <LogForm onLogged={afterLog} />
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Recent logs</h2>
        </div>

        {logs.length === 0 ? (
          <EmptyState compact icon="chart" title="Nothing logged yet">Log your first set above.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Exercise</th>
                  <th>Sets × reps</th>
                  <th>Weight</th>
                  <th />
                </tr>
              </thead>

              <tbody>
                {logs.slice(0, 30).map((l) => (
                  <tr key={l._id}>
                    <td>{fmtDate(l.date)}</td>

                    <td>{l.exercise}</td>

                    <td>
                      {l.sets} × {l.reps}
                    </td>

                    <td>
                      {l.weight != null
                        ? `${l.weight} kg`
                        : "-"}
                    </td>

                    <td className="actions">
                      <button
                        className="link-btn danger"
                        onClick={() => remove(l)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}