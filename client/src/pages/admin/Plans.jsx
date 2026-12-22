import { useState } from "react";
import api, { errMsg } from "../../services/api";
import useList from "../../hooks/useList";
import useNotice from "../../hooks/useNotice";
import { money } from "../../utils/format";
import DataTable from "../../components/DataTable";
import Pagination from "../../components/Pagination";
import SearchBox from "../../components/SearchBox";
import StatusBadge from "../../components/StatusBadge";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import Field from "../../components/Field";

function PlanForm({ plan, onSaved, onCancel }) {
  const isEdit = !!plan;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: plan?.name || "",
    durationMonths: plan?.durationMonths ?? "",
    price: plan?.price ?? "",
    description: plan?.description || "",
    status: plan?.status || "Active",
  });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (isEdit) await api.put(`/plans/${plan._id}`, form);
      else await api.post("/plans", form);
      onSaved(isEdit ? "Plan updated" : "Plan added");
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
        <Field label="Plan name">
          <input value={form.name} onChange={set("name")} required autoFocus />
        </Field>
        <Field label="Duration (months)">
          <input type="number" min="1" value={form.durationMonths} onChange={set("durationMonths")} required />
        </Field>
        <Field label="Price (₹)">
          <input type="number" min="0" value={form.price} onChange={set("price")} required />
        </Field>
        <Field label="Status">
          <select value={form.status} onChange={set("status")}>
            <option>Active</option>
            <option>Inactive</option>
          </select>
        </Field>
        <Field label="Description" full>
          <input value={form.description} onChange={set("description")} />
        </Field>
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : isEdit ? "Save changes" : "Add plan"}
        </button>
      </div>
    </form>
  );
}

export default function Plans() {
  const list = useList("/plans", { search: "", status: "" });
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [notice, showNotice] = useNotice();

  const columns = [
    { key: "name", header: "Plan" },
    { key: "durationMonths", header: "Duration", render: (p) => `${p.durationMonths} ${p.durationMonths === 1 ? "month" : "months"}` },
    { key: "price", header: "Price", render: (p) => money(p.price) },
    { key: "description", header: "Description" },
    { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
    {
      key: "actions",
      header: "",
      className: "actions",
      render: (p) => (
        <>
          <button className="link-btn" onClick={() => setEditing(p)}>Edit</button>
          <button className="link-btn danger" onClick={() => setDeleting(p)}>Delete</button>
        </>
      ),
    },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Plans</h1>
          <p>Membership plans your gym offers</p>
        </div>
        <button className="btn" onClick={() => setEditing({})}>Add plan</button>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      <section className="panel">
        <div className="toolbar">
          <SearchBox onSearch={(v) => list.setFilter("search", v)} placeholder="Search plans" />
          <select value={list.filters.status} onChange={(e) => list.setFilter("status", e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
        </div>
        {list.error && <div className="form-error" style={{ margin: 16 }}>{list.error}</div>}
        <DataTable columns={columns} rows={list.data} loading={list.loading} empty="No plans found." />
        <Pagination page={list.page} pages={list.pages} total={list.total} limit={list.limit} onPage={list.setPage} />
      </section>

      {editing && (
        <Modal title={editing._id ? "Edit plan" : "Add plan"} onClose={() => setEditing(null)}>
          <PlanForm
            plan={editing._id ? editing : null}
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
          title="Delete plan"
          message={`Delete the ${deleting.name} plan?`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/plans/${deleting._id}`);
            setDeleting(null);
            showNotice("Plan deleted");
            list.reload();
          }}
        />
      )}
    </>
  );
}
