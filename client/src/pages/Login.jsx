import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth, homePath } from "../context/AuthContext";
import { errMsg } from "../services/api";
import AuthShell from "../components/AuthShell";
import "../styles/announce.css";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homePath(user.role)} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const u = await login(form.email, form.password);
      navigate(homePath(u.role), { replace: true });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <AuthShell kicker="Member access" hero={["Earn", "every", "rep."]}>
      <form onSubmit={submit}>
        <p className="au-eyebrow">Sign in</p>
        <h2 className="au-h2">Back on the floor</h2>

        {error && (
          <div className="au-error" role="alert">
            {error}
          </div>
        )}

        <div className="au-field">
          <label htmlFor="au-email">Email</label>
          <input id="au-email" type="email" value={form.email} onChange={set("email")} required autoComplete="username" autoFocus placeholder="you@email.com" />
        </div>
        <div className="au-field">
          <label htmlFor="au-password">Password</label>
          <div className="au-pw">
            <input id="au-password" type={show ? "text" : "password"} value={form.password} onChange={set("password")} required autoComplete="current-password" placeholder="••••••••" />
            <button type="button" className="au-eye" onClick={() => setShow(!show)} aria-pressed={show}>
              {show ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <p className="au-forgot">
          <Link to="/forgot-password">Forgot password?</Link>
        </p>

        <button className="au-btn" disabled={busy}>
          <span>{busy ? "Warming up…" : "Let's lift"}</span>
          <span aria-hidden="true">→</span>
        </button>
        <p className="au-alt">
          New here? <Link to="/register">Join the gym</Link>
        </p>
      </form>
    </AuthShell>
  );
}