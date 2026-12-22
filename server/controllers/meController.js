const Member = require("../models/Member");
const Membership = require("../models/Membership");
const { applyFields, MOBILE_RE } = require("../utils/fields");
const { effectiveStatus } = require("../utils/dates");
const Attendance = require("../models/Attendance");
const Payment = require("../models/Payment");

const DAY = 24 * 60 * 60 * 1000;

// GET /api/me/overview   (member) - everything the member home page needs
exports.getOverview = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).populate("trainer", "name mobile specialization");
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    const now = new Date();
    const rows = await Membership.find({ member: member._id }).sort({ endDate: -1 }).limit(20).populate("plan", "name durationMonths");
    const memberships = rows.map((m) => ({ ...m.toObject(), status: effectiveStatus(m, now) }));

    let current = memberships.find((m) => m.status === "Active");
    if (!current) {
      current = memberships.filter((m) => m.status === "Upcoming").sort((a, b) => a.startDate - b.startDate)[0];
    }
    if (current) {
      const span = current.endDate - current.startDate;
      current.daysLeft = Math.max(0, Math.ceil((current.endDate - now) / DAY));
      current.progress = span > 0 ? Math.min(1, Math.max(0, (now - current.startDate) / span)) : 1;
    }

    const since = new Date(now.getTime() - 30 * DAY);
    const [visitDays, payments] = await Promise.all([
      Attendance.countDocuments({ member: member._id, date: { $gte: since } }),
      Payment.find({ member: member._id }).sort({ paymentDate: -1 }).limit(10),
    ]);

    res.json({
      member,
      email: req.user.email,
      trainer: member.trainer || null,
      current: current || null,
      latestExpired: current ? null : memberships.find((m) => m.status === "Expired") || null,
      memberships,
      visitsLast30Days: visitDays,
      payments,
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/me/profile   (member edits own details)
exports.updateProfile = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id });
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    if (req.body.mobile !== undefined && !MOBILE_RE.test(req.body.mobile)) {
      return res.status(400).json({ message: "Mobile must be 10 digits" });
    }
    applyFields(member, req.body, ["name", "mobile", "gender", "dob", "address", "emergencyContact"]);
    await member.save();
    res.json(await Member.findById(member._id).populate("trainer", "name mobile specialization"));
  } catch (err) {
    next(err);
  }
};