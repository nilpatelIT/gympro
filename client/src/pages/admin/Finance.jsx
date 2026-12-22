import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import { money, todayInput } from "../../utils/format";
import { downloadReport } from "../../utils/download";
import "../../styles/finance.css";

const NAMES = { income: "Income", expenses: "Expenses", profit: "Profit" };

function Split({ title, rows, empty }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
      </div>
      {rows.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{title.includes("method") ? "Method" : "Type"}</th>
                <th>Amount</th>
                <th>Share</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td>{money(r.total)}</td>
                  <td>{r.share}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function Finance() {
  const [month, setMonth] = useState(todayInput().slice(0, 7));
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, showNotice] = useNotice();

  useEffect(() => {
    if (!month) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .get("/finance/summary", { params: { month } })
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(errMsg(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [month]);

  const download = async (format) => {
    setBusy(true);
    try {
      await downloadReport("/reports/finance", { month, format }, `gympro-finance-${month}.${format}`);
    } catch (err) {
      showNotice(err.message);
    }
    setBusy(false);
  };

  const profitClass = data ? (data.profit < 0 ? "fin-neg" : "fin-pos") : "";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Finance</h1>
          <p>Income, expenses and profit by month</p>
        </div>
        <div className="fin-actions">
          <div className="fin-month">
            <input type="month" value={month} max={todayInput().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
          </div>
          <button className="btn ghost" disabled={busy || !data} onClick={() => download("xlsx")}>Excel report</button>
          <button className="btn ghost" disabled={busy || !data} onClick={() => download("pdf")}>PDF report</button>
        </div>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}
      {error && <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>}
      {!data && loading && <div className="splash">Loading…</div>}

      {data && (
        <>
          <div className="stat-strip" style={{ marginBottom: 20 }}>
            <div className="stat">
              <b>{money(data.income)}</b>
              <span>Income</span>
              <small>{data.payments} paid payments, {data.label}</small>
            </div>
            <div className="stat">
              <b>{money(data.expenses)}</b>
              <span>Expenses</span>
              <small>{data.label}</small>
            </div>
            <div className="stat">
              <b className={profitClass}>{money(data.profit)}</b>
              <span>{data.profit < 0 ? "Loss" : "Profit"}</span>
              <small>income minus expenses</small>
            </div>
            <div className="stat">
              <b className={profitClass}>{data.margin === null ? "-" : `${data.margin}%`}</b>
              <span>Profit margin</span>
              <small>{data.margin === null ? "no income this month" : "share of income kept"}</small>
            </div>
          </div>

          <section className="panel">
            <div className="panel-head">
              <h2>Last 6 months</h2>
            </div>
            <div className="panel-body">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#D9DFDB" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#5F6F69", fontSize: 13 }} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={52}
                    tick={{ fill: "#5F6F69", fontSize: 13 }}
                    tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${v / 1000}k` : v)}
                  />
                  <ReferenceLine y={0} stroke="#5F6F69" />
                  <Tooltip formatter={(v, name) => [money(v), NAMES[name] || name]} cursor={{ fill: "#EEF1EE" }} />
                  <Legend formatter={(name) => NAMES[name] || name} />
                  <Bar dataKey="income" fill="#17352E" radius={[3, 3, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="expenses" fill="#D98F00" radius={[3, 3, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="profit" fill="#2F6DB3" radius={[3, 3, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="fin-note">Income counts payments with status Paid, grouped by the date they were made. Months follow India time.</p>
          </section>

          <div className="fin-split">
            <Split title="Expenses by type" rows={data.expenseByType} empty="No expenses recorded this month." />
            <Split title="Income by payment method" rows={data.incomeByMethod} empty="No payments this month." />
          </div>
        </>
      )}
    </>
  );
}