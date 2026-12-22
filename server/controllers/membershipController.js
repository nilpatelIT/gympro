const Membership = require("../models/Membership");
const Payment = require("../models/Payment");
const { getPaging, pageResult } = require("../utils/pagination");
const { effectiveStatus } = require("../utils/dates");
const { createMembershipForMember, AppError } = require("../services/membershipService");

const withStatus = (m) => ({ ...m.toObject(), status: effectiveStatus(m) });

// GET /api/memberships?member=<id>&page=&limit=   (admin)
exports.getMemberships = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaging(req.query, 20);
    const filter = {};
    if (req.query.member) filter.member = String(req.query.member);

    const [rows, total] = await Promise.all([
      Membership.find(filter).sort({ endDate: -1 }).skip(skip).limit(limit).populate("plan", "name durationMonths"),
      Membership.countDocuments(filter),
    ]);
    res.json(pageResult(rows.map(withStatus), total, page, limit));
  } catch (err) {
    next(err);
  }
};

// POST /api/memberships   { member, plan, startDate? }   (admin)
exports.createMembership = async (req, res, next) => {
  try {
    const { member, plan, startDate } = req.body;
    if (!member || !plan) return res.status(400).json({ message: "Member and plan are required" });

    const { membership } = await createMembershipForMember(member, plan, startDate);
    res.status(201).json(withStatus(membership));
  } catch (err) {
    if (err instanceof AppError) return res.status(err.status).json({ message: err.message });
    next(err);
  }
};

// DELETE /api/memberships/:id   (admin) - for correcting a wrong assignment
exports.deleteMembership = async (req, res, next) => {
  try {
    const membership = await Membership.findById(req.params.id);
    if (!membership) return res.status(404).json({ message: "Membership not found" });
    if (await Payment.exists({ membership: membership._id })) {
      return res.status(400).json({ message: "Payments exist for this membership, so it cannot be removed." });
    }
    await membership.deleteOne();
    res.json({ message: "Membership removed" });
  } catch (err) {
    next(err);
  }
};