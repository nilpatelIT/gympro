const mongoose = require("mongoose");

const exerciseSchema = new mongoose.Schema(
  { name: { type: String, required: true }, sets: Number, reps: Number },
  { _id: false }
);

const daySchema = new mongoose.Schema(
  {
    day: {
      type: String,
      enum: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    },
    focus: String, // optional label, e.g. "Push" or "Legs"
    exercises: [exerciseSchema],
  },
  { _id: false }
);

const workoutPlanSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    trainer: { type: mongoose.Schema.Types.ObjectId, ref: "Trainer", required: true },
    title: { type: String, required: true, trim: true },
    days: [daySchema],
    startDate: Date,
    endDate: Date,
    status: { type: String, enum: ["Active", "Completed"], default: "Active" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("WorkoutPlan", workoutPlanSchema);