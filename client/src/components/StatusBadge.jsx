export default function StatusBadge({ status }) {
  const tone = status === "Active" ? "active" : status === "Frozen" || status === "Upcoming" ? "warn" : "inactive";
  return <span className={`badge ${tone}`}>{status}</span>;
}