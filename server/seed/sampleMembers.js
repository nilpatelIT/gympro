// Usage: npm run seed:sample
// Creates 30 sample members (login: firstname@gmail.com / 123456) with memberships,
// payments and attendance history, so the dashboard, payments and churn pages have data.
// Safe to re-run: it first removes the previous sample members (matched by their mobile numbers),
// then recreates them with dates relative to today. Real members are never touched.
require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Member = require("../models/Member");
const Trainer = require("../models/Trainer");
const Plan = require("../models/Plan");
const Membership = require("../models/Membership");
const Payment = require("../models/Payment");
const Attendance = require("../models/Attendance");
const { membershipEnd } = require("../utils/dates");

const PASSWORD = "123456";
const EMAIL_DOMAIN = "gmail.com";

// [first name, surname, gender] -> email = firstname@gmail.com
const PEOPLE = [
  ["Aarav", "Patel", "Male"], ["Vivaan", "Shah", "Male"], ["Aditya", "Desai", "Male"],
  ["Krish", "Mehta", "Male"], ["Rohan", "Joshi", "Male"], ["Dhruv", "Trivedi", "Male"],
  ["Harsh", "Modi", "Male"], ["Jay", "Parmar", "Male"], ["Meet", "Chauhan", "Male"],
  ["Yash", "Gandhi", "Male"], ["Kunal", "Bhatt", "Male"], ["Nirav", "Solanki", "Male"],
  ["Raj", "Vyas", "Male"], ["Smit", "Thakkar", "Male"], ["Pratik", "Rana", "Male"],
  ["Riya", "Patel", "Female"], ["Anjali", "Shah", "Female"], ["Kavya", "Desai", "Female"],
  ["Isha", "Mehta", "Female"], ["Pooja", "Joshi", "Female"], ["Nisha", "Trivedi", "Female"],
  ["Hetvi", "Modi", "Female"], ["Dhara", "Parmar", "Female"], ["Krupa", "Chauhan", "Female"],
  ["Mansi", "Gandhi", "Female"], ["Foram", "Bhatt", "Female"], ["Jinal", "Solanki", "Female"],
  ["Khushi", "Vyas", "Female"], ["Bhumi", "Thakkar", "Female"], ["Disha", "Rana", "Female"],
];

const AREAS = ["Station Road", "Kadod Road", "Mota Bazaar", "Shastri Road", "Jalaram Society", "Nanivav", "Ram Nagar"];
const METHODS = ["Cash", "UPI", "Card"];

// Each profile = a behaviour pattern. memberships: [plan name, started N days ago].
// visit(daysAgo) = chance of coming to the gym on that day (only while a membership is running).
const PROFILES = {
  engaged:      { count: 7, memberships: [["Premium", 60]], visit: () => 0.55 },
  loyal:        { count: 3, memberships: [["Standard", 200], ["Standard", 108], ["Standard", 16]], visit: () => 0.5 },
  fading:       { count: 4, memberships: [["Standard", 80]], visit: (d) => (d < 30 ? 0.1 : d < 60 ? 0.45 : 0.65) },
  expiringOk:   { count: 3, memberships: [["Basic", 20]], visit: () => 0.5 },
  lapsedRecent: { count: 3, memberships: [["Standard", 115]], visit: (d) => (d > 60 ? 0.6 : d > 40 ? 0.3 : 0.08) },
  lateRenewer:  { count: 3, memberships: [["Basic", 130], ["Basic", 90], ["Basic", 50], ["Basic", 8]], visit: () => 0.3 },
  newMember:    { count: 2, memberships: [["Basic", 10]], visit: () => 0.6 },
  unpaid:       { count: 2, memberships: [["Standard", 30]], visit: () => 0.25, unpaidLast: true },
  ghost:        { count: 2, memberships: [["Premium", 45]], visit: () => 0.03 },
  churned:      { count: 1, memberships: [["Basic", 90]], visit: () => 0.5 }, // lapsed 60+ days ago
};

