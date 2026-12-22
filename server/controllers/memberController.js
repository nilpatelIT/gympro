const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Payment = require("../models/Payment");
const Attendance = require("../models/Attendance");
const { effectiveStatus } = require("../utils/dates");
const { scoreAll, MlDown } = require("../services/churnScoring");
const { escapeRegex, getPaging, pageResult } = require("../utils/pagination");
const { applyFields, MOBILE_RE } = require("../utils/fields");
const { sendWelcome } = require("../services/mailEvents");

const withRefs = (q) => q.populate("user", "email isActive").populate("trainer", "name");

// GET /api/members?search=&status=&page=&limit=
exports.getMembers = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaging(req.query);
    const filter = {};
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(String(req.query.search).trim()), "i");
      filter.$or = [{ name: rx }, { mobile: rx }];
    }
    const [data, total] = await Promise.all([
      withRefs(Member.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Member.countDocuments(filter),
    ]);

    // attach each member's running plan for the list view
    const running = await Membership.find({
      member: { $in: data.map((m) => m._id) },
      status: "Active",
      endDate: { $gte: new Date() },
    }).populate("plan", "name");
    const byMember = {};
    running.forEach((ms) => {
      const k = String(ms.member);
      if (!byMember[k] || ms.endDate > byMember[k].endDate) byMember[k] = ms;
    });
    const rows = data.map((m) => {
      const ms = byMember[String(m._id)];
      return { ...m.toObject(), currentMembership: ms ? { plan: ms.plan?.name, endDate: ms.endDate } : null };
    });

    res.json(pageResult(rows, total, page, limit));  } catch (err) {
    next(err);
  }
};

// GET /api/members/:id/overview   (admin) - everything the member drawer shows, in one request
exports.getMemberOverview = async (req, res, next) => {
  try {
    const member = await withRefs(Member.findById(req.params.id)).lean();
    if (!member) return res.status(404).json({ message: "Member not found" });

    const DAY = 86400000;
    const now = new Date();
    const [memberships, payments, paidRows, visits] = await Promise.all([
      Membership.find({ member: member._id }).sort({ endDate: -1 }).limit(6).populate("plan", "name").lean(),
      Payment.find({ member: member._id }).sort({ paymentDate: -1 }).limit(5).lean(),
      Payment.find({ member: member._id, status: "Paid" }).select("membership amount").lean(),
      Attendance.find({ member: member._id, status: "Present", date: { $gte: new Date(now.getTime() - 90 * DAY) } })
        .select("date")
        .sort({ date: -1 })
        .lean(),
    ]);

    const paidBy = new Map();
    paidRows.forEach((p) => paidBy.set(String(p.membership), (paidBy.get(String(p.membership)) || 0) + p.amount));
    const list = memberships.map((m) => {
      const paid = paidBy.get(String(m._id)) || 0;
      return {
        _id: m._id,
        plan: m.plan?.name || "-",
        status: effectiveStatus(m, now),
        startDate: m.startDate,
        endDate: m.endDate,
        amount: m.amount,
        paid,
        due: Math.max(m.amount - paid, 0),
        daysLeft: Math.max(0, Math.ceil((new Date(m.endDate) - now) / DAY)),
        progress: Math.min(1, Math.max(0, (now - new Date(m.startDate)) / Math.max(1, new Date(m.endDate) - new Date(m.startDate)))),
      };
    });
    const current = list.find((m) => m.status === "Active") || list.find((m) => m.status === "Upcoming") || null;

    // churn risk is a bonus: if the ML service is down or the member is not scored, the drawer simply hides it
    let churn = null;
    try {
      const row = (await scoreAll(now)).find((r) => String(r.memberId) === String(member._id));
      if (row) churn = { riskScore: row.riskScore, riskLevel: row.riskLevel, factors: row.factors || [], expectedLoss: row.expectedLoss };
    } catch (err) {
      if (!(err instanceof MlDown)) console.error("Member drawer churn lookup failed:", err.message);
    }

    res.json({
      member: {
        _id: member._id,
        name: member.name,
        mobile: member.mobile,
        email: member.user?.email || null,
        gender: member.gender || null,
        status: member.status,
        joinDate: member.joinDate,
        trainer: member.trainer?.name || null,
      },
      current,
      memberships: list,
      payments: payments.map((p) => ({ _id: p._id, amount: p.amount, method: p.method, status: p.status, paymentDate: p.paymentDate })),
      totalPaid: paidRows.reduce((s, p) => s + p.amount, 0),
      visits: {
        last30: visits.filter((v) => now - new Date(v.date) <= 30 * DAY).length,
        last90: visits.length,
        lastVisit: visits[0]?.date || null,
      },
      churn,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/members/:id
exports.getMember = async (req, res, next) => {
  try {
    const member = await withRefs(Member.findById(req.params.id));
    if (!member) return res.status(404).json({ message: "Member not found" });
    res.json(member);
  } catch (err) {
    next(err);
  }
};

// POST /api/members  (admin creates a member + login account)
exports.createMember = async (req, res, next) => {
  let user;
  try {
    const { name, email, password, mobile, gender, dob, address, emergencyContact, trainer } = req.body;
    if (!name || !email || !password || !mobile) {
      return res.status(400).json({ message: "Name, email, password and mobile are required" });
    }
    if (!MOBILE_RE.test(mobile)) return res.status(400).json({ message: "Mobile must be 10 digits" });
    if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });

    user = await User.create({ email, passwordHash: await bcrypt.hash(password, 10), role: "member" });
    const member = await Member.create({
      user: user._id,
      name,
      mobile,
      gender: gender || undefined,
      dob: dob || undefined,
      address,
      emergencyContact,
      trainer: trainer || undefined,
    });
      sendWelcome(user, member, { setPassword: true }); // fire and forget
    res.status(201).json(await withRefs(Member.findById(member._id)));
  } catch (err) {
    if (user) await User.findByIdAndDelete(user._id); // rollback
    next(err);
  }
};

// PUT /api/members/:id
exports.updateMember = async (req, res, next) => {
  try {
    const member = await Member.findById(req.params.id);
    if (!member) return res.status(404).json({ message: "Member not found" });

    const { mobile, password, email, status } = req.body;
    if (mobile !== undefined && !MOBILE_RE.test(mobile)) {
      return res.status(400).json({ message: "Mobile must be 10 digits" });
    }
    if (password && password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    applyFields(member, req.body, ["name", "gender", "dob", "mobile", "address", "emergencyContact", "trainer", "status"]);
    await member.validate();

    const user = await User.findById(member.user);
    if (user) {
      if (email) user.email = email;
      if (status) user.isActive = status === "Active"; // inactive members cannot log in
      if (password) user.passwordHash = await bcrypt.hash(password, 10);
      await user.save();
    }
    await member.save();
    res.json(await withRefs(Member.findById(member._id)));
  } catch (err) {
    next(err);
  }
};

// DELETE /api/members/:id
exports.deleteMember = async (req, res, next) => {
  try {
    const member = await Member.findById(req.params.id);
    if (!member) return res.status(404).json({ message: "Member not found" });

    if (await Membership.exists({ member: member._id })) {
      return res.status(400).json({ message: "This member has membership records. Set status to Inactive instead." });
    }
    await member.deleteOne();
    await User.findByIdAndDelete(member.user);
    res.json({ message: "Member deleted" });
  } catch (err) {
    next(err);
  }
};
