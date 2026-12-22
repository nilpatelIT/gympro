// Income, expenses and profit by month.
// Months are cut in the SERVER'S LOCAL TIME (India), not UTC. Grouping with Mongo's $year/$month works in UTC,
// which puts a payment made on the 1st before 5:30 AM IST into the previous month. Here we fetch a date window
// and bucket in JavaScript with local getters, so 1 September always counts as September.
const Payment = require("../models/Payment");
const Expense = require("../models/Expense");

const pad = (n) => String(n).padStart(2, "0");
const r2 = (n) => Math.round(n * 100) / 100;
const sum = (a) => a.reduce((s, x) => s + x.amount, 0);
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

// "2026-09" -> { start, end (exclusive), key, label }. No value -> current month. Bad value -> null.
function monthRange(value, now = new Date()) {
  let y = now.getFullYear();
  let m = now.getMonth();
  if (value !== undefined && value !== "") {
    const hit = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(value));
    if (!hit) return null;
    y = Number(hit[1]);
    m = Number(hit[2]) - 1;
  }
  const start = new Date(y, m, 1);
  return {
    start,
    end: new Date(y, m + 1, 1),
    key: monthKey(start),
    label: start.toLocaleString("en-IN", { month: "long", year: "numeric" }),
  };
}

// Pure. Last `months` months ending at the month of `anchor`, zero-filled.
function buildTrend(payments, expenses, anchor, months = 6) {
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(anchor.getFullYear(), anchor.getMonth() - i, 1);
    out.push({ key: monthKey(d), label: d.toLocaleString("en-IN", { month: "short" }), income: 0, expenses: 0, profit: 0 });
  }
  const at = new Map(out.map((r) => [r.key, r]));
  for (const p of payments) {
    const r = at.get(monthKey(new Date(p.paymentDate)));
    if (r) r.income += p.amount;
  }
  for (const e of expenses) {
    const r = at.get(monthKey(new Date(e.date)));
    if (r) r.expenses += e.amount;
  }
  for (const r of out) {
    r.income = r2(r.income);
    r.expenses = r2(r.expenses);
    r.profit = r2(r.income - r.expenses);
  }
  return out;
}

// Pure. rows -> [{ name, total, share }] biggest first (share = % of the total)
function groupTotals(rows, keyOf) {
  const map = new Map();
  for (const x of rows) map.set(keyOf(x) || "Other", (map.get(keyOf(x) || "Other") || 0) + x.amount);
  const total = [...map.values()].reduce((s, v) => s + v, 0);
  return [...map]
    .map(([name, t]) => ({ name, total: r2(t), share: total ? Math.round((t / total) * 100) : 0 }))
    .sort((a, b) => b.total - a.total);
}

// Pure. One month of numbers from that month's payments and expenses.
function summarizeMonth(payments, expenses) {
  const income = r2(sum(payments));
  const spent = r2(sum(expenses));
  const profit = r2(income - spent);
  return {
    income,
    expenses: spent,
    profit,
    margin: income > 0 ? Math.round((profit / income) * 100) : null, // % of income kept; null when there is no income
    payments: payments.length,
    expenseByType: groupTotals(expenses, (e) => e.type),
    incomeByMethod: groupTotals(payments, (p) => p.method),
  };
}

const inRange = (d, range) => {
  const t = new Date(d);
  return t >= range.start && t < range.end;
};

// Numbers for one month plus a 6-month trend ending at that month. Returns null for a bad month value.
async function loadFinance(monthValue, now = new Date()) {
  const range = monthRange(monthValue, now);
  if (!range) return null;
  const from = new Date(range.start.getFullYear(), range.start.getMonth() - 5, 1);

  const [payments, expenses] = await Promise.all([
    Payment.find({ status: "Paid", paymentDate: { $gte: from, $lt: range.end } }).select("amount method paymentDate").lean(),
    Expense.find({ date: { $gte: from, $lt: range.end } }).select("amount type date").lean(),
  ]);

  return {
    month: range.key,
    label: range.label,
    ...summarizeMonth(
      payments.filter((p) => inRange(p.paymentDate, range)),
      expenses.filter((e) => inRange(e.date, range))
    ),
    trend: buildTrend(payments, expenses, range.start),
  };
}

module.exports = { loadFinance, monthRange, buildTrend, summarizeMonth, groupTotals, monthKey };