import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

// Desktop top bar: breadcrumb + page title on the left; search, theme switch and account menu on the right.
// Hidden on phones (the mobile top bar / tab bar do that job).
export default function PageBar({ items, name, role, onLogout, mode, onToggleMode }) {
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);

  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setMenu(false); };
    const esc = (e) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [menu]);

  // best match = the longest nav path that the current URL starts with
  const hit = [...items].filter((i) => i.end ? pathname === i.to : pathname === i.to || pathname.startsWith(i.to + "/"))
    .sort((a, b) => b.to.length - a.to.length)[0];
  const group = hit && items.slice(0, items.indexOf(hit) + 1).reverse().find((i) => i.group)?.group;

  return (
    <div className="pagebar">
      <div className="pagebar-crumb">
        <small>{[role, group].filter(Boolean).join(" / ")}</small>
        <strong>{hit?.label || ""}</strong>
      </div>
      <div className="pagebar-actions">
        <button type="button" className="pb-search" onClick={() => window.dispatchEvent(new Event("gympro:command"))}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          Search <kbd>Ctrl K</kbd>
        </button>
        {onToggleMode && (
          <button type="button" className="pb-icon" onClick={onToggleMode} aria-label="Switch light or dark" title="Light / dark">
            {mode === "dark" ? "☀" : "☾"}
          </button>
        )}
        <div className="pb-account" ref={ref}>
          <button type="button" className="avatar" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label="Account menu">
            {String(name).trim().charAt(0).toUpperCase()}
          </button>
          {menu && (
            <div className="pb-menu" role="menu">
              <div className="pb-menu-head"><strong>{name}</strong><span>{role}</span></div>
              <button type="button" role="menuitem" onClick={onLogout}>Log out</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}