// Role guards: every request below is stopped by the middleware, so no database is needed.
// The User model is replaced, so a token for "id" resolves to a user with a known role.
process.env.JWT_SECRET = "test-secret";

const users = {
  a1: { _id: "a1", role: "admin", isActive: true },
  t1: { _id: "t1", role: "trainer", isActive: true },
  m1: { _id: "m1", role: "member", isActive: true },
  off: { _id: "off", role: "admin", isActive: false },
};
jest.mock("../models/User", () => ({
  findById: (id) => ({ select: async () => users[id] || null }),
}));

const jwt = require("jsonwebtoken");
const request = require("supertest");
const app = require("../app");

const token = (id) => jwt.sign({ id }, process.env.JWT_SECRET);
const call = (method, url, id) => {
  const r = request(app)[method](url);
  return id ? r.set("Authorization", `Bearer ${token(id)}`) : r;
};

const adminOnly = ["/api/members/x/overview", "/api/payments", "/api/churn", "/api/lab", "/api/finance/summary", "/api/trainers", "/api/segments", "/api/expenses", "/api/reports/members", "/api/enquiries", "/api/attendance"];
const trainerOnly = ["/api/trainer/summary", "/api/trainer/members", "/api/trainer/inbox", "/api/trainer/suggestions"];
const memberOnly = ["/api/me/overview", "/api/me/diet", "/api/me/meal-log", "/api/renewals/plans"];

describe("no token -> 401 everywhere that needs login", () => {
  test.each([...adminOnly, ...trainerOnly, ...memberOnly, "/api/chats"])("GET %s", async (url) => {
    expect((await call("get", url)).status).toBe(401);
  });
});

describe("a bad or unknown token -> 401", () => {
  test("garbage token", async () => {
    const r = await request(app).get("/api/members/x/overview").set("Authorization", "Bearer not-a-jwt");
    expect(r.status).toBe(401);
  });
  test("token signed with another secret", async () => {
    const forged = jwt.sign({ id: "a1" }, "attacker-secret");
    const r = await request(app).get("/api/payments").set("Authorization", `Bearer ${forged}`);
    expect(r.status).toBe(401);
  });
  test("token for a user that no longer exists", async () => {
    expect((await call("get", "/api/payments", "ghost")).status).toBe(401);
  });
  test("a deactivated admin is locked out", async () => {
    expect((await call("get", "/api/payments", "off")).status).toBe(401);
  });
});

describe("wrong role -> 403", () => {
  test.each(adminOnly)("member cannot open admin route %s", async (url) => {
    expect((await call("get", url, "m1")).status).toBe(403);
  });
  test.each(adminOnly)("trainer cannot open admin route %s", async (url) => {
    expect((await call("get", url, "t1")).status).toBe(403);
  });
  test.each(trainerOnly)("member cannot open trainer route %s", async (url) => {
    expect((await call("get", url, "m1")).status).toBe(403);
  });
  test.each(trainerOnly)("admin cannot open trainer route %s", async (url) => {
    expect((await call("get", url, "a1")).status).toBe(403);
  });
  test.each(memberOnly)("trainer cannot open member route %s", async (url) => {
    expect((await call("get", url, "t1")).status).toBe(403);
  });
  test.each(memberOnly)("admin cannot open member route %s", async (url) => {
    expect((await call("get", url, "a1")).status).toBe(403);
  });
});

describe("write routes are guarded too", () => {
  test("a member cannot create a plan", async () => {
    expect((await call("post", "/api/plans", "m1").send({})).status).toBe(403);
  });
  test("a trainer cannot record a payment", async () => {
    expect((await call("post", "/api/payments", "t1").send({})).status).toBe(403);
  });
  test("a member cannot ask the admin assistant", async () => {
    expect((await call("post", "/api/assistant/chat", "m1").send({ message: "hi" })).status).toBe(403);
  });
});