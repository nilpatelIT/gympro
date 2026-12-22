import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import { fmtDate } from "../../utils/format";
import CrowdHeatmap, { fmtHour } from "../../components/CrowdHeatmap";
import "../../styles/crowd.css";

export default function CrowdForecast() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = (refresh = false) => {
    setLoading(true);
    setError("");
    api
      .get("/forecast/crowd", { params: refresh ? { refresh: 1 } : {} })
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)))
      .finally(() => setLoading(false));
  };
  useEffect(() => load(), []);

  const m = data?.meta;
  const hasTest = m && m.maeBaseline !== null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Peak hours</h1>
          <p>Expected gym crowd for every weekday and hour, forecast from attendance history</p>
        </div>
        <button className="btn ghost" onClick={() => load(true)} disabled={loading}>
          {loading ? "Working…" : "Retrain"}
        </button>
      </div>

      {error && <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>}

      {data && (
        <>
          <section className="panel">
            <div className="panel-head">
              <h2>Week at a glance</h2>
            </div>
            <CrowdHeatmap data={data} />
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Busiest and quietest hour by day</h2>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Busiest hour</th>
                    <th>Quietest hour</th>
                  </tr>
                </thead>
                <tbody>
                  {data.insights.map((i) => (
                    <tr key={i.day}>
                      <td>{i.day}</td>
                      <td>
                        {fmtHour(i.busiestHour)} <span className="cell-sub">about {i.busiestValue} people</span>
                      </td>
                      <td>
                        {fmtHour(i.quietestHour)} <span className="cell-sub">about {i.quietestValue} people</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>About this forecast</h2>
            </div>
            <dl className="kv" style={{ padding: "0 20px 20px" }}>
              <div>
                <dt>History used</dt>
                <dd>
                  {m.historyDays} days with check-ins ({fmtDate(m.firstDate)} to {fmtDate(m.lastDate)})
                </dd>
              </div>
              <div>
                <dt>Model used</dt>
                <dd>{m.model === "forest" ? "Random forest" : "Average by weekday and hour"}</dd>
              </div>
              {hasTest ? (
                <div>
                  <dt>Accuracy check</dt>
                  <dd>
                    Tested on the last {m.testDays} days it was never trained on. Average error per hour: average model{" "}
                    {m.maeBaseline}, random forest {m.maeForest} check-ins.
                  </dd>
                </div>
              ) : (
                <div>
                  <dt>Accuracy check</dt>
                  <dd>Needs about 5 weeks of history to test the models against each other.</dd>
                </div>
              )}
            </dl>
          </section>
        </>
      )}
    </>
  );
}