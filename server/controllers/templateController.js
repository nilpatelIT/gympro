const Trainer = require("../models/Trainer");
const WorkoutTemplate = require("../models/WorkoutTemplate");
const { escapeRegex } = require("../utils/pagination");
const { cleanDays, GOALS, LEVELS, EQUIPMENT } = require("../utils/workoutDays");

async function myTrainer(req, res) {
  const trainer = await Trainer.findOne({ user: req.user._id });
  if (!trainer) res.status(404).json({ message: "Trainer profile not found" });
  return trainer;
}

// GET /api/trainer/templates?goal=&level=&equipment=&days=&search=   (trainer)
// Built-in templates + this trainer's own. Own templates come first.
exports.getTemplates = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const { goal, level, equipment, days, search } = req.query;
    const filter = { $or: [{ isDefault: true }, { createdBy: trainer._id }] };
    if (GOALS.includes(goal)) filter.goal = goal;
    if (LEVELS.includes(level)) filter.level = level;
    if (EQUIPMENT.includes(equipment)) filter.equipment = equipment;
    const n = parseInt(days, 10);
    if (n >= 1 && n <= 7) filter.daysPerWeek = n;
    if (search && String(search).trim()) filter.title = new RegExp(escapeRegex(String(search).trim()), "i");

    const rows = await WorkoutTemplate.find(filter).limit(200).lean();
    const me = String(trainer._id);
    const templates = rows
      .map((t) => ({ ...t, mine: !t.isDefault && String(t.createdBy) === me }))
      .sort((a, b) => Number(b.mine) - Number(a.mine) || a.daysPerWeek - b.daysPerWeek || a.title.localeCompare(b.title));
    res.json({ templates });
  } catch (err) {
    next(err);
  }
};

// POST /api/trainer/templates   { title, goal, level, equipment?, description?, days }   (trainer)
exports.createTemplate = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const title = String(req.body.title || "").trim();
    if (!title) return res.status(400).json({ message: "Template title is required" });
    if (!GOALS.includes(req.body.goal)) return res.status(400).json({ message: "Choose a goal" });
    if (!LEVELS.includes(req.body.level)) return res.status(400).json({ message: "Choose a level" });
    const equipment = req.body.equipment || "Gym";
    if (!EQUIPMENT.includes(equipment)) return res.status(400).json({ message: "Choose Gym or Home" });
    const description = String(req.body.description || "").trim();
    if (description.length > 200) return res.status(400).json({ message: "Description can be at most 200 characters" });

    const { days, error } = cleanDays(req.body.days);
    if (error) return res.status(400).json({ message: error });

    const clash = await WorkoutTemplate.findOne({ createdBy: trainer._id, title: new RegExp(`^${escapeRegex(title)}$`, "i") });
    if (clash) return res.status(400).json({ message: `You already have a template named "${title}"` });

    const template = await WorkoutTemplate.create({
      title,
      description: description || undefined,
      goal: req.body.goal,
      level: req.body.level,
      equipment,
      days,
      isDefault: false,
      createdBy: trainer._id,
    });
    res.status(201).json(template);
  } catch (err) {
    next(err);
  }
};

// DELETE /api/trainer/templates/:id   (trainer, own templates only; built-in ones cannot be deleted)
exports.deleteTemplate = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;
    const t = await WorkoutTemplate.findOneAndDelete({ _id: req.params.id, createdBy: trainer._id, isDefault: false });
    if (!t) return res.status(404).json({ message: "Template not found" });
    res.json({ message: "Template deleted" });
  } catch (err) {
    next(err);
  }
};

// PUT /api/trainer/templates/:id   { title, goal, level, equipment?, description?, days }   (trainer, own templates only)
exports.updateTemplate = async (req, res, next) => {
  try {
    const trainer = await myTrainer(req, res);
    if (!trainer) return;

    const t = await WorkoutTemplate.findOne({ _id: req.params.id, createdBy: trainer._id, isDefault: false });
    if (!t) return res.status(404).json({ message: "Template not found" });

    const title = String(req.body.title || "").trim();
    if (!title) return res.status(400).json({ message: "Template title is required" });
    if (!GOALS.includes(req.body.goal)) return res.status(400).json({ message: "Choose a goal" });
    if (!LEVELS.includes(req.body.level)) return res.status(400).json({ message: "Choose a level" });
    const equipment = req.body.equipment || "Gym";
    if (!EQUIPMENT.includes(equipment)) return res.status(400).json({ message: "Choose Gym or Home" });
    const description = String(req.body.description || "").trim();
    if (description.length > 200) return res.status(400).json({ message: "Description can be at most 200 characters" });
    const { days, error } = cleanDays(req.body.days);
    if (error) return res.status(400).json({ message: error });

    const clash = await WorkoutTemplate.findOne({ _id: { $ne: t._id }, createdBy: trainer._id, title: new RegExp(`^${escapeRegex(title)}$`, "i") });
    if (clash) return res.status(400).json({ message: `You already have a template named "${title}"` });

    t.title = title;
    t.description = description || undefined;
    t.goal = req.body.goal;
    t.level = req.body.level;
    t.equipment = equipment;
    t.days = days;
    await t.save();
    res.json(t);
  } catch (err) {
    next(err);
  }
};