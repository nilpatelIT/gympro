const mongoose = require("mongoose");

const SOURCES = ["Walk-in", "Phone call", "Instagram", "Facebook", "Google", "Referral", "Other"];

// one entry per follow-up call/visit
const activitySchema = new mongoose.Schema(
  { note: { type: String, required: true, trim: true }, at: { type: Date, default: Date.now } },
  { _id: false }
);

const enquirySchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Name is required"], trim: true },
    mobile: { type: String, required: [true, "Mobile is required"], trim: true },
    email: { type: String, trim: true, lowercase: true },
    interestedPlan: { type: mongoose.Schema.Types.ObjectId, ref: "Plan" },
    source: { type: String, enum: SOURCES, default: "Walk-in" },
    status: { type: String, enum: ["New", "Contacted", "Joined", "Closed"], default: "New" },
    remarks: String,
    enquiryDate: { type: Date, default: Date.now },
    followUpDate: Date, // next time staff should contact this person
    activity: [activitySchema],
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member" }, // set when the enquiry becomes a member
    convertedAt: Date,
  },
  { timestamps: true }
);

enquirySchema.index({ status: 1, followUpDate: 1 });

module.exports = mongoose.model("Enquiry", enquirySchema);
module.exports.SOURCES = SOURCES;