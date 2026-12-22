// Small CSV parser for the attendance import file. No quoted-comma support needed
// since every column (name, mobile, date, time) is plain text without commas.
export function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return { headers: [], rows: [] };

  const headers = lines[0].split(",").map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    const row = {};
    headers.forEach((h, i) => (row[h] = cells[i] ?? ""));
    return row;
  });
  return { headers, rows };
}

// Maps the file's human headers to the field names the API expects.
export function toImportRows(rows) {
  return rows.map((r) => ({
    name: r["Member Name"] || "",
    mobile: r["Mobile"] || "",
    date: r["Date"] || "",
    checkIn: r["Check In"] || "",
  }));
}