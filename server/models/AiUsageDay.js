const mongoose = require("mongoose");

// One document per day: the Gemini usage counters, so a restart or a Render sleep no longer resets them.
const aiUsageDaySchema = new mongoose.Schema({
  day: { type: String, required: true, unique: true }, // YYYY-MM-DD
  calls: { type: Number, default: 0 },
  questions: { type: Number, default: 0 },
  cacheHits: { type: Number, default: 0 },
  inputTokens: { type: Number, default: 0 },
  outputTokens: { type: Number, default: 0 },
  expireAt: Date, // old days delete themselves
});
aiUsageDaySchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("AiUsageDay", aiUsageDaySchema);