const mongoose = require("mongoose");

const membershipSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    plan: { type: mongoose.Schema.Types.ObjectId, ref: "Plan", required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true }, // startDate + plan duration
    amount: { type: Number, required: true },
    status: { type: String, enum: ["Active", "Expired", "Frozen"], default: "Active" },
  },
  { timestamps: true }
);

membershipSchema.index({ member: 1, status: 1 });

module.exports = mongoose.model("Membership", membershipSchema);
