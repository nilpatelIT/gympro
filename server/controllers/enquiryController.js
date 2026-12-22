const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Enquiry = require("../models/Enquiry");
const Member = require("../models/Member");
const User = require("../models/User");
const Plan = require("../models/Plan");
const { SOURCES } = require("../models/Enquiry");
const { escapeRegex, getPaging, pageResult } = require("../utils/pagination");
const { applyFields, MOBILE_RE } = require("../utils/fields");
const { parseDay } = require("../utils/dates");
const { sendWelcome } = require("../services/mailEvents");

const DAY = 86400000;
const OPEN = ["New", "Contacted"];
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const withPlan = (q) => q.populate("interestedPlan", "name");

const endOfToday = () => new Date(parseDay().getTime() + DAY - 1);

// Optional date from a form. "" clears it. Returns { value } or { error }.
function dateField(v, label) {
  if (v === undefined) return {};
  if (v === "" || v === null) return { value: null };
  const d = parseDay(String(v));
  return d ? { value: d } : { error: `Invalid ${label}` };
}

// GET /api/enquiries?status=&search=&due=1&page=&limit=   (admin)
// "due" = still open and the follow-up date is today or earlier.
exports.getEnquiries = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaging(req.query);
    const filter = {};
    if (["New", "Contacted", "Joined", "Closed"].includes(req.query.status)) filter.status = req.query.status;
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(String(req.query.search).trim()), "i");
      filter.$or = [{ name: rx }, { mobile: rx }];
    }
    const due = req.query.due === "1";
    if (due) {
      filter.status = { $in: OPEN };
      filter.followUpDate = { $lte: endOfToday() };
    }

    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const [rows, total, grouped, dueCount, joinedThisMonth] = await Promise.all([
      withPlan(Enquiry.find(filter))
        .sort(due ? { followUpDate: 1 } : { createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Enquiry.countDocuments(filter),
      Enquiry.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
      Enquiry.countDocuments({ status: { $in: OPEN }, followUpDate: { $lte: endOfToday() } }),
      Enquiry.countDocuments({ status: "Joined", convertedAt: { $gte: monthStart } }),
    ]);

    const by = Object.fromEntries(grouped.map((g) => [g._id, g.n]));
    const all = Object.values(by).reduce((s, n) => s + n, 0);
    const summary = {
      total: all,
      open: (by.New || 0) + (by.Contacted || 0),
      new: by.New || 0,
      joined: by.Joined || 0,
      closed: by.Closed || 0,
      due: dueCount,
      joinedThisMonth,
      conversionRate: all ? Math.round(((by.Joined || 0) / all) * 100) : 0,
    };

    res.json({ ...pageResult(rows, total, page, limit), summary });
  } catch (err) {
    next(err);
  }
};

// POST /api/enquiries   (admin)
exports.createEnquiry = async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const mobile = String(req.body.mobile || "").trim();
    const email = String(req.body.email || "").trim();
    if (!name || !mobile) return res.status(400).json({ message: "Name and mobile are required" });
    if (!MOBILE_RE.test(mobile)) return res.status(400).json({ message: "Mobile must be 10 digits" });
    if (email && !EMAIL_RE.test(email)) return res.status(400).json({ message: "Enter a valid email" });
    if (req.body.source && !SOURCES.includes(req.body.source)) return res.status(400).json({ message: "Choose a valid source" });

    const plan = req.body.interestedPlan;
    if (plan && (!mongoose.isValidObjectId(plan) || !(await Plan.exists({ _id: plan })))) {
      return res.status(400).json({ message: "Choose a valid plan" });
    }
    const follow = dateField(req.body.followUpDate, "follow-up date");
    if (follow.error) return res.status(400).json({ message: follow.error });

    // avoid double entries for the same person
    const open = await Enquiry.findOne({ mobile, status: { $in: OPEN } });
    if (open) return res.status(409).json({ message: `${open.name} already has an open enquiry with this mobile number` });
    if (await Member.exists({ mobile })) return res.status(409).json({ message: "A member with this mobile number already exists" });

    const enquiry = await Enquiry.create({
      name,
      mobile,
      email: email || undefined,
      interestedPlan: plan || undefined,
      source: req.body.source || undefined,
      remarks: String(req.body.remarks || "").trim() || undefined,
      followUpDate: follow.value || undefined,
    });
    res.status(201).json(await withPlan(Enquiry.findById(enquiry._id)));
  } catch (err) {
    next(err);
  }
};

