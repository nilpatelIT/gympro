const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

app.set("trust proxy", 1); // Render puts one proxy in front: without this every visitor looks like the same IP
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })); // the client is on another origin (Vercel)

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173", credentials: true }));

app.post("/api/webhooks/razorpay", express.raw({ type: "application/json", limit: "1mb" }), require("./controllers/webhookController").razorpay);

// only the meal-photo route may carry a big (base64) image; everything else is small JSON
app.use("/api/me/meal-photo", express.json({ limit: "6mb" }));
app.use(express.json({ limit: "1mb" }));
if (process.env.NODE_ENV !== "test") app.use(morgan("dev"));

const limiter = (minutes, limit, message, extra = {}) =>
  rateLimit({ windowMs: minutes * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false, message: { message }, ...extra });
// login: only FAILED attempts count, so a whole gym on one wifi can still sign in
app.use("/api/auth/login", limiter(15, 10, "Too many failed logins. Try again in 15 minutes.", { skipSuccessfulRequests: true }));
app.use("/api/auth/register", limiter(60, 10, "Too many sign-ups from this network. Try again later."));
app.use("/api/auth/forgot-password", limiter(60, 5, "Too many reset requests. Try again later."));
app.use("/api/auth/reset-password", limiter(60, 10, "Too many attempts. Try again later."));


app.get("/api/health", (req, res) => res.json({ status: "ok", app: "GymPro API" }));

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/members", require("./routes/memberRoutes"));
app.use("/api/trainers", require("./routes/trainerRoutes"));
app.use("/api/plans", require("./routes/planRoutes"));
app.use("/api/dashboard", require("./routes/dashboardRoutes"));
app.use("/api/memberships", require("./routes/membershipRoutes"));
app.use("/api/me", require("./routes/meRoutes"));
app.use("/api/attendance", require("./routes/attendanceRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/renewals", require("./routes/renewalRoutes"));
app.use("/api/churn", require("./routes/churnRoutes"));
app.use("/api/trainer", require("./routes/trainerPortalRoutes"));
app.use("/api/workouts", require("./routes/workoutRoutes"));
app.use("/api/forecast", require("./routes/forecastRoutes"));
app.use("/api/segments", require("./routes/segmentRoutes"));
app.use("/api/enquiries", require("./routes/enquiryRoutes"));
app.use("/api/expenses", require("./routes/expenseRoutes"));
app.use("/api/finance", require("./routes/financeRoutes"));
app.use("/api/reports", require("./routes/reportRoutes"));
app.use("/api/assistant", require("./routes/assistantRoutes"));
app.use("/api/public", require("./routes/publicRoutes"));
app.use("/api/announcements", require("./routes/announcementRoutes"));
app.use("/api/jobs", require("./routes/jobRoutes"));
app.use("/api/lab", require("./routes/labRoutes"));
app.use("/api/chats", require("./routes/chatRoutes"));


app.use(notFound);
app.use(errorHandler);

module.exports = app;
