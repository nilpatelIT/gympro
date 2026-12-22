import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth, homePath } from "../context/AuthContext";
import { errMsg } from "../services/api";
import AuthShell from "../components/AuthShell";

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ name: "", mobile: "", email: "", password: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homePath(user.role)} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (step === 1) {
      if (!form.name.trim()) return setError("Enter your name");
      if (!/^\d{10}$/.test(form.mobile)) return setError("Mobile must be 10 digits");
      return setStep(2);
    }
    setBusy(true);
    try {
      const u = await register(form);
      navigate(homePath(u.role), { replace: true });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <AuthShell kicker="New member" hero={["Your", "first", "set."]}>
      <form onSubmit={submit}>
        <div className="au-sets" aria-label={`Step ${step} of 2`}>
          <span className="au-set-label">Set {step} of 2</span>
          <i className={step >= 1 ? "on" : ""} />
          <i className={step >= 2 ? "on" : ""} />
        </div>
        <h2 className="au-h2">{step === 1 ? "Who's lifting?" : "Lock it in"}</h2>

        {error && (
          <div className="au-error" role="alert">
            {error}
          </div>
        )}

        {step === 1 ? (
          <>
            <div className="au-field">
              <label htmlFor="au-name">Full name</label>
              <input id="au-name" value={form.name} onChange={set("name")} required autoFocus autoComplete="name" />
            </div>
            <div className="au-field">
              <label htmlFor="au-mobile">Mobile number</label>
              <input id="au-mobile" inputMode="numeric" maxLength={10} value={form.mobile} onChange={set("mobile")} required autoComplete="tel" placeholder="10 digits" />
            </div>
          </>
        ) : (
          <>
            <div className="au-field">
              <label htmlFor="au-email">Email</label>
              <input id="au-email" type="email" value={form.email} onChange={set("email")} required autoFocus autoComplete="username" />
            </div>
            <div className="au-field">
              <label htmlFor="au-password">Password</label>
              <div className="au-pw">
                <input id="au-password" type={show ? "text" : "password"} value={form.password} onChange={set("password")} required minLength={6} autoComplete="new-password" placeholder="At least 6 characters" />
                <button type="button" className="au-eye" onClick={() => setShow(!show)} aria-pressed={show}>
                  {show ? "Hide" : "Show"}
                </button>
              </div>
            </div>
          </>
        )}

        <button className="au-btn" disabled={busy}>
          <span>{step === 1 ? "Next set" : busy ? "Creating…" : "Create account"}</span>
          <span aria-hidden="true">→</span>
        </button>
        {step === 2 && (
          <button type="button" className="au-back" onClick={() => setStep(1)}>
            ← Back
          </button>
        )}
        <p className="au-alt">
          Already a member? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}