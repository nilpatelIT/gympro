// Usage: npm run seed:newmembers
// Adds 10 new members who joined between 1 and 9 Oct 2026, each with a membership starting on their join date,
// a payment, and a trainer (Sunny Parmar or Neel Parmar). Login: firstname@gmail.com / 123456.
// Safe to re-run: it first removes the previous copies (matched by their mobile numbers).
// Import attendance_all_till_9_oct.csv afterwards to give them visits.
require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Member = require("../models/Member");
const Trainer = require("../models/Trainer");
const Plan = require("../models/Plan");
const Membership = require("../models/Membership");
const Payment = require("../models/Payment");
const { membershipEnd } = require("../utils/dates");

const PASSWORD = "123456";
// [first, last, gender, mobile, join day in Oct 2026, plan, payment method]
const NEW = [
  ["Tirth", "Panchal", "Male", "9100000001", 1, "Basic", "Cash"],
  ["Deep", "Soni", "Male", "9100000002", 1, "Premium", "UPI"],
  ["Bhargav", "Rathod", "Male", "9100000003", 2, "Standard", "Card"],
  ["Manav", "Pandya", "Male", "9100000004", 3, "Basic", "UPI"],
  ["Parth", "Dave", "Male", "9100000005", 5, "Premium", "Cash"],
  ["Sneha", "Patel", "Female", "9100000006", 6, "Standard", "UPI"],
  ["Tanvi", "Shah", "Female", "9100000007", 7, "Premium", "Card"],
  ["Urvi", "Mehta", "Female", "9100000008", 8, "Basic", "Cash"],
  ["Aastha", "Joshi", "Female", "9100000009", 8, "Standard", "UPI"],
  ["Ritu", "Desai", "Female", "9100000010", 9, "Premium", "Cash"],
];
const AREAS = ["Station Road", "Kadod Road", "Mota Bazaar", "Shastri Road", "Jalaram Society", "Nanivav", "Ram Nagar"];

async function main() {
  await mongoose.connect(process.env.MONGO_URI);

  const planDocs = await Plan.find({ name: { $in: ["Basic", "Standard", "Premium"] } }).lean();
  if (planDocs.length < 3) throw new Error("Plans missing. Run `npm run seed` first (creates Basic/Standard/Premium).");
  const plans = Object.fromEntries(planDocs.map((p) => [p.name, p]));

  const named = await Trainer.find({ name: { $in: ["Sunny Parmar", "Neel Parmar"] } }).select("_id").lean();
  const trainers = named.length ? named : await Trainer.find({ status: "Active" }).select("_id").lean();

  // remove the previous copies
  const old = await Member.find({ mobile: { $in: NEW.map((n) => n[3]) } }).select("_id user");
  if (old.length) {
    const ids = old.map((m) => m._id);
    await Promise.all([
      Payment.deleteMany({ member: { $in: ids } }),
      Membership.deleteMany({ member: { $in: ids } }),
      Member.deleteMany({ _id: { $in: ids } }),
      User.deleteMany({ _id: { $in: old.map((m) => m.user) } }),
    ]);
  }

  const emails = NEW.map((n) => `${n[0].toLowerCase()}@gmail.com`);
  const taken = (await User.find({ email: { $in: emails } }).select("email").lean()).map((u) => u.email);
  if (taken.length) throw new Error(`These emails already belong to other accounts, rename them first: ${taken.join(", ")}`);

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const summary = [];
  for (let i = 0; i < NEW.length; i++) {
    const [first, last, gender, mobile, day, planName, method] = NEW[i];
    const plan = plans[planName];
    const joinDate = new Date(2026, 9, day);
    const user = await User.create({ email: emails[i], passwordHash, role: "member", isActive: true });
    const member = await Member.create({
      user: user._id,
      name: `${first} ${last}`,
      gender,
      dob: new Date(1994 + (i % 10), (i * 3) % 12, 5 + i),
      mobile,
      address: `${12 + i * 7}, ${AREAS[i % AREAS.length]}, Bardoli`,
      emergencyContact: `98${String(70000000 + i * 1234567).padStart(8, "0")}`,
      joinDate,
      trainer: trainers.length ? trainers[i % trainers.length]._id : undefined,
      status: "Active",
    });
    const ms = await Membership.create({
      member: member._id,
      plan: plan._id,
      startDate: joinDate,
      endDate: membershipEnd(joinDate, plan.durationMonths),
      amount: plan.price,
      status: "Active",
    });
    await Payment.create({
      member: member._id,
      membership: ms._id,
      amount: plan.price,
      method,
      transactionId: method === "Cash" ? undefined : `${method}${200000 + i * 7919}`,
      status: "Paid",
      paymentDate: joinDate,
    });
    summary.push({ name: member.name, email: emails[i], joined: `${day} Oct`, plan: planName });
  }
  console.table(summary);
  console.log(`Added ${NEW.length} members. Login with any email above and password ${PASSWORD}.`);
  console.log("Next: import attendance_all_till_9_oct.csv from the admin Attendance page.");
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("New members seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}