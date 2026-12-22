import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { fmtDate, inputDate } from "../../utils/format";
import useNotice from "../../hooks/useNotice";
import Field from "../../components/Field";
import RenewDialog from "../../components/RenewDialog";
import "../../styles/profile.css";

const initials = (name) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

const monthYear = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { month: "short", year: "numeric" }) : "");

function Medal() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="9" r="5" />
      <path d="M8.5 13.5L7 21l5-3 5 3-1.5-7.5" />
    </svg>
  );
}

export default function MemberProfile() {
  const { user, profile, setProfile } = useAuth();
  const [notice, showNotice] = useNotice();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [overview, setOverview] = useState(null);
  const [stats, setStats] = useState(null);
  const [renewing, setRenewing] = useState(false);
  const [form, setForm] = useState({
    name: profile?.name || "",
    mobile: profile?.mobile || "",
    gender: profile?.gender || "",
    dob: inputDate(profile?.dob),
    address: profile?.address || "",
    emergencyContact: profile?.emergencyContact || "",
  });

  const load = () => {
    // the extras are nice to have: if one fails the form below still works
    api.get("/me/overview").then((r) => setOverview(r.data)).catch(() => {});
    api.get("/me/attendance").then((r) => setStats(r.data.stats)).catch(() => {});
  };
  useEffect(load, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await api.put("/me/profile", form);
      setProfile(res.data);
      showNotice("Profile saved");
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  };

  const name = profile?.name || form.name || "Member";
  const current = overview?.current;
  const trainer = overview?.trainer;
  const joined = overview?.member?.joinDate || profile?.joinDate;
  const upcoming = current?.status === "Upcoming";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>My profile</h1>
          <p>Your details, membership and achievements</p>
        </div>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      <section className="pf2-hero">
        <div className="pf2-banner" aria-hidden="true" />
        <div className="pf2-id">
          <span className="pf2-avatar" aria-hidden="true">{initials(name)}</span>
          <div>
            <h2>{name}</h2>
            <p>{user.email}</p>
            <div className="pf2-chips">
              {current ? <span className="pf2-chip on">{current.plan?.name} plan</span> : <span className="pf2-chip">No active plan</span>}
              {joined && <span className="pf2-chip">Member since {monthYear(joined)}</span>}
              {trainer && <span className="pf2-chip">Trainer: {trainer.name}</span>}
            </div>
          </div>
        </div>
      </section>

      {stats && (
        <div className="pf2-stats">
          <div className="pf2-stat"><b>{stats.currentStreak}</b><span>Day streak</span></div>
          <div className="pf2-stat"><b>{stats.thisMonth}</b><span>Visits this month</span></div>
          <div className="pf2-stat"><b>{stats.total}</b><span>Total visits</span></div>
          <div className="pf2-stat"><b>{stats.thisWeek}/{stats.weekGoal}</b><span>This week's goal</span></div>
        </div>
      )}

      <div className="pf2-grid">
        <div className="pf2-col">
          <section className="pf2-card">
            <h3>Membership</h3>
            {current ? (
              <>
                <p className="pf2-plan">{current.plan?.name}</p>
                <p className="pf2-sub">
                  {upcoming
                    ? `Starts ${fmtDate(current.startDate)}`
                    : `${current.daysLeft} ${current.daysLeft === 1 ? "day" : "days"} left · ends ${fmtDate(current.endDate)}`}
                </p>
                {!upcoming && (
                  <div className="pf2-bar" role="img" aria-label={`${Math.round(current.progress * 100)}% of the membership used`}>
                    <div style={{ width: `${Math.round(current.progress * 100)}%` }} />
                  </div>
                )}
                {!upcoming && current.daysLeft <= 14 && (
                  <button type="button" className="btn" onClick={() => setRenewing(true)}>Renew now</button>
                )}
              </>
            ) : (
              <>
                <p className="pf2-sub">You have no active plan.</p>
                <button type="button" className="btn" onClick={() => setRenewing(true)}>Choose a plan</button>
              </>
            )}
          </section>

          <section className="pf2-card">
            <h3>Your trainer</h3>
            {trainer ? (
              <div className="pf2-trainer">
                <span className="pf2-mini" aria-hidden="true">{initials(trainer.name)}</span>
                <div>
                  <strong>{trainer.name}</strong>
                  <span className="pf2-sub">{trainer.specialization || "Personal trainer"}</span>
                  {trainer.mobile && <div><a href={`tel:${trainer.mobile}`}>{trainer.mobile}</a></div>}
                </div>
              </div>
            ) : (
              <p className="pf2-sub">No trainer yet. The gym desk will assign one.</p>
            )}
          </section>
        </div>

        <section className="pf2-card">
          <h3>Badges{stats ? ` · ${stats.badges.filter((b) => b.earned).length} of ${stats.badges.length}` : ""}</h3>
          {stats ? (
            <div className="pf2-badges">
              {stats.badges.map((b) => (
                <div key={b.id} className={`pf2-badge ${b.earned ? "on" : "off"}`} title={b.earned ? "Earned" : "Not earned yet"}>
                  <Medal />
                  {b.label}
                </div>
              ))}
            </div>
          ) : (
            <p className="pf2-sub">Badges appear once you start visiting.</p>
          )}
        </section>
      </div>

      <section className="panel pf-panel">
        <div className="panel-head"><h2>Personal details</h2></div>
        <form className="panel-body profile-form" onSubmit={submit}>
          {error && (
            <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}
          <div className="form-grid">
            <Field label="Full name">
              <input value={form.name} onChange={set("name")} required />
            </Field>
            <Field label="Mobile" hint="10 digits">
              <input inputMode="numeric" maxLength={10} value={form.mobile} onChange={set("mobile")} required />
            </Field>
            <Field label="Email" hint="Ask the gym desk if you need to change it">
              <input value={user.email} disabled />
            </Field>
            <Field label="Gender">
              <select value={form.gender} onChange={set("gender")}>
                <option value="">Not set</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </Field>
            <Field label="Date of birth">
              <input type="date" value={form.dob} onChange={set("dob")} />
            </Field>
            <Field label="Emergency contact">
              <input value={form.emergencyContact} onChange={set("emergencyContact")} />
            </Field>
            <Field label="Address" full>
              <input value={form.address} onChange={set("address")} />
            </Field>
          </div>
          <div className="dialog-foot">
            <button className="btn" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
          <p className="pf2-foot">Want a new password? <Link to="/forgot-password">Send me a reset link</Link>.</p>
        </form>
      </section>

      {renewing && (
        <RenewDialog
          onClose={() => setRenewing(false)}
          onDone={(msg) => {
            setRenewing(false);
            showNotice(msg);
            load();
          }}
        />
      )}
    </>
  );
}