import { useEffect, useState } from "react";
import api, { errMsg } from "../services/api";
import { calcEnd, fmtDate, money, todayInput } from "../utils/format";
import Modal from "./Modal";
import Field from "./Field";
import StatusBadge from "./StatusBadge";

// Admin gives a member a plan. No payment yet: this only creates the membership.
export default function AssignPlanDialog({ member, onClose, onDone }) {
  const [plans, setPlans] = useState([]);
  const [existing, setExisting] = useState([]);
  const [planId, setPlanId] = useState("");
  const [start, setStart] = useState(todayInput());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadExisting = () =>
    api
      .get("/memberships", { params: { member: member._id, limit: 5 } })
      .then((res) => setExisting(res.data.data))
      .catch(() => {});

  useEffect(() => {
    api
      .get("/plans", { params: { status: "Active", limit: 100 } })
      .then((res) => setPlans(res.data.data))
      .catch((err) => setError(errMsg(err)));
    loadExisting();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const plan = plans.find((p) => p._id === planId);
  const end = plan ? calcEnd(start, plan.durationMonths) : null;
  const running = existing.filter((m) => m.status === "Active" || m.status === "Upcoming");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/memberships", { member: member._id, plan: planId, startDate: start });
      onDone(`${plan.name} plan assigned to ${member.name}`);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  const remove = async (m) => {
    setError("");
    try {
      await api.delete(`/memberships/${m._id}`);
      await loadExisting();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <Modal title={`Assign plan: ${member.name}`} onClose={onClose}>
      {running.length > 0 && (
        <div className="existing">
          <strong>Current membership</strong>
          {running.map((m) => (
            <div key={m._id} className="existing-row">
              <span>
                {m.plan?.name}, {fmtDate(m.startDate)} to {fmtDate(m.endDate)} <StatusBadge status={m.status} />
              </span>
              <button type="button" className="link-btn danger" onClick={() => remove(m)}>
                Remove
              </button>
            </div>
          ))}
          <small>Remove it first if it was assigned by mistake. A new plan can also start after it ends.</small>
        </div>
      )}

      <form onSubmit={submit}>
        {error && (
          <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}
        <div className="stack">
          <Field label="Plan">
            <select value={planId} onChange={(e) => setPlanId(e.target.value)} required>
              <option value="">Choose a plan</option>
              {plans.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}: {p.durationMonths} {p.durationMonths === 1 ? "month" : "months"}, {money(p.price)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Start date">
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
          </Field>
          {end && (
            <p className="preview">
              Runs until <strong>{fmtDate(end)}</strong>. Plan price {money(plan.price)}.
            </p>
          )}
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn" disabled={busy || !planId}>
            {busy ? "Saving…" : "Assign plan"}
          </button>
        </div>
      </form>
    </Modal>
  );
}