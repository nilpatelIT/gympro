// Razorpay webhook: signature check, event filtering and error handling. The payment service itself is replaced by a mock.
process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test";

jest.mock("../services/renewalService", () => ({ fulfillOrder: jest.fn(), renewalStart: jest.fn() }));
const crypto = require("crypto");
const request = require("supertest");
const app = require("../app");
const { fulfillOrder } = require("../services/renewalService");
const { AppError } = require("../services/membershipService");

const sign = (raw, secret = process.env.RAZORPAY_WEBHOOK_SECRET) => crypto.createHmac("sha256", secret).update(raw).digest("hex");
const send = (event, { secret, signature } = {}) => {
  const raw = JSON.stringify(event);
  return request(app).post("/api/webhooks/razorpay").set("Content-Type", "application/json").set("x-razorpay-signature", signature ?? sign(raw, secret)).send(raw);
};
const captured = { event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: "order_1" } } } };

beforeEach(() => fulfillOrder.mockReset());

describe("signature", () => {
  test("a wrong signature is rejected and nothing is processed", async () => {
    const r = await send(captured, { signature: "deadbeef" });
    expect(r.status).toBe(400);
    expect(fulfillOrder).not.toHaveBeenCalled();
  });
  test("a signature made with the wrong secret is rejected", async () => {
    expect((await send(captured, { secret: "someone-elses-secret" })).status).toBe(400);
    expect(fulfillOrder).not.toHaveBeenCalled();
  });
  test("a missing signature is rejected", async () => {
    const r = await request(app).post("/api/webhooks/razorpay").set("Content-Type", "application/json").send(JSON.stringify(captured));
    expect(r.status).toBe(400);
  });
  test("the signature covers the exact bytes: a tampered body is rejected", async () => {
    const raw = JSON.stringify(captured);
    const r = await request(app).post("/api/webhooks/razorpay").set("Content-Type", "application/json").set("x-razorpay-signature", sign(raw)).send(raw.replace("order_1", "order_2"));
    expect(r.status).toBe(400);
    expect(fulfillOrder).not.toHaveBeenCalled();
  });
  test("without a configured secret the endpoint refuses everything (503)", async () => {
    const saved = process.env.RAZORPAY_WEBHOOK_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const r = await request(app).post("/api/webhooks/razorpay").set("Content-Type", "application/json").send("{}");
    process.env.RAZORPAY_WEBHOOK_SECRET = saved;
    expect(r.status).toBe(503);
  });
});

describe("events", () => {
  test("payment.captured fulfils the order with Razorpay's order and payment ids", async () => {
    fulfillOrder.mockResolvedValue({ already: false });
    const r = await send(captured);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
    expect(fulfillOrder).toHaveBeenCalledWith("order_1", "pay_1");
  });
  test("other events are acknowledged and ignored", async () => {
    const r = await send({ event: "payment.failed", payload: { payment: { entity: { id: "p", order_id: "o" } } } });
    expect(r.body).toEqual({ ignored: true });
    expect(fulfillOrder).not.toHaveBeenCalled();
  });
  test("a captured payment without an order id is ignored", async () => {
    expect((await send({ event: "payment.captured", payload: { payment: { entity: { id: "p" } } } })).body).toEqual({ ignored: true });
  });
  test("a rule failure (not our order, member frozen...) answers 200 so Razorpay stops retrying", async () => {
    fulfillOrder.mockRejectedValue(new AppError(400, "This order is not a GymPro renewal"));
    const r = await send(captured);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: false, note: expect.stringContaining("not a GymPro") });
  });
  test("an unexpected failure answers 500 so Razorpay retries later", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    fulfillOrder.mockRejectedValue(new Error("database is down"));
    expect((await send(captured)).status).toBe(500);
    spy.mockRestore();
  });
});
