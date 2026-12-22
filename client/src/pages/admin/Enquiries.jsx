import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import useList from "../../hooks/useList";
import useNotice from "../../hooks/useNotice";
import { fmtDate } from "../../utils/format";
import DataTable from "../../components/DataTable";
import Pagination from "../../components/Pagination";
import SearchBox from "../../components/SearchBox";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import Field from "../../components/Field";
import AssignPlanDialog from "../../components/AssignPlanDialog";
import "../../styles/enquiries.css";

const SOURCES = ["Walk-in", "Phone call", "Instagram", "Facebook", "Google", "Referral", "Other"];
const BADGE = { New: "warn", Contacted: "warn", Joined: "active", Closed: "inactive" };

// yyyy-mm-dd in the browser's local time
const toInput = (d) => {
  const t = new Date(d);
  return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const inDays = (n) => {
  const t = new Date();
  t.setDate(t.getDate() + n);
  return toInput(t);
};

function FollowUpCell({ e }) {
  if (e.status === "Joined") return <span className="muted-text">Joined {fmtDate(e.convertedAt)}</span>;
  if (e.status === "Closed" || !e.followUpDate) return <span className="muted-text">-</span>;
  const day = toInput(e.followUpDate);
  const today = toInput(new Date());
  return (
    <>
      {fmtDate(e.followUpDate)}
      {day < today && <span className="badge overdue" style={{ marginLeft: 8 }}>Overdue</span>}
      {day === today && <span className="badge warn" style={{ marginLeft: 8 }}>Today</span>}
    </>
  );
}

// ---------- add / edit ----------
function EnquiryForm({ enquiry, onSaved, onCancel }) {
  const isEdit = !!enquiry;
  const [plans, setPlans] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: enquiry?.name || "",
    mobile: enquiry?.mobile || "",
    email: enquiry?.email || "",
    source: enquiry?.source || "Walk-in",
    interestedPlan: enquiry?.interestedPlan?._id || "",
    followUpDate: isEdit ? (enquiry.followUpDate ? toInput(enquiry.followUpDate) : "") : inDays(1),
    remarks: enquiry?.remarks || "",
    status: enquiry?.status || "New",
  });

  useEffect(() => {
    api
      .get("/plans", { params: { status: "Active", limit: 100 } })
      .then((res) => setPlans(res.data.data))
      .catch(() => {});
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const payload = { ...form };
    if (!isEdit) delete payload.status;
    try {
      if (isEdit) await api.put(`/enquiries/${enquiry._id}`, payload);
      else await api.post("/enquiries", payload);
      onSaved(isEdit ? "Enquiry updated" : "Enquiry added");
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      {error && (
        <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}
      <div className="form-grid">
        <Field label="Name">
          <input value={form.name} onChange={set("name")} required autoFocus />
        </Field>
        <Field label="Mobile" hint="10 digits">
          <input inputMode="numeric" maxLength={10} value={form.mobile} onChange={set("mobile")} required />
        </Field>
        <Field label="Email (optional)">
          <input type="email" value={form.email} onChange={set("email")} />
        </Field>
        <Field label="How did they hear about us?">
          <select value={form.source} onChange={set("source")}>
            {SOURCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Interested in">
          <select value={form.interestedPlan} onChange={set("interestedPlan")}>
            <option value="">Not sure yet</option>
            {plans.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Follow up on">
          <input type="date" value={form.followUpDate} onChange={set("followUpDate")} />
        </Field>
        {isEdit && (
          <Field label="Status">
            <select value={form.status} onChange={set("status")}>
              <option>New</option>
              <option>Contacted</option>
              <option>Closed</option>
            </select>
          </Field>
        )}
        <Field label="Notes" full>
          <textarea value={form.remarks} onChange={set("remarks")} maxLength={500} placeholder="What did they ask about?" />
        </Field>
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : isEdit ? "Save changes" : "Add enquiry"}
        </button>
      </div>
    </form>
  );
}

// ---------- log a follow-up ----------
function FollowUpDialog({ enquiry, onClose, onDone }) {
  const [note, setNote] = useState("");
  const [outcome, setOutcome] = useState("again");
  const [nextDate, setNextDate] = useState(inDays(3));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post(`/enquiries/${enquiry._id}/followups`, {
        note,
        status: outcome === "close" ? "Closed" : "Contacted",
        nextDate: outcome === "close" ? undefined : nextDate,
      });
      onDone(outcome === "close" ? `${enquiry.name} marked as closed` : `Follow-up saved for ${enquiry.name}`);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  const history = [...(enquiry.activity || [])].reverse();

  return (
    <Modal title={`Follow up: ${enquiry.name}`} onClose={onClose}>
      <p className="convert-intro">
        {enquiry.mobile}
        {enquiry.interestedPlan?.name ? ` · interested in ${enquiry.interestedPlan.name}` : ""}
        {enquiry.remarks ? ` · "${enquiry.remarks}"` : ""}
      </p>

      {history.length > 0 && (
        <ul className="activity-list">
          {history.map((a, i) => (
            <li key={i}>
              <time>{fmtDate(a.at)}</time>
              {a.note}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit}>
        {error && (
          <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}
        <div className="stack">
          <Field label="What happened?">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} required autoFocus placeholder="e.g. Called, wants to visit on Saturday" />
          </Field>
          <Field label="Result">
            <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="again">Still interested, follow up again</option>
              <option value="close">Not interested, close this enquiry</option>
            </select>
          </Field>
          {outcome === "again" && (
            <Field label="Next follow-up">
              <input type="date" value={nextDate} min={inDays(0)} onChange={(e) => setNextDate(e.target.value)} required />
            </Field>
          )}
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn" disabled={busy}>
            {busy ? "Saving…" : "Save follow-up"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------- convert to member ----------
function ConvertDialog({ enquiry, onClose, onConverted }) {
  const [trainers, setTrainers] = useState([]);
  const [form, setForm] = useState({ email: enquiry.email || "", password: "", trainer: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get("/trainers", { params: { limit: 100, status: "Active" } })
      .then((res) => setTrainers(res.data.data))
      .catch(() => {});
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await api.post(`/enquiries/${enquiry._id}/convert`, { ...form, trainer: form.trainer || undefined });
      onConverted(res.data.member);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={`Make ${enquiry.name} a member`} onClose={onClose}>
      <p className="convert-intro">
        Creates the member's login from this enquiry ({enquiry.mobile}
        {enquiry.interestedPlan?.name ? `, interested in ${enquiry.interestedPlan.name}` : ""}). You can assign a plan right after.
      </p>
      <form onSubmit={submit}>
        {error && (
          <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}
        <div className="stack">
          <Field label="Email" hint="Used to sign in">
            <input type="email" value={form.email} onChange={set("email")} required autoFocus />
          </Field>
          <Field label="Temporary password" hint="At least 6 characters">
            <input type="password" value={form.password} onChange={set("password")} required minLength={6} autoComplete="new-password" />
          </Field>
          <Field label="Assigned trainer">
            <select value={form.trainer} onChange={set("trainer")}>
              <option value="">No trainer</option>
              {trainers.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn" disabled={busy}>
            {busy ? "Creating…" : "Create member"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------- page ----------
export default function Enquiries() {
  const list = useList("/enquiries", { search: "", status: "", due: "" });
  const [editing, setEditing] = useState(null); // null = closed, {} = new, enquiry = edit
  const [following, setFollowing] = useState(null);
  const [converting, setConverting] = useState(null);
  const [assigning, setAssigning] = useState(null); // the new member, to give them a plan
  const [deleting, setDeleting] = useState(null);
  const [notice, showNotice] = useNotice();

  const s = list.summary;
  const dueOn = list.filters.due === "1";

  const columns = [
    {
      key: "name",
      header: "Name",
      render: (e) => (
        <>
          {e.name}
          <span className="cell-sub">
            {e.mobile}
            {e.email ? ` · ${e.email}` : ""}
          </span>
        </>
      ),
    },
    { key: "plan", header: "Interested in", render: (e) => e.interestedPlan?.name || <span className="muted-text">Not sure</span> },
    { key: "source", header: "Source", render: (e) => e.source || "-" },
    { key: "status", header: "Status", render: (e) => <span className={`badge ${BADGE[e.status]}`}>{e.status}</span> },
    { key: "follow", header: "Follow up", render: (e) => <FollowUpCell e={e} /> },
    { key: "date", header: "Enquired", render: (e) => fmtDate(e.enquiryDate) },
    {
      key: "actions",
      header: "",
      className: "actions",
      render: (e) =>
        e.status === "Joined" ? null : (
          <>
            {e.status !== "Closed" && (
              <>
                <button className="link-btn" onClick={() => setFollowing(e)}>Follow up</button>
                <button className="link-btn" onClick={() => setConverting(e)}>Convert</button>
              </>
            )}
            <button className="link-btn" onClick={() => setEditing(e)}>Edit</button>
            <button className="link-btn danger" onClick={() => setDeleting(e)}>Delete</button>
          </>
        ),
    },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Enquiries</h1>
          <p>Track people who ask about joining, follow up, and turn them into members</p>
        </div>
        <button className="btn" onClick={() => setEditing({})}>Add enquiry</button>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      {s && (
        <div className="stat-strip" style={{ marginBottom: 20 }}>
          <div className="stat">
            <b>{s.open}</b>
            <span>Open enquiries</span>
            <small>new or being followed up</small>
          </div>
          <div className="stat">
            <b>{s.due}</b>
            <span>Follow-ups due</span>
            <small>today or overdue</small>
          </div>
          <div className="stat">
            <b>{s.joinedThisMonth}</b>
            <span>Joined this month</span>
            <small>converted to members</small>
          </div>
          <div className="stat">
            <b>{s.conversionRate}%</b>
            <span>Conversion rate</span>
            <small>
              {s.joined} of {s.total} enquiries joined
            </small>
          </div>
        </div>
      )}

      <section className="panel">
        <div className="toolbar">
          <SearchBox onSearch={(v) => list.setFilter("search", v)} placeholder="Search by name or mobile" />
          <select value={list.filters.status} onChange={(e) => list.setFilter("status", e.target.value)} disabled={dueOn} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option>New</option>
            <option>Contacted</option>
            <option>Joined</option>
            <option>Closed</option>
          </select>
          <button className={`btn${dueOn ? "" : " ghost"}`} onClick={() => list.setFilter("due", dueOn ? "" : "1")}>
            Follow-ups due{s ? ` (${s.due})` : ""}
          </button>
        </div>
        {list.error && <div className="form-error" style={{ margin: 16 }}>{list.error}</div>}
        <DataTable
          columns={columns}
          rows={list.data}
          loading={list.loading}
          empty={dueOn ? "No follow-ups are due. Nice work." : "No enquiries yet. Add the first one when someone asks about joining."}
        />
        <Pagination page={list.page} pages={list.pages} total={list.total} limit={list.limit} onPage={list.setPage} />
      </section>

      {editing && (
        <Modal title={editing._id ? "Edit enquiry" : "Add enquiry"} wide onClose={() => setEditing(null)}>
          <EnquiryForm
            enquiry={editing._id ? editing : null}
            onCancel={() => setEditing(null)}
            onSaved={(msg) => {
              setEditing(null);
              showNotice(msg);
              list.reload();
            }}
          />
        </Modal>
      )}

      {following && (
        <FollowUpDialog
          enquiry={following}
          onClose={() => setFollowing(null)}
          onDone={(msg) => {
            setFollowing(null);
            showNotice(msg);
            list.reload();
          }}
        />
      )}

      {converting && (
        <ConvertDialog
          enquiry={converting}
          onClose={() => setConverting(null)}
          onConverted={(member) => {
            setConverting(null);
            setAssigning(member);
            showNotice(`${member.name} is now a member`);
            list.reload();
          }}
        />
      )}

      {assigning && (
        <AssignPlanDialog
          member={assigning}
          onClose={() => setAssigning(null)}
          onDone={(msg) => {
            setAssigning(null);
            showNotice(msg);
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete enquiry"
          message={`Delete the enquiry from ${deleting.name}? This cannot be undone.`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/enquiries/${deleting._id}`);
            setDeleting(null);
            showNotice("Enquiry deleted");
            list.reload();
          }}
        />
      )}
    </>
  );
}