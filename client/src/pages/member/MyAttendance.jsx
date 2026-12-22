import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import "../../styles/progress.css";
import Heatmap from "../../components/Heatmap";
import ProgressTabs from "../../components/ProgressTabs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const clock = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

export default function MyAttendance() {
  const now = new Date();
  const [ym, setYm] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    api
      .get("/me/attendance", { params: { month: `${ym.year}-${String(ym.month).padStart(2, "0")}` } })
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, [ym]);

  const shift = (n) => {
    const d = new Date(ym.year, ym.month - 1 + n, 1);
    setYm({ year: d.getFullYear(), month: d.getMonth() + 1 });
  };
  const isCurrent = ym.year === now.getFullYear() && ym.month === now.getMonth() + 1;

  if (error && !data)
    return (
      <div className="panel">
        <p className="empty">
          {error} <button className="link-btn" onClick={load}>Try again</button>
        </p>
      </div>
    );
  if (!data) return <div className="splash">Loading…</div>;

  const { stats } = data;
  const visited = new Map(data.days.map((d) => [d.day, d.checkIn]));
  const lead = (new Date(data.year, data.month - 1, 1).getDay() + 6) % 7;
  const inMonth = new Date(data.year, data.month, 0).getDate();
  const showingCurrent = data.year === now.getFullYear() && data.month === now.getMonth() + 1;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: inMonth }, (_, i) => i + 1)];
  const goalPct = Math.min(100, Math.round((stats.thisWeek / stats.weekGoal) * 100));

  return (
    <>
          <ProgressTabs />
      <div className="page-head">
        <div>
          <h1>My attendance</h1>
          <p>Your visits, streaks and badges</p>
        </div>
      </div>

      <div className="stat-strip" style={{ marginBottom: 20 }}>
        <div className="stat">
          <b>{stats.currentStreak}</b>
          <span>Day streak</span>
          <small>best: {stats.longestStreak} days</small>
        </div>
        <div className="stat">
          <b>{stats.weekStreak}</b>
          <span>Week streak</span>
          <small>{stats.weekGoal}+ visits a week</small>
        </div>
        <div className="stat">
          <b>{stats.thisMonth}</b>
          <span>Visits this month</span>
          <small>{stats.total} in total</small>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>This week's goal</h2>
        </div>
        <div className="week-goal">
          <strong>
            {stats.thisWeek} of {stats.weekGoal} visits
          </strong>
          <div className="pg-bar" role="img" aria-label={`${goalPct}% of the weekly goal`}>
            <div style={{ width: `${goalPct}%` }} />
          </div>
          <small className="muted-text">
            {stats.thisWeek >= stats.weekGoal ? "Goal reached. Nice work." : `${stats.weekGoal - stats.thisWeek} more to keep your week streak going.`}
          </small>
        </div>
      </section>

       <Heatmap />

      <section className="panel">
        <div className="panel-head">
          <h2>
            {MONTHS[data.month - 1]} {data.year}
          </h2>
          <div className="cal-nav">
            <button className="btn ghost" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
            <button className="btn ghost" onClick={() => shift(1)} disabled={isCurrent} aria-label="Next month">›</button>
          </div>
        </div>
        {error && <div className="form-error" style={{ margin: "0 20px 12px" }}>{error}</div>}
        <div className="cal" role="grid" aria-label={`Attendance for ${MONTHS[data.month - 1]} ${data.year}`}>
          {DOW.map((d) => (
            <div key={d} className="dow">{d}</div>
          ))}
          {cells.map((d, i) =>
            d === null ? (
              <div key={`b${i}`} className="day blank" />
            ) : (
              <div
                key={d}
                className={`day${visited.has(d) ? " visited" : ""}${showingCurrent && d === now.getDate() ? " today" : ""}${showingCurrent && d > now.getDate() ? " future" : ""}`}
                title={visited.has(d) ? `Checked in at ${clock(visited.get(d))}` : ""}
              >
                {d}
              </div>
            )
          )}
        </div>
        <p className="cal-legend">
          Green = you visited. {data.days.length} {data.days.length === 1 ? "visit" : "visits"} this month.
        </p>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Badges</h2>
        </div>
        <div className="badges">
          {stats.badges.map((b) => (
            <span key={b.id} className={`badge-chip${b.earned ? " earned" : ""}`}>
              {b.earned ? "✓ " : ""}
              {b.label}
            </span>
          ))}
        </div>
      </section>
    </>
  );
}