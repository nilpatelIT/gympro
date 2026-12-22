const { MlDown } = require("../services/churnScoring");
const { mlHeaders } = require("../services/mlHeaders");

const ML_URL = process.env.ML_URL || "http://127.0.0.1:8000";
let cache = null; // the evaluation is deterministic, so one fetch per process is enough

// GET /api/lab   (admin)
exports.getModelLab = async (req, res, next) => {
  try {
    if (cache) return res.json(cache);
    let r;
    try {
      r = await fetch(`${ML_URL}/lab`, { headers: mlHeaders(), signal: AbortSignal.timeout(90000) });
    } catch (e) {
      throw new MlDown("ML service is not reachable");
    }
    if (!r.ok) throw new MlDown(`ML service replied ${r.status}`);
    cache = await r.json();
    res.json(cache);
  } catch (err) {
    if (err instanceof MlDown) return res.status(503).json({ message: "ML service is not running. Start it: cd ml, then python app.py" });
    next(err);
  }
};