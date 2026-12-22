const PDFDocument = require("pdfkit");

const dmy = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

// Builds the receipt PDF in memory and resolves to a Buffer (used as an email attachment).
function receiptPdf({ receiptNo, name, mobile, plan, amount, method, transactionId, date, startDate, endDate }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A5", margin: 36 });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(22).fillColor("#000").text("GymPro", 36, 36);
    doc.fontSize(11).fillColor("#666").text("Payment receipt", 36, doc.y);
    doc.moveDown(0.6).strokeColor("#c6ff3d").lineWidth(2).moveTo(36, doc.y).lineTo(doc.page.width - 36, doc.y).stroke();
    doc.moveDown(1).fillColor("#000").fontSize(11);

    const row = (k, v) => {
      const y = doc.y;
      doc.fillColor("#666").text(k, 36, y, { width: 110 });
      doc.fillColor("#000").text(String(v ?? "-"), 150, y, { width: doc.page.width - 186 });
      doc.moveDown(0.5);
    };
    row("Receipt no.", receiptNo);
    row("Date", dmy(date));
    row("Member", name);
    row("Mobile", mobile);
    row("Plan", plan);
    row("Valid", `${dmy(startDate)} to ${dmy(endDate)}`);
    row("Method", method);
    if (transactionId) row("Transaction id", transactionId);

    doc.moveDown(0.8).fontSize(16).fillColor("#000").text(`Amount paid: Rs. ${Number(amount).toLocaleString("en-IN")}`, 36);
    doc.moveDown(2).fontSize(9).fillColor("#888").text("This is a computer-generated receipt and needs no signature.", 36);
    doc.end();
  });
}

module.exports = { receiptPdf };