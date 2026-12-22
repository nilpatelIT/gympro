const mongoose = require("mongoose");

const attendanceSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    date: { type: Date, required: true }, // store as start-of-day
    checkIn: { type: Date, required: true },
    checkOut: Date,
    status: { type: String, enum: ["Present", "Absent"], default: "Present" },
  },
  { timestamps: true }
);

// one record per member per day
attendanceSchema.index({ member: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("Attendance", attendanceSchema);
