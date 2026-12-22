import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { fmtDate } from "../utils/format";
import ExerciseThumb from "./ExerciseThumb";
import { fmtRange } from "./CrowdHeatmap";
import "../styles/stage2.css";
import "../styles/home.css";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const QUICK = ["Bodyweight Squat", "Push-ups", "Mountain Climbers", "Plank (seconds)"];
const quiet = (req) => req.then((r) => r.data).catch(() => null); // a failed side request just hides its card
const iso = (d) => d.toLocaleDateString("en-CA");

export default function HomeFront({ data, onRenew }) {
  const [x, setX] = useState({});
  useEffect(() => {
    Promise.all([
      quiet(api.get("/me/attendance")),
      quiet(api.get("/me/attendance/heatmap?weeks=2")),
      quiet(api.get("/workouts/plan")),
      quiet(api.get("/me/diet")),
      quiet(api.get("/me/coach")),
      quiet(api.get("/forecast/crowd")),
    ]).then(([att, heat, plan, diet, coach, crowd]) => setX({ att, heat, plan: plan?.plan, diet, coach, crowd }));
  }, []);

  const { member, current } = data;
  const now = new Date();
  const hour = now.getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const stats = x.att?.stats;
  const upcoming = current?.status === "Upcoming";

  // today's workout, or the next training day
  const todayIdx = (now.getDay() + 6) % 7;
  const days = x.plan?.days || [];
  const dayAt = (i) => days.find((d) => d.day === DAYS[i % 7] && d.exercises?.length);
  const today = dayAt(todayIdx);
  let next = null;
  for (let i = 1; i <= 7 && !today && !next; i++) next = dayAt(todayIdx + i);

  // this week, Monday first
  const visited = new Set((x.heat?.days || []).filter((d) => d.visited).map((d) => d.date));
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayIdx);
  const week = LETTERS.map((l, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return { l, key: iso(d), isToday: i === todayIdx, future: i > todayIdx, done: visited.has(iso(d)), date: d.getDate() };
  });

  // gym right now
  const c = x.crowd;
  const hourIdx = c ? c.hours.indexOf(hour) : -1;
  const nowLevel = c && hourIdx >= 0 ? c.levels[todayIdx][hourIdx] : null;
  const quietHour = c?.insights?.[todayIdx]?.quietestHour;

  // a meal idea that fits the time of day
  const meals = x.diet?.plan?.meals || [];
  const want = hour < 11 ? "breakfast" : hour < 16 ? "lunch" : hour < 19 ? "snack" : "dinner";
  const meal = meals.find((m) => String(m.type).toLowerCase().includes(want)) || meals[0];

  const focus = x.coach?.focus?.[0];

  return (
    <div className="hf">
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

      <section className="hf-today">
        {today ? (
          <>
            <div className="hh-eyebrow">Today · {DAYS[todayIdx]}</div>
            <h2>{today.focus || "Workout day"}</h2>
            <div className="hf-thumbs">
              {today.exercises.slice(0, 4).map((e) => (
                <div key={e.name} className="hf-thumb">
                  <ExerciseThumb name={e.name} size={72} />
                  <span>{e.name}</span>
                </div>
              ))}
            </div>
            <p className="hh-line">
              {today.exercises.length} exercises · about {Math.max(20, today.exercises.length * 8)} minutes
            </p>
            <Link to="/member/workout" className="btn hf-cta">Start workout</Link>
          </>
        ) : next ? (
          <>
            <div className="hh-eyebrow">Rest day</div>
            <h2>Recover today</h2>
            <p className="hh-line">Next up: {next.day}{next.focus ? ` · ${next.focus}` : ""}.</p>
            <Link to="/member/workout" className="btn ghost">View my plan</Link>
          </>
        ) : (
          <>
            <div className="hh-eyebrow">Workout</div>
            <h2>No plan yet</h2>
            <p className="hh-line">Your trainer will assign a plan. You can still log sets yourself.</p>
            <Link to="/member/workout" className="btn ghost">Open My workout</Link>
          </>
        )}
      </section>

      <section className="hf-week" aria-label="This week">
        <div className="hf-week-head">
          <span className="hh-eyebrow">Your week</span>
          {stats && (
            <b>
              {stats.thisWeek}/{stats.weekGoal} visits
            </b>
          )}
        </div>
        <div className="hf-days">
          {week.map((d) => (
            <div key={d.key} className={`hf-day${d.done ? " done" : ""}${d.isToday ? " today" : ""}${d.future ? " future" : ""}`} title={d.key}>
              <span>{d.l}</span>
              <i>{d.done ? "✓" : d.date}</i>
            </div>
          ))}
        </div>
      </section>

      {c && (
        <Link to="/member/crowd" className="hf-now">
          <span className={`crowd-dot${nowLevel ? ` lvl-${nowLevel.toLowerCase()}` : ""}`} aria-hidden="true" />
          <span>
            {nowLevel ? (
              <>
                Gym is usually <b>{nowLevel}</b> right now
              </>
            ) : (
              "Outside the usual gym hours"
            )}
            {quietHour != null && <small>Quietest today: {fmtRange(quietHour)}</small>}
          </span>
          <i aria-hidden="true">→</i>
        </Link>
      )}

      <div className="hf-section-head">
        <h2>Explore</h2>
      </div>
      <div className="hf-explore">
        <article className="hf-card hf-quick">
          <span className="hf-tag">15 min</span>
          <h3>Quick circuit</h3>
          <div className="hf-mini">
            {QUICK.map((n) => (
              <ExerciseThumb key={n} name={n} size={44} />
            ))}
          </div>
          <p>3 rounds. 45 seconds on, 15 seconds rest. No equipment.</p>
        </article>

        {meal && (
          <Link to="/member/meals" className="hf-card hf-meal">
            <span className="hf-tag">{meal.type}</span>
            <h3>Meal idea</h3>
            <p className="clamp">{meal.items}</p>
            <small>{meal.calories} kcal · {meal.protein} g protein</small>
          </Link>
        )}

        {quietHour != null && (
          <Link to="/member/crowd" className="hf-card hf-crowd">
            <span className="hf-tag">Today</span>
            <h3>Quiet hours</h3>
            <p className="big">{fmtRange(quietHour)}</p>
            <small>The best time to train without waiting for machines.</small>
          </Link>
        )}

        <Link to="/member/coach" className="hf-card hf-forge">
          <span className="hf-tag">Nova</span>
          <h3>AI coach</h3>
          <p className="clamp">{focus ? `${focus.title}. ${focus.text}` : x.coach?.headline || "Your weekly report and next focus."}</p>
        </Link>

        <Link to="/member/progress" className="hf-card hf-progress">
          <span className="hf-tag">Progress</span>
          <h3>Am I getting stronger?</h3>
          <p>Lifts, weekly volume and your weight forecast.</p>
        </Link>

        <Link to="/member/assistant" className="hf-card hf-spotter">
          <span className="hf-tag">Pulse</span>
          <h3>Ask anything</h3>
          <p>"What should I eat after leg day?" Ask about your plan, visits or lifts.</p>
        </Link>
      </div>

      <section className="hf-member">
        {current ? (
          <>
            <div>
              <div className="hh-eyebrow">Membership</div>
              <p className="hh-line">
                {current.plan?.name} plan · {upcoming ? `starts ${fmtDate(current.startDate)}` : `${current.daysLeft} ${current.daysLeft === 1 ? "day" : "days"} left, ends ${fmtDate(current.endDate)}`}
              </p>
              {!upcoming && (
                <div className="hh-bar" role="img" aria-label={`${Math.round(current.progress * 100)}% of the membership used`}>
                  <div style={{ width: `${Math.round(current.progress * 100)}%` }} />
                </div>
              )}
            </div>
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
  );
}