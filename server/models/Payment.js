const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    membership: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", required: true },
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: ["Cash", "UPI", "Card", "Online"], default: "Cash" },
    transactionId: String,
    razorpayOrderId: String, // online payments only
    status: { type: String, enum: ["Paid", "Pending", "Failed"], default: "Paid" },
    paymentDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
// One Payment per Razorpay order: a repeated verify call or a webhook retry can never record the same order twice.
// Partial index, so cash/UPI/card payments (no order id) are not affected.
paymentSchema.index({ razorpayOrderId: 1 }, { unique: true, partialFilterExpression: { razorpayOrderId: { $type: "string" } } });

module.exports = mongoose.model("Payment", paymentSchema);
