const mongoose = require("mongoose");

// One attempt by staff to win back a member at risk of leaving (a WhatsApp message or a call).
// Whether it worked is NOT stored: it is worked out on read from later attendance and payments
// (see services/outreach.js), so it can never go out of date.
const churnOutreachSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    channel: { type: String, enum: ["WhatsApp", "Call", "Other"], default: "WhatsApp" },
    message: { type: String, trim: true, maxlength: 500 },
    note: { type: String, trim: true, maxlength: 300 },
    // snapshot of the model's view at the moment of contact (null when the ML service was down)
    riskScore: Number,
    riskLevel: { type: String, enum: ["Low", "Medium", "High"] },
    renewalValue: Number,
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

churnOutreachSchema.index({ member: 1, sentAt: -1 });
churnOutreachSchema.index({ sentAt: -1 });

module.exports = mongoose.model("ChurnOutreach", churnOutreachSchema);