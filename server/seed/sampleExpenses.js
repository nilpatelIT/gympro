// Usage: npm run seed:expenses
// Adds about 6 months of sample expenses (rent, salaries, electricity, equipment, maintenance, marketing)
// so the Expenses, Finance and Reports pages have data. Sample rows start with "[sample]" in the description.
// Safe to re-run: it removes the previous sample rows first and never touches expenses you added yourself.
require("dotenv").config();
const mongoose = require("mongoose");
const Expense = require("../models/Expense");

const TAG = "[sample]";
const MONTHS = 6;

const makeRng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const round50 = (n) => Math.round(n / 50) * 50;

// Pure function (no DB): one list of expenses for the last `months` months, relative to `now`.
function build(now = new Date(), months = MONTHS) {
  const rng = makeRng(2026);
  const rows = [];
  for (let i = months - 1; i >= 0; i--) {
    const y = now.getFullYear();
    const m = now.getMonth() - i;
    const add = (type, amount, day, description) => {
      const date = new Date(y, m, day);
      if (date > now) return; // nothing in the future
      rows.push({ type, amount, date, description: `${TAG} ${description}` });
    };
    add("Rent", 35000, 1, "Monthly rent");
    add("Salary", 18000, 5, "Trainer salary: morning batch");
    add("Salary", 18000, 5, "Trainer salary: evening batch");
    add("Salary", 9000, 5, "Front desk salary");
    add("Electricity", round50(7500 + rng() * 3500), 12, "Electricity bill");
    add("Maintenance", round50(1500 + rng() * 2500), 18, "Cleaning and repairs");
    if (i % 2 === 0) add("Marketing", round50(2000 + rng() * 3000), 10, "Instagram ads and flyers");
    if (i === 3) add("Equipment", 42000, 14, "New treadmill");
    if (i === 1) add("Equipment", 12500, 20, "Dumbbell set and mats");
  }
  return rows;
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  await Expense.deleteMany({ description: new RegExp(`^\\${TAG}`) });
  const rows = build();
  await Expense.insertMany(rows);
  console.log(`Inserted ${rows.length} sample expenses over the last ${MONTHS} months.`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Expense seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { build };