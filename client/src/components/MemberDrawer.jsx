import { useEffect, useRef, useState } from "react";
import api, { errMsg } from "../services/api";
import { fmtDate, money } from "../utils/format";
import StatusBadge from "./StatusBadge";

// Anything can open it: window.dispatchEvent(new CustomEvent("gympro:member", { detail: { id } }))
const RISK = { High: "risk-high", Medium: "warn", Low: "active" };

export default function MemberDrawer() {
  const [id, setId] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const closeBtn = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    const onOpen = (e) => {
      if (!e.detail?.id) return;
      opener.current = document.activeElement;
      setId(e.detail.id);
    };
    window.addEventListener("gympro:member", onOpen);
    return () => window.removeEventListener("gympro:member", onOpen);
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setData(null);
    setError("");
    api
      .get(`/members/${id}/overview`)
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(errMsg(err)));
    setTimeout(() => closeBtn.current?.focus(), 0);
    return () => {
      cancelled = true;
    };
  }, [id]);

  const close = () => {
    setId(null);
    opener.current?.focus?.();
  };

  useEffect(() => {
    if (!id) return;
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id]);

  if (!id) return null;

  const m = data?.member;
  const digits = (m?.mobile || "").replace(/\D/g, "");
  const wa = digits.length === 10 ? `91${digits}` : digits.length === 12 && digits.startsWith("91") ? digits : null;
  const cur = data?.current;
  const ask = () => {
    close();
    window.dispatchEvent(new CustomEvent("gympro:ask", { detail: { text: `Tell me about ${m.name}` } }));
  };

  return (
    <>
      <div className="mdr-scrim" onClick={close} />
      <aside className="mdr" role="dialog" aria-modal="true" aria-label="Member details">
        <header className="mdr-head">
          <div>
            <h2>{m ? m.name : "Member"}</h2>
            {m && (
              <div className="mdr-sub">
                <StatusBadge status={m.status} /> <span>Joined {fmtDate(m.joinDate)}</span>
              </div>
            )}
          </div>
          <button ref={closeBtn} type="button" className="icon-btn" onClick={close} aria-label="Close member details">
            ✕
          </button>
        </header>

        <div className="mdr-body">
          {error && <div className="form-error" role="alert">{error}</div>}
          {!data && !error && <div className="mdr-skel" aria-label="Loading" />}

          {data && (
            <>
              <div className="mdr-actions">
                {digits && <a className="btn ghost" href={`tel:${digits}`}>Call</a>}
                {wa && <a className="btn ghost" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">WhatsApp</a>}
                <button type="button" className="btn" onClick={ask}>Ask assistant</button>
              </div>

              <dl className="kv">
                <div><dt>Mobile</dt><dd>{m.mobile}</dd></div>
                <div><dt>Email</dt><dd>{m.email || "-"}</dd></div>
                <div><dt>Trainer</dt><dd>{m.trainer || "None assigned"}</dd></div>
              </dl>

              <h3>Membership</h3>
              {cur ? (
                <div className="mdr-card">
                  <div className="mdr-row">
                    <strong>{cur.plan}</strong>
                    <StatusBadge status={cur.status} />
                  </div>
                  <div className="mdr-big">
                    {cur.status === "Upcoming" ? "Starts soon" : cur.daysLeft}
                    {cur.status !== "Upcoming" && <small>{cur.daysLeft === 1 ? "day left" : "days left"}</small>}
                  </div>
                  {cur.status !== "Upcoming" && (
                    <div className="hh-bar" role="img" aria-label={`${Math.round(cur.progress * 100)}% of the membership used`}>
                      <div style={{ width: `${Math.round(cur.progress * 100)}%` }} />
                    </div>
                  )}
                  <p className="mdr-note">{fmtDate(cur.startDate)} to {fmtDate(cur.endDate)}</p>
                  {cur.due > 0 ? <p className="mdr-due">Due: {money(cur.due)} of {money(cur.amount)}</p> : <p className="mdr-note">Fully paid ({money(cur.amount)})</p>}
                </div>
              ) : (
                <p className="empty">No active membership.</p>
              )}

              <h3>Activity</h3>
              <div className="mdr-tiles">
                <div><b>{data.visits.last30}</b><span>visits, 30 days</span></div>
                <div><b>{data.visits.last90}</b><span>visits, 90 days</span></div>
                <div><b>{data.visits.lastVisit ? fmtDate(data.visits.lastVisit) : "None"}</b><span>last visit</span></div>
              </div>

              {data.churn && (
                <>
                  <h3>Churn risk</h3>
                  <div className="mdr-card">
                    <div className="mdr-row">
                      <span className={`badge ${RISK[data.churn.riskLevel] || ""}`}>{data.churn.riskLevel} risk · {Math.round(data.churn.riskScore * 100)}%</span>
                      <span className="mdr-note">Expected loss {money(data.churn.expectedLoss)}</span>
                    </div>
                    {data.churn.factors.length > 0 && (
                      <ul className="mdr-list">
                        {data.churn.factors.map((f, i) => (
                          <li key={i}>{typeof f === "string" ? f : f.text || f.label || ""}</li>
                        ))}
                      </ul>
                    )}
                    <p className="mdr-note">A model estimate, not a certainty.</p>
                  </div>
                </>
              )}

              <h3>Recent payments</h3>
              {data.payments.length === 0 ? (
                <p className="empty">No payments yet.</p>
              ) : (
                <ul className="mdr-list">
                  {data.payments.map((p) => (
                    <li key={p._id}>
                      <span>{fmtDate(p.paymentDate)} · {p.method}</span>
                      <b>{money(p.amount)}</b>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mdr-note">Total paid so far: {money(data.totalPaid)}</p>

              {data.memberships.length > 1 && (
                <>
                  <h3>Membership history</h3>
                  <ul className="mdr-list">
                    {data.memberships.map((s) => (
                      <li key={s._id}>
                        <span>{s.plan} · {fmtDate(s.startDate)}</span>
                        <StatusBadge status={s.status} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}