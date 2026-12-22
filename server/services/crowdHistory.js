// Turns attendance check-ins into hourly counts for the crowd forecast.
const Attendance = require("../models/Attendance");

const DAY = 86400000;
const OPEN_HOURS = Array.from({ length: 18 }, (_, i) => i + 5); // 5 AM to 10 PM
const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Pure function (no DB). Counts check-ins per (date, hour) in the server's local time.
// "days" lists only dates that have at least one check-in: attendance arrives by CSV upload,
// so a date with nothing usually means "not imported yet", not "gym was empty".
function bucketCheckins(rows, { now = new Date(), days = 112, hours = OPEN_HOURS } = {}) {
  const today = dateKey(now); // today is still in progress, so leave it out
  const since = new Date(now.getTime() - days * DAY);
  const active = new Set();
  const counts = new Map();

  for (const r of rows) {
    const t = new Date(r.checkIn);
    if (Number.isNaN(t.getTime()) || t < since) continue;
    const key = dateKey(t);
    if (key === today) continue;
    active.add(key);
    const h = t.getHours();
    if (!hours.includes(h)) continue;
    const k = `${key}|${h}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  }

  return {
    days: [...active].sort(),
    counts: [...counts].map(([k, count]) => {
      const [date, hour] = k.split("|");
      return { date, hour: Number(hour), count };
    }),
    hours,
  };
}

async function buildCrowdHistory(now = new Date(), days = 112) {
  const since = new Date(now.getTime() - days * DAY);
  const rows = await Attendance.find({ status: "Present", checkIn: { $gte: since } }).select("checkIn").lean();
  return bucketCheckins(rows, { now, days });
}

module.exports = { buildCrowdHistory, bucketCheckins, OPEN_HOURS };