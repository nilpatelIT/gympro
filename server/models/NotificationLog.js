const mongoose = require("mongoose");

// One row per email "event". The unique (type, refId) pair is what stops the same message going out twice,
// e.g. type "expiry-7d" + the membership id. Failed sends are retried (up to 3 attempts), sent ones never are.
const notificationLogSchema = new mongoose.Schema(
  {
    type: { type: String, required: true }, // welcome | reset | receipt | expiry-7d
    refId: { type: String, required: true },
    to: String,
    status: { type: String, enum: ["pending", "sent", "failed"], default: "pending" },
    attempts: { type: Number, default: 0 },
    error: String,
    sentAt: Date,
  },
  { timestamps: true }
);

notificationLogSchema.index({ type: 1, refId: 1 }, { unique: true });

module.exports = mongoose.model("NotificationLog", notificationLogSchema);