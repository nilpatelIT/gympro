// Everything here is rejected BEFORE the database is touched, so no database is needed.
const request = require("supertest");
const app = require("../app");

const good = { name: "Neel Parmar", email: "neel@example.com", password: "secret123", mobile: "9876543210" };
const register = (over) => request(app).post("/api/auth/register").send({ ...good, ...over });

describe("register validation", () => {
  test.each([
    ["a one-letter name", { name: "A" }, /name/i],
    ["a blank name", { name: "   " }, /name/i],
    ["an email without @", { email: "neel.example.com" }, /valid email/i],
    ["a 9-digit mobile", { mobile: "987654321" }, /10 digits/],
    ["a mobile with letters", { mobile: "98765abcde" }, /10 digits/],
    ["a 5-character password", { password: "12345" }, /6 to 72/],
    ["a 73-character password (bcrypt would silently cut it)", { password: "x".repeat(73) }, /6 to 72/],
    ["a password sent as an object", { password: { $ne: 1 } }, /6 to 72/],
    ["an email sent as an object", { email: { $ne: null } }, /valid email/i],
  ])("rejects %s", async (_label, over, message) => {
    const r = await register(over);
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(message);
  });
});

describe("login input", () => {
  test("missing fields -> 400", async () => {
    expect((await request(app).post("/api/auth/login").send({})).status).toBe(400);
  });
  test("an email sent as an object is a clean 400, not a crash", async () => {
    const r = await request(app).post("/api/auth/login").send({ email: { $ne: null }, password: "x" });
    expect(r.status).toBe(400);
  });
});

describe("reset password input", () => {
  test("a too-short or too-long new password is rejected", async () => {
    for (const password of ["123", "x".repeat(80)]) {
      const r = await request(app).post("/api/auth/reset-password").send({ token: "abc", password });
      expect([r.status, r.body.message]).toEqual([400, expect.stringMatching(/6 to 72/)]);
    }
  });
});

describe("security headers", () => {
  test("helmet is on and the server does not advertise Express", async () => {
    const r = await request(app).get("/api/health");
    expect(r.status).toBe(200);
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["x-powered-by"]).toBeUndefined();
  });
});
