import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import { fmtDate, money } from "../../utils/format";
import DataTable from "../../components/DataTable";
import ChurnWhatIfDialog from "../../components/ChurnWhatIfDialog";
import ChurnContactDialog from "../../components/ChurnContactDialog";

const TONE = { High: "risk-high", Medium: "warn", Low: "active" };
const OUTCOME_BADGE = { Renewed: "active", Returned: "active", Waiting: "warn", "No response": "inactive" };

const daysAgoText = (d) => {
  const n = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
};

function outcomeText(o, windowDays) {
  if (o.status === "Renewed") return `Paid ${money(o.paidAmount)} on ${fmtDate(o.paidAt)}`;
  if (o.status === "Returned") return `Visited on ${fmtDate(o.visitedAt)}`;
  if (o.status === "Waiting") return `${o.daysLeft} day${o.daysLeft === 1 ? "" : "s"} left`;
  return `No visit or payment in ${windowDays} days`;
}

export default function ChurnRisk() {
  const [data, setData] = useState(null);
  const [results, setResults] = useState(null);
  const [level, setLevel] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [contacting, setContacting] = useState(null);
  const [simulating, setSimulating] = useState(null);
  const [notice, showNotice] = useNotice();

  const load = () => {
    setLoading(true);
    setError("");
    api
      .get("/churn")
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)))
      .finally(() => setLoading(false));
    api
      .get("/churn/outreach")
      .then((res) => setResults(res.data))
      .catch(() => setResults(null));
  };
  useEffect(load, []);

  const rows = (data?.members || []).filter((m) => !level || m.riskLevel === level);
  const s = results?.summary;

  const columns = [
    {
      key: "name",
      header: "Member",
      render: (m) => (
        <>
          {m.name}
          <span className="cell-sub">{m.mobile}</span>
        </>
      ),
    },
    {
      key: "risk",
      header: "Churn risk",
      render: (m) => (
        <span className={`badge ${TONE[m.riskLevel]}`}>
          {m.riskLevel} · {Math.round(m.riskScore * 100)}%
        </span>
      ),
    },
    {
      key: "loss",
      header: "Revenue at risk",
      render: (m) => (
        <>
          {money(Math.round(m.expectedLoss))}
          <span className="cell-sub">of {money(m.renewalValue)} renewal</span>
        </>
      ),
    },
    {
      key: "why",
      header: "Why",
      render: (m) =>
        m.factors.length ? m.factors.map((f) => <div key={f}>{f}</div>) : <span className="cell-sub">Healthy engagement</span>,
    },
    {
      key: "last",
      header: "Last visit",
      render: (m) =>
        m.lastVisitDaysAgo === null ? "60+ days ago" : m.lastVisitDaysAgo === 0 ? "Today" : `${m.lastVisitDaysAgo} days ago`,
    },
    { key: "expiresOn", header: "Membership ends", render: (m) => fmtDate(m.expiresOn) },
    {
      key: "contact",
      header: "Last contact",
      render: (m) =>
        m.lastContact ? (
          <>
            {m.lastContact.channel} {daysAgoText(m.lastContact.sentAt)}
            <span className="cell-sub">
              <span className={`badge ${OUTCOME_BADGE[m.lastContact.status]}`}>{m.lastContact.status}</span>
              {m.lastContact.status === "Waiting" ? ` ${m.lastContact.daysLeft} days left` : ""}
            </span>
          </>
        ) : (
          <span className="muted-text">Not contacted</span>
        ),
    },
    {
      key: "actions",
      header: "",
      className: "actions",
      render: (m) => (
        <>
          <button className="link-btn" onClick={() => setSimulating(m)}>What-if</button>
          <button className="link-btn" onClick={() => setContacting(m)}>Contact</button>
        </>
      ),
    },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Churn risk</h1>
          <p>Members likely to leave, the revenue at stake, and what happened when you reached out</p>
        </div>
        <button className="btn ghost" onClick={load} disabled={loading}>
          Refresh
        </button>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      {data && (
        <>
          <div className="stat-strip" style={{ marginBottom: 20 }}>
            <div className="stat">
              <b>{data.scored}</b>
              <span>Members scored</span>
              <small>running or recently expired</small>
            </div>
            <div className="stat">
              <b>{data.summary.High}</b>
              <span>High risk</span>
              <small>reach out now</small>
            </div>
            <div className="stat">
              <b>{data.summary.Medium}</b>
              <span>Medium risk</span>
              <small>keep an eye on</small>
            </div>
            <div className="stat">
              <b>{data.summary.Low}</b>
              <span>Low risk</span>
              <small>engaged</small>
            </div>
          </div>
          <div className="stat-strip" style={{ marginBottom: 20, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
            <div className="stat">
              <b>{money(Math.round(data.atRisk.expected))}</b>
              <span>Expected revenue at risk</span>
              <small>risk × renewal value, added up over all members</small>
            </div>
            <div className="stat">
              <b>{money(data.atRisk.highValue)}</b>
              <span>Renewals in the high-risk group</span>
              <small>the most urgent money to protect</small>
            </div>
          </div>
        </>
      )}

      <section className="panel">
        <div className="toolbar">
          <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Filter by risk level">
            <option value="">All levels</option>
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
        </div>
        {error && <div className="form-error" style={{ margin: 16 }}>{error}</div>}
        <DataTable columns={columns} rows={rows} loading={loading} empty="No members to score yet." />
      </section>

      {s && (
        <section className="panel">
          <div className="panel-head">
            <h2>Did reaching out work?</h2>
          </div>
          {s.contacted === 0 ? (
            <p className="empty">No win-back attempts in the last 90 days. Use Contact on a high-risk member to start.</p>
          ) : (
            <>
              <div className="stat-strip" style={{ margin: "0 20px 16px" }}>
                <div className="stat">
                  <b>{s.contacted}</b>
                  <span>Members contacted</span>
                  <small>last 90 days</small>
                </div>
                <div className="stat">
                  <b>{s.rate === null ? "-" : `${s.rate}%`}</b>
                  <span>Came back or renewed</span>
                  <small>{s.closed ? `${s.closedWon} of ${s.closed} finished ${results.windowDays}-day checks` : "no check finished yet"}</small>
                </div>
                <div className="stat">
                  <b>{money(s.renewedAmount)}</b>
                  <span>Paid after contact</span>
                  <small>{s.renewed} payment{s.renewed === 1 ? "" : "s"} within {results.windowDays} days</small>
                </div>
                <div className="stat">
                  <b>{s.open}</b>
                  <span>Still waiting</span>
                  <small>{s.openWon} of them already came back</small>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Contacted</th>
                      <th>Risk then</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.recent.map((r) => (
                      <tr key={r._id}>
                        <td>
                          {r.member?.name || "Removed member"}
                          <span className="cell-sub">{r.member?.mobile}</span>
                        </td>
                        <td>
                          {fmtDate(r.sentAt)}
                          <span className="cell-sub">{r.channel}</span>
                        </td>
                        <td>{r.riskScore === null ? "-" : `${r.riskLevel} · ${Math.round(r.riskScore * 100)}%`}</td>
                        <td>
                          <span className={`badge ${OUTCOME_BADGE[r.outcome.status]}`}>{r.outcome.status}</span>
                          <span className="cell-sub">{outcomeText(r.outcome, results.windowDays)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="seg-note" style={{ padding: "12px 20px 16px", margin: 0 }}>
                This shows what happened after each message. There is no comparison group, so it does not prove the message caused the visit.
                Logging records that WhatsApp was opened, not that the message was sent.
              </p>
            </>
          )}
        </section>
      )}

      {simulating && <ChurnWhatIfDialog member={simulating} onClose={() => setSimulating(null)} />}

      {contacting && (
        <ChurnContactDialog
          member={contacting}
          onClose={() => setContacting(null)}
          onLogged={(msg) => {
            setContacting(null);
            showNotice(msg);
            load();
          }}
        />
      )}
    </>
  );
}