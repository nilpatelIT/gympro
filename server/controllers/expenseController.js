const mongoose = require("mongoose");
const Expense = require("../models/Expense");
const { TYPES } = require("../models/Expense");
const { escapeRegex, getPaging, pageResult } = require("../utils/pagination");
const { parseDay } = require("../utils/dates");
const { monthRange } = require("../services/finance");

const MAX_AMOUNT = 10000000;
const endOfToday = () => new Date(parseDay().getTime() + 86400000);

// Checks the form fields. partial = true for edits (only the fields that were sent are checked).
// Returns { error } or { values }.
function readBody(b, partial) {
  const values = {};

  if (!partial || b.type !== undefined) {
    if (!TYPES.includes(b.type)) return { error: "Choose a valid expense type" };
    values.type = b.type;
  }
  if (!partial || b.amount !== undefined) {
    const amount = Number(b.amount);
    if (b.amount === "" || b.amount === null || !Number.isFinite(amount) || amount <= 0) return { error: "Amount must be greater than 0" };
    if (amount > MAX_AMOUNT) return { error: "Amount looks too large. Check the number" };
    values.amount = Math.round(amount * 100) / 100;
  }
  if (!partial || b.date !== undefined) {
    const d = b.date === undefined || b.date === "" ? parseDay() : parseDay(String(b.date));
    if (!d) return { error: "Enter a valid date" };
    if (d >= endOfToday()) return { error: "Date cannot be in the future" };
    values.date = d;
  }
  if (b.description !== undefined) {
    const text = String(b.description).trim();
    if (text.length > 200) return { error: "Description can be at most 200 characters" };
    values.description = text || undefined;
  }
  return { values };
}

// GET /api/expenses?month=2026-09&type=&search=&page=&limit=   (admin)
// No month = all time. The summary total covers every row that matches the filters, not just this page.
exports.getExpenses = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaging(req.query);
    const filter = {};

    if (req.query.month) {
      const range = monthRange(req.query.month);
      if (!range) return res.status(400).json({ message: "Month must look like 2026-09" });
      filter.date = { $gte: range.start, $lt: range.end };
    }
    if (TYPES.includes(req.query.type)) filter.type = req.query.type;
    if (req.query.search) filter.description = new RegExp(escapeRegex(String(req.query.search).trim()), "i");

    const [rows, total, agg] = await Promise.all([
      Expense.find(filter).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Expense.countDocuments(filter),
      Expense.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
    ]);
    res.json({ ...pageResult(rows, total, page, limit), summary: { total: agg[0]?.total || 0 } });
  } catch (err) {
    next(err);
  }
};

// POST /api/expenses   { type, amount, date?, description? }   (admin)
exports.createExpense = async (req, res, next) => {
  try {
    const { error, values } = readBody(req.body, false);
    if (error) return res.status(400).json({ message: error });
    res.status(201).json(await Expense.create(values));
  } catch (err) {
    next(err);
  }
};

// PUT /api/expenses/:id   (admin)
exports.updateExpense = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Expense not found" });
    const expense = await Expense.findById(req.params.id);
    if (!expense) return res.status(404).json({ message: "Expense not found" });

    const { error, values } = readBody(req.body, true);
    if (error) return res.status(400).json({ message: error });
    expense.set(values);
    await expense.save();
    res.json(expense);
  } catch (err) {
    next(err);
  }
};

// DELETE /api/expenses/:id   (admin)
exports.deleteExpense = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Expense not found" });
    const expense = await Expense.findById(req.params.id);
    if (!expense) return res.status(404).json({ message: "Expense not found" });
    await expense.deleteOne();
    res.json({ message: "Expense deleted" });
  } catch (err) {
    next(err);
  }
};