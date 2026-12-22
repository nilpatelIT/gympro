// Did a win-back attempt work? Judged from what happened in the 14 days after it.
//   Renewed      - a paid payment was recorded in the window
//   Returned     - the member checked in at the gym in the window
//   Waiting      - the window is still open and neither has happened yet
//   No response  - the window closed with neither
// There is no control group, so this shows what followed the message, not proof that the message caused it.
const Attendance = require("../models/Attendance");
const Payment = require("../models/Payment");

const DAY = 86400000;
const WINDOW_DAYS = 14;
const idOf = (m) => String(m && m._id ? m._id : m);

// Pure. list: outreach rows. visits: Map(memberId -> [Date]). payments: Map(memberId -> [{ id, date, amount }]).
// A payment is credited to one attempt only, so two messages close together cannot both claim it.
function assess(list, visits, payments, now = new Date()) {
  const claimed = new Set();
  const outcomes = new Map();
  const ordered = [...list].sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt));

  for (const o of ordered) {
    const start = new Date(o.sentAt);
    const end = new Date(start.getTime() + WINDOW_DAYS * DAY);
    const id = idOf(o.member);
    const visit = (visits.get(id) || []).filter((t) => t > start && t <= end).sort((a, b) => a - b)[0];
    const pay = (payments.get(id) || []).filter((p) => p.date > start && p.date <= end && !claimed.has(p.id)).sort((a, b) => a.date - b.date)[0];
    if (pay) claimed.add(pay.id);

    const open = now < end;
    outcomes.set(o, {
      status: pay ? "Renewed" : visit ? "Returned" : open ? "Waiting" : "No response",
      open,
      closesAt: end,
      daysLeft: open ? Math.ceil((end - now) / DAY) : 0,
      visitedAt: visit || null,
      paidAt: pay ? pay.date : null,
      paidAmount: pay ? pay.amount : 0,
    });
  }
  return list.map((o) => ({ ...o, outcome: outcomes.get(o) }));
}

// Pure. The success rate uses only attempts whose 14 days are over, so an early success is not
// counted before the failures it will be compared with have had time to show up.
function summarize(assessed) {
  const closed = assessed.filter((a) => !a.outcome.open);
  const won = closed.filter((a) => a.outcome.status === "Returned" || a.outcome.status === "Renewed");
  const openWon = assessed.filter((a) => a.outcome.open && (a.outcome.status === "Returned" || a.outcome.status === "Renewed"));
  return {
    contacted: assessed.length,
    closed: closed.length,
    closedWon: won.length,
    rate: closed.length ? Math.round((won.length / closed.length) * 100) : null,
    open: assessed.length - closed.length,
    openWon: openWon.length,
    renewed: assessed.filter((a) => a.outcome.status === "Renewed").length,
    renewedAmount: Math.round(assessed.reduce((s, a) => s + a.outcome.paidAmount, 0) * 100) / 100,
  };
}

async function loadAssessed(list, now = new Date()) {
  if (list.length === 0) return [];
  const ids = [...new Set(list.map((o) => idOf(o.member)))];
  const since = new Date(Math.min(...list.map((o) => new Date(o.sentAt).getTime())));
  const [att, pays] = await Promise.all([
    Attendance.find({ member: { $in: ids }, status: "Present", checkIn: { $gte: since } }).select("member checkIn").lean(),
    Payment.find({ member: { $in: ids }, status: "Paid", paymentDate: { $gte: since } }).select("member amount paymentDate").lean(),
  ]);
  const visits = new Map();
  for (const a of att) {
    const k = idOf(a.member);
    if (!visits.has(k)) visits.set(k, []);
    visits.get(k).push(new Date(a.checkIn));
  }
  const payments = new Map();
  for (const p of pays) {
    const k = idOf(p.member);
    if (!payments.has(k)) payments.set(k, []);
    payments.get(k).push({ id: String(p._id), date: new Date(p.paymentDate), amount: p.amount });
  }
  return assess(list, visits, payments, now);
}

module.exports = { assess, summarize, loadAssessed, WINDOW_DAYS };