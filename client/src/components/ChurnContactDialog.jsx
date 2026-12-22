import { useState } from "react";
import api, { errMsg } from "../services/api";
import Modal from "./Modal";
import Field from "./Field";
import "../styles/churn.css";

const dmy = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

// A starting message based on how the member has been behaving. Staff can edit it before sending.
function draft(m) {
  const first = String(m.name).trim().split(/\s+/)[0];
  const ends = dmy(m.expiresOn);
  if (m.lastVisitDaysAgo !== null && m.lastVisitDaysAgo <= 7) {
    return `Hi ${first}, this is GymPro. Your membership ends on ${ends}. Would you like to renew? Reply here and we will sort it out for you.`;
  }
  const gap = m.lastVisitDaysAgo === null ? "a while" : `${m.lastVisitDaysAgo} days`;
  return `Hi ${first}, this is GymPro. We have not seen you in ${gap} and we miss you. Is everything okay? If the timings or your plan are not working for you, tell us and we will fix it. Your membership ends on ${ends}.`;
}

export default function ChurnContactDialog({ member, onClose, onLogged }) {
  const canWhatsApp = /^\d{10}$/.test(member.mobile); // opens wa.me with the India code (91)
  const [channel, setChannel] = useState(canWhatsApp ? "WhatsApp" : "Call");
  const [message, setMessage] = useState(draft(member));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    // open WhatsApp first, inside the click, so the browser does not block the new tab
    if (channel === "WhatsApp") window.open(`https://wa.me/91${member.mobile}?text=${encodeURIComponent(message)}`, "_blank", "noopener");
    try {
      await api.post("/churn/outreach", {
        memberId: member._id,
        channel,
        message: channel === "WhatsApp" ? message : undefined,
        note: channel === "WhatsApp" ? undefined : note,
      });
      onLogged(channel === "WhatsApp" ? `WhatsApp opened for ${member.name} and logged` : `Call with ${member.name} logged`);
    } catch (err) {
      setError(`${channel === "WhatsApp" ? "WhatsApp was opened, but the attempt could not be logged. " : ""}${errMsg(err)}`);
      setBusy(false);
    }
  };

  return (
    <Modal title={`Contact ${member.name}`} onClose={onClose}>
      <p className="ch-intro">
        {member.mobile}. We will check in 14 days whether they came back to the gym or paid.
      </p>
      <div className="ch-tabs">
        <button type="button" className={`btn${channel === "WhatsApp" ? "" : " ghost"}`} disabled={!canWhatsApp} onClick={() => setChannel("WhatsApp")}>WhatsApp</button>
        <button type="button" className={`btn${channel === "Call" ? "" : " ghost"}`} onClick={() => setChannel("Call")}>I called them</button>
      </div>

      <form onSubmit={submit}>
        {error && (
          <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}
        {channel === "WhatsApp" ? (
          <Field label="Message" hint="Edit it if you like. WhatsApp opens with this text ready to send">
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} required />
          </Field>
        ) : (
          <Field label="What did they say? (optional)">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. Travelling, will be back next week" />
          </Field>
        )}
        <div className="dialog-foot">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn" disabled={busy}>
            {busy ? "Saving…" : channel === "WhatsApp" ? "Open WhatsApp and log" : "Log call"}
          </button>
        </div>
      </form>
    </Modal>
  );
}