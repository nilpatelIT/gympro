const Announcement = require("../models/Announcement");
const Member = require("../models/Member");
const Membership = require("../models/Membership");

const TYPES = Announcement.schema.path("type").enumValues;
const day = (v) => {
  if (!v) return undefined;
  const d = new Date(`${String(v).slice(0, 10)}T00:00:00`);
  return isNaN(d) ? null : d;
};
const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

// GET /api/announcements   (admin)
exports.list = async (req, res, next) => {
  try {
    const rows = await Announcement.find().sort({ createdAt: -1 }).limit(50).lean();
    res.json(rows.map(({ sent, ...a }) => ({ ...a, sentCount: sent.length })));
  } catch (err) {
    next(err);
  }
};

// POST /api/announcements   (admin)
exports.create = async (req, res, next) => {
  try {
    const { type, title, message, startDate, endDate, audience, banner } = req.body;
    if (!TYPES.includes(type)) return res.status(400).json({ message: "Pick a valid type" });
    if (!title || !String(title).trim()) return res.status(400).json({ message: "Title is required" });
    if (!message || String(message).trim().length < 10) return res.status(400).json({ message: "Message is too short" });
    if (String(message).includes("___")) return res.status(400).json({ message: "Fill in the blanks (___) in the message first" });

    const s = day(startDate);
    const e = day(endDate);
    if (s === null || e === null) return res.status(400).json({ message: "Invalid date" });
    if (s && e && e < s) return res.status(400).json({ message: "End date cannot be before the start date" });

    const a = await Announcement.create({
      type,
      title: String(title).trim(),
      message: String(message).trim(),
      startDate: s,
      endDate: e ? endOfDay(e) : undefined,
      audience: audience === "All" ? "All" : "Active",
      banner: banner !== false,
      createdBy: req.user._id,
    });
    res.status(201).json(a);
  } catch (err) {
    next(err);
  }
};

// DELETE /api/announcements/:id   (admin)
exports.remove = async (req, res, next) => {
  try {
    const a = await Announcement.findByIdAndDelete(req.params.id);
    if (!a) return res.status(404).json({ message: "Announcement not found" });
    res.json({ message: "Deleted" });
  } catch (err) {
    next(err);
  }
};

// GET /api/announcements/:id/recipients   (admin) -> who to message on WhatsApp, and who already got it
exports.recipients = async (req, res, next) => {
  try {
    const a = await Announcement.findById(req.params.id).lean();
    if (!a) return res.status(404).json({ message: "Announcement not found" });

    const filter = { status: { $ne: "Inactive" }, mobile: /^\d{10}$/ };
    if (a.audience === "Active") {
      const now = new Date();
      const ids = await Membership.distinct("member", { startDate: { $lte: now }, endDate: { $gte: now }, status: { $ne: "Frozen" } });
      filter._id = { $in: ids };
    }
    const members = await Member.find(filter).select("name mobile").sort({ name: 1 }).lean();
    const sent = new Set(a.sent.map((s) => String(s.member)));
    res.json({
      announcement: { _id: a._id, type: a.type, title: a.title, message: a.message, audience: a.audience },
      recipients: members.map((m) => ({ _id: m._id, name: m.name, mobile: m.mobile, sent: sent.has(String(m._id)) })),
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/announcements/:id/sent   { memberId }   (admin) -> called when the owner taps "Send" for one member
exports.markSent = async (req, res, next) => {
  try {
    const { memberId } = req.body;
    if (!memberId) return res.status(400).json({ message: "memberId is required" });
    if (!(await Member.exists({ _id: memberId }))) return res.status(404).json({ message: "Member not found" });
    await Announcement.updateOne({ _id: req.params.id, "sent.member": { $ne: memberId } }, { $push: { sent: { member: memberId, at: new Date() } } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
};

// GET /api/announcements/active   (any logged-in user) -> banner notices that have not ended yet
exports.active = async (req, res, next) => {
  try {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 14 * 86400000);
    const rows = await Announcement.find({
      banner: true,
      $or: [{ endDate: { $gte: now } }, { endDate: null, createdAt: { $gte: weekAgo } }],
    })
      .sort({ createdAt: -1 })
      .limit(3)
      .select("type title startDate endDate")
      .lean();
    res.json(rows);
  } catch (err) {
    next(err);
  }
};