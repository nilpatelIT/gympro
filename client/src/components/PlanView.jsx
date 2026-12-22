import { useMemo } from "react";
import ExerciseThumb from "./ExerciseThumb";

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// Name of today's weekday (browser local time)
export const todayName = () => WEEK[(new Date().getDay() + 6) % 7];

// Read-only view of a workout plan, one card per day. Today's card is highlighted.
// renderExercise(exercise, day) lets a page add something under each exercise (e.g. a log form).
export default function PlanView({ plan, renderExercise }) {
  const today = todayName();
  const days = useMemo(() => {
    // today first when it is a workout day, then the rest in week order
    const list = [...plan.days].sort((a, b) => WEEK.indexOf(a.day) - WEEK.indexOf(b.day));
    const i = list.findIndex((d) => d.day === today);
    return i > 0 ? [list[i], ...list.slice(0, i), ...list.slice(i + 1)] : list;
  }, [plan, today]);

  return (
    <div className="plan-days">
      {days.map((d) => (
        <article key={d.day} className={`plan-day${d.day === today ? " today" : ""}`}>
          <header>
            <h3>
              {d.day}
              {d.focus && <span className="day-focus"> · {d.focus}</span>}
            </h3>            {d.day === today && <span className="badge warn">Today</span>}
          </header>
          <ul>
            {d.exercises.map((e, i) => (
                            <li key={`${e.name}-${i}`}>
                <div className="ex-row">
                  <ExerciseThumb name={e.name} />
                  <div className="ex-name">
                    <span>{e.name}</span>
                    <span className="ex-target">
                      {e.sets} × {e.reps}
                    </span>
                  </div>
                </div>
                {renderExercise && renderExercise(e, d)}
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}