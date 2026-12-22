import { Link } from "react-router-dom";
import "../styles/login.css";

// Plain centred card for Sign in and Create account. The landing page is the front door.
export default function AuthShell({ children }) {
  return (
    <div className="au">
      <main className="au-card">
        <Link to="/" className="au-brand">
          <svg width="28" height="28" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="17" fill="none" stroke="#c6ff3d" strokeWidth="3" />
            <circle cx="20" cy="20" r="6" fill="#c6ff3d" />
          </svg>
          GymPro
        </Link>
        {children}
        <Link to="/" className="au-home">← Back to home</Link>
      </main>
    </div>
  );
}