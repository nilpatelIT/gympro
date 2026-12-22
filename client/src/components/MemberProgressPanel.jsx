import { useEffect, useState } from "react";
import api, { errMsg } from "../services/api";
import ProgressCharts from "./ProgressCharts";

// Loads and shows one member's progress on the trainer's member page.
export default function MemberProgressPanel({ memberId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    api
      .get(`/trainer/members/${memberId}/progress`)
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  }, [memberId]);

  if (error) return <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>;
  if (!data) return <div className="splash">Loading progress…</div>;
  return <ProgressCharts data={data} />;
}