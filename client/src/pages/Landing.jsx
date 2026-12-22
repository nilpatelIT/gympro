import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg } from "../services/api";
import "../styles/landing.css";

// Edit these to your gym's real details.
const GYM = {
  name: "GymPro",
  tagline: "Strength. Cardio. Coaching.",
  address: "Station Road, Bardoli, Gujarat",
  phone: "+91 90000 00000",
  hours: "Mon–Sat 5 AM – 10 PM · Sun 7 AM – 1 PM",
};

const ICONS = {
  calendar: "M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
  dumbbell: "M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12",
  meal: "M5 3v8a3 3 0 0 0 3 3v7M8 3v6M11 3v8a3 3 0 0 1-3 3M17 3c-2 2-3 5-3 8h3v10",
  spark: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
  chat: "M4 5h16v11H9l-5 4z",
  chart: "M4 19V5M4 19h16M8 15l3-4 3 3 5-7",
};
const Icon = ({ n }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={ICONS[n]} />
  </svg>
);

const FEATURES = [
  ["calendar", "Visits & streaks", "Every check-in logged. Watch your weekly goal and streak grow."],
  ["dumbbell", "Workout plans", "Trainer-built plans with photo guides for every exercise."],
  ["meal", "Meal plans", "Daily meals and macros matched to your goal."],
  ["spark", "Nova · AI coach", "Targets for your next session, approved by your trainer."],
  ["chat", "Pulse · Ask anything", "Questions about your plan, progress or the gym, answered fast."],
  ["chart", "Progress that shows", "Lift charts, a muscle heatmap and a weight forecast."],
];

const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const rupees = (n) => "₹" + Number(n).toLocaleString("en-IN");

function useReveal(dep) {
  useEffect(() => {
    const els = document.querySelectorAll(".ld .rv:not(.in)");
    if (!("IntersectionObserver" in window)) return els.forEach((e) => e.classList.add("in"));
    const io = new IntersectionObserver(
      (list) => list.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))),
      { threshold: 0.12 }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [dep]);
}

function Count({ to }) {
  const [v, setV] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf;
    const run = () => {
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min((t - t0) / 1100, 1);
        setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (run(), io.disconnect()), { threshold: 0.4 });
    io.observe(el);
    return () => (io.disconnect(), cancelAnimationFrame(raf));
  }, [to]);
  return <span ref={ref}>{v.toLocaleString("en-IN")}</span>;
}

function Plate() {
  return (
    <svg className="ld-plate" viewBox="0 0 400 400" aria-hidden="true">
      <circle cx="200" cy="200" r="196" fill="#c9302a" />
      <circle cx="200" cy="200" r="186" fill="none" stroke="#00000040" strokeWidth="4" />
      <circle cx="200" cy="200" r="150" fill="none" stroke="#ffffff30" strokeWidth="3" />
      <circle cx="200" cy="200" r="110" fill="#b32a24" stroke="#00000030" strokeWidth="3" />
      <circle cx="200" cy="200" r="46" fill="#1a1c1b" stroke="#8a9490" strokeWidth="6" />
      <circle cx="200" cy="200" r="18" fill="#0a0b0a" />
      <text x="200" y="76" textAnchor="middle" className="ld-plate-t" fontSize="44">25</text>
      <text x="200" y="352" textAnchor="middle" className="ld-plate-t" fontSize="30">KG</text>
      <text x="62" y="212" textAnchor="middle" className="ld-plate-t" fontSize="30" transform="rotate(-90 62 200)">25</text>
      <text x="338" y="212" textAnchor="middle" className="ld-plate-t" fontSize="30" transform="rotate(90 338 200)">25</text>
    </svg>
  );
}

