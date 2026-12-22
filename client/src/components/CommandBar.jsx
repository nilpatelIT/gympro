import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import NavIcon from "./NavIcon";
import "../styles/stage3.css";

// Ctrl+K (or Cmd+K) opens a quick "go to page" box. The sidebar search button opens it too.
// For the admin it also searches members: pick one to open the member drawer.
export default function CommandBar({ items, onLogout, members = false }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [people, setPeople] = useState([]);
  const navigate = useNavigate();
  const input = useRef(null);
  const before = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("gympro:command", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("gympro:command", onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      before.current = document.activeElement;
      setQ("");
      setSel(0);
      setPeople([]);
      setTimeout(() => input.current?.focus(), 0);
    } else if (before.current) {
      before.current.focus?.();
    }
  }, [open]);

  // member search: waits a moment after typing, and ignores answers that arrive late
  useEffect(() => {
    const term = q.trim();
    if (!open || !members || term.length < 2) {
      setPeople([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      api
        .get("/members", { params: { search: term, limit: 5 } })
        .then((res) => !cancelled && setPeople(res.data.data || []))
        .catch(() => !cancelled && setPeople([]));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open, members]);

  const commands = useMemo(() => {
    const all = [...items.map((i) => ({ id: i.to, label: i.sub ? `${i.label} · ${i.sub}` : i.label, to: i.to })), { id: "logout", label: "Log out", action: onLogout }];
    const term = q.trim().toLowerCase();
    const pages = term ? all.filter((c) => c.label.toLowerCase().includes(term)) : all;
    const found = people.map((p) => ({ id: `m-${p._id}`, label: p.name, sub: p.mobile, member: p._id }));
    return [...found, ...pages];
  }, [items, q, onLogout, people]);

  const run = (c) => {
    setOpen(false);
    if (c.action) c.action();
    else if (c.member) setTimeout(() => window.dispatchEvent(new CustomEvent("gympro:member", { detail: { id: c.member } })), 0);
    else navigate(c.to);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, commands.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter" && commands[sel]) run(commands[sel]);
  };

  if (!open) return null;
  return (
    <div className="cmd-overlay" onMouseDown={() => setOpen(false)}>
      <div className="cmd" role="dialog" aria-modal="true" aria-label="Go to page" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={members ? "Go to a page or find a member…" : "Go to a page…"}
          role="combobox"
          aria-expanded="true"
          aria-controls="cmd-list"
          aria-activedescendant={commands[sel] ? `cmd-${commands[sel].id}` : undefined}
          aria-label="Search pages"
        />
        <ul id="cmd-list" role="listbox">
          {commands.length === 0 && <li className="cmd-empty">No match</li>}
          {commands.map((c, i) => (
            <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === sel} className={i === sel ? "on" : ""} onMouseEnter={() => setSel(i)} onClick={() => run(c)}>
              {c.to ? <NavIcon to={c.to} /> : <NavIcon to={c.member ? "/admin/members" : "/x"} />}
              <span>{c.label}</span>
              {c.sub && <small className="cmd-sub">{c.sub}</small>}
            </li>
          ))}
        </ul>
        <div className="cmd-foot">
          <span><kbd>↑</kbd> <kbd>↓</kbd> move</span>
          <span><kbd>Enter</kbd> open</span>
          <span><kbd>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}