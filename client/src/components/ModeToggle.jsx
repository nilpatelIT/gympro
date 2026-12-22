// Light / dark switch for the sidebar (admin and trainer).
export default function ModeToggle({ mode, onToggle }) {
  const dark = mode === "dark";
  return (
    <button type="button" className="mode-toggle" role="switch" aria-checked={dark} onClick={onToggle}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark ? <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" /> : <path d="M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" />}
      </svg>
      <span>{dark ? "Dark mode" : "Light mode"}</span>
      <i aria-hidden="true" />
    </button>
  );
}