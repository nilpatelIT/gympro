import { useEffect, useState } from "react";
import api from "../services/api";
import "../styles/announce.css";

const KEY = "gympro_dismissed_notices";
const read = () => {
  try { return JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch { return []; }
};
const dmy = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// Gym notices (closed, new timings, holiday, offer) shown at the top of member and trainer pages.
export default function AnnouncementBanner() {
  const [items, setItems] = useState([]);
  const [hidden, setHidden] = useState(read);

  useEffect(() => {
    api.get("/announcements/active").then((r) => setItems(r.data)).catch(() => {});
  }, []);

  const dismiss = (id) => {
    const next = [...hidden, id];
    setHidden(next);
    try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const shown = items.filter((a) => !hidden.includes(a._id));
  if (!shown.length) return null;

  return (
    <div className="an-banners" role="status">
      {shown.map((a) => (
        <div key={a._id} className={`an-banner ${a.type}`}>
          <div>
            <strong>{a.title}</strong>
            {a.startDate && (
              <small>
                {dmy(a.startDate)}
                {a.endDate && dmy(a.endDate) !== dmy(a.startDate) ? ` to ${dmy(a.endDate)}` : ""}
              </small>
            )}
          </div>
          <button type="button" aria-label="Dismiss" onClick={() => dismiss(a._id)}>×</button>
        </div>
      ))}
    </div>
  );
}