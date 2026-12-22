import { useEffect, useState } from "react";
import api, { errMsg } from "../services/api";
import { fmtDate, money } from "../utils/format";
import Modal from "./Modal";
import Field from "./Field";

// Admin records a payment against one of the member's memberships.
export default function RecordPaymentDialog({ member, onClose, onDone }) {
  const [memberships, setMemberships] = useState([]);
  const [membershipId, setMembershipId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Cash");
  const [transactionId, setTransactionId] = useState("");
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get("/memberships", { params: { member: member._id, limit: 10 } })
      .then((res) => {
        const rows = res.data.data;
        setMemberships(rows);
        const active = rows.find((m) => m.status === "Active") || rows[0];
        if (active) {
          setMembershipId(active._id);
          setAmount(String(active.amount));
        }
      })
      .catch((err) => setLoadError(errMsg(err)));
  }, [member._id]);

  const pickMembership = (id) => {
    setMembershipId(id);
    const m = memberships.find((x) => x._id === id);
    if (m) setAmount(String(m.amount));
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/payments", { membership: membershipId, amount, method, transactionId: transactionId || undefined });
      onDone(`Payment of ${money(amount)} recorded for ${member.name}`);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={`Record payment: ${member.name}`} onClose={onClose}>
      {loadError && <div className="form-error" role="alert" style={{ marginBottom: 16 }}>{loadError}</div>}

      {!loadError && memberships.length === 0 && (
        <p className="empty">This member has no membership yet. Assign a plan first.</p>
      )}

      {memberships.length > 0 && (
        <form onSubmit={submit}>
          {error && (
            <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}
          <div className="stack">
            <Field label="Membership">
              <select value={membershipId} onChange={(e) => pickMembership(e.target.value)} required>
                {memberships.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.plan?.name}, {fmtDate(m.startDate)} to {fmtDate(m.endDate)} ({m.status})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount (₹)">
              <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </Field>
            <Field label="Payment method">
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option>Cash</option>
                <option>UPI</option>
                <option>Card</option>
                <option>Online</option>
              </select>
            </Field>
            <Field label="Transaction / reference ID" hint="Optional">
              <input value={transactionId} onChange={(e) => setTransactionId(e.target.value)} />
            </Field>
          </div>
          <div className="dialog-foot">
            <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="btn" disabled={busy}>
              {busy ? "Saving…" : "Record payment"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}