import { NavLink } from "react-router-dom";

const TABS = [
  ["/member/progress", "Progress"],
  ["/member/attendance", "Attendance"],
  ["/member/insights", "Insights"],
];

// Tabs shown at the top of the three "how am I doing" pages.
export default function ProgressTabs() {
  return (
    <nav className="subtabs" aria-label="Progress sections">
      {TABS.map(([to, label]) => (
        <NavLink key={to} to={to} className={({ isActive }) => `subtab${isActive ? " on" : ""}`}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}