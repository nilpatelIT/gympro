// The "panel left" icon button that opens and closes the sidebar.
export default function SidebarToggle({ onClick, expanded, label, className = "" }) {
  return (
    <button type="button" className={`side-toggle ${className}`} onClick={onClick} aria-label={label} aria-expanded={expanded} title={label}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M9 4v16" />
      </svg>
    </button>
  );
}