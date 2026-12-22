const mongoose = require("mongoose");

const trainerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", unique: true },
    name: { type: String, required: [true, "Name is required"], trim: true },
    gender: { type: String, enum: ["Male", "Female", "Other"] },
    mobile: { type: String, required: [true, "Mobile is required"], trim: true },
    specialization: String,
    experience: Number, // years
    salary: Number,
    joiningDate: { type: Date, default: Date.now },
    status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Trainer", trainerSchema);
