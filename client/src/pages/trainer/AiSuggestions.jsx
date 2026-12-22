import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import "../../styles/suggestions.css";

const TABS = ["Pending", "Approved", "Rejected"];
const LABEL = { Increase: "Go heavier", Maintain: "Hold weight", Deload: "Lighter week" };
const MODEL = { trend: "trend regression", last: "repeat last session" };

function Suggestion({ s, tab, busy, onDecide }) {
  const [editing, setEditing] = useState(false);
  const [weight, setWeight] = useState(String(s.targetWeight));

  return (
    <article className={`sg act-${s.action.toLowerCase()}`}>
      <div className="sg-head">
        <strong>{s.exercise}</strong>
        <span className={`sg-tag t-${s.action.toLowerCase()}`}>{LABEL[s.action]}</span>
        {s.auto && <span className="sg-tag">Auto-approved</span>}
        {s.edited && <span className="sg-tag">Edited by you</span>}
        <span className="sg-conf">{s.confidence} confidence</span>
      </div>
      <div className="sg-move">
        <span>
          {s.lastWeight} kg × {s.lastReps}
        </span>
        <b>→</b>
        <strong>
          {s.targetWeight} kg × {s.targetSets} × {s.targetReps}
        </strong>
      </div>
      <p className="sg-why">{s.reason}</p>
      <p className="sg-meta">
        Model: {MODEL[s.model]} · {s.sessions} sessions
        {s.maeKg !== null && s.maeKg !== undefined ? ` · past error about ±${s.maeKg} kg` : ""}
      </p>

      <div className="sg-actions">
        {editing ? (
          <>
            <input type="number" min="0" max="1000" step="0.5" value={weight} onChange={(e) => setWeight(e.target.value)} aria-label="Target weight in kg" />
            <button className="btn" disabled={busy} onClick={() => onDecide(s, "Approved", weight)}>Approve with this weight</button>
            <button className="btn ghost" onClick={() => setEditing(false)}>Cancel</button>
          </>
        ) : (
          <>
            {tab !== "Approved" && <button className="btn" disabled={busy} onClick={() => onDecide(s, "Approved")}>Approve</button>}
            {tab === "Pending" && <button className="btn ghost" disabled={busy} onClick={() => setEditing(true)}>Edit weight</button>}
            {tab !== "Rejected" && <button className="link-btn danger" disabled={busy} onClick={() => onDecide(s, "Rejected")}>{tab === "Approved" ? "Withdraw" : "Reject"}</button>}
          </>
        )}
      </div>
    </article>
  );
}

export default function AiSuggestions() {
  const [tab, setTab] = useState("Pending");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, showNotice] = useNotice();

  const load = () => {
    setError("");
    api
      .get("/trainer/suggestions", { params: { status: tab } })
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, [tab]);

  const run = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      showNotice(msg);
      load();
    } catch (err) {
      showNotice(errMsg(err));
    }
    setBusy(false);
  };

  const decide = (s, decision, targetWeight) =>
    run(
      () => api.post(`/trainer/suggestions/${s._id}/decision`, { decision, targetWeight }),
      decision === "Approved" ? `Approved ${s.exercise} for ${s.member?.name}` : `${s.exercise} ${tab === "Approved" ? "withdrawn" : "rejected"}`
    );
  const approveAll = (memberId) =>
    run(() => api.post("/trainer/suggestions/approve-all", { memberId }).then((r) => r.data), "Approved all pending suggestions");

  if (error && !data)
    return (
      <div className="panel">
        <p className="empty">
          {error} <button className="link-btn" onClick={load}>Try again</button>
        </p>
      </div>
    );
  if (!data) return <div className="splash">Loading…</div>;

  const { counts, model: m } = data;
  const groups = [];
  for (const s of data.suggestions) {
    const id = s.member?._id || "x";
    let g = groups.find((x) => x.id === id);
    if (!g) groups.push((g = { id, name: s.member?.name || "Member", items: [] }));
    g.items.push(s);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>AI workout suggestions</h1>
          <p>The AI reads each member's logged lifts and proposes next targets. Changes to the weight need your approval.</p>
        </div>
        {tab === "Pending" && counts.Pending > 0 && (
          <button className="btn" disabled={busy} onClick={() => approveAll()}>Approve all ({counts.Pending})</button>
        )}
      </div>
      {notice && <div className="notice" role="status">{notice}</div>}

      <div className="stat-strip" style={{ marginBottom: 20 }}>
        <div className="stat">
          <b>{counts.Pending}</b>
          <span>Waiting for you</span>
          <small>weight increases and lighter weeks</small>
        </div>
        <div className="stat">
          <b>{counts.Approved}</b>
          <span>Approved</span>
          <small>"hold weight" is approved automatically</small>
        </div>
        <div className="stat">
          <b>{m.lifts}</b>
          <span>Lifts analysed</span>
          <small>across {m.members} members</small>
        </div>
        <div className="stat">
          <b>{m.error.maeChosen !== null ? `±${m.error.maeChosen} kg` : "-"}</b>
          <span>Typical prediction error</span>
          <small>on {m.error.tests} past sessions</small>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Suggestions</h2>
        </div>
        <div className="sg-tabs">
          {TABS.map((t) => (
            <button key={t} className={`btn${t === tab ? "" : " ghost"}`} onClick={() => setTab(t)}>
              {t} ({counts[t]})
            </button>
          ))}
        </div>
        {groups.length === 0 ? (
          <p className="empty">
            {tab === "Pending"
              ? "Nothing to review. A lift needs at least 3 logged sessions before the AI suggests a target."
              : `No ${tab.toLowerCase()} suggestions.`}
          </p>
        ) : (
          groups.map((g) => (
            <div key={g.id} className="sg-group">
              <div className="sg-group-head">
                <h3>{g.name}</h3>
                {tab === "Pending" && g.items.length > 1 && (
                  <button className="btn ghost" disabled={busy} onClick={() => approveAll(g.id)}>Approve all ({g.items.length})</button>
                )}
              </div>
              {g.items.map((s) => (
                <Suggestion key={s._id} s={s} tab={tab} busy={busy} onDecide={decide} />
              ))}
            </div>
          ))
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>About this AI</h2>
        </div>
        <div className="ins-text">
          <p>
            For every lift, two models are tested on the member's past sessions: a <strong>trend regression</strong> on the estimated 1-rep max, and
            simply <strong>repeating the last session</strong>. The one with the lower error is used for that lift.
          </p>
          <p>
            Average error on past sessions: trend {m.error.maeTrend ?? "-"} kg, repeat-last {m.error.maeLast ?? "-"} kg, model used per lift{" "}
            {m.error.maeChosen ?? "-"} kg ({m.models.trend} lifts use the trend, {m.models.last} repeat the last session).
          </p>
          <p>
            Safety rules: weights move in 2.5 kg steps, never more than +5% in one session, a lighter week is suggested after 3 weeks without a new
            best, and nothing that changes the load reaches the member until you approve it.
          </p>
        </div>
      </section>
    </>
  );
}