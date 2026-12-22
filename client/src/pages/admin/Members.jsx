import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import useList from "../../hooks/useList";
import useNotice from "../../hooks/useNotice";
import { fmtDate, inputDate } from "../../utils/format";
import DataTable from "../../components/DataTable";
import Pagination from "../../components/Pagination";
import SearchBox from "../../components/SearchBox";
import StatusBadge from "../../components/StatusBadge";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import Field from "../../components/Field";
import AssignPlanDialog from "../../components/AssignPlanDialog";
import RecordPaymentDialog from "../../components/RecordPaymentDialog";

function MemberForm({ member, onSaved, onCancel }) {
  const isEdit = !!member;
  const [trainers, setTrainers] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: member?.name || "",
    email: member?.user?.email || "",
    password: "",
    mobile: member?.mobile || "",
    gender: member?.gender || "",
    dob: inputDate(member?.dob),
    trainer: member?.trainer?._id || "",
    address: member?.address || "",
    emergencyContact: member?.emergencyContact || "",
    status: member?.status || "Active",
  });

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
    const payload = { ...form };
    if (isEdit) {
      if (!payload.password) delete payload.password; // blank = keep current password
    } else {
      delete payload.status;
      Object.keys(payload).forEach((k) => payload[k] === "" && delete payload[k]);
    }
    try {
      if (isEdit) await api.put(`/members/${member._id}`, payload);
      else await api.post("/members", payload);
      onSaved(isEdit ? "Member updated" : "Member added");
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
        <Field label="Full name">
          <input value={form.name} onChange={set("name")} required autoFocus />
        </Field>
        <Field label="Mobile" hint="10 digits">
          <input inputMode="numeric" maxLength={10} value={form.mobile} onChange={set("mobile")} required />
        </Field>
        <Field label="Email">
          <input type="email" value={form.email} onChange={set("email")} required />
        </Field>
        <Field label={isEdit ? "New password" : "Temporary password"} hint={isEdit ? "Leave blank to keep the current one" : "At least 6 characters"}>
          <input type="password" value={form.password} onChange={set("password")} required={!isEdit} minLength={6} autoComplete="new-password" />
        </Field>
        <Field label="Gender">
          <select value={form.gender} onChange={set("gender")}>
            <option value="">Not set</option>
            <option>Male</option>
            <option>Female</option>
            <option>Other</option>
          </select>
        </Field>
        <Field label="Date of birth">
          <input type="date" value={form.dob} onChange={set("dob")} />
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
        {isEdit && (
          <Field label="Status" hint="Inactive members cannot sign in">
            <select value={form.status} onChange={set("status")}>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </Field>
        )}
        <Field label="Address" full>
          <input value={form.address} onChange={set("address")} />
        </Field>
        <Field label="Emergency contact" full>
          <input value={form.emergencyContact} onChange={set("emergencyContact")} />
        </Field>
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : isEdit ? "Save changes" : "Add member"}
        </button>
      </div>
    </form>
  );
}

export default function Members() {
  const list = useList("/members", { search: "", status: "" });
  const [editing, setEditing] = useState(null); // null = closed, {} = new, member = edit
  const [deleting, setDeleting] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [paying, setPaying] = useState(null);
  const [notice, showNotice] = useNotice();

  const columns = [
    {
      key: "name",
      header: "Member",
      render: (m) => (
        <>
          <button type="button" className="name-btn" onClick={() => window.dispatchEvent(new CustomEvent("gympro:member", { detail: { id: m._id } }))}>
            {m.name}
          </button>
          <span className="cell-sub">{m.user?.email}</span>
        </>
      ),
    },
    { key: "mobile", header: "Mobile" },
    { key: "trainer", header: "Trainer", render: (m) => m.trainer?.name || "-" },
        {
      key: "plan",
      header: "Plan",
      render: (m) =>
        m.currentMembership ? (
          <>
            {m.currentMembership.plan}
            <span className="cell-sub">until {fmtDate(m.currentMembership.endDate)}</span>
          </>
        ) : (
          <span className="muted-text">No plan</span>
        ),
    },
    { key: "joinDate", header: "Joined", render: (m) => fmtDate(m.joinDate) },
    { key: "status", header: "Status", render: (m) => <StatusBadge status={m.status} /> },
    {
      key: "actions",
      header: "",
      className: "actions",
      render: (m) => (
        <>
          <button className="link-btn" onClick={() => setAssigning(m)}>Assign plan</button>
          <button className="link-btn" onClick={() => setPaying(m)}>Record payment</button>
          <button className="link-btn" onClick={() => setEditing(m)}>Edit</button>
          <button className="link-btn danger" onClick={() => setDeleting(m)}>Delete</button>
        </>
      ),
    },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Members</h1>
          <p>{list.total} in total</p>
        </div>
        <button className="btn" onClick={() => setEditing({})}>Add member</button>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      <section className="panel">
        <div className="toolbar">
          <SearchBox onSearch={(v) => list.setFilter("search", v)} placeholder="Search by name or mobile" />
          <select value={list.filters.status} onChange={(e) => list.setFilter("status", e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
        </div>
        {list.error && <div className="form-error" style={{ margin: 16 }}>{list.error}</div>}
        <DataTable columns={columns} rows={list.data} loading={list.loading} empty="No members found." />
        <Pagination page={list.page} pages={list.pages} total={list.total} limit={list.limit} onPage={list.setPage} />
      </section>

      {editing && (
        <Modal title={editing._id ? "Edit member" : "Add member"} wide onClose={() => setEditing(null)}>
          <MemberForm
            member={editing._id ? editing : null}
            onCancel={() => setEditing(null)}
            onSaved={(msg) => {
              setEditing(null);
              showNotice(msg);
              list.reload();
            }}
          />
        </Modal>
      )}
            {assigning && (
        <AssignPlanDialog
          member={assigning}
          onClose={() => setAssigning(null)}
          onDone={(msg) => {
            setAssigning(null);
            showNotice(msg);
            list.reload();
          }}
        />
      )}
            {paying && (
        <RecordPaymentDialog
          member={paying}
          onClose={() => setPaying(null)}
          onDone={(msg) => {
            setPaying(null);
            showNotice(msg);
            list.reload();
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete member"
          message={`Delete ${deleting.name}? This also removes their login account.`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/members/${deleting._id}`);
            setDeleting(null);
            showNotice("Member deleted");
            list.reload();
          }}
        />
      )}
    </>
  );
}
