// Sends email through Brevo's HTTP API. (Render's free tier blocks SMTP ports, so Nodemailer + SMTP would fail once deployed.)
// Without BREVO_API_KEY (local dev) the mail is only printed to the console, so nothing breaks.
const API = "https://api.brevo.com/v3/smtp/email";

// attachments: [{ filename, content: Buffer }]
async function sendMail({ to, subject, html, text, attachments = [] }) {
  // Safety switch: while testing, set MAIL_ALLOW=you@gmail.com,friend@gmail.com so seeded sample members
  // (their emails look like real Gmail addresses) can never receive a real email.
  const allow = (process.env.MAIL_ALLOW || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (allow.length && !allow.includes(String(to).toLowerCase())) {
    console.log(`[mail:blocked] ${to} is not in MAIL_ALLOW, "${subject}" not sent`);
    return { blocked: true };
  }
  const key = process.env.BREVO_API_KEY;
  if (!key) {
    console.log(`[mail:dev] to=${to} subject="${subject}" attachments=${attachments.length}`);
    return { dev: true };
  }
  if (!process.env.MAIL_FROM) throw new Error("MAIL_FROM is not set");

  const body = {
    sender: { name: process.env.MAIL_FROM_NAME || "GymPro", email: process.env.MAIL_FROM },
    to: [{ email: to }],
    subject,
    htmlContent: html,
    textContent: text,
  };
  if (attachments.length) body.attachment = attachments.map((a) => ({ name: a.filename, content: a.content.toString("base64") }));

  const res = await fetch(API, {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

module.exports = { sendMail };