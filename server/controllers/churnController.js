const mongoose = require("mongoose");
const Member = require("../models/Member");
const ChurnOutreach = require("../models/ChurnOutreach");
const { scoreAll, mlPost, MlDown } = require("../services/churnScoring");
const { loadAssessed, summarize, WINDOW_DAYS } = require("../services/outreach");

const DAY = 86400000;
const CHANNELS = ["WhatsApp", "Call", "Other"];
const ML_DOWN = "Churn model service is not running. Start it: cd ml, then python app.py";
const r2 = (n) => Math.round(n * 100) / 100;

// MlDown -> 503 with a clear message, anything else -> the normal error handler
const fail = (err, res, next) => (err instanceof MlDown ? res.status(503).json({ message: ML_DOWN }) : next(err));

// GET /api/churn   (admin)
// Every member with a running or recently expired membership, scored and sorted by risk, with the rupee value
// at stake and the result of the last win-back attempt.
exports.getChurnRisk = async (req, res, next) => {
  try {
    const scored = await scoreAll();
    const summary = { High: 0, Medium: 0, Low: 0 };
    scored.forEach((m) => summary[m.riskLevel]++);

    // latest win-back attempt per member (last 45 days)
    const latest = await ChurnOutreach.aggregate([
      { $match: { sentAt: { $gte: new Date(Date.now() - 45 * DAY) } } },
      { $sort: { sentAt: -1 } },
      { $group: { _id: "$member", doc: { $first: "$$ROOT" } } },
    ]);
    const assessed = await loadAssessed(latest.map((l) => l.doc));
    const lastBy = new Map(assessed.map((a) => [String(a.member), a]));

    const members = scored
      .sort((a, b) => b.riskScore - a.riskScore)
      .map((m) => {
        const c = lastBy.get(String(m.memberId));
        return {
          _id: m.memberId,
          name: m.name,
          mobile: m.mobile,
          expiresOn: m.expiresOn,
          lastVisitDaysAgo: m.lastVisitDaysAgo,
          riskScore: m.riskScore,
          riskLevel: m.riskLevel,
          factors: m.factors,
          renewalValue: m.renewalValue,
          expectedLoss: m.expectedLoss,
          lastContact: c ? { sentAt: c.sentAt, channel: c.channel, status: c.outcome.status, daysLeft: c.outcome.daysLeft } : null,
        };
      });

    res.json({
      scored: members.length,
      summary,
      atRisk: {
        expected: r2(members.reduce((s, m) => s + m.expectedLoss, 0)),
        highValue: r2(members.filter((m) => m.riskLevel === "High").reduce((s, m) => s + m.renewalValue, 0)),
      },
      windowDays: WINDOW_DAYS,
      members,
    });
  } catch (err) {
    fail(err, res, next);
  }
};

// GET /api/churn/:memberId/whatif   (admin)
// How the member's risk would change if they came in more often, or paid an unpaid membership.
// The Python service re-scores the same model with changed inputs; nothing is saved.
exports.getWhatIf = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.memberId)) return res.status(404).json({ message: "Member not found" });
    const scored = await scoreAll();
    const m = scored.find((r) => String(r.memberId) === req.params.memberId);
    if (!m) return res.status(404).json({ message: "This member is not in the churn list (no running or recent membership)" });

    const sim = await mlPost("/whatif", { features: m.features, maxVisits: 12 });
    res.json({
      member: {
        _id: m.memberId,
        name: m.name,
        mobile: m.mobile,
        riskScore: m.riskScore,
        riskLevel: m.riskLevel,
        factors: m.factors,
        renewalValue: m.renewalValue,
        lastVisitDaysAgo: m.lastVisitDaysAgo,
        visitsLast30d: m.features.visitsLast30d,
        hasUnpaidLatest: m.features.hasUnpaidLatest === 1,
      },
      curve: sim.curve,
      curvePaid: sim.curvePaid,
    });
  } catch (err) {
    fail(err, res, next);
  }
};

// POST /api/churn/outreach   { memberId, channel?, message?, note? }   (admin)
// Logs that staff tried to win a member back, with the model's risk at that moment.
exports.logOutreach = async (req, res, next) => {
  try {
    const { memberId } = req.body;
    const channel = req.body.channel || "WhatsApp";
    const message = String(req.body.message || "").trim();
    const note = String(req.body.note || "").trim();

    if (!mongoose.isValidObjectId(memberId) || !(await Member.exists({ _id: memberId }))) return res.status(404).json({ message: "Member not found" });
    if (!CHANNELS.includes(channel)) return res.status(400).json({ message: "Channel must be WhatsApp, Call or Other" });
    if (message.length > 500) return res.status(400).json({ message: "Message can be at most 500 characters" });
    if (note.length > 300) return res.status(400).json({ message: "Note can be at most 300 characters" });

    // a double click should not log two attempts
    const dup = await ChurnOutreach.findOne({ member: memberId, channel, sentAt: { $gte: new Date(Date.now() - 5 * 60000) } });
    if (dup) return res.json({ outreach: dup, duplicate: true });

    // snapshot of the model's view now; if the ML service is down the attempt is still logged
    let risk = {};
    try {
      const m = (await scoreAll()).find((r) => String(r.memberId) === String(memberId));
      if (m) risk = { riskScore: m.riskScore, riskLevel: m.riskLevel, renewalValue: m.renewalValue };
    } catch (e) {
      if (!(e instanceof MlDown)) throw e;
    }

    const outreach = await ChurnOutreach.create({ member: memberId, channel, message: message || undefined, note: note || undefined, by: req.user._id, ...risk });
    res.status(201).json({ outreach, duplicate: false });
  } catch (err) {
    next(err);
  }
};

// GET /api/churn/outreach   (admin)
// Did the win-back attempts of the last 90 days work? Summary plus the 30 most recent attempts.
exports.getOutreach = async (req, res, next) => {
  try {
    const docs = await ChurnOutreach.find({ sentAt: { $gte: new Date(Date.now() - 90 * DAY) } })
      .sort({ sentAt: -1 })
      .limit(500)
      .populate("member", "name mobile")
      .lean();
    const assessed = await loadAssessed(docs);

    res.json({
      windowDays: WINDOW_DAYS,
      summary: summarize(assessed),
      recent: assessed.slice(0, 30).map((a) => ({
        _id: a._id,
        member: a.member ? { _id: a.member._id, name: a.member.name, mobile: a.member.mobile } : null,
        channel: a.channel,
        sentAt: a.sentAt,
        riskScore: a.riskScore ?? null,
        riskLevel: a.riskLevel || null,
        note: a.note || "",
        outcome: a.outcome,
      })),
    });
  } catch (err) {
    next(err);
  }
};