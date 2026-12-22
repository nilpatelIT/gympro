// The email events, in one place. Controllers call these WITHOUT await (fire and forget), and none of them can throw.
const crypto = require("crypto");
const User = require("../models/User");
const Payment = require("../models/Payment");
const Membership = require("../models/Membership");
const { sendOnce } = require("./notify");
const T = require("./emailTemplates");
const { receiptPdf } = require("./receiptPdf");

const clientUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

// Creates a one-time password link. Only the hash is stored, so a database leak cannot be used to reset passwords.
async function issueResetToken(user, hours) {
  const token = crypto.randomBytes(32).toString("hex");
  user.resetTokenHash = sha(token);
  user.resetExpires = new Date(Date.now() + hours * 3600 * 1000);
  user.resetRequestedAt = new Date();
  await user.save();
  return { token, url: `${clientUrl()}/reset-password?token=${token}` };
}

// Email 1a: welcome. setPassword = true when the gym desk created the account (admin chose a temporary password).
async function sendWelcome(user, member, { setPassword = false } = {}) {
  try {
    const link = setPassword ? await issueResetToken(user, 72) : null;
    await sendOnce({
      type: "welcome",
      refId: user._id,
      to: user.email,
      build: async () => T.welcome({ name: member.name, loginUrl: `${clientUrl()}/login`, setPasswordUrl: link?.url }),
    });
  } catch (err) {
    console.error("[mail] welcome:", err.message);
  }
}

// Email 1b: forgot password. refId changes every time, so each request is a real, separate email.
async function sendReset(user, name) {
  try {
    const { token, url } = await issueResetToken(user, 1);
    await sendOnce({ type: "reset", refId: sha(token).slice(0, 16), to: user.email, build: async () => T.reset({ name, url }) });
  } catch (err) {
    console.error("[mail] reset:", err.message);
  }
}

// Email 2: receipt with PDF, once per payment.
async function sendReceipt(paymentId) {
  try {
    const p = await Payment.findById(paymentId).populate("member").populate({ path: "membership", populate: { path: "plan", select: "name" } });
    if (!p || p.status !== "Paid" || !p.member?.user) return;
    const user = await User.findById(p.member.user).select("email");
    if (!user) return;

    await sendOnce({
      type: "receipt",
      refId: p._id,
      to: user.email,
      build: async () => {
        const d = {
          receiptNo: `GP-${String(p._id).slice(-6).toUpperCase()}`,
          name: p.member.name,
          mobile: p.member.mobile,
          plan: p.membership?.plan?.name || "Membership",
          amount: p.amount,
          method: p.method,
          transactionId: p.transactionId,
          date: p.paymentDate,
          startDate: p.membership?.startDate,
          endDate: p.membership?.endDate,
        };
        return { ...T.receipt(d), attachments: [{ filename: `${d.receiptNo}.pdf`, content: await receiptPdf(d) }] };
      },
    });
  } catch (err) {
    console.error("[mail] receipt:", err.message);
  }
}

// Email 3: expiry reminder, ONE per membership, 7 days before it ends. Skipped if the member already renewed.
// Called by the daily job. Safe to call as often as you like because of the dedup log.
async function sendExpiryReminders(days = 7) {
  const now = new Date();
  const until = new Date(now.getTime() + days * 86400000);
  const due = await Membership.find({ startDate: { $lte: now }, endDate: { $gte: now, $lte: until }, status: { $ne: "Frozen" } })
    .populate({ path: "member", select: "name user status" })
    .populate("plan", "name");

  const out = { checked: due.length, sent: 0, skipped: 0, failed: 0 };
  for (const m of due) {
    if (!m.member || m.member.status === "Inactive") { out.skipped++; continue; }
    if (await Membership.exists({ member: m.member._id, endDate: { $gt: m.endDate } })) { out.skipped++; continue; } // already renewed
    const user = await User.findById(m.member.user).select("email isActive");
    if (!user || !user.isActive) { out.skipped++; continue; }

    const daysLeft = Math.max(1, Math.ceil((m.endDate - now) / 86400000));
    const r = await sendOnce({
      type: "expiry-7d",
      refId: m._id,
      to: user.email,
      build: async () => T.expiry({ name: m.member.name, plan: m.plan?.name || "GymPro", endDate: m.endDate, daysLeft, renewUrl: `${clientUrl()}/member` }),
    });
    out[r === "sent" ? "sent" : r === "failed" ? "failed" : "skipped"]++;
  }
  return out;
}

module.exports = { sendWelcome, sendReset, sendReceipt, sendExpiryReminders, sha };