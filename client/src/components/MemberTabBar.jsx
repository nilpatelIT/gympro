import { NavLink } from "react-router-dom";
import "../styles/stage2.css";

const I = (p) => ({ width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, ...p });

const TABS = [
  { to: "/member", label: "Home", end: true, icon: <path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z" /> },
  { to: "/member/workout", label: "Workout", icon: <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" /> },
  { to: "/member/meals", label: "Meals", icon: <path d="M7 3v18M7 3c-2 2-2 6 0 8M17 3v18M17 3c-2 3-2 8 0 10" /> },
  { to: "/member/progress", label: "Progress", icon: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" /> },];

// Phone-style bottom navigation for members (shown on screens up to 900px wide). "More" opens the full menu drawer.
export default function MemberTabBar({ onMore }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `tab${isActive ? " on" : ""}`}>
          <svg {...I()}>{t.icon}</svg>
          <span>{t.label}</span>
        </NavLink>
      ))}
      <button type="button" className="tab" onClick={onMore}>
        <svg {...I()}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        <span>More</span>
      </button>
    </nav>
  );
}