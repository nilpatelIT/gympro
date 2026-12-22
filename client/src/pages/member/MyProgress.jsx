import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import ProgressCharts from "../../components/ProgressCharts";
import ProgressTabs from "../../components/ProgressTabs";
import WeightForecast from "../../components/WeightForecast";

export default function MyProgress() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    api
      .get("/me/progress")
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, []);

  if (error)
    return (
      <div className="panel">
        <p className="empty">
          {error} <button className="link-btn" onClick={load}>Try again</button>
        </p>
      </div>
    );
  if (!data) return <div className="splash">Loading…</div>;

  return (
    <>
          <ProgressTabs />
      <div className="page-head">
        
        <div>
          <h1>My progress</h1>
          <p>Your lifts, weekly volume and gym visits in one place.</p>
        </div>
      </div>
           <WeightForecast />
      <div style={{ height: 20 }} />
      <ProgressCharts data={data} />
    </>
  );
}