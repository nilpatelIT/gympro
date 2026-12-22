// One small icon per page, picked from the last part of the route (so new pages fall back to a dot).
const PATHS = {
  home: "M3 11l9-8 9 8v10h-6v-6H9v6H3z",
  dashboard: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  members: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c1-5 15-5 16 0",
  trainers: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  plans: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3",
  attendance: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4",
  payments: "M3 6h18v12H3zM3 10h18M7 15h3",
  churn: "M12 3l10 18H2zM12 10v5M12 18v.5",
  "peak-hours": "M4 20V10M10 20V4M16 20v-7M22 20H2",
  enquiries: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
  announcements: "M3 10v4h3l6 4V6l-6 4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12",
  segments: "M12 3a9 9 0 1 0 9 9h-9zM15 3.5A9 9 0 0 1 20.5 9H15z",
  finance: "M4 19V9M10 19V5M16 19v-8M22 19H2M4 6l6-3 6 5 6-4",
  expenses: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  reports: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7",
  assistant: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
  coach: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
  suggestions: "M12 3a6 6 0 0 0-3 11v3h6v-3a6 6 0 0 0-3-11zM10 21h4",
  "meal-plans": "M7 3v18M7 3c-2 2-2 6 0 8M17 3v18M17 3c-2 3-2 8 0 10",
  meals: "M7 3v18M7 3c-2 2-2 6 0 8M17 3v18M17 3c-2 3-2 8 0 10",
  workout: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  templates: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h4",
  exercises: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  crowd: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  profile: "M16 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c1-5 15-5 16 0",
  insights: "M3 17l6-6 4 4 8-8M15 7h6v6",
  inbox: "M4 5h16v11h-5l-3 3-3-3H4zM8 9h8M8 12h5",
  progress: "M3 17l6-6 4 4 8-8M15 7h6v6",
  announcements: "M3 11v3l12 5V6zM15 8c3 0 5 1.5 5 4s-2 4-5 4M7 15v4",
  "model-lab": "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8",
  exercises: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  templates: "M5 4h14v16H5zM5 9h14M10 9v11",
  "meal-photo": "M4 8h4l2-3h4l2 3h4v11H4zM12 16m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  dot: "M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
};
const ROOTS = { admin: "dashboard", trainer: "home", member: "home" };

export default function NavIcon({ to }) {
  const last = to.split("/").filter(Boolean).pop() || "";
  const key = ROOTS[last] || last;
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[key] || PATHS.dot} />
    </svg>
  );
}