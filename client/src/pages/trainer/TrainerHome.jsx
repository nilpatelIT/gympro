import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg } from "../../services/api";
import { fmtDate } from "../../utils/format";
import EmptyState from "../../components/EmptyState";
import "../../styles/trainerhome.css";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

function Todo({ to, count, label, hint }) {
  return (
    <Link to={to} className={`th-todo${count > 0 ? " hot" : ""}`}>
      <b>{count}</b>
      <span>
        <strong>{label}</strong>
        <small>{count > 0 ? hint : "All clear"}</small>
      </span>
      <i aria-hidden="true">→</i>
    </Link>
  );
}

function Watch({ title, block, icon, empty, note }) {
  return (
    <section className="panel">
      <div className="panel-head th-head">
        <h2>{title}</h2>
        <span className="th-count">{block.count}</span>
      </div>
      {block.items.length === 0 ? (
        <EmptyState compact icon={icon} title={empty} />
      ) : (
        <ul className="th-list">
          {block.items.map((m) => (
            <li key={m._id}>
              <Link to={`/trainer/members/${m._id}`}>
                <span className="th-name">{m.name}</span>
                <span className="th-note">{note(m)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function TrainerHome() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    api
      .get("/trainer/summary")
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

  const waiting = d.pending.suggestions + d.pending.mealPlans;
  const days = (n) => (n === 0 ? "ends today" : `${n} ${n === 1 ? "day" : "days"} left`);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>
            {greeting()}, {d.trainerName.split(" ")[0]}
          </h1>
          <p>Here is what needs you today.</p>
        </div>
        <Link to="/trainer/members" className="btn ghost">All my members</Link>
      </div>

      <div className="stat-strip" style={{ marginBottom: 20 }}>
        <div className="stat"><b>{d.totals.members}</b><span>My members</span><small>assigned to you</small></div>
        <div className="stat"><b>{d.totals.active}</b><span>Active now</span><small>valid membership</small></div>
        <div className="stat"><b>{d.totals.visitsThisWeek}</b><span>Visits this week</span><small>last 7 days</small></div>
        <div className="stat"><b>{waiting}</b><span>Waiting for you</span><small>approvals pending</small></div>
      </div>

      <div className="th-todos">
        <Todo to="/trainer/suggestions" count={d.pending.suggestions} label="AI lift suggestions" hint="Approve, edit or reject" />
        <Todo to="/trainer/meal-plans" count={d.pending.mealPlans} label="Meal plans" hint="Review before members see them" />
      </div>

      <div className="th-watch">
        <Watch title="Expiring this week" block={d.expiring} icon="calendar" empty="Nobody is expiring soon" note={(m) => days(m.daysLeft)} />
        <Watch title="No workout plan" block={d.noPlan} icon="dumbbell" empty="Everyone has a plan" note={() => "Assign a plan"} />
        <Watch
          title="Missed 2 weeks"
          block={d.inactive}
          icon="users"
          empty="Everyone is showing up"
          note={(m) => (m.lastVisit ? `Last visit ${fmtDate(m.lastVisit)}` : "Never visited")}
        />
      </div>
    </>
  );
}