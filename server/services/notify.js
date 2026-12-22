const NotificationLog = require("../models/NotificationLog");
const { sendMail } = require("./mailer");

const MAX_ATTEMPTS = 3;

// Sends one email at most once per (type, refId). Never throws, so a mail problem can never break
// a payment, a registration or a daily job. build() runs only when we are really going to send.
//   sendOnce({ type, refId, to, build: async () => ({ subject, html, text, attachments }) })
// Returns "sent" | "skipped" | "failed".
async function sendOnce({ type, refId, to, build }) {
  refId = String(refId);
  try {
    if (!to) return "skipped";

    let log;
    try {
      log = await NotificationLog.create({ type, refId, to, status: "pending" });
    } catch (err) {
      if (err.code !== 11000) throw err;
      // Already exists: only a failed one with attempts left may be retried (atomic claim, so two jobs cannot both retry)
      log = await NotificationLog.findOneAndUpdate(
        { type, refId, status: "failed", attempts: { $lt: MAX_ATTEMPTS } },
        { status: "pending" },
        { new: true }
      );
      if (!log) return "skipped";
    }

    try {
      const mail = await build();
      await sendMail({ to, ...mail });
      await NotificationLog.updateOne({ _id: log._id }, { status: "sent", sentAt: new Date(), $inc: { attempts: 1 }, $unset: { error: 1 } });
      return "sent";
    } catch (err) {
      console.error(`[notify] ${type} to ${to} failed: ${err.message}`);
      await NotificationLog.updateOne({ _id: log._id }, { status: "failed", error: String(err.message).slice(0, 300), $inc: { attempts: 1 } });
      return "failed";
    }
  } catch (err) {
    console.error(`[notify] ${type} error: ${err.message}`);
    return "failed";
  }
}

module.exports = { sendOnce };