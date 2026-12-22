// Own file so the limiter counters start fresh. Requests use bodies that fail validation, so no database is needed.
const request = require("supertest");
const app = require("../app");

const hit = (path, n) => Promise.all([]).then(async () => {
  const codes = [];
  for (let i = 0; i < n; i++) codes.push((await request(app).post(path).send({})).status);
  return codes;
});

test("login: the 11th FAILED attempt from one IP is blocked with a JSON message", async () => {
  const codes = await hit("/api/auth/login", 11);
  expect(codes.slice(0, 10).every((c) => c === 400)).toBe(true);
  expect(codes[10]).toBe(429);
  const r = await request(app).post("/api/auth/login").send({});
  expect(r.body.message).toMatch(/too many failed logins/i);
  expect(r.headers["ratelimit"] || r.headers["ratelimit-limit"]).toBeDefined();
});

test("forgot-password: the 6th request in an hour is blocked", async () => {
  const codes = await hit("/api/auth/forgot-password", 6);
  expect(codes.slice(0, 5).every((c) => c !== 429)).toBe(true);
  expect(codes[5]).toBe(429);
});

test("the limit is per IP: a different visitor (X-Forwarded-For) is not blocked", async () => {
  await hit("/api/auth/login", 11); // this IP is now blocked
  const other = await request(app).post("/api/auth/login").set("X-Forwarded-For", "203.0.113.7").send({});
  expect(other.status).toBe(400); // got through to validation
});

test("an attacker cannot dodge the limit by faking X-Forwarded-For", async () => {
  // Render's proxy APPENDS the real visitor IP, so a faked header arrives as "fake, real".
  // Only the last entry (the one our own proxy wrote) is trusted, so all 14 requests count against the same IP.
  const codes = [];
  for (let i = 0; i < 14; i++) codes.push((await request(app).post("/api/auth/register").set("X-Forwarded-For", `198.51.100.${i}, 192.0.2.99`).send({})).status);
  expect(codes.slice(0, 10).every((c) => c === 400)).toBe(true);
  expect(codes.slice(10).every((c) => c === 429)).toBe(true);
});
