import { useState } from "react";
import useNotice from "../../hooks/useNotice";
import { todayInput } from "../../utils/format";
import { downloadReport } from "../../utils/download";
import Field from "../../components/Field";
import "../../styles/finance.css";

const daysAgoInput = (n) => {
  const t = new Date();
  t.setDate(t.getDate() - n);
  return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function Buttons({ busy, onPick }) {
  return (
    <div className="fin-actions">
      <button className="btn" disabled={busy} onClick={() => onPick("xlsx")}>Excel</button>
      <button className="btn ghost" disabled={busy} onClick={() => onPick("pdf")}>PDF</button>
    </div>
  );
}

export default function Reports() {
  const [month, setMonth] = useState(todayInput().slice(0, 7));
  const [from, setFrom] = useState(daysAgoInput(29));
  const [to, setTo] = useState(todayInput());
  const [busy, setBusy] = useState(false);
  const [notice, showNotice] = useNotice();

  const run = async (path, params, name) => {
    setBusy(true);
    try {
      await downloadReport(path, params, name);
    } catch (err) {
      showNotice(err.message);
    }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reports</h1>
          <p>Download Excel or PDF files to print, share or keep for records</p>
        </div>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      <div className="rep-grid">
        <section className="rep-card">
          <h2>Finance report</h2>
          <p>Income, expenses and profit for one month, with every payment and expense listed.</p>
          <Field label="Month">
            <input type="month" value={month} max={todayInput().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} />
          </Field>
          <Buttons busy={busy || !month} onPick={(f) => run("/reports/finance", { month, format: f }, `gympro-finance-${month}.${f}`)} />
        </section>

        <section className="rep-card">
          <h2>Members report</h2>
          <p>Every member with their latest plan, status, end date and trainer.</p>
          <Buttons busy={busy} onPick={(f) => run("/reports/members", { format: f }, `gympro-members-${todayInput()}.${f}`)} />
        </section>

        <section className="rep-card">
          <h2>Attendance report</h2>
          <p>Check-ins for a date range, up to one year and 10,000 check-ins.</p>
          <div className="rep-row">
            <Field label="From">
              <input type="date" value={from} max={to || todayInput()} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To">
              <input type="date" value={to} min={from} max={todayInput()} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
          <Buttons busy={busy || !from || !to} onPick={(f) => run("/reports/attendance", { from, to, format: f }, `gympro-attendance-${from}-to-${to}.${f}`)} />
        </section>
      </div>
    </>
  );
}