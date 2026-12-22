const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Payment = require("../models/Payment");
const Expense = require("../models/Expense");
const Attendance = require("../models/Attendance");
const { loadFinance, monthRange } = require("../services/finance");
const { toExcel, toPdf, fmtTime } = require("../services/reportWriters");
const { parseDay, effectiveStatus } = require("../utils/dates");

const DAY = 86400000;
const MAX_ATTENDANCE_ROWS = 10000;
const MAX_ATTENDANCE_DAYS = 366;
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const longDay = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const FORMATS = {
  xlsx: { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  pdf: { type: "application/pdf" },
};

const formatOf = (req) => {
  const f = String(req.query.format || "xlsx").toLowerCase();
  return FORMATS[f] ? f : null;
};

const send = (res, format, name, buffer) => {
  res.setHeader("Content-Type", FORMATS[format].type);
  res.setHeader("Content-Disposition", `attachment; filename="${name}.${format}"`);
  res.send(buffer);
};

// GET /api/reports/finance?month=2026-09&format=xlsx|pdf   (admin)
exports.financeReport = async (req, res, next) => {
  try {
    const format = formatOf(req);
    if (!format) return res.status(400).json({ message: "Format must be xlsx or pdf" });
    const range = monthRange(req.query.month);
    if (!range) return res.status(400).json({ message: "Month must look like 2026-09" });

    const [fin, payments, expenses] = await Promise.all([
      loadFinance(req.query.month),
      Payment.find({ status: "Paid", paymentDate: { $gte: range.start, $lt: range.end } })
        .sort({ paymentDate: 1 })
        .populate("member", "name mobile")
        .populate({ path: "membership", populate: { path: "plan", select: "name" } })
        .lean(),
      Expense.find({ date: { $gte: range.start, $lt: range.end } }).sort({ date: 1 }).lean(),
    ]);

    const payRows = payments.map((p) => ({
      date: new Date(p.paymentDate),
      member: p.member?.name || "-",
      mobile: p.member?.mobile || "-",
      plan: p.membership?.plan?.name || "-",
      method: p.method,
      reference: p.transactionId || "-",
      amount: p.amount,
    }));
    const expRows = expenses.map((e) => ({ date: new Date(e.date), type: e.type, description: e.description || "-", amount: e.amount }));
    const typeRows = fin.expenseByType.map((r) => ({ name: r.name, total: r.total, share: `${r.share}%` }));
    const methodRows = fin.incomeByMethod.map((r) => ({ name: r.name, total: r.total, share: `${r.share}%` }));
    const summary = [
      ["Income (paid payments)", fin.income],
      ["Expenses", fin.expenses],
      ["Profit", fin.profit],
      ["Profit margin", fin.margin === null ? "-" : `${fin.margin}%`],
    ];

    const payCols = [
      { header: "Date", key: "date", type: "date", width: 12 },
      { header: "Member", key: "member", width: 22 },
      { header: "Mobile", key: "mobile", width: 13 },
      { header: "Plan", key: "plan", width: 16 },
      { header: "Method", key: "method", width: 10 },
      { header: "Reference", key: "reference", width: 18 },
      { header: "Amount", key: "amount", type: "money", width: 14, align: "right" },
    ];
    const expCols = [
      { header: "Date", key: "date", type: "date", width: 12 },
      { header: "Type", key: "type", width: 16 },
      { header: "Description", key: "description", width: 40 },
      { header: "Amount", key: "amount", type: "money", width: 14, align: "right" },
    ];
    const splitCols = (head) => [
      { header: head, key: "name", width: 24 },
      { header: "Amount", key: "total", type: "money", width: 14, align: "right" },
      { header: "Share", key: "share", width: 10, align: "right" },
    ];

    const name = `gympro-finance-${range.key}`;
    if (format === "xlsx") {
      const buf = await toExcel([
        { name: "Summary", title: `Finance report: ${range.label}`, subtitle: "Amounts in rupees", summary, columns: splitCols("Expense type"), rows: typeRows },
        { name: "Income by method", title: "Income by payment method", columns: splitCols("Method"), rows: methodRows },
        { name: "Payments", title: `Payments received: ${range.label}`, columns: payCols, rows: payRows },
        { name: "Expenses", title: `Expenses: ${range.label}`, columns: expCols, rows: expRows },
      ]);
      return send(res, format, name, buf);
    }
    const buf = await toPdf({
      title: `Finance report: ${range.label}`,
      subtitle: "Income counts paid payments only. Amounts in rupees (Rs.).",
      sections: [
        { heading: "Summary", summary },
        { heading: "Expenses by type", columns: splitCols("Expense type"), rows: typeRows, empty: "No expenses recorded this month." },
        { heading: "Income by payment method", columns: splitCols("Method"), rows: methodRows, empty: "No payments this month." },
        { heading: `Payments (${payRows.length})`, columns: payCols, rows: payRows, empty: "No payments this month." },
        { heading: `Expenses (${expRows.length})`, columns: expCols, rows: expRows, empty: "No expenses this month." },
      ],
    });
    send(res, format, name, buf);
  } catch (err) {
    next(err);
  }
};

// GET /api/reports/members?format=xlsx|pdf   (admin) - every member with the latest membership
exports.membersReport = async (req, res, next) => {
  try {
    const format = formatOf(req);
    if (!format) return res.status(400).json({ message: "Format must be xlsx or pdf" });

    const [members, memberships] = await Promise.all([
      Member.find().sort({ name: 1 }).populate("trainer", "name").lean(),
      Membership.find().populate("plan", "name").lean(),
    ]);
    const latest = new Map();
    for (const ms of memberships) {
      const k = String(ms.member);
      if (!latest.has(k) || ms.endDate > latest.get(k).endDate) latest.set(k, ms);
    }

    const now = new Date();
    const rows = members.map((m) => {
      const ms = latest.get(String(m._id));
      return {
        name: m.name,
        mobile: m.mobile,
        gender: m.gender || "-",
        joined: m.joinDate ? new Date(m.joinDate) : null,
        plan: ms?.plan?.name || "-",
        status: ms ? effectiveStatus(ms, now) : "No plan",
        ends: ms ? new Date(ms.endDate) : null,
        trainer: m.trainer?.name || "-",
      };
    });

    const columns = [
      { header: "Name", key: "name", width: 22 },
      { header: "Mobile", key: "mobile", width: 13 },
      { header: "Gender", key: "gender", width: 9 },
      { header: "Joined", key: "joined", type: "date", width: 12 },
      { header: "Plan", key: "plan", width: 14 },
      { header: "Status", key: "status", width: 10 },
      { header: "Ends on", key: "ends", type: "date", width: 12 },
      { header: "Trainer", key: "trainer", width: 18 },
    ];
    const counts = ["Active", "Expired", "Frozen", "Upcoming", "No plan"].map((s) => [s, rows.filter((r) => r.status === s).length]).filter(([, n]) => n > 0);
    const summary = [["Total members", rows.length], ...counts];
    // counts are plain numbers, shown without the rupee format
    const asText = summary.map(([k, v]) => [k, String(v)]);
    const name = `gympro-members-${ymd(now)}`;

    if (format === "xlsx") {
      return send(res, format, name, await toExcel([{ name: "Members", title: "Members report", subtitle: `As of ${longDay(now)}`, summary: asText, columns, rows }]));
    }
    // the PDF drops the gender column so the table fits the page
    const pdfCols = columns.filter((c) => c.key !== "gender");
    send(
      res,
      format,
      name,
      await toPdf({ title: "Members report", subtitle: `As of ${longDay(now)}`, sections: [{ heading: "Overview", summary: asText }, { heading: "All members", columns: pdfCols, rows, empty: "No members yet." }] })
    );
  } catch (err) {
    next(err);
  }
};

// GET /api/reports/attendance?from=2026-09-01&to=2026-09-30&format=xlsx|pdf   (admin)
// Default: the last 30 days. Limited to one year and 10,000 rows so the file stays usable.
exports.attendanceReport = async (req, res, next) => {
  try {
    const format = formatOf(req);
    if (!format) return res.status(400).json({ message: "Format must be xlsx or pdf" });

    const today = parseDay();
    const from = req.query.from ? parseDay(String(req.query.from)) : new Date(today.getTime() - 29 * DAY);
    const to = req.query.to ? parseDay(String(req.query.to)) : today;
    if (!from || !to) return res.status(400).json({ message: "Enter valid dates" });
    if (to < from) return res.status(400).json({ message: "The end date is before the start date" });
    if ((to - from) / DAY >= MAX_ATTENDANCE_DAYS) return res.status(400).json({ message: "Choose a range of one year or less" });

    const filter = { status: "Present", date: { $gte: from, $lt: new Date(to.getTime() + DAY) } };
    const count = await Attendance.countDocuments(filter);
    if (count > MAX_ATTENDANCE_ROWS) {
      return res.status(400).json({ message: `That range has ${count} check-ins, more than the ${MAX_ATTENDANCE_ROWS} a report can hold. Choose a shorter range.` });
    }

    const records = await Attendance.find(filter).sort({ date: 1, checkIn: 1 }).populate("member", "name mobile").lean();
    const rows = records.map((a) => ({
      date: new Date(a.date),
      member: a.member?.name || "-",
      mobile: a.member?.mobile || "-",
      checkIn: fmtTime(new Date(a.checkIn)),
    }));

    const columns = [
      { header: "Date", key: "date", type: "date", width: 12 },
      { header: "Member", key: "member", width: 24 },
      { header: "Mobile", key: "mobile", width: 14 },
      { header: "Check in", key: "checkIn", width: 12 },
    ];
    const days = new Set(rows.map((r) => ymd(r.date))).size;
    const people = new Set(rows.map((r) => r.mobile)).size;
    const summary = [
      ["Period", `${longDay(from)} to ${longDay(to)}`],
      ["Check-ins", String(rows.length)],
      ["Different members", String(people)],
      ["Days with check-ins", String(days)],
    ];
    const name = `gympro-attendance-${ymd(from)}-to-${ymd(to)}`;

    if (format === "xlsx") {
      return send(res, format, name, await toExcel([{ name: "Attendance", title: "Attendance report", summary, columns, rows }]));
    }
    send(res, format, name, await toPdf({ title: "Attendance report", sections: [{ heading: "Overview", summary }, { heading: "Check-ins", columns, rows, empty: "No check-ins in this period." }] }));
  } catch (err) {
    next(err);
  }
};