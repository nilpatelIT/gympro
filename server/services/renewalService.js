// Turns a PAID Razorpay order into a membership + payment.
// Called by BOTH the browser (POST /renewals/verify) and Razorpay's webhook, so it must be safe to run twice.
const Razorpay = require("razorpay");
const Payment = require("../models/Payment");
const Membership = require("../models/Membership");
const { createMembershipForMember, AppError } = require("./membershipService");
const { sendReceipt } = require("./mailEvents");

const razorpay = () => new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// When should a renewal start? Today, or the day after the current membership ends,
// so renewing early (the app offers it in the last 14 days) never clashes with the running membership.
// Throws if the member cannot renew right now. Returns "YYYY-MM-DD", or undefined for today.
async function renewalStart(memberId) {
  const latest = await Membership.findOne({ member: memberId }).sort({ endDate: -1 }).select("startDate endDate status");
  if (!latest) return undefined;
  if (latest.status === "Frozen") throw new AppError(400, "Your membership is frozen. Ask the gym desk to unfreeze it first.");
  const now = new Date();
  if (latest.startDate > now) throw new AppError(400, "You have already renewed. Your next plan starts soon.");
  if (latest.endDate >= now) {
    const next = new Date(latest.endDate);
    next.setDate(next.getDate() + 1);
    return isoDay(next);
  }
  return undefined;
}

async function run(orderId, paymentId, onlyMemberId) {
  const done = await Payment.findOne({ razorpayOrderId: orderId });
  if (done) return { payment: done, membership: null, already: true };

  // trust Razorpay, not the browser: the order's own notes say who paid for which plan
  const order = await razorpay().orders.fetch(orderId);
  if (order.status !== "paid") throw new AppError(400, "This payment is not completed yet");
  const { memberId, planId } = order.notes || {};
  if (!memberId || !planId) throw new AppError(400, "This order is not a GymPro renewal");
  if (onlyMemberId && String(onlyMemberId) !== String(memberId)) throw new AppError(403, "This order belongs to another member");

  let result;
  try {
    result = await createMembershipForMember(memberId, planId, await renewalStart(memberId));
  } catch (e) {
    const again = await Payment.findOne({ razorpayOrderId: orderId }); // the other caller may have just finished it
    if (again) return { payment: again, membership: null, already: true };
    console.error(`[renewal:needs-attention] order ${orderId} / payment ${paymentId} was PAID but no membership was created: ${e.message}`);
    throw e;
  }

  try {
    const payment = await Payment.create({
      member: memberId,
      membership: result.membership._id,
      amount: order.amount / 100, // what was actually charged
      method: "Online",
      razorpayOrderId: orderId,
      transactionId: paymentId,
      status: "Paid",
    });
    sendReceipt(payment._id); // fire and forget
    return { payment, membership: result.membership, already: false };
  } catch (e) {
    if (e.code === 11000) {
      // lost a race against another instance: its payment is the one that counts, so undo ours
      await Membership.findByIdAndDelete(result.membership._id);
      return { payment: await Payment.findOne({ razorpayOrderId: orderId }), membership: null, already: true };
    }
    console.error(`[renewal:needs-attention] order ${orderId} / payment ${paymentId}: membership ${result.membership._id} created but the payment record failed: ${e.message}`);
    throw e;
  }
}

// Two callers with the same order (browser + webhook) share one run in this process.
// The unique index on Payment covers the case of two separate processes.
const inflight = new Map();
function fulfillOrder(orderId, paymentId, onlyMemberId) {
  if (inflight.has(orderId)) return inflight.get(orderId);
  const p = run(orderId, paymentId, onlyMemberId).finally(() => inflight.delete(orderId));
  inflight.set(orderId, p);
  return p;
}

module.exports = { fulfillOrder, renewalStart };