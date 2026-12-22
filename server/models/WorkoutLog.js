const mongoose = require("mongoose");

const workoutLogSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    date: { type: Date, required: true, default: Date.now },
    exercise: { type: String, required: true, trim: true },
    sets: Number,
    reps: Number,
    weight: Number, // kg
    rpe: { type: Number, min: 1, max: 10 },
  },
  { timestamps: true }
);

workoutLogSchema.index({ member: 1, date: -1 });

module.exports = mongoose.model("WorkoutLog", workoutLogSchema);
