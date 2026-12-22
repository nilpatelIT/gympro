const mongoose = require("mongoose");

const TYPES = ["Rent", "Salary", "Electricity", "Equipment", "Maintenance", "Marketing", "Other"];

const expenseSchema = new mongoose.Schema(
  {
    type: { type: String, enum: TYPES, required: true },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true, default: Date.now },
    description: { type: String, trim: true, maxlength: 200 },
  },
  { timestamps: true }
);

expenseSchema.index({ date: -1 });

module.exports = mongoose.model("Expense", expenseSchema);
module.exports.TYPES = TYPES;