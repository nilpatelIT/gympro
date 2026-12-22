// Online renewal: turns a PAID Razorpay order into a membership + payment, exactly once.
// Razorpay and the database are replaced with small in-memory fakes, so this runs anywhere.
const mockDb = { payments: [], memberships: [], mails: 0, orders: {}, n: 0, fetches: 0 };
const DAY = 86400000;
const tick = () => new Promise((r) => setImmediate(r)); // lets two callers interleave, like a real race

jest.mock("razorpay", () =>
  jest.fn().mockImplementation(() => ({
    orders: { fetch: async (id) => { mockDb.fetches++; if (!mockDb.orders[id]) throw new Error("no such order"); return mockDb.orders[id]; } },
  }))
);
jest.mock("../models/Payment", () => ({
  findOne: async (q) => mockDb.payments.find((p) => p.razorpayOrderId === q.razorpayOrderId) || null,
  create: async (d) => {
    await tick();
    if (mockDb.payments.some((p) => p.razorpayOrderId === d.razorpayOrderId)) throw Object.assign(new Error("dup"), { code: 11000 }); // the unique index
    const p = { _id: "pay" + ++mockDb.n, ...d };
    mockDb.payments.push(p);
    return p;
  },
}));
jest.mock("../models/Membership", () => {
  const chain = (v) => ({ sort: () => chain(v), select: () => Promise.resolve(v) });
  return {
    findOne: (q) => chain(mockDb.memberships.filter((m) => m.member === q.member).sort((a, b) => b.endDate - a.endDate)[0] || null),
    findByIdAndDelete: async (id) => { mockDb.memberships = mockDb.memberships.filter((m) => m._id !== id); },
  };
});
jest.mock("../services/membershipService", () => {
  class AppError extends Error { constructor(status, message) { super(message); this.status = status; } }
  return {
    AppError,
    // same rule as the real one: a new membership may not overlap an existing one
    createMembershipForMember: async (memberId, planId, startStr) => {
      await tick();
      const start = startStr ? new Date(startStr + "T00:00:00") : new Date(new Date().setHours(0, 0, 0, 0));
      const end = new Date(start.getTime() + 30 * 86400000 - 1);
      if (mockDb.memberships.some((m) => m.member === memberId && m.startDate <= end && m.endDate >= start)) throw new AppError(400, "This member already has a membership");
      const m = { _id: "ms" + ++mockDb.n, member: memberId, startDate: start, endDate: end, status: "Active" };
      mockDb.memberships.push(m);
      return { membership: m, plan: { price: 1000 }, member: {} };
    },
  };
});
jest.mock("../services/mailEvents", () => ({ sendReceipt: () => { mockDb.mails++; } }));

const { fulfillOrder, renewalStart } = require("../services/renewalService");
const { AppError } = require("../services/membershipService");

const order = (id, over = {}) => (mockDb.orders[id] = { id, status: "paid", amount: 150000, notes: { memberId: "m1", planId: "p1" }, ...over });
const fails = async (fn) => { try { await fn(); } catch (e) { return e; } return null; };
const NOW = new Date();

beforeEach(() => Object.assign(mockDb, { payments: [], memberships: [], mails: 0, orders: {}, fetches: 0 }));

