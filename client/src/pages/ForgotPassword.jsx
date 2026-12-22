import { useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg } from "../services/api";
import AuthShell from "../components/AuthShell";
import "../styles/announce.css";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setDone(data.message);
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  };

  return (
    <AuthShell>
      <form onSubmit={submit}>
        <p className="au-eyebrow">Account</p>
        <h2 className="au-h2">Forgot your password?</h2>
        {error && <div className="au-error" role="alert">{error}</div>}
        {done && <div className="au-ok" role="status">{done} Check your spam folder too.</div>}
        <div className="au-field">
          <label htmlFor="fp-email">Email</label>
          <input id="fp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus autoComplete="username" placeholder="you@email.com" />
        </div>
        <button className="au-btn" disabled={busy}>
          <span>{busy ? "Sending…" : "Email me a reset link"}</span>
          <span aria-hidden="true">→</span>
        </button>
        <p className="au-alt"><Link to="/login">Back to sign in</Link></p>
      </form>
    </AuthShell>
  );
}