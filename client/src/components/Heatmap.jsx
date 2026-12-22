import { useEffect, useRef, useState } from "react";
import api, { errMsg } from "../services/api";
import "../styles/stage4.css";

const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const LEVEL_TEXT = ["No activity", "Visited", "Visited and logged a workout", "Big session (5+ exercises logged)"];

// level 0 none, 1 visited (or logged without a check-in), 2 visited + logged, 3 visited + 5 or more exercises logged
const levelOf = (d) => {
  if (!d) return 0;
  if (!d.visited) return d.exercises > 0 ? 1 : 0;
  if (d.exercises >= 5) return 3;
  return d.exercises >= 1 ? 2 : 1;
};

// GitHub-style activity grid for the last 17 weeks. Rows are Monday to Sunday, columns are weeks.
export default function Heatmap() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const scroller = useRef(null);

  const load = () => {
    setError("");
    api
      .get("/me/attendance/heatmap", { params: { weeks: 17 } })
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, []);

  // start scrolled to the newest week on narrow screens
  useEffect(() => {
    if (data && scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [data]);

  if (error)
    return (
      <section className="panel">
        <p className="empty">
          {error} <button className="link-btn" onClick={load}>Try again</button>
        </p>
      </section>
    );
  if (!data) return null;

  const byDay = new Map(data.days.map((d) => [d.date, d]));
  const start = parseKey(data.from);
  const today = new Date();
  const todayKey = keyOf(today);
  const cells = [];
  const months = [];
  for (let w = 0; w < data.weeks; w++) {
    const monday = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7);
    const prev = w ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + (w - 1) * 7) : null;
    months.push(!prev || prev.getMonth() !== monday.getMonth() ? monday.toLocaleDateString("en-IN", { month: "short" }) : "");
    for (let r = 0; r < 7; r++) {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + r);
      const k = keyOf(day);
      const info = byDay.get(k);
      const future = day > today && k !== todayKey;
      const level = levelOf(info);
      const label = day.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
      const detail = info ? `${info.visited ? "visited" : "no check-in"}${info.exercises ? `, ${info.exercises} ${info.exercises === 1 ? "exercise" : "exercises"} logged` : ""}` : "no activity";
      cells.push(<span key={k} className={`hm-cell l${level}${future ? " future" : ""}${k === todayKey ? " today" : ""}`} title={`${label}: ${detail}`} />);
    }
  }

  const visitDays = data.days.filter((d) => d.visited).length;
  const workoutDays = data.days.filter((d) => d.exercises > 0).length;
  const perWeek = new Map();
  data.days.forEach((d) => {
    if (!d.visited) return;
    const day = parseKey(d.date);
    const monday = new Date(day.getFullYear(), day.getMonth(), day.getDate() - ((day.getDay() + 6) % 7));
    const wk = keyOf(monday);
    perWeek.set(wk, (perWeek.get(wk) || 0) + 1);
  });
  const best = Math.max(0, ...perWeek.values());

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Activity</h2>
        <span className="hm-sub">Last {data.weeks} weeks</span>
      </div>
      <div className="hm-wrap">
        <div className="hm-scroll" ref={scroller}>
          <div className="hm" style={{ "--weeks": data.weeks }}>
            <div className="hm-months" aria-hidden="true">
              {months.map((m, i) => (
                <span key={i}>{m}</span>
              ))}
            </div>
            <div className="hm-body">
              <div className="hm-dow" aria-hidden="true">
                <span>Mon</span>
                <span />
                <span>Wed</span>
                <span />
                <span>Fri</span>
                <span />
                <span />
              </div>
              <div className="hm-grid" role="img" aria-label={`${visitDays} visit days and ${workoutDays} workout days in the last ${data.weeks} weeks`}>
                {cells}
              </div>
            </div>
          </div>
        </div>
        <div className="hm-legend">
          <span>Less</span>
          {LEVEL_TEXT.map((t, i) => (
            <span key={i} className={`hm-cell l${i}`} title={t} />
          ))}
          <span>More</span>
        </div>
        <p className="hm-sum">
          <b>{visitDays}</b> visit {visitDays === 1 ? "day" : "days"} · <b>{workoutDays}</b> {workoutDays === 1 ? "day" : "days"} with a logged workout
          {best > 0 && (
            <>
              {" "}· best week <b>{best}</b> {best === 1 ? "visit" : "visits"}
            </>
          )}
        </p>
        <p className="hm-key">Lightest square = visited. Brighter = you also logged a workout. Brightest = 5 or more exercises logged.</p>
      </div>
    </section>
  );
}