// small seeded random generator so every run produces the same people/behaviour
const makeRng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const mobileOf = (i) => `9000000${String(i + 1).padStart(3, "0")}`; // 9000000001 ... 9000000030
const emailOf = (p) => `${p[0].toLowerCase()}@${EMAIL_DOMAIN}`;
const dayAgo = (now, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
const newId = () => new mongoose.Types.ObjectId();

// Pure function: builds all documents in memory (no DB), so it is easy to test.
function build({ plans, trainerIds = [], passwordHash, now = new Date() }) {
  const rng = makeRng(2026);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];

  // spread the profiles randomly across the 30 people
  const order = Object.entries(PROFILES).flatMap(([name, p]) => Array(p.count).fill(name));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  const out = { users: [], members: [], memberships: [], payments: [], attendance: [], summary: [] };

  PEOPLE.forEach((person, i) => {
    const profileName = order[i];
    const profile = PROFILES[profileName];

    // memberships (oldest first)
    const ms = profile.memberships.map(([planName, ago]) => {
      const plan = plans[planName];
      const start = dayAgo(now, ago);
      const end = membershipEnd(start, plan.durationMonths);
      return { _id: newId(), plan, startDate: start, endDate: end };
    });
    const joinDate = dayAgo(now, profile.memberships[0][1] + Math.floor(rng() * 3));

    const userId = newId();
    const memberId = newId();
    out.users.push({
      _id: userId, email: emailOf(person), passwordHash, role: "member", isActive: true, createdAt: joinDate,
    });
    out.members.push({
      _id: memberId,
      user: userId,
      name: `${person[0]} ${person[1]}`,
      gender: person[2],
      dob: new Date(1990 + Math.floor(rng() * 16), Math.floor(rng() * 12), 1 + Math.floor(rng() * 28)),
      mobile: mobileOf(i),
      address: `${1 + Math.floor(rng() * 120)}, ${pick(AREAS)}, Bardoli`,
      emergencyContact: `98${String(Math.floor(rng() * 1e8)).padStart(8, "0")}`,
      joinDate,
      trainer: trainerIds.length ? trainerIds[i % trainerIds.length] : undefined,
      status: "Active",
      createdAt: joinDate,
    });

    ms.forEach((m, k) => {
      out.memberships.push({
        _id: m._id,
        member: memberId,
        plan: m.plan._id,
        startDate: m.startDate,
        endDate: m.endDate,
        amount: m.plan.price,
        status: m.endDate < now ? "Expired" : "Active",
        createdAt: m.startDate,
      });
      const isLast = k === ms.length - 1;
      if (!(profile.unpaidLast && isLast)) {
        const method = METHODS[(i + k) % METHODS.length];
        out.payments.push({
          member: memberId,
          membership: m._id,
          amount: m.plan.price,
          method,
          transactionId: method === "Cash" ? undefined : `${method}${100000 + Math.floor(rng() * 900000)}`,
          status: "Paid",
          paymentDate: m.startDate,
          createdAt: m.startDate,
        });
      }
    });

    // attendance: walk back 120 days, only while a membership was running
    const slotHour = rng() < 0.55 ? 6 + Math.floor(rng() * 3) : 17 + Math.floor(rng() * 3); // morning or evening regular
    for (let ago = 119; ago >= 0; ago--) {
      const day = dayAgo(now, ago);
      const covered = ms.some((m) => day >= m.startDate && day <= m.endDate);
      if (!covered || rng() >= profile.visit(ago)) continue;
      const checkIn = new Date(day);
      checkIn.setHours(slotHour, Math.floor(rng() * 60), 0, 0);
      out.attendance.push({ member: memberId, date: day, checkIn, status: "Present" });
    }

    out.summary.push({ name: `${person[0]} ${person[1]}`, email: emailOf(person), profile: profileName });
  });

  return out;
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);

  const planDocs = await Plan.find({ name: { $in: ["Basic", "Standard", "Premium"] } }).lean();
  if (planDocs.length < 3) throw new Error("Plans missing. Run `npm run seed` first (creates Basic/Standard/Premium).");
  const plans = Object.fromEntries(planDocs.map((p) => [p.name, p]));
  const trainerIds = (await Trainer.find({ status: "Active" }).select("_id").lean()).map((t) => t._id);

  // 1. remove the previous sample set (matched by sample mobile numbers)
  const old = await Member.find({ mobile: { $in: PEOPLE.map((_, i) => mobileOf(i)) } }).select("_id user");
  if (old.length) {
    const ids = old.map((m) => m._id);
    await Promise.all([
      Attendance.deleteMany({ member: { $in: ids } }),
      Payment.deleteMany({ member: { $in: ids } }),
      Membership.deleteMany({ member: { $in: ids } }),
      Member.deleteMany({ _id: { $in: ids } }),
      User.deleteMany({ _id: { $in: old.map((m) => m.user) } }),
    ]);
    console.log(`Removed ${old.length} old sample members`);
  }

  // 2. refuse to overwrite a real account that already uses one of these emails
  const taken = new Set((await User.find({ email: { $in: PEOPLE.map(emailOf) } }).select("email").lean()).map((u) => u.email));
  if (taken.size) throw new Error(`These emails already belong to real accounts, rename them first: ${[...taken].join(", ")}`);

  // 3. build + insert
  const data = build({ plans, trainerIds, passwordHash: await bcrypt.hash(PASSWORD, 10) });
  await User.insertMany(data.users);
  await Member.insertMany(data.members);
  await Membership.insertMany(data.memberships);
  await Payment.insertMany(data.payments);
  await Attendance.insertMany(data.attendance);

  console.log(
    `Inserted ${data.users.length} members, ${data.memberships.length} memberships, ` +
      `${data.payments.length} payments, ${data.attendance.length} attendance records` +
      (trainerIds.length ? "" : " (no trainers found, so members have no trainer)")
  );
  console.table(data.summary);
  console.log(`Login with any email above and password ${PASSWORD}`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Sample seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { build };