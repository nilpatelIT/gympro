const mongoose = require("mongoose");
const { DAY_NAMES, GOALS, LEVELS, EQUIPMENT } = require("../utils/workoutDays");

const exerciseSchema = new mongoose.Schema(
  { name: { type: String, required: true }, sets: Number, reps: Number },
  { _id: false }
);

const daySchema = new mongoose.Schema(
  { day: { type: String, enum: DAY_NAMES }, focus: String, exercises: [exerciseSchema] },
  { _id: false }
);

// A reusable workout plan. isDefault = built-in (seeded), otherwise created by one trainer.
const workoutTemplateSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, maxlength: 200 },
    goal: { type: String, enum: GOALS, required: true },
    level: { type: String, enum: LEVELS, required: true },
    equipment: { type: String, enum: EQUIPMENT, default: "Gym" },
    days: { type: [daySchema], validate: (v) => v.length > 0 },
    daysPerWeek: Number, // kept in sync with days.length, used by the filter
    isDefault: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Trainer" },
  },
  { timestamps: true }
);

workoutTemplateSchema.pre("validate", function () {
  this.daysPerWeek = this.days.length;
});
workoutTemplateSchema.index({ isDefault: 1, createdBy: 1 });

module.exports = mongoose.model("WorkoutTemplate", workoutTemplateSchema);