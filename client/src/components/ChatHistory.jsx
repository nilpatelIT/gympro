import { useMemo, useState } from "react";

const DAY = 86400000;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// Today / Yesterday / Previous 7 days / Older, newest first
function group(threads, now = new Date()) {
  const today = startOfDay(now);
  const buckets = [["Today", []], ["Yesterday", []], ["Previous 7 days", []], ["Older", []]];
  for (const t of threads) {
    const age = Math.round((today - startOfDay(new Date(t.updatedAt))) / DAY);
    buckets[age <= 0 ? 0 : age === 1 ? 1 : age <= 7 ? 2 : 3][1].push(t);
  }
  return buckets.filter(([, list]) => list.length);
}

const when = (iso) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return startOfDay(d) === startOfDay(new Date()) ? time : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

// The list of previous chats: search, grouped by date, open, delete with a confirm step.
export default function ChatHistory({ threads, activeId, busy, onOpen, onDelete, onNew, onClose }) {
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState(null);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? threads.filter((t) => t.title.toLowerCase().includes(needle)) : threads;
  }, [threads, q]);
  const groups = useMemo(() => group(shown), [shown]);

  return (
    <div className="chist">
      <div className="chist-top">
        <button type="button" className="btn chist-new" onClick={onNew} disabled={busy}>
          + New chat
        </button>
        {onClose && (
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close history">
            ✕
          </button>
        )}
      </div>

      {threads.length > 4 && (
        <input className="chist-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
      )}

      <div className="chist-list" role="list" aria-label="Previous chats">
        {threads.length === 0 && (
          <div className="chist-empty">
            <strong>No chats yet</strong>
            <span>Your conversations are saved here so you can come back to them.</span>
          </div>
        )}
        {threads.length > 0 && shown.length === 0 && <div className="chist-empty"><span>No chat matches "{q}".</span></div>}

        {groups.map(([label, list]) => (
          <div key={label} className="chist-group">
            <h4>{label}</h4>
            {list.map((t) => (
              <div key={t._id} role="listitem" className={`chist-item${t._id === activeId ? " on" : ""}`}>
                {confirm === t._id ? (
                  <div className="chist-confirm">
                    <span>Delete this chat?</span>
                    <button type="button" className="chist-yes" onClick={() => { setConfirm(null); onDelete(t._id); }}>Delete</button>
                    <button type="button" onClick={() => setConfirm(null)}>Keep</button>
                  </div>
                ) : (
                  <>
                    <button type="button" className="chist-open" onClick={() => onOpen(t._id)} disabled={busy} title={t.title}>
                      <span className="chist-title">{t.title}</span>
                      <small>{when(t.updatedAt)}</small>
                    </button>
                    <button type="button" className="chist-del" onClick={() => setConfirm(t._id)} aria-label={`Delete chat: ${t.title}`} title="Delete">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                      </svg>
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}