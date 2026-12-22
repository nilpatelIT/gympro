import { useEffect, useState } from "react";
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import api, { errMsg } from "../../services/api";
import "../../styles/segments.css";

// distinct colours, each segment is also named in the legend and in the table
const COLORS = ["#1f6f4a", "#d98f00", "#2f6db3", "#c4442d", "#7b5ea7"];

const fmtClock = (h) => {
  const hr = Math.floor(h);
  const min = Math.round((h - hr) * 60);
  const h12 = hr % 12 || 12;
  return `${h12}:${String(min === 60 ? 0 : min).padStart(2, "0")} ${hr < 12 ? "AM" : "PM"}`;
};
const lastVisit = (d) => (d === 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`);

function PointTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="seg-tip">
      <strong>{p.name}</strong>
      <div>{p.segmentName}</div>
    </div>
  );
}

export default function MemberSegments() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  const load = () => {
    setLoading(true);
    setError("");
    api
      .get("/segments")
      .then((res) => setData(res.data))
      .catch((err) => {
        setData(null);
        setError(errMsg(err));
      })
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const color = (id) => COLORS[id % COLORS.length];
  const nameOf = (id) => data?.segments.find((s) => s.id === id)?.name || "";
  const rows = (data?.members || []).filter((m) => filter === "" || String(m.segment) === filter);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Member segments</h1>
          <p>Members grouped by how they use the gym, found automatically with K-means clustering</p>
        </div>
        <button className="btn ghost" onClick={load} disabled={loading}>
          {loading ? "Working…" : "Refresh"}
        </button>
      </div>

      {error && <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>}

      {data && (
        <>
          <div className="seg-cards">
            {data.segments.map((s) => (
              <article key={s.id} className="seg-card" style={{ "--seg": color(s.id) }}>
                <div className="seg-card-head">
                  <h3>{s.name}</h3>
                  <span className="seg-count">{s.size}</span>
                </div>
                <p className="seg-desc">{s.description}</p>
                <dl className="seg-stats">
                  <div>
                    <dt>Visits per week</dt>
                    <dd>{s.center.visitsPerWeek}</dd>
                  </div>
                  <div>
                    <dt>Usual time</dt>
                    <dd>{fmtClock(s.center.avgHour)}</dd>
                  </div>
                  <div>
                    <dt>Weekend visits</dt>
                    <dd>{s.center.weekendShare}%</dd>
                  </div>
                  <div>
                    <dt>Last visit</dt>
                    <dd>{s.center.daysSinceLastVisit} days ago</dd>
                  </div>
                </dl>
                <p className="seg-action">
                  <strong>What to do:</strong> {s.action}
                </p>
              </article>
            ))}
          </div>

          <section className="panel">
            <div className="panel-head">
              <h2>How members group</h2>
            </div>
            <p className="seg-note">Each dot is a member. Dots that sit close together behave alike.</p>
            <div className="seg-chart" role="img" aria-label="Scatter plot of members coloured by segment">
              <ResponsiveContainer width="100%" height={320}>
                <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" dataKey="x" hide />
                  <YAxis type="number" dataKey="y" hide />
                  <Tooltip content={<PointTip />} cursor={{ strokeDasharray: "3 3" }} />
                  {data.segments.map((s) => (
                    <Scatter
                      key={s.id}
                      name={s.name}
                      fill={color(s.id)}
                      data={data.members.filter((m) => m.segment === s.id).map((m) => ({ ...m, segmentName: s.name }))}
                    />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="seg-legend">
              {data.segments.map((s) => (
                <span key={s.id}>
                  <span className="seg-dot" style={{ "--seg": color(s.id) }} />
                  {s.name}
                </span>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Members</h2>
            </div>
            <div className="toolbar">
              <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by segment">
                <option value="">All segments</option>
                {data.segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.size})
                  </option>
                ))}
              </select>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Segment</th>
                    <th>Visits per week</th>
                    <th>Last visit</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m._id}>
                      <td>
                        {m.name}
                        <span className="cell-sub">{m.mobile}</span>
                      </td>
                      <td>
                        <span className="seg-dot" style={{ "--seg": color(m.segment) }} />
                        {nameOf(m.segment)}
                      </td>
                      <td>{m.visitsPerWeek}</td>
                      <td>{lastVisit(m.lastVisitDaysAgo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {(data.notGrouped.newMembers.length > 0 || data.notGrouped.noVisits.length > 0) && (
            <section className="panel">
              <div className="panel-head">
                <h2>Not grouped</h2>
              </div>
              {data.notGrouped.newMembers.length > 0 && (
                <p className="seg-names">
                  <strong>New members ({data.notGrouped.newMembers.length}):</strong> joined in the last 2 weeks, too early to judge.{" "}
                  {data.notGrouped.newMembers.map((m) => m.name).join(", ")}
                </p>
              )}
              {data.notGrouped.noVisits.length > 0 && (
                <p className="seg-names">
                  <strong>No visits in {data.meta.windowDays / 7} weeks ({data.notGrouped.noVisits.length}):</strong>{" "}
                  {data.notGrouped.noVisits.map((m) => m.name).join(", ")}. Check the Churn risk page for these.
                </p>
              )}
            </section>
          )}

          <section className="panel">
            <div className="panel-head">
              <h2>About this analysis</h2>
            </div>
            <dl className="kv" style={{ padding: "0 20px 20px" }}>
              <div>
                <dt>Members grouped</dt>
                <dd>
                  {data.meta.clustered}, using the last {data.meta.windowDays / 7} weeks of attendance
                </dd>
              </div>
              <div>
                <dt>What is compared</dt>
                <dd>Visits per week, weeks attended, weekend share, usual time of day, days since last visit</dd>
              </div>
              <div>
                <dt>Number of groups</dt>
                <dd>
                  {data.meta.k}, chosen automatically. Tried:{" "}
                  {data.meta.tried.map((t) => `k=${t.k} (score ${t.silhouette})`).join(", ")}. The score shows how clearly separated
                  the groups are, higher is better.
                </dd>
              </div>
            </dl>
          </section>
        </>
      )}
    </>
  );
}