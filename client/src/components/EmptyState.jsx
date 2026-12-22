const ICONS = {
  dumbbell: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.3c2 .8 3 2.7 3 5.7" />
    </>
  ),
  receipt: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  chart: <path d="M4 20V10M10 20V4M16 20v-7M2 20h20" />,
  plate: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.2" />
    </>
  ),
};

// Friendly empty state. <EmptyState icon="users" title="No members yet">Optional line.</EmptyState>
// Pass `compact` inside small panels and tables, and `action` for an optional button.
export default function EmptyState({ icon = "plate", title, compact, action, children }) {
  return (
    <div className={`empty-state${compact ? " compact" : ""}`}>
      <span className="es-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">{ICONS[icon] || ICONS.plate}</svg>
      </span>
      <strong className="es-title">{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}