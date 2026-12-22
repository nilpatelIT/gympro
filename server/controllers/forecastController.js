const { buildCrowdHistory } = require("../services/crowdHistory");
const { mlHeaders } = require("../services/mlHeaders");

const ML_URL = process.env.ML_URL || "http://127.0.0.1:8000";
const CACHE_MS = 10 * 60 * 1000;
let cache = { at: 0, data: null };

// GET /api/forecast/crowd   (admin, trainer, member)
// Expected check-ins for every weekday + hour, plus busiest/quietest hour per day.
// Cached for 10 minutes. The admin can pass ?refresh=1 to retrain on the latest attendance.
exports.getCrowdForecast = async (req, res, next) => {
  try {
    const forceRefresh = req.query.refresh && req.user.role === "admin";
    if (!forceRefresh && cache.data && Date.now() - cache.at < CACHE_MS) return res.json(cache.data);

    const history = await buildCrowdHistory();

    let r;
    try {
      r = await fetch(`${ML_URL}/forecast`, {
        method: "POST",
        headers: mlHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(history),
        signal: AbortSignal.timeout(90000),
      });
    } catch (e) {
      return res.status(503).json({ message: "Forecast service is not running. Start it: cd ml, then python app.py" });
    }

    const body = await r.json().catch(() => ({}));
    if (r.status === 422) return res.status(422).json({ message: body.message });
    if (!r.ok) return res.status(503).json({ message: body.message || "Forecast service failed" });

    cache = { at: Date.now(), data: body };
    res.json(body);
  } catch (err) {
    next(err);
  }
};