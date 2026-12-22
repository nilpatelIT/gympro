import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import CrowdHeatmap, { fmtRange } from "../../components/CrowdHeatmap";
import "../../styles/crowd.css";

export default function GymCrowd() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    api
      .get("/forecast/crowd")
      .then((res) => setData(res.data))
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
  if (!data) return <div className="splash">Loading…</div>;

  const now = new Date();
  const todayIdx = (now.getDay() + 6) % 7;
  const today = data.insights[todayIdx];
  const tomorrow = data.insights[(todayIdx + 1) % 7];
  const hourIdx = data.hours.indexOf(now.getHours());
  const nowLevel = hourIdx >= 0 ? data.levels[todayIdx][hourIdx] : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Gym crowd</h1>
          <p>When the gym is usually busy, so you can pick a quieter time.</p>
        </div>
      </div>

      <p className="crowd-now" role="status">
        <span className={`crowd-dot${nowLevel ? ` lvl-${nowLevel.toLowerCase()}` : ""}`} aria-hidden="true" />
        {nowLevel ? (
          <>
            Right now, usually <b>{nowLevel}</b>
          </>
        ) : (
          "Outside the usual gym hours"
        )}
      </p>

      <div className="crowd-slots">
        <div className="q">
          <span>Quietest today ({today.day})</span>
          <b>{fmtRange(today.quietestHour)}</b>
        </div>
        <div className="b">
          <span>Busiest today</span>
          <b>{fmtRange(today.busiestHour)}</b>
        </div>
        <div className="q">
          <span>Quietest tomorrow ({tomorrow.day})</span>
          <b>{fmtRange(tomorrow.quietestHour)}</b>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Week at a glance</h2>
        </div>
        <CrowdHeatmap data={data} />
      </section>
    </>
  );
}