import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api, { errMsg } from "../services/api";
import useNotice from "../hooks/useNotice";
import "../styles/progress.css";

const tip = { background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 12, color: "var(--ink)" };
const day = (s) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const longDay = (s) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

function headline(f) {
  if (f.status === "on_track")
    return f.eta ? `At this pace you will reach ${f.goalWeight} kg around ${longDay(f.eta)}.` : `At this pace it will take over two years to reach ${f.goalWeight} kg.`;
  if (f.status === "wrong_way") return `Your weight is moving away from ${f.goalWeight} kg (${f.pacePerWeek > 0 ? "+" : ""}${f.pacePerWeek} kg a week).`;
  if (f.status === "flat") return `Your weight is steady, so ${f.goalWeight} kg needs a change in food or training.`;
  return f.message;
}

export default function WeightForecast() {
  const [f, setF] = useState(null);
  const [error, setError] = useState("");
  const [weight, setWeight] = useState("");
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [, notify] = useNotice();

  useEffect(() => {
    api
      .get("/me/weight")
      .then((res) => {
        setF(res.data);
        setGoal(res.data.goalWeight || "");
      })
      .catch((err) => setError(errMsg(err)));
  }, []);

  const send = async (call, ok) => {
    setBusy(true);
    try {
      const res = await call();
      setF(res.data);
      setGoal(res.data.goalWeight || "");
      notify(ok);
    } catch (err) {
      notify(errMsg(err), "error");
    }
    setBusy(false);
  };

  if (error) return <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>;
  if (!f) return null;

  const charted = f.series && ["on_track", "wrong_way", "flat"].includes(f.status);
  const data = charted ? f.series : f.history;

  return (
    <section className="panel wf">
      <div className="panel-head">
        <h2>Weight forecast</h2>
      </div>
      <div className="pc-body">
        <p className={`wf-head ${f.status}`}>{headline(f)}</p>
        {charted && (
          <p className="pc-note" style={{ marginTop: 0 }}>
            {f.tooFast
              ? `That is faster than is usually healthy. About ${f.betterPace} kg a week is safer and would get you there by ${longDay(f.betterEta)}.`
              : `A steady ${f.betterPace} kg a week would get you there by ${longDay(f.betterEta)}.`}
          </p>
        )}

        <div className="stat-strip" style={{ margin: "16px 0" }}>
          <div className="stat"><b>{f.current ?? "-"}</b><span>Now (kg)</span><small>latest weigh-in</small></div>
          <div className="stat"><b>{f.goalWeight ?? "-"}</b><span>Goal (kg)</span><small>set by you</small></div>
          <div className="stat">
            <b>{f.pacePerWeek !== undefined ? `${f.pacePerWeek > 0 ? "+" : ""}${f.pacePerWeek}` : "-"}</b>
            <span>Kg per week</span>
            <small>recent trend</small>
          </div>
        </div>

        {data.length >= 2 && (
          <div className="pc-chart">
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="date" tickFormatter={day} />
                <YAxis domain={["auto", "auto"]} width={42} />
                <Tooltip contentStyle={tip} labelFormatter={day} formatter={(v, n) => [`${v} kg`, n === "weight" ? "Weigh-in" : n === "pace" ? "Current pace" : "Healthy pace"]} />
                <Line type="monotone" dataKey="weight" strokeWidth={3} dot={{ r: 3 }} connectNulls />
                {charted && <Line type="monotone" dataKey="pace" className="wf-pace" strokeWidth={2} strokeDasharray="6 5" dot={false} connectNulls />}
                {charted && <Line type="monotone" dataKey="better" className="wf-better" strokeWidth={2} strokeDasharray="2 5" dot={false} connectNulls />}
              </LineChart>
            </ResponsiveContainer>
            {charted && <p className="pc-note">Solid: your weigh-ins. Long dashes: where your current pace leads. Dots: the healthy pace.</p>}
          </div>
        )}

        <div className="wf-forms">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(() => api.post("/me/weight", { weight }), "Weigh-in saved").then(() => setWeight(""));
            }}
          >
            <label htmlFor="wf-w">Today's weight (kg)</label>
            <div>
              <input id="wf-w" type="number" step="0.1" min="30" max="250" value={weight} onChange={(e) => setWeight(e.target.value)} required />
              <button className="btn" disabled={busy}>Log</button>
            </div>
          </form>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(() => api.put("/me/weight-goal", { goalWeight: goal }), "Goal saved");
            }}
          >
            <label htmlFor="wf-g">Goal weight (kg)</label>
            <div>
              <input id="wf-g" type="number" step="0.1" min="30" max="250" value={goal} onChange={(e) => setGoal(e.target.value)} />
              <button className="btn ghost" disabled={busy}>Save goal</button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}