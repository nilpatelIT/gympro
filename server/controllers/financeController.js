const { loadFinance } = require("../services/finance");

// GET /api/finance/summary?month=2026-09   (admin)
// Income, expenses and profit for the month, a 6-month trend, and breakdowns. No month = this month.
exports.getSummary = async (req, res, next) => {
  try {
    const data = await loadFinance(req.query.month);
    if (!data) return res.status(400).json({ message: "Month must look like 2026-09" });
    res.json(data);
  } catch (err) {
    next(err);
  }
};