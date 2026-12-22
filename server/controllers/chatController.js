const ChatThread = require("../models/ChatThread");
const { cleanMessages, titleOf } = require("../services/chatHistory");

const KEEP = 50;
const mine = (req, extra = {}) => ({ user: req.user._id, role: req.user.role, ...extra });
const notFound = (res) => res.status(404).json({ message: "Chat not found" });

exports.list = async (req, res, next) => {
  try {
    res.json(await ChatThread.find(mine(req)).select("title updatedAt").sort({ updatedAt: -1 }).limit(KEEP).lean());
  } catch (err) { next(err); }
};

exports.get = async (req, res, next) => {
  try {
    const t = await ChatThread.findOne(mine(req, { _id: req.params.id })).lean();
    if (!t) return notFound(res);
    res.json(t);
  } catch (err) {
    if (err.name === "CastError") return notFound(res);
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const messages = cleanMessages(req.body?.messages);
    if (!messages.length) return res.status(400).json({ message: "Nothing to save" });
    const t = await ChatThread.create({ user: req.user._id, role: req.user.role, title: titleOf(messages), messages });
    const old = await ChatThread.find(mine(req)).sort({ updatedAt: -1 }).skip(KEEP).select("_id").lean();
    if (old.length) await ChatThread.deleteMany({ _id: { $in: old.map((o) => o._id) } });
    res.status(201).json({ _id: t._id, title: t.title, updatedAt: t.updatedAt });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const messages = cleanMessages(req.body?.messages);
    if (!messages.length) return res.status(400).json({ message: "Nothing to save" });
    const t = await ChatThread.findOneAndUpdate(mine(req, { _id: req.params.id }), { messages, title: titleOf(messages) }, { new: true }).select("title updatedAt");
    if (!t) return notFound(res);
    res.json(t);
  } catch (err) {
    if (err.name === "CastError") return notFound(res);
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const r = await ChatThread.deleteOne(mine(req, { _id: req.params.id }));
    if (!r.deletedCount) return notFound(res);
    res.json({ ok: true });
  } catch (err) {
    if (err.name === "CastError") return notFound(res);
    next(err);
  }
};