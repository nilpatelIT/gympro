const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    sources: [{ label: String, ok: Boolean, _id: false }],
    usage: { inputTokens: Number, outputTokens: Number },
    cached: Boolean,
    followUps: [String],
  },
  { _id: false }
);

const chatThreadSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["admin", "trainer", "member"], required: true },
    title: { type: String, required: true },
    messages: [messageSchema],
  },
  { timestamps: true }
);

chatThreadSchema.index({ user: 1, role: 1, updatedAt: -1 });

module.exports = mongoose.model("ChatThread", chatThreadSchema);