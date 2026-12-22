import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg } from "../../services/api";
import EmptyState from "../../components/EmptyState";
import "../../styles/trainerhome.css";

// "Done for today" is remembered in this browser until midnight.
const key = () => `inbox-done-${new Date().toLocaleDateString("en-CA")}`;
const readDone = () => {
  try {
    return JSON.parse(localStorage.getItem(key()) || "[]");
  } catch {
    return [];
  }
};
const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function TrainerInbox() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(readDone);
  const [level, setLevel] = useState("All");

  const load = () => {
    setError("");
    api
      .get("/trainer/inbox")
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, []);

  const save = (list) => {
    setDone(list);
    try {
      localStorage.setItem(key(), JSON.stringify(list));
    } catch {
      /* private window: the list just resets on reload */
    }
  };

  if (error)
    return (
      <div className="panel">
        <p className="empty">
          {error} <button className="link-btn" onClick={load}>Try again</button>
        </p>
      </div>
    );
  if (!data) return <div className="splash">Loading…</div>;

  const open = data.items.filter((m) => !done.includes(String(m._id)));
  const shown = open.filter((m) => level === "All" || m.level === level);
  const count = (l) => open.filter((m) => m.level === l).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Priority inbox</h1>
          <p>Members who need you today, most urgent first.</p>
        </div>
        {done.length > 0 && (
          <button className="btn ghost" onClick={() => save([])}>
            Show {done.length} done
          </button>
        )}
      </div>

      <div className="pc-chips" role="group" aria-label="Filter by priority" style={{ marginBottom: 16 }}>
        {["All", "High", "Medium", "Low"].map((l) => (
          <button key={l} type="button" className="pc-chip" aria-pressed={level === l} onClick={() => setLevel(l)}>
            {l}
            {l !== "All" ? ` (${count(l)})` : ` (${open.length})`}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <section className="panel">
          <EmptyState icon="users" title={open.length ? "Nothing at this level" : "Inbox zero"}>
            {data.total === 0 ? "No members are assigned to you yet." : "Everyone assigned to you is on track right now."}
          </EmptyState>
        </section>
      ) : (
        <div className="ib-list">
          {shown.map((m) => (
            <article key={m._id} className={`ib-card ${m.level.toLowerCase()}`}>
              <div className="ib-top">
                <span className="avatar" aria-hidden="true">{initials(m.name)}</span>
                <h2>{m.name}</h2>
                <span className={`ib-level ${m.level.toLowerCase()}`}>{m.level}</span>
              </div>
              <ul className="ib-reasons">
                {m.reasons.map((r) => (
                  <li key={r.text}>
                    <strong>{r.text}</strong>
                    <span>{r.action}</span>
                  </li>
                ))}
              </ul>
              <div className="ib-actions">
                <Link to={`/trainer/members/${m._id}`} className="btn">Open member</Link>
                <button className="btn ghost" onClick={() => save([...done, String(m._id)])}>Done for today</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}