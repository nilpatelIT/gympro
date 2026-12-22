const { computeFeatures } = require("../services/churnFeatures");

const DAY = 86400000;
const NOW = new Date(2026, 9, 14, 10, 0, 0);
const daysFromNow = (n) => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + n, 12);
const member = (id) => ({ _id: id, name: "M" + id, mobile: "9876543210" });
// like real data: a membership starts at midnight and its last valid moment is 23:59:59.999 of the final day
const endOfDay = (n) => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + n, 23, 59, 59, 999);
const ms = (id, member, startOff, endOff, extra = {}) => ({ _id: id, member, startDate: daysFromNow(startOff), endDate: endOfDay(endOff), status: "Active", amount: 3000, ...extra });
const visits = (m, offsets) => offsets.map((o) => ({ member: m, date: daysFromNow(o) }));
const run = (args) => computeFeatures({ paidMembershipIds: new Set(), now: NOW, members: [], memberships: [], attendance: [], ...args });

test("a member who never had a membership is skipped", () => {
  expect(run({ members: [member("a")] })).toEqual([]);
});

test("a frozen member is skipped (paused on purpose, not a churn risk)", () => {
  expect(run({ members: [member("a")], memberships: [ms("m1", "a", -20, 10, { status: "Frozen" })] })).toEqual([]);
});

test("a member who lapsed more than 30 days ago is skipped (already churned)", () => {
  expect(run({ members: [member("a")], memberships: [ms("m1", "a", -90, -45)] })).toEqual([]);
  expect(run({ members: [member("a")], memberships: [ms("m1", "a", -90, -20)] })).toHaveLength(1);
});

test("counts visits in the last 30 days and the drop against the previous 30", () => {
  const [r] = run({
    members: [member("a")],
    memberships: [ms("m1", "a", -50, 40)],
    attendance: visits("a", [0, -2, -4, /* previous month: */ -31, -33, -35, -37, -39, -41, -43, -45]),
  });
  expect(r.features.visitsLast30d).toBe(3);
  expect(r.features.visitDrop30d).toBe(5); // 8 before - 3 now
  expect(r.features.daysSinceLastVisit).toBe(0);
  expect(r.lastVisitDaysAgo).toBe(0);
});

test("visit drop never goes negative when the member is visiting more", () => {
  const [r] = run({ members: [member("a")], memberships: [ms("m1", "a", -50, 40)], attendance: visits("a", [-1, -2, -3, -4, -40]) });
  expect(r.features.visitDrop30d).toBe(0);
});

test("a member with no visits at all gets the maximum 'days since last visit' (60)", () => {
  const [r] = run({ members: [member("a")], memberships: [ms("m1", "a", -50, 40)] });
  expect(r.features.daysSinceLastVisit).toBe(60);
  expect(r.features.visitsLast30d).toBe(0);
  expect(r.lastVisitDaysAgo).toBeNull();
});

test("daysToExpiry is clamped to the model's range (-30..60)", () => {
  const [far] = run({ members: [member("a")], memberships: [ms("m1", "a", -10, 200)] });
  expect(far.features.daysToExpiry).toBe(60);
  const [expired] = run({ members: [member("a")], memberships: [ms("m1", "a", -60, -10)] });
  expect(expired.features.daysToExpiry).toBe(-9); // ended 23:59 ten calendar days ago, rounded up like the server does
  const [long] = run({ members: [member("a")], memberships: [ms("m1", "a", -90, -25)] });
  expect(long.features.daysToExpiry).toBe(-24);
});

test("uses the LATEST membership and counts how many the member has had", () => {
  const [r] = run({ members: [member("a")], memberships: [ms("m2", "a", -10, 80), ms("m1", "a", -100, -11)] });
  expect(r.features.membershipCount).toBe(2);
  expect(r.expiresOn).toEqual(endOfDay(80));
  expect(r.renewalValue).toBe(3000);
});

test("average renewal delay is the gap between one plan ending and the next starting", () => {
  const [r] = run({
    members: [member("a")],
    memberships: [ms("m1", "a", -120, -91), ms("m2", "a", -86, -57), ms("m3", "a", -50, 40)], // gaps: 5 days, 7 days
  });
  expect(r.features.avgRenewalDelayDays).toBe(6);
});

test("hasUnpaidLatest is 1 until the latest membership has a paid payment", () => {
  const base = { members: [member("a")], memberships: [ms("m1", "a", -20, 10)] };
  expect(run(base)[0].features.hasUnpaidLatest).toBe(1);
  expect(run({ ...base, paidMembershipIds: new Set(["m1"]) })[0].features.hasUnpaidLatest).toBe(0);
});

test("sends exactly the 7 feature keys the ML model expects", () => {
  const [r] = run({ members: [member("a")], memberships: [ms("m1", "a", -20, 10)] });
  expect(Object.keys(r.features).sort()).toEqual(["avgRenewalDelayDays", "daysSinceLastVisit", "daysToExpiry", "hasUnpaidLatest", "membershipCount", "visitDrop30d", "visitsLast30d"]);
});

test("keeps members apart", () => {
  const out = run({
    members: [member("a"), member("b")],
    memberships: [ms("m1", "a", -20, 10), ms("m2", "b", -20, 10)],
    attendance: visits("a", [0, -1, -2]),
  });
  expect(out.find((x) => x.memberId === "a").features.visitsLast30d).toBe(3);
  expect(out.find((x) => x.memberId === "b").features.visitsLast30d).toBe(0);
});

// The Node server and the Python model must agree on the feature names, or scoring silently breaks.
test("feature keys match ml/features.py exactly", () => {
  const fs = require("fs");
  const path = require("path");
  const py = fs.readFileSync(path.join(__dirname, "..", "..", "ml", "features.py"), "utf8");
  const listed = [...py.slice(py.indexOf("FEATURES = [")).split("]")[0].matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const [r] = run({ members: [member("a")], memberships: [ms("m1", "a", -20, 10)] });
  expect(Object.keys(r.features).sort()).toEqual([...listed].sort());
  expect(listed).toHaveLength(7);
});
