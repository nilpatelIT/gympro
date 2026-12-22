const Plan = require("../models/Plan");
const Membership = require("../models/Membership");
const { escapeRegex, getPaging, pageResult } = require("../utils/pagination");
const { applyFields } = require("../utils/fields");

// GET /api/plans?search=&status=&page=&limit=   (any logged-in user)
exports.getPlans = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaging(req.query);
    const filter = {};
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.search) filter.name = new RegExp(escapeRegex(String(req.query.search).trim()), "i");

    const [data, total] = await Promise.all([
      Plan.find(filter).sort({ durationMonths: 1 }).skip(skip).limit(limit),
      Plan.countDocuments(filter),
    ]);
    res.json(pageResult(data, total, page, limit));
  } catch (err) {
    next(err);
  }
};

// POST /api/plans
exports.createPlan = async (req, res, next) => {
  try {
    const { name, durationMonths, price, description, status } = req.body;
    const plan = await Plan.create({ name, durationMonths, price, description, status: status || undefined });
    res.status(201).json(plan);
  } catch (err) {
    next(err);
  }
};

// PUT /api/plans/:id
exports.updatePlan = async (req, res, next) => {
  try {
    const plan = await Plan.findById(req.params.id);
    if (!plan) return res.status(404).json({ message: "Plan not found" });
    applyFields(plan, req.body, ["name", "durationMonths", "price", "description", "status"]);
    await plan.save();
    res.json(plan);
  } catch (err) {
    next(err);
  }
};

// DELETE /api/plans/:id
exports.deletePlan = async (req, res, next) => {
  try {
    const plan = await Plan.findById(req.params.id);
    if (!plan) return res.status(404).json({ message: "Plan not found" });
    if (await Membership.exists({ plan: plan._id })) {
      return res.status(400).json({ message: "This plan is used by memberships. Set it to Inactive instead." });
    }
    await plan.deleteOne();
    res.json({ message: "Plan deleted" });
  } catch (err) {
    next(err);
  }
};
