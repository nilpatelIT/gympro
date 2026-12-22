import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import EmptyState from "./EmptyState";
import "../styles/progress.css";
import MuscleMap from "./MuscleMap";

const tip = { background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 12, color: "var(--ink)" };
const shortDate = (s) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const k = (v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : v);

// 12 weeks x 7 days, Monday first. A filled square is a day with a gym visit.
function VisitCalendar({ days }) {
  const set = new Set(days);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 77);
  const cells = Array.from({ length: 84 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = d.toLocaleDateString("en-CA");
    return { key, cls: d > today ? "f" : set.has(key) ? "on" : "" };
  });
  return (
    <div className="vc" role="img" aria-label={`${days.length} gym visits in the last 12 weeks`}>
      {cells.map((c) => (
        <i key={c.key} title={c.key} className={c.cls} />
      ))}
    </div>
  );
}

export default function ProgressCharts({ data }) {
  const [pick, setPick] = useState(0);
  const { lifts, weeklyVolume, visitDays, summary } = data;

  if (!lifts.length && !summary.sessions && !visitDays.length) {
    return (
      <EmptyState icon="chart" title="No progress yet">
        Logged workouts and gym visits will show up here.
      </EmptyState>
    );
  }
  const lift = lifts[Math.min(pick, lifts.length - 1)];

  return (
    <div className="pc">
      <div className="stat-strip">
        <div className="stat"><b>{summary.sessions}</b><span>Workout days</span><small>last 120 days</small></div>
        <div className="stat"><b>{visitDays.length}</b><span>Gym visits</span><small>last 12 weeks</small></div>
        <div className="stat"><b>{k(summary.totalVolume)}</b><span>Kg lifted</span><small>last 8 weeks</small></div>
        <div className="stat"><b>{lifts.length}</b><span>Lifts tracked</span><small>2+ sessions each</small></div>
      </div>

      <section className="panel">
        <div className="panel-head"><h2>Lift progress</h2></div>
        {lift ? (
          <div className="pc-body">
            <div className="pc-chips" role="group" aria-label="Choose a lift">
              {lifts.map((l, i) => (
                <button key={l.exercise} type="button" className="pc-chip" aria-pressed={i === pick} onClick={() => setPick(i)}>
                  {l.exercise}
                </button>
              ))}
            </div>
            <div className="pc-chart">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={lift.points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} />
                  <YAxis domain={["auto", "auto"]} width={42} />
                  <Tooltip contentStyle={tip} labelFormatter={shortDate} formatter={(v) => [`${v} kg`, "Est. 1RM"]} />
                  <Line type="monotone" dataKey="e1rm" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="pc-note">
              Best set {lift.best} kg · estimated 1RM {lift.change >= 0 ? "+" : ""}
              {lift.change} kg over {lift.points.length} sessions. Estimated one-rep max uses the Epley formula, so it is a guide, not a tested max.
            </p>
          </div>
        ) : (
          <EmptyState compact icon="dumbbell" title="Not enough lifts yet">Log the same lift on two different days to see a line.</EmptyState>
        )}
      </section>

      <div className="pc-two">
        {data.muscles && <MuscleMap muscles={data.muscles} />}
        <section className="panel">
          <div className="panel-head"><h2>Weekly volume</h2></div>
          <div className="pc-body pc-chart">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={weeklyVolume} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="week" />
                <YAxis width={42} tickFormatter={k} />
                <Tooltip contentStyle={tip} cursor={{ fill: "transparent" }} formatter={(v) => [`${v.toLocaleString("en-IN")} kg`, "Volume"]} />
                <Bar dataKey="volume" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <p className="pc-note">Volume is sets × reps × weight, added up per week.</p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Gym visits</h2></div>
          <div className="pc-body">
            <VisitCalendar days={visitDays} />
            <p className="pc-note">Last 12 weeks, Monday at the top. A bright square is a day with a visit.</p>
          </div>
        </section>
      </div>
    </div>
  );
}