const Member = require("../models/Member");
const Trainer = require("../models/Trainer");
const { buildProgress } = require("../services/progressReport");

// GET /api/me/progress   (member)
exports.mine = async (req, res, next) => {
  try {
    const member = await Member.findOne({ user: req.user._id }).select("_id");
    if (!member) return res.status(404).json({ message: "Member profile not found" });
    res.json(await buildProgress(member._id));
  } catch (err) {
    next(err);
  }
};

// GET /api/trainer/members/:id/progress   (trainer, own members only)
exports.forTrainer = async (req, res, next) => {
  try {
    const trainer = await Trainer.findOne({ user: req.user._id });
    if (!trainer) return res.status(404).json({ message: "Trainer profile not found" });
    const member = await Member.findOne({ _id: req.params.id, trainer: trainer._id }).select("_id");
    if (!member) return res.status(404).json({ message: "Member not found in your list" });
    res.json(await buildProgress(member._id));
  } catch (err) {
    next(err);
  }
};