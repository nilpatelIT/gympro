import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg } from "../../services/api";
import "../../styles/progress.css";
import "../../styles/coach.css";

const BADGE = { "Strong week": "active", "On track": "active", Slipping: "warn", "Back to it": "warn", "Getting started": "inactive" };
const LINK = { workout: { to: "/member/workout", label: "Open My workout" }, renew: { to: "/member", label: "Go to Home to renew" } };
const days = (n) => (n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`);

export default function MyCoach() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    api
      .get("/me/coach")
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

  const n = d.numbers;
  const maxDays = Math.max(...d.balance.map((b) => b.days), 1);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Nova</h1>
          <p>Your week in review, worked out from your own gym visits and workout logs. Nothing to fill in.</p>
        </div>
      </div>

      <section className="panel coach-hero">
        <span className={`badge ${BADGE[d.level]}`} style={{ alignSelf: "flex-start" }}>{d.level}</span>
        <h2>{d.headline}</h2>
        <p>{d.summary}</p>
      </section>

      <div className="stat-strip" style={{ margin: "20px 0" }}>
        <div className="stat">
          <b>{n.visits} / {n.goal}</b>
          <span>Gym visits, last 7 days</span>
          <small>weekly goal</small>
        </div>
        <div className="stat">
          <b>{n.workoutDays}</b>
          <span>Workouts logged</span>
          <small>last 7 days</small>
        </div>
        <div className="stat">
          <b>{n.volume.toLocaleString("en-IN")} kg</b>
          <span>Total lifted</span>
          <small>last 7 days</small>
        </div>
        <div className="stat">
          <b>{n.consistency === null ? "-" : n.consistency}</b>
          <span>Consistency score</span>
          <small>{n.consistencyLabel}</small>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>What went well</h2>
        </div>
        {d.wins.length === 0 ? (
          <p className="empty">Nothing to celebrate yet this week. One good session changes that.</p>
        ) : (
          <ul className="coach-list wins">
            {d.wins.map((w, i) => (
              <li key={i}>
                <strong>{w.title}</strong>
                <span>{w.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Focus for this week</h2>
        </div>
        {d.focus.length === 0 ? (
          <p className="empty">You are on top of everything. Keep doing what you are doing.</p>
        ) : (
          <ul className="coach-list focus">
            {d.focus.map((f, i) => (
              <li key={i}>
                <strong>{f.title}</strong>
                <span>{f.text}</span>
                {f.action && LINK[f.action] && <Link to={LINK[f.action].to}>{LINK[f.action].label}</Link>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Train next</h2>
        </div>
        {d.nextUp ? (
          <div className="coach-next">
            <b>{d.nextUp.group}</b>
            <span>
              Last trained {days(d.nextUp.lastDaysAgo)}.
              {d.nextUp.exercises.length > 0 && ` You usually do: ${d.nextUp.exercises.join(", ")}.`}
            </span>
          </div>
        ) : (
          <p className="empty">{d.hasLogs ? "You have trained every muscle group recently. Pick what feels best." : "Log your lifts in My workout and the coach will suggest what to train next."}</p>
        )}
      </section>

      {d.balance.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2>Muscle balance, last 2 weeks</h2>
          </div>
          {d.balance.map((b) => (
            <div key={b.group} className="bal-row">
              <strong>{b.group}</strong>
              <div className="bal-track" role="img" aria-label={`${b.group}: ${b.days} sessions in the last 14 days`}>
                <div className="bal-fill" style={{ width: `${(b.days / maxDays) * 100}%` }} />
              </div>
              <small>
                {b.days} {b.days === 1 ? "session" : "sessions"} · last {days(b.lastDaysAgo)}
              </small>
            </div>
          ))}
          <p className="pg-note" style={{ padding: "8px 20px 16px", margin: 0 }}>Muscle groups are matched from exercise names, so unusual names may not be counted.</p>
        </section>
      )}

      {d.projections.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2>Where your lifts are heading</h2>
          </div>
          <ul className="coach-proj">
            {d.projections.map((p) => (
              <li key={p.exercise}>
                <strong>{p.exercise}</strong>: about {p.projected} kg estimated max in 4 weeks
                <span className="ins-sub">
                  now {p.current} kg, gaining about {p.perWeek} kg a week over your last {p.sessions} sessions
                </span>
              </li>
            ))}
          </ul>
          <p className="pg-note" style={{ padding: "0 20px 16px", margin: 0 }}>
            A straight-line trend on your estimated max, capped at +12%. It only holds if you keep training like this, so treat it as a guide, not a promise.
          </p>
        </section>
      )}
    </>
  );
}