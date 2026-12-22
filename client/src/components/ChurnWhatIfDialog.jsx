import { useEffect, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api, { errMsg } from "../services/api";
import { money } from "../utils/format";
import Modal from "./Modal";
import "../styles/churn.css";

const TONE = { High: "risk-high", Medium: "warn", Low: "active" };
const pct = (p) => `${Math.round(p * 100)}%`;

// "What if this member came in more often?" The numbers come from the same churn model, re-scored with changed inputs.
export default function ChurnWhatIfDialog({ member, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [visits, setVisits] = useState(4);
  const [paid, setPaid] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/churn/${member._id}/whatif`)
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(errMsg(err)));
    return () => {
      cancelled = true;
    };
  }, [member._id]);

  let body = null;
  if (error) body = <div className="form-error" role="alert">{error}</div>;
  else if (!data) body = <p className="empty">Working it out…</p>;
  else {
    const m = data.member;
    const curve = paid && data.curvePaid ? data.curvePaid : data.curve;
    const before = data.curve[0];
    const after = curve[visits];
    const lossBefore = before.risk * m.renewalValue;
    const lossAfter = after.risk * m.renewalValue;
    const saved = Math.max(0, lossBefore - lossAfter);
    const rows = data.curve.map((p, k) => ({
      visits: k,
      visitsOnly: Math.round(p.risk * 100),
      withPayment: data.curvePaid ? Math.round(data.curvePaid[k].risk * 100) : undefined,
    }));

    body = (
      <>
        <p className="ch-intro">
          Now: <span className={`badge ${TONE[m.riskLevel]}`}>{m.riskLevel} · {pct(m.riskScore)}</span>{" "}
          {m.factors.length ? m.factors.join(" · ") : "Healthy engagement"}
        </p>

        <div className="wi-controls">
          <div className="wi-slider">
            <label htmlFor="wi-visits">Extra visits in the next 30 days</label>
            <input id="wi-visits" type="range" min="0" max="12" value={visits} onChange={(e) => setVisits(Number(e.target.value))} />
            <output htmlFor="wi-visits">{visits}</output>
          </div>
          {m.hasUnpaidLatest && (
            <label className="wi-check">
              <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
              The unpaid membership gets paid
            </label>
          )}
        </div>

        <div className="wi-result">
          <div>
            <b>{pct(before.risk)}</b>
            <span>Risk now</span>
          </div>
          <div>
            <b>{pct(after.risk)}</b>
            <span>Risk after</span>
          </div>
          <div>
            <b>{money(Math.round(saved))}</b>
            <span>Expected ₹ at risk removed (of {money(Math.round(lossBefore))})</span>
          </div>
        </div>
        <p className="wi-summary">
          {visits === 0 && !paid
            ? "Move the slider to see what changes."
            : after.risk < before.risk
              ? `If ${m.name} comes in ${visits} more time${visits === 1 ? "" : "s"}${paid ? " and the unpaid membership is paid" : ""}, the model's risk drops from ${pct(before.risk)} to ${pct(after.risk)}.`
              : "With these changes the model sees no improvement."}
        </p>

        <div role="img" aria-label="Churn risk by number of extra visits">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
              <CartesianGrid vertical={false} stroke="#D9DFDB" />
              <XAxis dataKey="visits" tickLine={false} label={{ value: "Extra visits in the next 30 days", position: "insideBottom", offset: -8, fontSize: 12 }} />
              <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} width={44} />
              <Tooltip formatter={(v, name) => [`${v}%`, name]} labelFormatter={(k) => `${k} extra visits`} />
              <Legend verticalAlign="top" height={28} />
              <Line type="monotone" dataKey="visitsOnly" name="Visits only" stroke="#17352E" strokeWidth={2} dot={false} />
              {data.curvePaid && <Line type="monotone" dataKey="withPayment" name="Visits + payment recorded" stroke="#2F6DB3" strokeWidth={2} dot={false} strokeDasharray="5 4" />}
              <ReferenceDot x={visits} y={Math.round(after.risk * 100)} r={6} fill="#D98F00" stroke="#fff" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <p className="wi-note">
          This is the model's estimate, learned from patterns in its training data. It shows which changes matter most, not a promise. The biggest drop
          usually comes from the first visit, because a recent visit is a strong signal in the model.
        </p>
      </>
    );
  }

  return (
    <Modal title={`What-if: ${member.name}`} wide onClose={onClose}>
      {body}
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}