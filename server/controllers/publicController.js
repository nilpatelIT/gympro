const mongoose = require("mongoose");
const Plan = require("../models/Plan");
const Trainer = require("../models/Trainer");
const Member = require("../models/Member");
const Attendance = require("../models/Attendance");
const Enquiry = require("../models/Enquiry");
const { MOBILE_RE } = require("../utils/fields");

const IST = 5.5 * 3600000; // the gym runs on Indian time, whatever timezone the server is in
const DAY = 86400000;
const TTL = 5 * 60 * 1000;
const HOURS = Array.from({ length: 18 }, (_, i) => i + 5); // 5 AM to 10 PM
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
let cache = { at: 0, data: null };

// GET /api/public/landing   (no login)
// Everything the home page shows: plans, trainers, a few live numbers and today's expected crowd.
exports.getLanding = async (req, res, next) => {
  try {
    if (cache.data && Date.now() - cache.at < TTL) return res.json(cache.data);

    const now = new Date();
    const ist = new Date(now.getTime() + IST);
    const startToday = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST);
    const weekday = ist.getUTCDay();

    const [plans, trainers, members, checkInsToday, rows] = await Promise.all([
      Plan.find({ status: "Active" }).sort({ durationMonths: 1 }).select("name durationMonths price description").lean(),
      Trainer.find({ status: "Active" }).select("name specialization experience").lean(),
      Member.countDocuments({ status: "Active" }),
      Attendance.countDocuments({ checkIn: { $gte: startToday } }),
      Attendance.find({ checkIn: { $gte: new Date(now.getTime() - 84 * DAY) } }).select("checkIn").lean(),
    ]);

    // average check-ins per hour on this weekday, over the last 12 weeks
    const sums = new Map(HOURS.map((h) => [h, 0]));
    const dates = new Set();
    for (const r of rows) {
      const t = new Date(new Date(r.checkIn).getTime() + IST);
      if (t.getUTCDay() !== weekday) continue;
      dates.add(t.toISOString().slice(0, 10));
      const h = t.getUTCHours();
      if (sums.has(h)) sums.set(h, sums.get(h) + 1);
    }
    const n = Math.max(dates.size, 1);
    const crowd = { day: DAYS[weekday], hours: HOURS.map((h) => ({ h, avg: Math.round((sums.get(h) / n) * 10) / 10 })) };

    cache = { at: Date.now(), data: { plans, trainers, stats: { members, trainers: trainers.length, checkInsToday, plans: plans.length }, crowd } };
    res.json(cache.data);
  } catch (err) {
    next(err);
  }
};

// small in-memory limit: 5 requests per hour per visitor
const hits = new Map();
const limited = (ip) => {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 5;
};

// POST /api/public/enquiry   (no login)  { name, mobile, planId?, message?, website? }
// "Book a free trial" on the home page. Lands in the admin's Enquiries list, due today.
exports.createEnquiry = async (req, res, next) => {
  try {
    const { name, mobile, planId, message, website } = req.body || {};
    if (website) return res.status(201).json({ ok: true }); // hidden field: only bots fill it
    const ip = req.ip;
    if (limited(ip)) return res.status(429).json({ message: "Too many requests. Please try again later." });

    const cleanName = String(name || "").trim();
    if (cleanName.length < 2) return res.status(400).json({ message: "Enter your name" });
    if (!MOBILE_RE.test(String(mobile || ""))) return res.status(400).json({ message: "Mobile must be 10 digits" });

    let plan = null;
    if (planId && mongoose.isValidObjectId(planId)) plan = await Plan.findById(planId).select("_id");

    const dup = await Enquiry.findOne({ mobile, status: { $in: ["New", "Contacted"] }, createdAt: { $gte: new Date(Date.now() - DAY) } }).select("_id");
    if (!dup) {
      const ist = new Date(Date.now() + IST);
      await Enquiry.create({
        name: cleanName.slice(0, 80),
        mobile,
        interestedPlan: plan ? plan._id : undefined,
        source: "Other",
        remarks: `Website free-trial request${message ? ": " + String(message).trim().slice(0, 300) : ""}`,
        followUpDate: new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST),
      });
    }
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
};