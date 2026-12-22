const Member = require("../models/Member");
const { buildForecast } = require("../services/weightForecast");

const r1 = (n) => Math.round(n * 10) / 10;
const mine = (req) => Member.findOne({ user: req.user._id });
const view = (m) => buildForecast({ bodyMetrics: m.bodyMetrics, goalWeight: m.goalWeight });

// GET /api/me/weight   (member)
exports.get = async (req, res, next) => {
  try {
    const m = await mine(req);
    if (!m) return res.status(404).json({ message: "Member profile not found" });
    res.json(view(m));
  } catch (err) {
    next(err);
  }
};

// POST /api/me/weight   { weight }   a weigh-in (also keeps the meal-plan weight up to date)
exports.weighIn = async (req, res, next) => {
  try {
    const m = await mine(req);
    if (!m) return res.status(404).json({ message: "Member profile not found" });
    const weight = Number(req.body.weight);
    if (!Number.isFinite(weight) || weight < 30 || weight > 250) return res.status(400).json({ message: "Weight must be between 30 and 250 kg" });

    const height = m.dietProfile?.height || m.bodyMetrics[m.bodyMetrics.length - 1]?.height;
    m.bodyMetrics.push({ weight: r1(weight), height, bmi: height ? r1(weight / (height / 100) ** 2) : undefined });
    if (m.dietProfile?.height) m.dietProfile.weight = r1(weight);
    await m.save();
    res.json(view(m));
  } catch (err) {
    next(err);
  }
};

// PUT /api/me/weight-goal   { goalWeight }   (send "" to clear)
exports.setGoal = async (req, res, next) => {
  try {
    const m = await mine(req);
    if (!m) return res.status(404).json({ message: "Member profile not found" });
    const raw = req.body.goalWeight;
    if (raw === null || raw === "" || raw === undefined) m.goalWeight = undefined;
    else {
      const g = Number(raw);
      if (!Number.isFinite(g) || g < 30 || g > 250) return res.status(400).json({ message: "Goal weight must be between 30 and 250 kg" });
      m.goalWeight = r1(g);
    }
    await m.save();
    res.json(view(m));
  } catch (err) {
    next(err);
  }
};