describe("fulfillOrder", () => {
  test("creates one membership, one payment and one receipt", async () => {
    order("o1");
    const r = await fulfillOrder("o1", "pay_1", "m1");
    expect(r.already).toBe(false);
    expect([mockDb.memberships.length, mockDb.payments.length, mockDb.mails]).toEqual([1, 1, 1]);
  });

  test("the amount recorded is what Razorpay charged, not what the browser says", async () => {
    order("o1", { amount: 250000 });
    await fulfillOrder("o1", "pay_1", "m1");
    expect(mockDb.payments[0].amount).toBe(2500);
  });

  test("verifying the same order twice changes nothing the second time", async () => {
    order("o1");
    await fulfillOrder("o1", "pay_1", "m1");
    const again = await fulfillOrder("o1", "pay_1", "m1");
    expect(again.already).toBe(true);
    expect([mockDb.memberships.length, mockDb.payments.length, mockDb.mails]).toEqual([1, 1, 1]);
    expect(mockDb.fetches).toBe(1); // the repeat is answered from our own records, Razorpay is not asked again
  });

  test("browser and webhook arriving at the same moment still create exactly one of each", async () => {
    order("o2");
    await Promise.all([fulfillOrder("o2", "pay_2", "m1"), fulfillOrder("o2", "pay_2")]);
    expect([mockDb.memberships.length, mockDb.payments.length, mockDb.mails]).toEqual([1, 1, 1]);
  });

  test("a second server instance losing the race undoes its membership (unique index)", async () => {
    order("o3");
    // pretend another instance recorded the payment between our check and our insert
    const real = mockDb.payments;
    let first = true;
    Object.defineProperty(mockDb, "payments", {
      configurable: true,
      get() { if (first) { first = false; return []; } return real; }, // our first lookup sees nothing
      set(v) { Object.defineProperty(mockDb, "payments", { value: v, writable: true, configurable: true }); },
    });
    real.push({ _id: "other", razorpayOrderId: "o3", amount: 1500 });
    const r = await fulfillOrder("o3", "pay_3", "m1");
    expect(r.already).toBe(true);
    expect(mockDb.memberships).toHaveLength(0); // the duplicate membership was rolled back
  });

  test("an order that is not paid yet is refused and nothing is created", async () => {
    order("o4", { status: "created" });
    const e = await fails(() => fulfillOrder("o4", "pay_4", "m1"));
    expect(e).toBeInstanceOf(AppError);
    expect(e.status).toBe(400);
    expect([mockDb.memberships.length, mockDb.payments.length]).toEqual([0, 0]);
  });

  test("an order without our notes (some other product on the same Razorpay account) is refused", async () => {
    order("o5", { notes: {} });
    expect((await fails(() => fulfillOrder("o5", "pay_5", "m1"))).status).toBe(400);
  });

  test("a member cannot claim someone else's order; the webhook (no member) can fulfil it for the right person", async () => {
    order("o6", { notes: { memberId: "m2", planId: "p1" } });
    expect((await fails(() => fulfillOrder("o6", "pay_6", "m1"))).status).toBe(403);
    expect(mockDb.memberships).toHaveLength(0);
    await fulfillOrder("o6", "pay_6");
    expect(mockDb.memberships[0].member).toBe("m2");
  });

  test("RENEWING EARLY works: with 5 days left, the new plan starts the day after the old one ends", async () => {
    // this used to charge the member and then fail with 'already has a membership'
    mockDb.memberships.push({ _id: "old", member: "m1", startDate: new Date(+NOW - 25 * DAY), endDate: new Date(+NOW + 5 * DAY), status: "Active" });
    order("o7");
    await fulfillOrder("o7", "pay_7", "m1");
    const fresh = mockDb.memberships.find((m) => m._id !== "old");
    expect(fresh).toBeDefined();
    expect(mockDb.payments).toHaveLength(1);
    const gap = fresh.startDate - mockDb.memberships[0].endDate;
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(2 * DAY);
  });

  test("a failure after payment is logged loudly so the owner can fix it", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockDb.memberships.push({ _id: "future", member: "m1", startDate: new Date(+NOW + 3 * DAY), endDate: new Date(+NOW + 33 * DAY), status: "Active" });
    order("o8");
    await fails(() => fulfillOrder("o8", "pay_8", "m1"));
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("[renewal:needs-attention] order o8"));
    spy.mockRestore();
  });
});

describe("renewalStart (checked BEFORE taking money)", () => {
  const give = (start, end, status = "Active") => mockDb.memberships.push({ member: "m1", startDate: new Date(+NOW + start * DAY), endDate: new Date(+NOW + end * DAY), status });

  test("a brand-new member starts today", async () => { expect(await renewalStart("m1")).toBeUndefined(); });
  test("an expired member starts today", async () => { give(-40, -10); expect(await renewalStart("m1")).toBeUndefined(); });
  test("an active member starts the day after the current plan ends", async () => {
    give(-20, 10);
    const day = new Date(+NOW + 11 * DAY);
    const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    expect(await renewalStart("m1")).toBe(iso);
  });
  test("a frozen member is told to ask the desk", async () => {
    give(-5, 25, "Frozen");
    const e = await fails(() => renewalStart("m1"));
    expect([e.status, e.message]).toEqual([400, expect.stringMatching(/frozen/i)]);
  });
  test("a member who already renewed is not charged twice", async () => {
    give(3, 33);
    const e = await fails(() => renewalStart("m1"));
    expect([e.status, e.message]).toEqual([400, expect.stringMatching(/already renewed/i)]);
  });
});
