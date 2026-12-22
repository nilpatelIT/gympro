const mongoose = require("mongoose");

// One AI suggestion for one lift of one member. The trainer approves, edits or rejects it.
const workoutSuggestionSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    trainer: { type: mongoose.Schema.Types.ObjectId, ref: "Trainer", required: true },
    exercise: { type: String, required: true },
    key: { type: String, required: true }, // lower-case exercise name
    action: { type: String, enum: ["Increase", "Maintain", "Deload"], required: true },
    lastWeight: Number,
    lastReps: Number,
    lastSets: Number,
    targetWeight: { type: Number, required: true },
    targetReps: Number,
    targetSets: Number,
    current1RM: Number,
    predicted1RM: Number,
    model: { type: String, enum: ["trend", "last"] },
    maeKg: Number, // typical error of the chosen model when backtested on this lift
    confidence: { type: String, enum: ["Low", "Medium", "High"] },
    sessions: Number,
    reason: String,
    basedOn: { type: Date, required: true }, // day of the last session the suggestion was built from
    status: { type: String, enum: ["Pending", "Approved", "Rejected", "Expired"], default: "Pending" },
    edited: { type: Boolean, default: false },
    auto: { type: Boolean, default: false }, // "Maintain" does not change the load, so it is approved automatically
    decidedAt: Date,
  },
  { timestamps: true }
);

// one suggestion per member + lift + last session
workoutSuggestionSchema.index({ member: 1, key: 1, basedOn: 1 }, { unique: true });
workoutSuggestionSchema.index({ trainer: 1, status: 1 });

module.exports = mongoose.model("WorkoutSuggestion", workoutSuggestionSchema);