const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    unit: String,
    portions: { type: Number, required: true },
    perPortion: { kcal: Number, protein: Number, carbs: Number, fats: Number },
    source: { type: String, enum: ["database", "estimate"], default: "estimate" },
  },
  { _id: false }
);

const mealLogSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    day: { type: String, required: true }, // YYYY-MM-DD, local date
    mealType: { type: String, enum: ["Breakfast", "Lunch", "Snack", "Dinner"], required: true },
    items: [itemSchema],
    totals: { kcal: Number, protein: Number, carbs: Number, fats: Number },
    fromPhoto: { type: Boolean, default: false },
  },
  { timestamps: true }
);

mealLogSchema.index({ member: 1, day: 1 });

module.exports = mongoose.model("MealLog", mealLogSchema);