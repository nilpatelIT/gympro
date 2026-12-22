const mongoose = require("mongoose");

const bodyMetricSchema = new mongoose.Schema(
  {
    date: { type: Date, default: Date.now },
    weight: Number, // kg
    height: Number, // cm
    bmi: Number,
    
  },
  { _id: false }
);

// What the AI meal planner needs. Set by the member once, then updated whenever their weight or goal changes.
const dietProfileSchema = new mongoose.Schema(
  {
    height: Number, // cm
    weight: Number, // kg
    goal: { type: String, enum: ["Lose fat", "Maintain", "Build muscle"] },
    foodType: { type: String, enum: ["Vegetarian", "Eggetarian", "Non-vegetarian"] },
    avoid: String, // foods to leave out, comma separated
    updatedAt: Date,
  },
  { _id: false }
);

const memberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", unique: true },
    name: { type: String, required: [true, "Name is required"], trim: true },
    gender: { type: String, enum: ["Male", "Female", "Other"] },
    dob: Date,
    mobile: { type: String, required: [true, "Mobile is required"], trim: true },
    address: String,
    emergencyContact: String,
    joinDate: { type: Date, default: Date.now },
    trainer: { type: mongoose.Schema.Types.ObjectId, ref: "Trainer" },
    bodyMetrics: [bodyMetricSchema],
    dietProfile: dietProfileSchema,
    goalWeight: Number, // kg, set by the member for the weight forecast 
    status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Member", memberSchema);
