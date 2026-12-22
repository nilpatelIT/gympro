const Member = require("../models/Member");
const Trainer = require("../models/Trainer");
const Plan = require("../models/Plan");
const Membership = require("../models/Membership");
const { loadFinance } = require("../services/finance");

// GET /api/dashboard/stats  (admin)
exports.getStats = async (req, res, next) => {
  try {
    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [totalMembers, activeMembers, trainers, plans, activeMemberships, finance, expiringSoon, recentMembers] = await Promise.all([
      Member.countDocuments(),
      Member.countDocuments({ status: "Active" }),
      Trainer.countDocuments({ status: "Active" }),
      Plan.countDocuments({ status: "Active" }),
      Membership.countDocuments({ status: "Active", endDate: { $gte: now } }),
      loadFinance(undefined, now), // months are cut in local (India) time, see services/finance.js
      Membership.find({ status: "Active", endDate: { $gte: now, $lte: in7Days } })
        .sort({ endDate: 1 })
        .limit(6)
        .populate("member", "name mobile")
        .populate("plan", "name"),
      Member.find().sort({ createdAt: -1 }).limit(5).select("name mobile joinDate status"),
    ]);

    res.json({
      totalMembers,
      activeMembers,
      trainers,
      plans,
      activeMemberships,
      revenueThisMonth: finance.income,
      expensesThisMonth: finance.expenses,
      profitThisMonth: finance.profit,
      revenueByMonth: finance.trend.map((m) => ({ label: m.label, total: m.income })),
      expiringSoon,
      recentMembers,
    });
  } catch (err) {
    next(err);
  }
};