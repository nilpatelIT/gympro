const crypto = require("crypto");
const { AppError } = require("../services/membershipService");
const { fulfillOrder } = require("../services/renewalService");

// POST /api/webhooks/razorpay   (called by Razorpay, no login)
// Backup for the browser: if a member pays and then closes the tab, this still activates the plan.
// req.body is the RAW request body here (see app.js), which is what the signature is calculated over.
exports.razorpay = async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ message: "Webhook is not configured" });
  if (!Buffer.isBuffer(req.body)) return res.status(400).json({ message: "Bad body" });

  const sig = Buffer.from(String(req.headers["x-razorpay-signature"] || ""));
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(req.body).digest("hex"));
  if (sig.length !== expected.length || !crypto.timingSafeEqual(sig, expected)) {
    return res.status(400).json({ message: "Bad signature" });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({ message: "Bad JSON" });
  }

  const pay = event?.payload?.payment?.entity;
  if (event?.event !== "payment.captured" || !pay?.order_id) return res.json({ ignored: true });

  try {
    await fulfillOrder(pay.order_id, pay.id);
    res.json({ ok: true });
  } catch (e) {
    // a rule failure (not a GymPro order, member frozen...) will not fix itself on retry, so answer 200
    if (e instanceof AppError) return res.json({ ok: false, note: e.message });
    console.error("[webhook:razorpay]", e);
    res.status(500).json({ message: "Try again" }); // Razorpay retries on 5xx
  }
};