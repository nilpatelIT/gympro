const crypto = require("crypto");
const Razorpay = require("razorpay");
const Plan = require("../models/Plan");
const Member = require("../models/Member");
const { AppError } = require("../services/membershipService");
const { fulfillOrder, renewalStart } = require("../services/renewalService");

const razorpay = () => new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// POST /api/renewals/order   { plan }   (member)
// Creates a Razorpay order only. No membership exists yet until payment is verified.
exports.createOrder = async (req, res, next) => {
  try {
    const { plan: planId } = req.body;
    if (!planId) return res.status(400).json({ message: "Plan is required" });

    const plan = await Plan.findById(planId);
    if (!plan) return res.status(404).json({ message: "Plan not found" });
    if (plan.status !== "Active") return res.status(400).json({ message: "This plan is inactive" });

    const member = await Member.findOne({ user: req.user._id });
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    // refuse BEFORE taking money if the renewal could not be activated (frozen, or already renewed)
    try {
      await renewalStart(member._id);
    } catch (e) {
      if (e instanceof AppError) return res.status(e.status).json({ message: e.message });
      throw e;
    }

    const order = await razorpay().orders.create({
      amount: Math.round(plan.price * 100), // paise
      currency: "INR",
      receipt: `gym_${member._id}_${Date.now()}`,
      notes: { memberId: String(member._id), planId: String(plan._id) },
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      key: process.env.RAZORPAY_KEY_ID,
      plan: { id: plan._id, name: plan.name, price: plan.price, durationMonths: plan.durationMonths },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/renewals/verify   { orderId, paymentId, signature }   (member)
// Checks the Razorpay signature, then activates the plan. Safe to call twice for the same order.
// The plan comes from the order itself, never from the request body.
exports.verifyPayment = async (req, res, next) => {
  try {
    const { orderId, paymentId, signature } = req.body;
    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({ message: "Missing payment details" });
    }

    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
    if (!safeEqual(expected, signature)) return res.status(400).json({ message: "Payment verification failed" });

    const member = await Member.findOne({ user: req.user._id });
    if (!member) return res.status(404).json({ message: "Member profile not found" });

    try {
      const r = await fulfillOrder(orderId, paymentId, member._id);
      res.status(r.already ? 200 : 201).json({ membership: r.membership, payment: r.payment });
    } catch (e) {
      if (e instanceof AppError) return res.status(e.status).json({ message: e.message });
      throw e;
    }
  } catch (err) {
    next(err);
  }
};