import { useEffect, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import api, { errMsg } from "../../services/api";
import "../../styles/lab.css";

const pct = (v) => `${Math.round(v * 100)}%`;
const LABELS = {
  daysSinceLastVisit: "Days since last visit", visitsLast30d: "Visits, last 30 days", visitDrop30d: "Visit drop vs prev. month",
  daysToExpiry: "Days to expiry", avgRenewalDelayDays: "Avg renewal delay", membershipCount: "Memberships so far", hasUnpaidLatest: "Latest plan unpaid",
};

export default function ModelLab() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [thr, setThr] = useState(0.5);

  useEffect(() => {
    api.get("/lab").then((r) => setD(r.data)).catch((e) => setError(errMsg(e))).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="splash">Evaluating the model…</div>;
  if (error) return <div className="form-error">{error}</div>;

  const { production: p, comparison, roc, confusion: cm, thresholds, calibration, stress, weights, dataset } = d;
  const bestAuc = Math.max(...comparison.map((c) => c.auc));
  const row = thresholds.reduce((a, b) => (Math.abs(b.threshold - thr) < Math.abs(a.threshold - thr) ? b : a));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>AI model lab</h1>
          <p>How good is the churn model, compared with simpler alternatives, and where does it break</p>
        </div>
      </div>

      <div className="lab-note">
        <strong>Read this first.</strong> {dataset.note} {dataset.rows.toLocaleString()} simulated members ({dataset.train.toLocaleString()} train /{" "}
        {dataset.test.toLocaleString()} test), {pct(dataset.churnRate)} churn rate. Retrain on real renewal outcomes before using it for real decisions.
      </div>

      <div className="lab-kpis">
        {[["ROC-AUC", p.auc], ["Accuracy", p.accuracy], ["Precision", p.precision], ["Recall", p.recall], ["F1", p.f1]].map(([k, v]) => (
          <div className="lab-kpi" key={k}><span>{k}</span><strong>{v.toFixed(3)}</strong></div>
        ))}
      </div>

      <div className="lab-card" style={{ marginBottom: 20 }}>
        <h3>Why logistic regression? Model comparison</h3>
        <p>Same data, same split. Cross-validated AUC (5 folds) shows the result is not luck of one split. The no-ML rule is the baseline an owner would use by hand.</p>
        <div style={{ overflowX: "auto" }}>
          <table className="lab-table">
            <thead><tr><th>Model</th><th>AUC</th><th>CV AUC (±sd)</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead>
            <tbody>
              {comparison.map((c) => (
                <tr key={c.name} className={c.inUse ? "is-use" : ""}>
                  <td>{c.name}</td>
                  <td>{c.auc.toFixed(3)}{c.auc === bestAuc ? " ★" : ""}</td>
                  <td>{c.cvAucMean == null ? "-" : `${c.cvAucMean.toFixed(3)} ± ${c.cvAucStd.toFixed(3)}`}</td>
                  <td>{c.precision.toFixed(3)}</td><td>{c.recall.toFixed(3)}</td><td>{c.f1.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="lab-read">Logistic regression wins on AUC and CV AUC here, and is the only one whose score can be explained feature by feature in plain English. That is why it is the one in use.</p>
      </div>

      <div className="lab-grid">
        <div className="lab-card">
          <h3>ROC curve</h3>
          <p>Closer to the top-left is better. The dashed line is random guessing.</p>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={roc} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="fpr" type="number" domain={[0, 1]} tickFormatter={pct} label={{ value: "False positive rate", position: "insideBottom", offset: -2 }} height={40} />
              <YAxis type="number" domain={[0, 1]} tickFormatter={pct} width={44} />
              <Tooltip formatter={(v) => pct(v)} />
              <Line dataKey="tpr" name="True positive rate" stroke="var(--accent)" dot={false} strokeWidth={2} />
              <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#999" strokeDasharray="5 5" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="lab-card">
          <h3>Confusion matrix (threshold 0.5)</h3>
          <p>What the model got right and wrong on the {dataset.test} held-out members.</p>
          <div className="lab-cm">
            <div />
            <div className="h">Predicted stays</div><div className="h">Predicted churns</div>
            <div className="h">Actually stayed</div>
            <div className="c good"><strong>{cm.tn}</strong>true negative</div>
            <div className="c bad"><strong>{cm.fp}</strong>false alarm</div>
            <div className="h">Actually churned</div>
            <div className="c bad"><strong>{cm.fn}</strong>missed</div>
            <div className="c good"><strong>{cm.tp}</strong>caught</div>
          </div>
          <p className="lab-read">The model catches <b>{cm.tp}</b> of <b>{cm.tp + cm.fn}</b> real churners but raises <b>{cm.fp}</b> false alarms. For a gym a false alarm costs one friendly message, a miss costs a membership, so favouring recall is deliberate.</p>
        </div>

        <div className="lab-card">
          <h3>Choose a threshold</h3>
          <p>Lower it to catch more churners and contact more people. Raise it to contact fewer, more certain ones.</p>
          <input type="range" min="0.2" max="0.8" step="0.1" value={thr} onChange={(e) => setThr(Number(e.target.value))} style={{ width: "100%" }} />
          <table className="lab-table" style={{ marginTop: 8 }}>
            <tbody>
              <tr><td>Threshold</td><td>{row.threshold}</td></tr>
              <tr><td>Precision (flagged who really churn)</td><td>{pct(row.precision)}</td></tr>
              <tr><td>Recall (churners caught)</td><td>{pct(row.recall)}</td></tr>
              <tr><td>Members flagged out of {dataset.test}</td><td>{row.flagged}</td></tr>
            </tbody>
          </table>
        </div>

        <div className="lab-card">
          <h3>Calibration</h3>
          <p>Predicted risk against what actually happened. On the dashed line means the percentage can be read literally.</p>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={calibration} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="predicted" type="number" domain={[0, 1]} tickFormatter={pct} label={{ value: "Predicted risk", position: "insideBottom", offset: -2 }} height={40} />
              <YAxis type="number" domain={[0, 1]} tickFormatter={pct} width={44} />
              <Tooltip formatter={(v) => pct(v)} />
              <Line dataKey="observed" name="Observed churn" stroke="var(--accent)" strokeWidth={2} />
              <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#999" strokeDasharray="5 5" />
            </ComposedChart>
          </ResponsiveContainer>
          <p className="lab-read">The curve sits <b>below</b> the line: the model over-states risk because it is trained with balanced class weights. Treat the score as a <b>ranking</b>, not a literal probability.</p>
        </div>

        <div className="lab-card">
          <h3>Robustness to noisy labels</h3>
          <p>AUC after randomly flipping a share of the test labels, like mistakes in real records.</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={stress.map((s) => ({ ...s, name: pct(s.labelNoise) }))}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" label={{ value: "Labels flipped", position: "insideBottom", offset: -2 }} height={40} />
              <YAxis domain={[0.4, 1]} width={44} />
              <Tooltip />
              <Bar dataKey="auc" name="AUC" fill="var(--accent)" />
              <ReferenceLine y={0.5} stroke="#c4442d" strokeDasharray="4 4" label="random" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="lab-card">
          <h3>What the model learned</h3>
          <p>Positive pushes towards churn, negative pushes away (standardised inputs, so sizes are comparable).</p>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart layout="vertical" data={weights.map((w) => ({ ...w, name: LABELS[w.feature] || w.feature }))} margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" />
              <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} />
              <Tooltip />
              <ReferenceLine x={0} stroke="#999" />
              <Bar dataKey="weight" fill="var(--accent)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </>
  );
}