function Crowd({ crowd }) {
  const max = Math.max(...crowd.hours.map((x) => x.avg), 1);
  const open = crowd.hours.filter((x) => x.h >= 6 && x.h <= 21);
  const best = open.reduce((a, b) => (b.avg < a.avg ? b : a), open[0]);
  const peak = crowd.hours.reduce((a, b) => (b.avg > a.avg ? b : a), crowd.hours[0]);
  const nowH = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  return (
    <div className="ld-crowd rv">
      <div className="ld-crowd-bars" role="img" aria-label={`Expected crowd by hour on ${crowd.day}`}>
        {crowd.hours.map((x) => {
          const r = x.avg / max;
          return (
            <div key={x.h} className={`ld-bar ${r > 0.66 ? "hot" : r > 0.33 ? "mid" : "low"} ${x.h === nowH ? "now" : ""}`}>
              <i style={{ height: `${Math.max(r * 100, 4)}%` }} />
              <span>{x.h % 3 === 0 ? hourLabel(x.h).replace(" ", "") : ""}</span>
            </div>
          );
        })}
      </div>
      <div className="ld-crowd-note">
        <p><b>{crowd.day}</b> is usually busiest around <em>{hourLabel(peak.h)}</em>.</p>
        <p>Quietest time to train: <em>{hourLabel(best.h)}</em>.</p>
      </div>
    </div>
  );
}

function Trial({ plans }) {
  const [f, setF] = useState({ name: "", mobile: "", planId: "", message: "", website: "" });
  const [state, setState] = useState("idle");
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (!/^\d{10}$/.test(f.mobile)) return setErr("Mobile must be 10 digits");
    setState("busy");
    try {
      await api.post("/public/enquiry", f);
      setState("done");
    } catch (x) {
      setErr(errMsg(x));
      setState("idle");
    }
  };
  if (state === "done")
    return (
      <div className="ld-done">
        <h3>You're on the list.</h3>
        <p>We'll call you today to set up your free trial session.</p>
      </div>
    );
  return (
    <form className="ld-form" onSubmit={submit}>
      <input className="ld-hp" tabIndex="-1" autoComplete="off" aria-hidden="true" value={f.website} onChange={set("website")} />
      <label>Name<input value={f.name} onChange={set("name")} required autoComplete="name" /></label>
      <label>Mobile<input inputMode="numeric" maxLength={10} value={f.mobile} onChange={set("mobile")} required autoComplete="tel" placeholder="10 digits" /></label>
      {plans.length > 0 && (
        <label>Interested in
          <select value={f.planId} onChange={set("planId")}>
            <option value="">Not sure yet</option>
            {plans.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        </label>
      )}
      <label>Anything we should know? (optional)<textarea rows="3" value={f.message} onChange={set("message")} /></label>
      {err && <p className="ld-err" role="alert">{err}</p>}
      <button className="ld-btn" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Book my free trial →"}</button>
    </form>
  );
}

