import { useState } from "react";
import api, { errMsg } from "../../services/api";
import useList from "../../hooks/useList";
import useNotice from "../../hooks/useNotice";
import { fmtDate, inputDate, money } from "../../utils/format";
import DataTable from "../../components/DataTable";
import Pagination from "../../components/Pagination";
import SearchBox from "../../components/SearchBox";
import StatusBadge from "../../components/StatusBadge";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import Field from "../../components/Field";

function TrainerForm({ trainer, onSaved, onCancel }) {
  const isEdit = !!trainer;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: trainer?.name || "",
    email: trainer?.user?.email || "",
    password: "",
    mobile: trainer?.mobile || "",
    gender: trainer?.gender || "",
    specialization: trainer?.specialization || "",
    experience: trainer?.experience ?? "",
    salary: trainer?.salary ?? "",
    joiningDate: inputDate(trainer?.joiningDate),
    status: trainer?.status || "Active",
  });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const payload = { ...form };
    if (isEdit) {
      if (!payload.password) delete payload.password;
    } else {
      delete payload.status;
      Object.keys(payload).forEach((k) => payload[k] === "" && delete payload[k]);
    }
    try {
      if (isEdit) await api.put(`/trainers/${trainer._id}`, payload);
      else await api.post("/trainers", payload);
      onSaved(isEdit ? "Trainer updated" : "Trainer added");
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
        <Field label="Specialization">
          <input value={form.specialization} onChange={set("specialization")} placeholder="e.g. Weight training" />
        </Field>
        <Field label="Experience (years)">
          <input type="number" min="0" value={form.experience} onChange={set("experience")} />
        </Field>
        <Field label="Monthly salary (₹)">
          <input type="number" min="0" value={form.salary} onChange={set("salary")} />
        </Field>
        <Field label="Joining date">
          <input type="date" value={form.joiningDate} onChange={set("joiningDate")} />
        </Field>
        {isEdit && (
          <Field label="Status" hint="Inactive trainers cannot sign in">
            <select value={form.status} onChange={set("status")}>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </Field>
        )}
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : isEdit ? "Save changes" : "Add trainer"}
        </button>
      </div>
    </form>
  );
}

export default function Trainers() {
  const list = useList("/trainers", { search: "", status: "" });
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [notice, showNotice] = useNotice();

  const columns = [
    {
      key: "name",
      header: "Trainer",
      render: (t) => (
        <>
          {t.name}
          <span className="cell-sub">{t.user?.email}</span>
        </>
      ),
    },
    { key: "mobile", header: "Mobile" },
    { key: "specialization", header: "Specialization" },
    { key: "experience", header: "Experience", render: (t) => (t.experience != null ? `${t.experience} yrs` : "-") },
    { key: "memberCount", header: "Members" },
    { key: "salary", header: "Salary", render: (t) => (t.salary != null ? money(t.salary) : "-") },
    { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
    {
      key: "actions",
      header: "",
      className: "actions",
      render: (t) => (
        <>
          <button className="link-btn" onClick={() => setEditing(t)}>Edit</button>
          <button className="link-btn danger" onClick={() => setDeleting(t)}>Delete</button>
        </>
      ),
    },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Trainers</h1>
          <p>{list.total} in total</p>
        </div>
        <button className="btn" onClick={() => setEditing({})}>Add trainer</button>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      <section className="panel">
        <div className="toolbar">
          <SearchBox onSearch={(v) => list.setFilter("search", v)} placeholder="Search by name, mobile or specialization" />
          <select value={list.filters.status} onChange={(e) => list.setFilter("status", e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
        </div>
        {list.error && <div className="form-error" style={{ margin: 16 }}>{list.error}</div>}
        <DataTable columns={columns} rows={list.data} loading={list.loading} empty="No trainers found." />
        <Pagination page={list.page} pages={list.pages} total={list.total} limit={list.limit} onPage={list.setPage} />
      </section>

      {editing && (
        <Modal title={editing._id ? "Edit trainer" : "Add trainer"} wide onClose={() => setEditing(null)}>
          <TrainerForm
            trainer={editing._id ? editing : null}
            onCancel={() => setEditing(null)}
            onSaved={(msg) => {
              setEditing(null);
              showNotice(msg);
              list.reload();
            }}
          />
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete trainer"
          message={`Delete ${deleting.name}? This also removes their login account.`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/trainers/${deleting._id}`);
            setDeleting(null);
            showNotice("Trainer deleted");
            list.reload();
          }}
        />
      )}
    </>
  );
}
