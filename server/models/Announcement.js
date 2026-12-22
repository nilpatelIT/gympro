const mongoose = require("mongoose");

// A notice from the gym owner: closure, timing change, holiday or offer.
// It shows as a banner in the app AND is sent member by member on WhatsApp (wa.me link, the owner taps send).
const announcementSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["Closure", "Timing", "Holiday", "Offer"], required: true },
    title: { type: String, required: true, trim: true, maxlength: 100 }, // short headline for the in-app banner
    message: { type: String, required: true, trim: true, maxlength: 600 }, // WhatsApp text; {name} becomes the member's first name
    startDate: Date, // first day it applies (closure day, offer start)
    endDate: Date, // last day it applies; the banner disappears after this
    audience: { type: String, enum: ["Active", "All"], default: "Active" }, // Active = has a valid membership today
    banner: { type: Boolean, default: true },
    sent: [{ _id: false, member: { type: mongoose.Schema.Types.ObjectId, ref: "Member" }, at: { type: Date, default: Date.now } }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

announcementSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Announcement", announcementSchema);