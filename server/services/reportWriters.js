// Builds Excel and PDF files from plain data. No database access here, so it is easy to test.
//
// Excel dates: exceljs writes a JS Date as a UTC date. A local-midnight Date in India (UTC+5:30) would land on the
// PREVIOUS day, so a 1 Sept payment would show as 31 Aug. excelDay() rebuilds the date at UTC midnight from the
// local year/month/day, so the cell shows the right day and stays a real, sortable date.
const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");

const excelDay = (d) => (d ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) : null);
const pad = (n) => String(n).padStart(2, "0");
const fmtDay = (d) => (d ? `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}` : "-");
const fmtTime = (d) => (d ? `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}` : "-");
// pdfkit's built-in font has no rupee sign, so the PDF uses "Rs."
const rs = (n) => `Rs. ${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const DARK = "FF17352E";
const GREY = "FF5F6F69";

// sheet = { name, title, subtitle?, summary?: [[label, value]], columns: [{ header, key, width, type? }], rows: [{...}] }
// type: "money" | "number" | "date" | undefined (text)
async function toExcel(sheets) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "GymPro";
  wb.created = new Date();

  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    ws.addRow([s.title]).font = { bold: true, size: 14 };
    if (s.subtitle) ws.addRow([s.subtitle]).font = { color: { argb: GREY } };
    ws.addRow([]);

    for (const [label, value] of s.summary || []) {
      const row = ws.addRow([label, value]);
      row.getCell(1).font = { bold: true };
      if (typeof value === "number") row.getCell(2).numFmt = "#,##0.00";
      row.getCell(2).alignment = { horizontal: "left" };
    }
    if (s.summary?.length) ws.addRow([]);

    const head = ws.addRow(s.columns.map((c) => c.header));
    head.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: DARK } };
    });

    for (const data of s.rows) {
      const row = ws.addRow(s.columns.map((c) => (c.type === "date" ? excelDay(data[c.key]) : data[c.key] ?? "")));
      s.columns.forEach((c, i) => {
        const cell = row.getCell(i + 1);
        if (c.type === "money") cell.numFmt = "#,##0.00";
        if (c.type === "date") cell.numFmt = "dd-mm-yyyy";
        if (c.type === "money" || c.type === "number") cell.alignment = { horizontal: "right" };
      });
    }

    s.columns.forEach((c, i) => (ws.getColumn(i + 1).width = c.width || 16));
    if (s.rows.length) ws.autoFilter = { from: { row: head.number, column: 1 }, to: { row: head.number + s.rows.length, column: s.columns.length } };
    ws.views = [{ state: "frozen", ySplit: head.number }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// sections = [{ heading, summary?: [[label, value]], columns: [{ header, key, width (relative), align?, type? }], rows, empty? }]
// type "money" is shown as Rs. 1,234.00, "date" as dd-mm-yyyy
function toPdf({ title, subtitle, sections }) {
  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const ROW = 20;

  doc.font("Helvetica-Bold").fontSize(20).fillColor("#17352E").text(title, left, doc.y);
  if (subtitle) doc.font("Helvetica").fontSize(10).fillColor("#5F6F69").text(subtitle);
  doc.moveDown(1);

  const show = (c, v) => (c.type === "money" ? rs(v) : c.type === "date" ? fmtDay(v) : v === undefined || v === null || v === "" ? "-" : String(v));

  for (const sec of sections) {
    if (doc.y + 60 > bottom()) doc.addPage();
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#17352E").text(sec.heading, left, doc.y);
    doc.moveDown(0.4);

    for (const [label, value] of sec.summary || []) {
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#222").text(`${label}: `, left, doc.y, { continued: true });
      doc.font("Helvetica").text(typeof value === "number" ? rs(value) : String(value));
    }
    if (sec.summary?.length) doc.moveDown(0.5);

    if (!sec.columns) {
      doc.moveDown(0.5);
      continue;
    }
    if (!sec.rows.length) {
      doc.font("Helvetica-Oblique").fontSize(10).fillColor("#5F6F69").text(sec.empty || "Nothing to show.", left, doc.y);
      doc.moveDown(1);
      continue;
    }

    const total = sec.columns.reduce((s, c) => s + (c.width || 1), 0);
    const widths = sec.columns.map((c) => ((c.width || 1) / total) * width);

    const header = (y) => {
      doc.rect(left, y, width, ROW).fill("#17352E");
      let x = left;
      sec.columns.forEach((c, i) => {
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#FFFFFF").text(c.header, x + 4, y + 6, { width: widths[i] - 8, height: 10, ellipsis: true, align: c.align || "left" });
        x += widths[i];
      });
      return y + ROW;
    };

    let y = header(doc.y);
    sec.rows.forEach((row, n) => {
      if (y + ROW > bottom()) {
        doc.addPage();
        y = header(doc.page.margins.top);
      }
      if (n % 2) doc.rect(left, y, width, ROW).fill("#F2F5F3");
      let x = left;
      sec.columns.forEach((c, i) => {
        doc.font("Helvetica").fontSize(9).fillColor("#222").text(show(c, row[c.key]), x + 4, y + 6, { width: widths[i] - 8, height: 10, ellipsis: true, align: c.align || "left" });
        x += widths[i];
      });
      y += ROW;
    });
    doc.y = y + 14;
    doc.x = left;
  }

  // footer: page numbers + date (bottom margin is lifted while writing so the footer cannot spill onto a new page)
  const range = doc.bufferedPageRange();
  const stamp = `Generated ${fmtDay(new Date())} ${fmtTime(new Date())}`;
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const saved = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(8).fillColor("#5F6F69");
    doc.text(`GymPro  |  ${stamp}`, left, doc.page.height - 28, { width: width / 2, lineBreak: false });
    doc.text(`Page ${i + 1} of ${range.count}`, left + width / 2, doc.page.height - 28, { width: width / 2, align: "right", lineBreak: false });
    doc.page.margins.bottom = saved;
  }

  doc.end();
  return done;
}

module.exports = { toExcel, toPdf, fmtDay, fmtTime, rs };