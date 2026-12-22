// Adds the shared secret so the ML service accepts our calls. If ML_KEY is not set (local dev), nothing is added.
const mlHeaders = (extra = {}) => ({ ...extra, ...(process.env.ML_KEY ? { "X-ML-Key": process.env.ML_KEY } : {}) });
module.exports = { mlHeaders };