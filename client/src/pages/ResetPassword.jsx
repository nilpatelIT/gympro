import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { errMsg } from "../services/api";
import AuthShell from "../components/AuthShell";
import "../styles/announce.css";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError("Password must be at least 6 characters");
    if (password !== confirm) return setError("The two passwords do not match");
    setBusy(true);
    try {
      await api.post("/auth/reset-password", { token, password });
      setDone(true);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <AuthShell>
        <h2 className="au-h2">Link not valid</h2>
        <p className="au-alt">This link is missing its token. <Link to="/forgot-password">Ask for a new one</Link></p>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell>
        <h2 className="au-h2">Password changed</h2>
        <div className="au-ok" role="status">You can log in with your new password now.</div>
        <Link to="/login" className="au-btn" style={{ textDecoration: "none", textAlign: "center" }}>
          <span>Go to sign in</span>
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <form onSubmit={submit}>
        <p className="au-eyebrow">Account</p>
        <h2 className="au-h2">Choose a new password</h2>
        {error && <div className="au-error" role="alert">{error}</div>}
        <div className="au-field">
          <label htmlFor="rp-pw">New password</label>
          <input id="rp-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoFocus autoComplete="new-password" />
        </div>
        <div className="au-field">
          <label htmlFor="rp-pw2">Repeat password</label>
          <input id="rp-pw2" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={6} autoComplete="new-password" />
        </div>
        <button className="au-btn" disabled={busy}>
          <span>{busy ? "Saving…" : "Save password"}</span>
          <span aria-hidden="true">→</span>
        </button>
        <p className="au-alt"><Link to="/login">Back to sign in</Link></p>
      </form>
    </AuthShell>
  );
}