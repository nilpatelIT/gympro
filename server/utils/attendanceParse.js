// Parses the two formats used in the attendance import CSV.
// Both throw a plain Error with a human-readable message on bad input.

// "01-09-2026" -> local midnight Date
const parseImportDate = (s) => {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(s || "").trim());
  if (!m) throw new Error(`Bad date "${s}" (use DD-MM-YYYY)`);
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd)) throw new Error(`Bad date "${s}"`);
  return d;
};

// combine a day + "07:32 AM" -> Date at that exact time
const parseImportTime = (dayDate, s) => {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(s || "").trim());
  if (!m) throw new Error(`Bad time "${s}" (use hh:mm AM/PM)`);
  let [, h, min, ap] = m;
  h = Number(h);
  min = Number(min);
  if (h < 1 || h > 12 || min > 59) throw new Error(`Bad time "${s}"`);
  if (ap.toUpperCase() === "AM") h = h === 12 ? 0 : h;
  else h = h === 12 ? 12 : h + 12;
  const d = new Date(dayDate);
  d.setHours(h, min, 0, 0);
  return d;
};

module.exports = { parseImportDate, parseImportTime };