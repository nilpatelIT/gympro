import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import api, { errMsg } from "../../services/api";
import { daysLeft, fmtDate, money } from "../../utils/format";
import StatusBadge from "../../components/StatusBadge";
import Sparkline from "../../components/Sparkline";

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");

    api
      .get("/dashboard/stats")
      .then((res) => setStats(res.data))
      .catch((err) => setError(errMsg(err)));
  };

  useEffect(load, []);

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  if (error) {
    return (
      <div className="panel">
        <p className="empty">
          {error}{" "}
          <button className="link-btn" onClick={load}>
            Try again
          </button>
        </p>
      </div>
    );
  }

  if (!stats) {
    return <div className="splash">Loading…</div>;
  }

  const noRevenue = stats.revenueByMonth.every(
    (m) => m.total === 0
  );

  return (
    <>
      {/* PAGE HEADER */}
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p>{today}</p>
        </div>
      </div>

      {/* MAIN STAT BENTO GRID */}
      <div className="stat-strip bento">
        {/* MEMBERS */}
        <div className="stat">
          <b>{stats.totalMembers}</b>
          <span>Members</span>
          <small>{stats.activeMembers} active</small>
        </div>

        {/* MEMBERSHIPS */}
        <div className="stat">
          <b>{stats.activeMemberships}</b>
          <span>Running memberships</span>
          <small>not yet expired</small>
        </div>

        {/* TRAINERS */}
        <div className="stat">
          <b>{stats.trainers}</b>
          <span>Trainers</span>
          <small>{stats.plans} plans on offer</small>
        </div>

        {/* REVENUE */}
        <div className="stat">
          <b>{money(stats.revenueThisMonth)}</b>
          <span>Revenue this month</span>
          <small>paid payments only</small>

          <Sparkline
            data={stats.revenueByMonth.map((m) => m.total)}
          />
        </div>
      </div>

      {/* EXPENSE + PROFIT */}
      <div
        className="stat-strip"
        style={{
          marginTop: 20,
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        }}
      >
        {/* EXPENSES */}
        <div className="stat">
          <b>{money(stats.expensesThisMonth)}</b>
          <span>Expenses this month</span>
          <small>rent, salaries, bills</small>
        </div>

        {/* PROFIT / LOSS */}
        <div className="stat">
          <b>{money(stats.profitThisMonth)}</b>
          <span>
            {stats.profitThisMonth < 0
              ? "Loss"
              : "Profit"}{" "}
            this month
          </span>
          <small>income minus expenses</small>
        </div>
      </div>

      {/* DASHBOARD GRID */}
      <div className="dash-grid">
        {/* REVENUE CHART */}
        <section className="panel">
          <div className="panel-head">
            <h2>Revenue, last 6 months</h2>
          </div>

          <div className="panel-body">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart
                data={stats.revenueByMonth}
                margin={{
                  top: 8,
                  right: 8,
                  left: 0,
                  bottom: 0,
                }}
              >
                <CartesianGrid vertical={false} />

                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 13 }}
                />

                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  domain={[
                    0,
                    (max) => Math.max(max, 1000),
                  ]}
                  tick={{ fontSize: 13 }}
                  tickFormatter={(v) =>
                    v >= 1000 ? `${v / 1000}k` : v
                  }
                />

                <Tooltip
                  formatter={(v) => [
                    money(v),
                    "Revenue",
                  ]}
                />

                <Bar
                  dataKey="total"
                  className="chart-bar"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>

            {noRevenue && (
              <p className="muted">
                No payments recorded yet. They will show
                here once payments are added.
              </p>
            )}
          </div>
        </section>

        {/* EXPIRING MEMBERSHIPS */}
        <section className="panel">
          <div className="panel-head">
            <h2>Expiring this week</h2>
          </div>

          {stats.expiringSoon.length === 0 ? (
            <p className="empty">
              No memberships expire in the next 7 days.
            </p>
          ) : (
            <ul className="list">
              {stats.expiringSoon.map((m) => (
                <li key={m._id}>
                  <span>
                    <strong>{m.member?.name}</strong>

                    <span className="cell-sub">
                      {m.plan?.name}
                    </span>
                  </span>

                  <span className="right">
                    {daysLeft(m.endDate)}

                    <span className="cell-sub">
                      {fmtDate(m.endDate)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* NEWEST MEMBERS */}
      <section className="panel">
        <div className="panel-head">
          <h2>Newest members</h2>
        </div>

        {stats.recentMembers.length === 0 ? (
          <p className="empty">
            No members yet. Add the first one from the
            Members page.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>Joined</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {stats.recentMembers.map((m) => (
                  <tr key={m._id}>
                    <td>
                      <button type="button" className="name-btn" onClick={() => window.dispatchEvent(new CustomEvent("gympro:member", { detail: { id: m._id } }))}>
                        {m.name}
                      </button>
                    </td>

                    <td>{m.mobile}</td>

                    <td>{fmtDate(m.joinDate)}</td>

                    <td>
                      <StatusBadge status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}