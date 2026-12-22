import { useCallback, useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import Field from "../../components/Field";
import { fmtDate, todayInput } from "../../utils/format";
import "../../styles/announce.css";
import "../../styles/churn.css";

const TYPES = ["Closure", "Holiday", "Timing", "Offer"];
const short = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");
const when = (a, b) => (!a ? "___" : !b || a === b ? `on ${short(a)}` : `from ${short(a)} to ${short(b)}`);
const first = (name) => String(name).trim().split(/\s+/)[0];
const fill = (msg, name) => msg.replaceAll("{name}", first(name));

// Starting text per type. "___" marks something only the owner knows. It must be filled before saving.
const DRAFT = {
  Closure: (f) => ({ title: `Gym closed ${when(f.startDate, f.endDate)}`, message: `Hi {name}, GymPro will be closed ${when(f.startDate, f.endDate)}. Normal timings resume after that. Sorry for the inconvenience!` }),
  Holiday: (f) => ({ title: `Holiday: gym closed ${when(f.startDate, f.endDate)}`, message: `Hi {name}, GymPro will be closed ${when(f.startDate, f.endDate)} for the holiday. Wishing you and your family a very happy one!` }),
  Timing: (f) => ({ title: "New gym timings", message: `Hi {name}, GymPro timings are changing ${f.startDate ? `from ${short(f.startDate)}` : ""}. New timings: ___. Please plan your workouts accordingly.` }),
  Offer: (f) => ({ title: "Special offer", message: `Hi {name}, GymPro offer: ___ off on renewals ${f.endDate ? `till ${short(f.endDate)}` : "for a limited time"}. Renew at the desk or in the app!` }),
};

function NewForm({ onSaved, onCancel }) {
  const [form, setForm] = useState({ type: "Closure", startDate: "", endDate: "", audience: "Active", banner: true, ...DRAFT.Closure({}) });
  const [touched, setTouched] = useState({ title: false, message: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // change a field and re-draft whatever the owner has not typed themselves
  const change = (patch) => {
    const next = { ...form, ...patch };
    const d = DRAFT[next.type](next);
    if (!touched.title) next.title = d.title;
    if (!touched.message) next.message = d.message;
    setForm(next);
  };
  const type = (t) => () => change({ type: t });

  const submit = async (e) => {
    e.preventDefault();
    if (form.message.includes("___")) return setError("Fill in the blanks (___) in the message first");
    setBusy(true);
    setError("");
    try {
      await api.post("/announcements", form);
      onSaved("Announcement saved. Now send it on WhatsApp.");
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      {error && <div className="form-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      <div className="an-chips">
        {TYPES.map((t) => (
          <button key={t} type="button" className={`btn${form.type === t ? "" : " ghost"}`} onClick={type(t)}>{t}</button>
        ))}
      </div>
      <div className="form-grid">
        <Field label={form.type === "Offer" ? "Offer starts" : "From date"}>
          <input type="date" value={form.startDate} min={todayInput()} onChange={(e) => change({ startDate: e.target.value, endDate: form.endDate && form.endDate < e.target.value ? "" : form.endDate })} />
        </Field>
        <Field label={form.type === "Offer" ? "Offer ends" : "To date"} hint="Optional. The in-app banner disappears after it">
          <input type="date" value={form.endDate} min={form.startDate || todayInput()} onChange={(e) => change({ endDate: e.target.value })} />
        </Field>
        <Field label="Send to">
          <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
            <option value="Active">Valid members</option>
            <option value="All">All members</option>
          </select>
        </Field>
        <Field label="Banner title" hint="Shown in the app">
          <input value={form.title} maxLength={100} required onChange={(e) => { setTouched({ ...touched, title: true }); setForm({ ...form, title: e.target.value }); }} />
        </Field>
        <Field label="WhatsApp message" hint="{name} becomes each member's first name. Replace every ___" full>
          <textarea value={form.message} maxLength={600} required onChange={(e) => { setTouched({ ...touched, message: true }); setForm({ ...form, message: e.target.value }); }} />
        </Field>
      </div>
      <label className="an-check">
        <input type="checkbox" checked={form.banner} onChange={(e) => setForm({ ...form, banner: e.target.checked })} /> Also show as a banner in the member app
      </label>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save announcement"}</button>
      </div>
    </form>
  );
}

// The owner taps Send per member: WhatsApp opens with the message ready, and we remember who got it.
function SendList({ id, onClose, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`/announcements/${id}/recipients`).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }, [id]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <p className="ch-intro">Loading…</p>;

  const { announcement: a, recipients } = data;
  const done = recipients.filter((r) => r.sent).length;
  const next = recipients.find((r) => !r.sent);

  const send = (r) => {
    // open WhatsApp first, inside the click, so the browser does not block the new tab
    window.open(`https://wa.me/91${r.mobile}?text=${encodeURIComponent(fill(a.message, r.name))}`, "_blank", "noopener");
    setData((d) => ({ ...d, recipients: d.recipients.map((x) => (x._id === r._id ? { ...x, sent: true } : x)) }));
    api.post(`/announcements/${id}/sent`, { memberId: r._id }).then(onChanged).catch((e) => setError(`Opened WhatsApp, but could not save it: ${errMsg(e)}`));
  };

  return (
    <>
      <div className="an-top">
        <strong>{done} of {recipients.length} sent</strong>
        <button className="btn" disabled={!next} onClick={() => send(next)}>{next ? `Send to next: ${first(next.name)}` : "All sent"}</button>
      </div>
      <div className="an-bar"><i style={{ width: `${recipients.length ? (done / recipients.length) * 100 : 0}%` }} /></div>
      <div className="an-preview">{fill(a.message, "Neel")}</div>
      {recipients.length === 0 && <p className="ch-intro">No members to send to. Only members with a 10-digit mobile are listed.</p>}
      <div className="an-recipients">
        {recipients.map((r) => (
          <div key={r._id} className="an-row">
            <span>{r.name}<small>{r.mobile}</small></span>
            {r.sent && <span className="an-done">Sent ✓</span>}
            <button className={`btn${r.sent ? " ghost" : ""}`} onClick={() => send(r)}>{r.sent ? "Send again" : "Send on WhatsApp"}</button>
          </div>
        ))}
      </div>
      <p className="ch-intro" style={{ marginTop: 12 }}>WhatsApp opens with the message typed. You only press send there.</p>
      <div className="dialog-foot"><button className="btn" onClick={onClose}>Done</button></div>
    </>
  );
}

export default function Announcements() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [sending, setSending] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [, showNotice] = useNotice();

  const load = useCallback(() => {
    api.get("/announcements").then((r) => setRows(r.data)).catch((e) => setError(errMsg(e)));
  }, []);
  useEffect(load, [load]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Announcements</h1>
          <p>Closures, holidays, timing changes and offers. Shown in the app and sent on WhatsApp</p>
        </div>
        <button className="btn" onClick={() => setCreating(true)}>New announcement</button>
      </div>

      {error && <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>}
      {rows && rows.length === 0 && <section className="panel"><p style={{ padding: 20 }} className="ch-intro">Nothing yet. Create one with the button above.</p></section>}

      <div className="an-list">
        {(rows || []).map((a) => (
          <div key={a._id} className="an-card">
            <div>
              <span className={`an-type ${a.type}`}>{a.type}</span>
              <h3>{a.title}</h3>
              <div className="an-meta">
                {a.startDate ? `${fmtDate(a.startDate)}${a.endDate ? ` to ${fmtDate(a.endDate)}` : ""} · ` : ""}
                {a.audience === "Active" ? "Valid members" : "All members"} · WhatsApp sent to {a.sentCount}
              </div>
            </div>
            <div className="an-actions">
              <button className="btn" onClick={() => setSending(a._id)}>Send on WhatsApp</button>
              <button className="link-btn danger" onClick={() => setDeleting(a)}>Delete</button>
            </div>
          </div>
        ))}
      </div>

      {creating && (
        <Modal title="New announcement" onClose={() => setCreating(false)}>
          <NewForm onCancel={() => setCreating(false)} onSaved={(m) => { setCreating(false); showNotice(m); load(); }} />
        </Modal>
      )}
      {sending && (
        <Modal title="Send on WhatsApp" wide onClose={() => { setSending(null); load(); }}>
          <SendList id={sending} onChanged={() => {}} onClose={() => { setSending(null); load(); }} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete announcement"
          message={`Delete "${deleting.title}"? The in-app banner will disappear too.`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/announcements/${deleting._id}`);
            setDeleting(null);
            showNotice("Announcement deleted");
            load();
          }}
        />
      )}
    </>
  );
}