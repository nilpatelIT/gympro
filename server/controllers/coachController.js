const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Attendance = require("../models/Attendance");
const WorkoutLog = require("../models/WorkoutLog");
const WorkoutSuggestion = require("../models/WorkoutSuggestion");
const { buildCoachReport } = require("../services/coachReport");

const DAY = 86400000;

// GET /api/me/coach   (member)
// A weekly coach report built from the member's own attendance, workout logs, approved targets and plan end date.
exports.getCoach = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).select("_id name joinDate");
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    const now = new Date();
    const [attendance, logs, approved, memberships] = await Promise.all([
      Attendance.find({ member: member._id, status: "Present" }).select("date checkIn").lean(),
      WorkoutLog.find({ member: member._id, date: { $gte: new Date(now.getTime() - 90 * DAY) }, weight: { $gt: 0 }, reps: { $gt: 0 } })
        .select("date exercise weight reps sets rpe")
        .lean(),
      WorkoutSuggestion.find({ member: member._id, status: "Approved" }).select("key basedOn decidedAt").lean(),
      Membership.find({ member: member._id }).select("endDate status").lean(),
    ]);

    // days left on the latest membership (frozen ones are skipped: the member paused on purpose)
    const live = memberships.filter((m) => m.status !== "Frozen");
    const latest = live.length ? live.reduce((a, b) => (b.endDate > a.endDate ? b : a)) : null;
    const daysToExpiry = latest ? Math.ceil((new Date(latest.endDate) - now) / DAY) : null;

    res.json({
      name: member.name.split(" ")[0],
      ...buildCoachReport({ attendance, logs, joinDate: member.joinDate, approved, daysToExpiry, now }),
    });
  } catch (err) {
    next(err);
  }
};