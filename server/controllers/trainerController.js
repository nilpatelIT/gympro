const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Trainer = require("../models/Trainer");
const Member = require("../models/Member");
const { escapeRegex, getPaging, pageResult } = require("../utils/pagination");
const { applyFields, MOBILE_RE } = require("../utils/fields");

const withUser = (q) => q.populate("user", "email isActive");

// GET /api/trainers?search=&status=&page=&limit=
exports.getTrainers = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaging(req.query);
    const filter = {};
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(String(req.query.search).trim()), "i");
      filter.$or = [{ name: rx }, { mobile: rx }, { specialization: rx }];
    }
    const [trainers, total] = await Promise.all([
      withUser(Trainer.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Trainer.countDocuments(filter),
    ]);

    // attach number of assigned members
    const counts = await Member.aggregate([
      { $match: { trainer: { $in: trainers.map((t) => t._id) } } },
      { $group: { _id: "$trainer", count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
    const data = trainers.map((t) => ({ ...t.toObject(), memberCount: countMap[String(t._id)] || 0 }));

    res.json(pageResult(data, total, page, limit));
  } catch (err) {
    next(err);
  }
};

// GET /api/trainers/:id
exports.getTrainer = async (req, res, next) => {
  try {
    const trainer = await withUser(Trainer.findById(req.params.id));
    if (!trainer) return res.status(404).json({ message: "Trainer not found" });
    res.json(trainer);
  } catch (err) {
    next(err);
  }
};

// POST /api/trainers  (creates trainer + login account)
exports.createTrainer = async (req, res, next) => {
  let user;
  try {
    const { name, email, password, mobile, gender, specialization, experience, salary, joiningDate } = req.body;
    if (!name || !email || !password || !mobile) {
      return res.status(400).json({ message: "Name, email, password and mobile are required" });
    }
    if (!MOBILE_RE.test(mobile)) return res.status(400).json({ message: "Mobile must be 10 digits" });
    if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });

    user = await User.create({ email, passwordHash: await bcrypt.hash(password, 10), role: "trainer" });
    const trainer = await Trainer.create({
      user: user._id,
      name,
      mobile,
      gender: gender || undefined,
      specialization,
      experience: experience === "" ? undefined : experience,
      salary: salary === "" ? undefined : salary,
      joiningDate: joiningDate || undefined,
    });
    res.status(201).json(await withUser(Trainer.findById(trainer._id)));
  } catch (err) {
    if (user) await User.findByIdAndDelete(user._id); // rollback
    next(err);
  }
};

// PUT /api/trainers/:id
exports.updateTrainer = async (req, res, next) => {
  try {
    const trainer = await Trainer.findById(req.params.id);
    if (!trainer) return res.status(404).json({ message: "Trainer not found" });

    const { mobile, password, email, status } = req.body;
    if (mobile !== undefined && !MOBILE_RE.test(mobile)) {
      return res.status(400).json({ message: "Mobile must be 10 digits" });
    }
    if (password && password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    applyFields(trainer, req.body, ["name", "gender", "mobile", "specialization", "experience", "salary", "joiningDate", "status"]);
    await trainer.validate();

    const user = await User.findById(trainer.user);
    if (user) {
      if (email) user.email = email;
      if (status) user.isActive = status === "Active";
      if (password) user.passwordHash = await bcrypt.hash(password, 10);
      await user.save();
    }
    await trainer.save();
    res.json(await withUser(Trainer.findById(trainer._id)));
  } catch (err) {
    next(err);
  }
};

// DELETE /api/trainers/:id
exports.deleteTrainer = async (req, res, next) => {
  try {
    const trainer = await Trainer.findById(req.params.id);
    if (!trainer) return res.status(404).json({ message: "Trainer not found" });

    if (await Member.exists({ trainer: trainer._id })) {
      return res.status(400).json({ message: "This trainer has assigned members. Reassign them first." });
    }
    await trainer.deleteOne();
    await User.findByIdAndDelete(trainer.user);
    res.json({ message: "Trainer deleted" });
  } catch (err) {
    next(err);
  }
};
