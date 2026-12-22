// Usage: npm run seed
// Creates the admin account and the 4 default membership plans (skips if they exist).
require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Plan = require("../models/Plan");

const plans = [
  { name: "Basic", durationMonths: 1, price: 1000, description: "1 month access" },
  { name: "Standard", durationMonths: 3, price: 2500, description: "3 months access" },
  { name: "Premium", durationMonths: 6, price: 4500, description: "6 months access" },
  { name: "Annual", durationMonths: 12, price: 8000, description: "12 months access" },
];

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const email = (process.env.ADMIN_EMAIL || "admin@gympro.com").toLowerCase();
    const exists = await User.findOne({ email });
    if (!exists) {
      const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || "Admin@123", 10);
      await User.create({ email, passwordHash, role: "admin" });
      console.log(`Admin created: ${email}`);
    } else {
      console.log("Admin already exists, skipped");
    }

    for (const p of plans) {
      await Plan.updateOne({ name: p.name }, { $setOnInsert: p }, { upsert: true });
    }
    console.log("Default plans ready");
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