export default function Landing() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let live = true;
    api.get("/public/landing").then((r) => live && setData(r.data)).catch(() => live && setFailed(true));
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => ((live = false), window.removeEventListener("scroll", onScroll));
  }, []);
  useReveal(data);

  const plans = data?.plans || [];
  const best = plans.length > 1 ? plans.reduce((a, b) => (b.price / b.durationMonths < a.price / a.durationMonths ? b : a)) : null;

  return (
    <div className="ld">
      <header className={`ld-nav ${scrolled ? "solid" : ""}`}>
        <a className="ld-logo" href="#top">
          <svg width="28" height="28" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="#c6ff3d" strokeWidth="3" /><circle cx="20" cy="20" r="6" fill="#c6ff3d" /></svg>
          {GYM.name}
        </a>
        <nav className="ld-links">
          <a href="#plans">Plans</a>
          <a href="#features">App</a>
          <a href="#trainers">Trainers</a>
          <a href="#crowd">Crowd</a>
        </nav>
        <div className="ld-cta">
          <Link className="ld-ghost" to="/login">Sign in</Link>
          <Link className="ld-solid" to="/register">Join</Link>
        </div>
      </header>

      <section className="ld-hero" id="top">
        <div className="ld-hero-copy">
          <p className="ld-kicker">{GYM.tagline}</p>
          <h1>
            <span>Train.</span>
            <span className="out">Track.</span>
            <span className="lime">Repeat.</span>
          </h1>
          <p className="ld-lead">A gym that remembers every visit, every lift and every goal. Coaches who plan it. An app that proves it.</p>
          <div className="ld-hero-btns">
            <a className="ld-solid big" href="#trial">Book a free trial</a>
            <Link className="ld-ghost big" to="/login">Member sign in</Link>
          </div>
        </div>
        <Plate />
      </section>

      <div className="ld-ticker" aria-hidden="true">
        <div>
          {Array.from({ length: 2 }).map((_, k) => (
            <span key={k}>No excuses ✦ One more rep ✦ Earn it ✦ Stronger every session ✦ Show up ✦ </span>
          ))}
        </div>
      </div>

      {data && (
        <section className="ld-stats rv">
          {[
            ["Active members", data.stats.members],
            ["Check-ins today", data.stats.checkInsToday],
            ["Coaches", data.stats.trainers],
            ["Plans", data.stats.plans],
          ].map(([l, v]) => (
            <div key={l}><b><Count to={v} /></b><span>{l}</span></div>
          ))}
        </section>
      )}

      <section className="ld-sec" id="plans">
        <p className="ld-eyebrow">Membership</p>
        <h2>Pick your plan</h2>
        {!data && !failed && <p className="ld-wait">Loading plans… the server may take a few seconds to wake up.</p>}
        {failed && <p className="ld-wait">Plans are unavailable right now. Please try again shortly.</p>}
        <div className="ld-plans">
          {plans.map((p) => (
            <article key={p._id} className={`ld-plan rv ${best && best._id === p._id ? "best" : ""}`}>
              {best && best._id === p._id && <span className="ld-badge">Best value</span>}
              <h3>{p.name}</h3>
              <p className="ld-price">{rupees(p.price)}</p>
              <p className="ld-per">{p.durationMonths} month{p.durationMonths > 1 ? "s" : ""} · {rupees(Math.round(p.price / p.durationMonths))}/mo</p>
              {p.description && <p className="ld-pd">{p.description}</p>}
              <Link className="ld-solid" to="/register">Join now</Link>
            </article>
          ))}
        </div>
      </section>

      <section className="ld-sec alt" id="features">
        <p className="ld-eyebrow">The GymPro app</p>
        <h2>Your whole training, in your pocket</h2>
        <div className="ld-feats">
          {FEATURES.map(([ic, t, d]) => (
            <article key={t} className="ld-feat rv">
              <Icon n={ic} />
              <h3>{t}</h3>
              <p>{d}</p>
            </article>
          ))}
        </div>
      </section>

      {data && data.trainers.length > 0 && (
        <section className="ld-sec" id="trainers">
          <p className="ld-eyebrow">Coaching</p>
          <h2>Meet your coaches</h2>
          <div className="ld-trainers">
            {data.trainers.map((t) => (
              <article key={t._id} className="ld-trainer rv">
                <div className="ld-avatar">{t.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</div>
                <div>
                  <h3>{t.name}</h3>
                  <p>{t.specialization || "Strength & conditioning"}</p>
                  {t.experience ? <small>{t.experience} years coaching</small> : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {data && (
        <section className="ld-sec alt" id="crowd">
          <p className="ld-eyebrow">Plan your visit</p>
          <h2>How busy is it today?</h2>
          <Crowd crowd={data.crowd} />
        </section>
      )}

      <section className="ld-sec trial" id="trial">
        <div>
          <p className="ld-eyebrow">First session on us</p>
          <h2>Book a free trial</h2>
          <p className="ld-lead">Leave your number. A coach will call you today and set up your first session.</p>
          <ul className="ld-info">
            <li>{GYM.address}</li>
            <li>{GYM.phone}</li>
            <li>{GYM.hours}</li>
          </ul>
        </div>
        <Trial plans={plans} />
      </section>

      <footer className="ld-foot">
        <span>© {new Date().getFullYear()} {GYM.name}</span>
        <span><Link to="/login">Member sign in</Link> · <Link to="/register">Join</Link></span>
      </footer>
    </div>
  );
}