// Shared membership-creation logic, used by both:
//   - admin assigning a plan directly (membershipController)
//   - a member paying online (renewalController)
// Keeping this in one place means the date math and overlap rule can never drift apart.
const Member = require("../models/Member");
const Plan = require("../models/Plan");
const Membership = require("../models/Membership");
const { parseDay, membershipEnd } = require("../utils/dates");

class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const fmt = (d) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

// startDateStr is optional -> defaults to today (see utils/dates.parseDay)
async function createMembershipForMember(memberId, planId, startDateStr) {
  const [member, plan] = await Promise.all([Member.findById(memberId), Plan.findById(planId)]);
  if (!member) throw new AppError(404, "Member not found");
  if (!plan) throw new AppError(404, "Plan not found");
  if (plan.status !== "Active") throw new AppError(400, "This plan is inactive");

  const start = parseDay(startDateStr);
  if (!start) throw new AppError(400, "Invalid start date");
  const end = membershipEnd(start, plan.durationMonths);

  const clash = await Membership.findOne({ member: member._id, startDate: { $lte: end }, endDate: { $gte: start } });
  if (clash) {
    throw new AppError(
      400,
      `This member already has a membership from ${fmt(clash.startDate)} to ${fmt(clash.endDate)}. Choose a start date after it.`
    );
  }

  const membership = await Membership.create({
    member: member._id,
    plan: plan._id,
    startDate: start,
    endDate: end,
    amount: plan.price,
    status: "Active",
  });
  await membership.populate("plan", "name durationMonths");
  return { membership, plan, member };
}

module.exports = { createMembershipForMember, AppError };