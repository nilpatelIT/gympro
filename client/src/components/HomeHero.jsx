import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { fmtDate } from "../utils/format";
import "../styles/stage2.css";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const quiet = (req) => req.then((r) => r.data).catch(() => null); // a failed side request just hides its card

function Ring({ value, max, label }) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, max ? value / max : 0);
  return (
    <div className="hh-ring" role="img" aria-label={label}>
      <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
        <circle cx="66" cy="66" r={r} className="hh-ring-bg" />
        <circle cx="66" cy="66" r={r} className="hh-ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <div className="hh-ring-text">
        <b>{value}/{max}</b>
        <span>visits</span>
      </div>
    </div>
  );
}

// Top of the member Home: greeting, streak, weekly-goal ring, plan days left, today's workout and quick stats.
export default function HomeHero({ data, onRenew }) {
  const [x, setX] = useState({});
  useEffect(() => {
    Promise.all([quiet(api.get("/me/attendance")), quiet(api.get("/workouts/plan")), quiet(api.get("/workouts/targets")), quiet(api.get("/me/diet")), quiet(api.get("/me/coach"))]).then(
      ([att, plan, targets, diet, coach]) => setX({ att, plan: plan?.plan, targets: targets?.targets || [], diet, coach })
    );
  }, []);

  const { member, current } = data;
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const stats = x.att?.stats;
  const upcoming = current?.status === "Upcoming";

  // today's workout (or the next training day)
  const todayIdx = (new Date().getDay() + 6) % 7;
  const days = x.plan?.days || [];
  const dayAt = (i) => days.find((d) => d.day === DAYS[i % 7] && d.exercises?.length);
  const today = dayAt(todayIdx);
  let next = null;
  for (let i = 1; i <= 7 && !today && !next; i++) next = dayAt(todayIdx + i);
  const targetFor = (name) => (x.targets || []).find((t) => t.key === name.trim().toLowerCase());

  const calories = x.diet?.plan?.targets?.calories;
  const focus = x.coach?.focus?.[0];

  return (
    <>
      <div className="hh-top">
        <div>
          <div className="hh-eyebrow">{hello}</div>
          <h1 className="hh-name">{member.name.split(" ")[0]}</h1>
        </div>
        {stats && (
          <div className="hh-streak" title="Days in a row at the gym">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3 0-6 1-9z" />
            </svg>
            {stats.currentStreak > 0 ? `${stats.currentStreak} day streak` : "Start a streak"}
          </div>
        )}
      </div>

      <div className="hh-pair">
        <section className="hh-card hh-goal">
          {stats ? (
            <Ring value={stats.thisWeek} max={stats.weekGoal} label={`${stats.thisWeek} of ${stats.weekGoal} visits this week`} />
          ) : (
            <div className="hh-ring-empty">–</div>
          )}
          <div>
            <div className="hh-eyebrow">Weekly goal</div>
            <p className="hh-line">
              {stats
                ? stats.thisWeek >= stats.weekGoal
                  ? "Goal reached this week. Nice work."
                  : `${stats.weekGoal - stats.thisWeek} more ${stats.weekGoal - stats.thisWeek === 1 ? "visit" : "visits"} to hit your goal.`
                : "Your weekly visits will show here."}
            </p>
            <Link to="/member/attendance" className="hh-link">See my attendance</Link>
          </div>
        </section>

        <section className="hh-card hh-plan">
          <div className="hh-eyebrow">Membership</div>
          {current ? (
            <>
              <div className="hh-big">
                {upcoming ? "Starts soon" : current.daysLeft}
                {!upcoming && <small>{current.daysLeft === 1 ? "day left" : "days left"}</small>}
              </div>
              <p className="hh-line">{current.plan?.name} plan · {upcoming ? `starts ${fmtDate(current.startDate)}` : `ends ${fmtDate(current.endDate)}`}</p>
              {!upcoming && (
                <div className="hh-bar" role="img" aria-label={`${Math.round(current.progress * 100)}% of the membership used`}>
                  <div style={{ width: `${Math.round(current.progress * 100)}%` }} />
                </div>
              )}
              {!upcoming && current.daysLeft <= 14 && <button className="btn ghost" onClick={onRenew}>Renew now</button>}
            </>
          ) : (
            <>
              <p className="hh-line">{data.latestExpired ? `Your ${data.latestExpired.plan?.name} plan ended on ${fmtDate(data.latestExpired.endDate)}.` : "You do not have a membership yet."}</p>
              <button className="btn" onClick={onRenew}>{data.latestExpired ? "Renew now" : "Choose a plan"}</button>
            </>
          )}
        </section>
      </div>

      <section className="hh-card hh-today">
        {today ? (
          <>
            <div className="hh-eyebrow">Today · {DAYS[todayIdx]}</div>
            <h2 className="hh-title">{today.focus || "Workout day"}</h2>
            <ul className="hh-list">
              {today.exercises.slice(0, 4).map((e) => {
                const t = targetFor(e.name);
                return (
                  <li key={e.name}>
                    <span>{e.name}</span>
                    <b>{t ? `${t.targetWeight} kg × ${t.targetSets} × ${t.targetReps}` : `${e.sets} × ${e.reps}`}</b>
                  </li>
                );
              })}
            </ul>
            {today.exercises.length > 4 && <p className="hh-line">+ {today.exercises.length - 4} more</p>}
            <Link to="/member/workout" className="btn hh-start">Start workout</Link>
          </>
        ) : next ? (
          <>
            <div className="hh-eyebrow">Rest day</div>
            <h2 className="hh-title">Recover today</h2>
            <p className="hh-line">Next up: {next.day}{next.focus ? ` · ${next.focus}` : ""}.</p>
            <Link to="/member/workout" className="btn ghost">View my plan</Link>
          </>
        ) : (
          <>
            <div className="hh-eyebrow">Workout</div>
            <h2 className="hh-title">No plan yet</h2>
            <p className="hh-line">Your trainer will assign a workout plan. You can still log sets yourself.</p>
            <Link to="/member/workout" className="btn ghost">Open My workout</Link>
          </>
        )}
      </section>

      <div className="hh-tiles">
        <Link to="/member/attendance" className="hh-tile"><b>{data.visitsLast30Days}</b><span>Visits, 30 days</span></Link>
        <Link to="/member/meals" className="hh-tile"><b>{calories ? calories.toLocaleString("en-IN") : "–"}</b><span>{calories ? "Calories a day" : "Set up meal plan"}</span></Link>
        <Link to="/member/workout" className="hh-tile"><b>{x.targets?.length ?? "–"}</b><span>New targets</span></Link>
      </div>

      {x.coach && (
        <Link to="/member/coach" className="hh-card hh-coach">
          <div className="hh-eyebrow">Nova</div>
          <p>{focus ? `${focus.title}. ${focus.text}` : x.coach.headline}</p>
        </Link>
      )}
    </>
  );
}