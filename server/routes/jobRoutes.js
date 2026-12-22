const express = require("express");
const crypto = require("crypto");
const { sendExpiryReminders } = require("../services/mailEvents");

const router = express.Router();

// GET /api/jobs/daily?key=JOBS_KEY
// Point a free UptimeRobot monitor at this URL. It already keeps Render awake, and every run is safe:
// the NotificationLog guarantees each membership gets only ONE expiry email, however often this is called.
router.get("/daily", async (req, res, next) => {
  try {
    const expected = process.env.JOBS_KEY;
    if (!expected) return res.status(503).json({ message: "JOBS_KEY is not set on the server" });
    const given = Buffer.from(String(req.query.key || ""));
    const want = Buffer.from(expected);
    if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return res.status(401).json({ message: "Invalid key" });

    res.json({ expiryReminders: await sendExpiryReminders(7) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;