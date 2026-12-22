import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import { fmtDate } from "../../utils/format";
import { fmtHour } from "../../components/CrowdHeatmap";
import "../../styles/progress.css";
import ProgressTabs from "../../components/ProgressTabs";

const sign = (n) => (n > 0 ? `+${n}` : String(n));
const vs = (cur, prev) => {
  const d = cur - prev;
  return d === 0 ? "same as last week" : `${sign(d.toLocaleString("en-IN"))} vs last week`;
};

export default function MyInsights() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    api
      .get("/me/insights")
      .then((res) => setD(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, []);

  if (error)
    return (
      <div className="panel">
        <p className="empty">
          {error} <button className="link-btn" onClick={load}>Try again</button>
        </p>
      </div>
    );
  if (!d) return <div className="splash">Loading…</div>;

  const { consistency: c, weekly: w, bestTime: bt } = d;
  const maxVisits = Math.max(...(c.weeks.length ? c.weeks : [1]), c.weekGoal);

  return (
    <>
          <ProgressTabs />
      <div className="page-head">
        <div>
          <h1>My insights</h1>
          <p>Worked out automatically from your gym visits and workout logs. Nothing to fill in.</p>
        </div>
      </div>

      <div className="stat-strip" style={{ marginBottom: 20 }}>
        <div className="stat">
          <b>{w.visits}</b>
          <span>Gym visits, last 7 days</span>
          <small>{vs(w.visits, w.prevVisits)}</small>
        </div>
        <div className="stat">
          <b>{w.workoutDays}</b>
          <span>Workouts logged</span>
          <small>{vs(w.workoutDays, w.prevWorkoutDays)}</small>
        </div>
        <div className="stat">
          <b>{w.volume.toLocaleString("en-IN")} kg</b>
          <span>Total lifted</span>
          <small>{vs(w.volume, w.prevVolume)}</small>
        </div>
        <div className="stat">
          <b>{w.prs}</b>
          <span>New records</span>
          <small>this week</small>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Consistency score</h2>
        </div>
        <div className="score-wrap">
          <div>
            <div className="score-num">
              {c.score === null ? "-" : c.score}
              {c.score !== null && <small> / 100</small>}
            </div>
            <div className="score-label">{c.label}</div>
          </div>
          <p className="score-tip">{c.tip}</p>
          {c.weeks.length > 0 && (
            <div>
              <div className="week-bars" role="img" aria-label={`Visits per week for the last ${c.weeks.length} weeks: ${c.weeks.join(", ")}`}>
                {c.weeks.map((n, i) => (
                  <div
                    key={i}
                    className={n >= c.weekGoal ? "hit" : ""}
                    style={{ height: `${Math.max(4, (n / maxVisits) * 64)}px` }}
                    title={`${n} ${n === 1 ? "visit" : "visits"}`}
                  />
                ))}
              </div>
              <div className="week-bars-cap">Visits per week, oldest to latest. Green = {c.weekGoal}+ visits.</div>
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Best time to train</h2>
        </div>
        {!bt ? (
          <p className="empty">We need a few more of your visits (and some gym history) to find your best time.</p>
        ) : (
          <p className="ins-text">
            You usually train around <strong>{fmtHour(bt.usualHour)}</strong>. That hour is <strong>{bt.level.toLowerCase()}</strong>, with about{" "}
            {bt.usualCrowd} check-ins an hour.{" "}
            {bt.betterHour !== null ? (
              <>
                Around <strong>{fmtHour(bt.betterHour)}</strong> it is about {bt.betterCrowd} an hour, roughly <strong>{bt.savingPct}% quieter</strong>.
              </>
            ) : (
              "You already train at a good time."
            )}
          </p>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>New personal records</h2>
        </div>
        {!d.hasLogs ? (
          <p className="empty">Log your lifts in My workout to unlock records and plateau alerts.</p>
        ) : d.recentPRs.length === 0 ? (
          <p className="empty">No new records in the last 2 weeks. Keep pushing.</p>
        ) : (
          <ul className="ins-list">
            {d.recentPRs.map((p, i) => (
              <li key={i}>
                <span className="pr-tag">NEW PR</span>
                <strong>{p.exercise}</strong>: {p.est1RM} kg estimated max
                <span className="ins-sub">
                  up from {p.previous} kg · {fmtDate(p.date)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {d.hasLogs && (
        <section className="panel">
          <div className="panel-head">
            <h2>Plateau alerts</h2>
          </div>
          {d.plateaus.length === 0 ? (
            <p className="empty">No plateaus detected. Your lifts are still moving.</p>
          ) : (
            <ul className="ins-list">
              {d.plateaus.map((p, i) => (
                <li key={i} className="plateau">
                  <strong>{p.exercise}</strong> has not improved for {p.daysSinceImprovement} days ({p.sessionsSince} sessions)
                  <span className="ins-sub">{p.reason}</span>
                  <span className="ins-sub">
                    <strong>Try:</strong> {p.tip}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {d.lifts.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2>Your lifts</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Exercise</th>
                  <th>Sessions</th>
                  <th>First</th>
                  <th>Best</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {d.lifts.map((l) => (
                  <tr key={l.exercise}>
                    <td>{l.exercise}</td>
                    <td>{l.sessions}</td>
                    <td>{l.first} kg</td>
                    <td>{l.best} kg</td>
                    <td className={l.change > 0 ? "pg-up" : ""}>{sign(l.change)} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pg-note">Weights are estimated 1-rep maximums: weight × (1 + reps ÷ 30), using your best set each day.</p>
        </section>
      )}
    </>
  );
}