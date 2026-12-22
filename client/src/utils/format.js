export const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-";

export const inputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export const daysLeft = (d) => {
  const n = Math.ceil((new Date(d) - new Date()) / 86400000);
  return n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
};


// today as yyyy-mm-dd in the browser's local time (for <input type="date">)
export const todayInput = () => {
  const t = new Date();
  return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// Same rule as the server: last valid day = start + months - 1 day
export const calcEnd = (startStr, months) => {
  if (!startStr || !months) return null;
  const [y, m, d] = startStr.split("-").map(Number);
  const end = new Date(y, m - 1, d);
  end.setMonth(end.getMonth() + Number(months));
  if (end.getDate() !== d) end.setDate(0);
  end.setDate(end.getDate() - 1);
  return end;
};