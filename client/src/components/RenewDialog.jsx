import { useEffect, useState } from "react";
import api, { errMsg } from "../services/api";
import { money } from "../utils/format";
import Modal from "./Modal";
import Field from "./Field";

function loadRazorpay() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// Member picks a plan and pays online via Razorpay. On success, the membership
// is created automatically (server verifies the signature and activates it).
export default function RenewDialog({ onClose, onDone }) {
  const [plans, setPlans] = useState([]);
  const [planId, setPlanId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get("/plans", { params: { status: "Active", limit: 100 } })
      .then((res) => setPlans(res.data.data))
      .catch((err) => setError(errMsg(err)));
  }, []);

  const plan = plans.find((p) => p._id === planId);

  const pay = async () => {
    setBusy(true);
    setError("");
    try {
      const ready = await loadRazorpay();
      if (!ready) throw new Error("Could not load the payment window. Check your internet connection.");

      const { data: order } = await api.post("/renewals/order", { plan: planId });

      const rzp = new window.Razorpay({
        key: order.key,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: "GymPro",
        description: `${order.plan.name} plan`,
        theme: { color: "#17352e" },
        handler: async (response) => {
          try {
            await api.post("/renewals/verify", {
              plan: planId,
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            onDone(`${order.plan.name} plan activated`);
          } catch (err) {
            setError(errMsg(err));
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.open();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Modal title="Choose a plan" onClose={onClose}>
      {error && (
        <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}
      <div className="stack">
        <Field label="Plan">
          <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">Choose a plan</option>
            {plans.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}: {p.durationMonths} {p.durationMonths === 1 ? "month" : "months"}, {money(p.price)}
              </option>
            ))}
          </select>
        </Field>
        {plan && (
          <p className="preview">
            You'll pay <strong>{money(plan.price)}</strong> via Razorpay (test mode).
          </p>
        )}
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button className="btn" onClick={pay} disabled={busy || !planId}>
          {busy ? "Opening payment…" : "Pay now"}
        </button>
      </div>
    </Modal>
  );
}