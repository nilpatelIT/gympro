const mongoose = require("mongoose");

const mealSchema = new mongoose.Schema(
  {
    type: { type: String, required: true }, // Breakfast / Lunch / Snack / Dinner
    items: String,
    calories: Number,
    protein: Number,
    carbs: Number,
    fats: Number,
  },
  { _id: false }
);

// A daily meal plan drafted by the AI meal planner. The member only sees it once the trainer approves it.
const dietPlanSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    trainer: { type: mongoose.Schema.Types.ObjectId, ref: "Trainer", required: true },
    meals: [mealSchema],
    targets: { calories: Number, protein: Number, carbs: Number, fats: Number },
    basis: mongoose.Schema.Types.Mixed, // how the targets were worked out (BMR, activity, goal ...)
    variant: { type: Number, default: 0 }, // "Regenerate" bumps this to get different foods
    status: { type: String, enum: ["Pending", "Approved", "Rejected", "Expired"], default: "Pending" },
    edited: { type: Boolean, default: false }, // trainer changed the AI's meals
    decidedAt: Date,
    startDate: Date,
    endDate: Date,
  },
  { timestamps: true }
);

dietPlanSchema.index({ member: 1, status: 1 });
dietPlanSchema.index({ trainer: 1, status: 1 });

module.exports = mongoose.model("DietPlan", dietPlanSchema);