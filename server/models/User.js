const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Enter a valid email"],
    },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ["admin", "trainer", "member"],
      default: "member",
    },
    isActive: { type: Boolean, default: true },
    resetTokenHash: String, // sha256 of the emailed password-reset token
    resetExpires: Date,
    resetRequestedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