// PUT /api/enquiries/:id   (admin) - edit details, or set status New / Contacted / Closed
exports.updateEnquiry = async (req, res, next) => {
  try {
    const enquiry = await Enquiry.findById(req.params.id);
    if (!enquiry) return res.status(404).json({ message: "Enquiry not found" });
    if (enquiry.status === "Joined") return res.status(400).json({ message: "This enquiry already became a member and cannot be edited" });

    const b = req.body;
    if (b.name !== undefined && !String(b.name).trim()) return res.status(400).json({ message: "Name is required" });
    if (b.mobile !== undefined && !MOBILE_RE.test(String(b.mobile).trim())) return res.status(400).json({ message: "Mobile must be 10 digits" });
    if (b.email && !EMAIL_RE.test(String(b.email).trim())) return res.status(400).json({ message: "Enter a valid email" });
    if (b.source !== undefined && !SOURCES.includes(b.source)) return res.status(400).json({ message: "Choose a valid source" });
    if (b.status !== undefined && !["New", "Contacted", "Closed"].includes(b.status)) {
      return res.status(400).json({ message: "Status can be New, Contacted or Closed. Use Convert to make someone a member." });
    }
    if (b.interestedPlan && (!mongoose.isValidObjectId(b.interestedPlan) || !(await Plan.exists({ _id: b.interestedPlan })))) {
      return res.status(400).json({ message: "Choose a valid plan" });
    }
    const follow = dateField(b.followUpDate, "follow-up date");
    if (follow.error) return res.status(400).json({ message: follow.error });

    applyFields(enquiry, b, ["name", "mobile", "email", "source", "remarks", "interestedPlan", "status"]);
    if (follow.value !== undefined) enquiry.followUpDate = follow.value || undefined;
    if (enquiry.status === "Closed") enquiry.followUpDate = undefined;

    await enquiry.save();
    res.json(await withPlan(Enquiry.findById(enquiry._id)));
  } catch (err) {
    next(err);
  }
};

// POST /api/enquiries/:id/followups   { note, nextDate?, status? }   (admin)
// Logs a call/visit. A "New" enquiry becomes "Contacted" automatically.
exports.addFollowUp = async (req, res, next) => {
  try {
    const enquiry = await Enquiry.findById(req.params.id);
    if (!enquiry) return res.status(404).json({ message: "Enquiry not found" });
    if (enquiry.status === "Joined") return res.status(400).json({ message: "This enquiry already became a member" });

    const note = String(req.body.note || "").trim();
    if (!note) return res.status(400).json({ message: "Write a short note about the conversation" });
    if (note.length > 500) return res.status(400).json({ message: "Note can be at most 500 characters" });
    if (req.body.status !== undefined && !["Contacted", "Closed"].includes(req.body.status)) {
      return res.status(400).json({ message: "Status can be Contacted or Closed" });
    }
    const next_ = dateField(req.body.nextDate, "next follow-up date");
    if (next_.error) return res.status(400).json({ message: next_.error });

    enquiry.activity.push({ note });
    enquiry.status = req.body.status || "Contacted";
    enquiry.followUpDate = enquiry.status === "Closed" ? undefined : next_.value || undefined;

    await enquiry.save();
    res.json(await withPlan(Enquiry.findById(enquiry._id)));
  } catch (err) {
    next(err);
  }
};

// POST /api/enquiries/:id/convert   { email, password, trainer?, gender?, dob? }   (admin)
// Creates the member + login from the enquiry and marks the enquiry Joined, all in one step.
exports.convertEnquiry = async (req, res, next) => {
  let user;
  let member;
  try {
    const enquiry = await Enquiry.findById(req.params.id);
    if (!enquiry) return res.status(404).json({ message: "Enquiry not found" });
    if (enquiry.status === "Joined") return res.status(400).json({ message: "This enquiry already became a member" });

    const email = String(req.body.email || enquiry.email || "").trim();
    const password = String(req.body.password || "");
    if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ message: "A valid email is needed for the member's login" });
    if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });
    if (!MOBILE_RE.test(enquiry.mobile)) return res.status(400).json({ message: "Fix the mobile number (10 digits) before converting" });
    if (await Member.exists({ mobile: enquiry.mobile })) {
      return res.status(409).json({ message: "A member with this mobile number already exists" });
    }

    user = await User.create({ email, passwordHash: await bcrypt.hash(password, 10), role: "member" });
    member = await Member.create({
      user: user._id,
      name: enquiry.name,
      mobile: enquiry.mobile,
      gender: req.body.gender || undefined,
      dob: req.body.dob || undefined,
      trainer: req.body.trainer || undefined,
    });
      sendWelcome(user, member, { setPassword: true }); // fire and forget

    enquiry.status = "Joined";
    enquiry.member = member._id;
    enquiry.convertedAt = new Date();
    enquiry.followUpDate = undefined;
    enquiry.email = email;
    enquiry.activity.push({ note: "Joined as a member" });
    await enquiry.save();

    res.status(201).json({ enquiry: await withPlan(Enquiry.findById(enquiry._id)), member: { _id: member._id, name: member.name, mobile: member.mobile } });
  } catch (err) {
    // undo whatever was created so the admin can simply try again
    if (member) await Member.findByIdAndDelete(member._id).catch(() => {});
    if (user) await User.findByIdAndDelete(user._id).catch(() => {});
    next(err);
  }
};

// DELETE /api/enquiries/:id   (admin) - converted enquiries are kept as history
exports.deleteEnquiry = async (req, res, next) => {
  try {
    const enquiry = await Enquiry.findById(req.params.id);
    if (!enquiry) return res.status(404).json({ message: "Enquiry not found" });
    if (enquiry.status === "Joined") return res.status(400).json({ message: "Converted enquiries are kept as history" });
    await enquiry.deleteOne();
    res.json({ message: "Enquiry deleted" });
  } catch (err) {
    next(err);
  }
};