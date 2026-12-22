import { useState } from "react";
import api, { errMsg } from "../../services/api";
import useList from "../../hooks/useList";
import useNotice from "../../hooks/useNotice";
import { fmtDate, money, todayInput } from "../../utils/format";
import DataTable from "../../components/DataTable";
import Pagination from "../../components/Pagination";
import SearchBox from "../../components/SearchBox";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import Field from "../../components/Field";
import "../../styles/finance.css";

const TYPES = ["Rent", "Salary", "Electricity", "Equipment", "Maintenance", "Marketing", "Other"];

const toInput = (d) => {
  const t = new Date(d);
  return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function ExpenseForm({ expense, onSaved, onCancel }) {
  const isEdit = !!expense;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    type: expense?.type || "Rent",
    amount: expense?.amount ?? "",
    date: expense ? toInput(expense.date) : todayInput(),
    description: expense?.description || "",
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (isEdit) await api.put(`/expenses/${expense._id}`, form);
      else await api.post("/expenses", form);
      onSaved(isEdit ? "Expense updated" : "Expense added");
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
        <Field label="Type">
          <select value={form.type} onChange={set("type")}>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Amount (₹)">
          <input type="number" min="1" step="0.01" value={form.amount} onChange={set("amount")} required autoFocus />
        </Field>
        <Field label="Date">
          <input type="date" value={form.date} max={todayInput()} onChange={set("date")} required />
        </Field>
        <Field label="Description" full>
          <input value={form.description} onChange={set("description")} maxLength={200} placeholder="e.g. September electricity bill" />
        </Field>
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : isEdit ? "Save changes" : "Add expense"}
        </button>
      </div>
    </form>
  );
}

export default function Expenses() {
  const list = useList("/expenses", { month: todayInput().slice(0, 7), type: "", search: "" });
  const [editing, setEditing] = useState(null); // null = closed, {} = new, expense = edit
  const [deleting, setDeleting] = useState(null);
  const [notice, showNotice] = useNotice();

  const month = list.filters.month;
  const monthLabel = month
    ? new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleString("en-IN", { month: "long", year: "numeric" })
    : "All time";

  const columns = [
    { key: "date", header: "Date", render: (e) => fmtDate(e.date) },
    { key: "type", header: "Type" },
    { key: "description", header: "Description", render: (e) => e.description || <span className="muted-text">-</span> },
    { key: "amount", header: "Amount", render: (e) => money(e.amount) },
    {
      key: "actions",
      header: "",
      className: "actions",
      render: (e) => (
        <>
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
          <h1>Expenses</h1>
          <p>Money going out: rent, salaries, bills, equipment</p>
        </div>
        <button className="btn" onClick={() => setEditing({})}>Add expense</button>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      <div className="stat-strip" style={{ marginBottom: 20, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
        <div className="stat">
          <b>{money(list.summary?.total)}</b>
          <span>Total spent</span>
          <small>{monthLabel}{list.filters.type ? `, ${list.filters.type}` : ""}</small>
        </div>
        <div className="stat">
          <b>{list.total}</b>
          <span>Entries</span>
          <small>matching the filters</small>
        </div>
      </div>

      <section className="panel">
        <div className="toolbar">
          <input
            type="month"
            value={month}
            onChange={(e) => list.setFilter("month", e.target.value)}
            max={todayInput().slice(0, 7)}
            aria-label="Month (clear it to see all time)"
          />
          <select value={list.filters.type} onChange={(e) => list.setFilter("type", e.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <SearchBox onSearch={(v) => list.setFilter("search", v)} placeholder="Search description" />
        </div>
        {list.error && <div className="form-error" style={{ margin: 16 }}>{list.error}</div>}
        <DataTable columns={columns} rows={list.data} loading={list.loading} empty="No expenses for these filters. Add one with the button above." />
        <Pagination page={list.page} pages={list.pages} total={list.total} limit={list.limit} onPage={list.setPage} />
      </section>

      {editing && (
        <Modal title={editing._id ? "Edit expense" : "Add expense"} onClose={() => setEditing(null)}>
          <ExpenseForm
            expense={editing._id ? editing : null}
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
          title="Delete expense"
          message={`Delete this ${deleting.type.toLowerCase()} expense of ${money(deleting.amount)} (${fmtDate(deleting.date)})? This cannot be undone.`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/expenses/${deleting._id}`);
            setDeleting(null);
            showNotice("Expense deleted");
            list.reload();
          }}
        />
      )}
    </>
  );
}