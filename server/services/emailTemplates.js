// The four emails GymPro sends. Each returns { subject, html, text }.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const first = (name) => esc(String(name || "there").trim().split(/\s+/)[0]);
const dmy = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const inr = (n) => `Rs. ${Number(n || 0).toLocaleString("en-IN")}`;

const layout = (body, button) => `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1b1f24">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="520" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:8px;overflow:hidden">
<tr><td style="background:#111;color:#c6ff3d;padding:18px 24px;font-size:20px;font-weight:bold">GymPro</td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.55">${body}
${button ? `<p style="margin:24px 0 8px"><a href="${esc(button.url)}" style="background:#c6ff3d;color:#111;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;display:inline-block">${esc(button.label)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:14px 24px;background:#fafafa;color:#777;font-size:12px">You are getting this because you have a GymPro account. This is an automatic message.</td></tr>
</table></td></tr></table></body></html>`;

exports.welcome = ({ name, loginUrl, setPasswordUrl }) => ({
  subject: "Welcome to GymPro",
  html: layout(
    `<h2 style="margin:0 0 12px">Welcome, ${first(name)}!</h2>
     <p>Your GymPro account is ready. Log in to see your workout plan, meal plan, attendance and more.</p>
     ${setPasswordUrl ? "<p>The gym desk created your account with a temporary password. Please set your own now (link valid for 3 days).</p>" : ""}`,
    setPasswordUrl ? { label: "Set my password", url: setPasswordUrl } : { label: "Log in", url: loginUrl }
  ),
  text: `Welcome, ${String(name).split(" ")[0]}! Your GymPro account is ready.\n${setPasswordUrl ? `Set your password: ${setPasswordUrl}` : `Log in: ${loginUrl}`}`,
});

exports.reset = ({ name, url }) => ({
  subject: "Reset your GymPro password",
  html: layout(
    `<h2 style="margin:0 0 12px">Reset your password</h2>
     <p>Hi ${first(name)}, tap the button to choose a new password. The link works for 1 hour.</p>
     <p style="color:#777;font-size:13px">If you did not ask for this, ignore this email. Your password stays the same.</p>`,
    { label: "Choose a new password", url }
  ),
  text: `Hi ${String(name).split(" ")[0]}, reset your GymPro password (valid 1 hour): ${url}\nIf you did not ask for this, ignore this email.`,
});

exports.receipt = ({ name, receiptNo, plan, amount, method, date, startDate, endDate }) => ({
  subject: `Payment receipt ${receiptNo} - GymPro`,
  html: layout(
    `<h2 style="margin:0 0 12px">Payment received</h2>
     <p>Hi ${first(name)}, thank you. We received your payment. The receipt is attached as a PDF.</p>
     <table cellpadding="6" style="font-size:14px;border-collapse:collapse">
       <tr><td style="color:#777">Receipt no.</td><td>${esc(receiptNo)}</td></tr>
       <tr><td style="color:#777">Plan</td><td>${esc(plan)}</td></tr>
       <tr><td style="color:#777">Amount</td><td><b>${inr(amount)}</b> (${esc(method)})</td></tr>
       <tr><td style="color:#777">Date</td><td>${dmy(date)}</td></tr>
       <tr><td style="color:#777">Valid</td><td>${dmy(startDate)} to ${dmy(endDate)}</td></tr>
     </table>`
  ),
  text: `Payment received: ${inr(amount)} (${method}) for ${plan} on ${dmy(date)}. Receipt ${receiptNo}. Valid ${dmy(startDate)} to ${dmy(endDate)}.`,
});

exports.expiry = ({ name, plan, endDate, daysLeft, renewUrl }) => ({
  subject: `Your GymPro membership ends ${daysLeft <= 1 ? "tomorrow" : `in ${daysLeft} days`}`,
  html: layout(
    `<h2 style="margin:0 0 12px">Your membership is ending soon</h2>
     <p>Hi ${first(name)}, your <b>${esc(plan)}</b> membership ends on <b>${dmy(endDate)}</b>.</p>
     <p>Renew before then and keep your streak going. You can pay online in the app or at the gym desk.</p>`,
    { label: "Renew now", url: renewUrl }
  ),
  text: `Hi ${String(name).split(" ")[0]}, your ${plan} membership ends on ${dmy(endDate)}. Renew in the app: ${renewUrl}`,
});