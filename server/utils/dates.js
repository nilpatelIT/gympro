// Day-level date helpers for memberships (server local time).

// "2026-09-21" -> local midnight. No value -> today. Invalid -> null.
const parseDay = (v) => {
  if (!v) {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  const d = new Date(v);
  return isNaN(d) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const addMonths = (date, n) => {
  const r = new Date(date);
  const day = r.getDate();
  r.setMonth(r.getMonth() + n);
  if (r.getDate() !== day) r.setDate(0); // e.g. 31 Jan + 1 month -> 28 Feb
  return r;
};

// Last valid day of a membership (end of that day): 1 Sep + 6 months -> 28 Feb 23:59:59
const membershipEnd = (start, months) => {
  const e = addMonths(start, months);
  e.setDate(e.getDate() - 1);
  e.setHours(23, 59, 59, 999);
  return e;
};

// Status shown to users, worked out from dates (no cron needed yet)
const effectiveStatus = (m, now = new Date()) => {
  if (m.status === "Frozen") return "Frozen";
  if (m.endDate < now) return "Expired";
  if (m.startDate > now) return "Upcoming";
  return "Active";
};

module.exports = { parseDay, addMonths, membershipEnd, effectiveStatus };