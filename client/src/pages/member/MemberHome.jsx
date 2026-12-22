import { useEffect, useState } from "react";
import api, { errMsg } from "../../services/api";
import { fmtDate, money } from "../../utils/format";
import StatusBadge from "../../components/StatusBadge";
import RenewDialog from "../../components/RenewDialog";
import EmptyState from "../../components/EmptyState";
import useNotice from "../../hooks/useNotice";
import HomeFront from "../../components/HomeFront";

export default function MemberHome() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [renewing, setRenewing] = useState(false);
  const [notice, showNotice] = useNotice();

  const load = () => {
    setError("");
    api
      .get("/me/overview")
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, []);

  if (error)
    return (
      <div className="panel">
        <p className="empty">
          {error} <button className="link-btn" onClick={load}>Try again</button>
        </p>
      </div>
    );
  if (!data) return <div className="splash">Loading…</div>;

  const { member, trainer, memberships, payments } = data;

  return (
    <>
      {notice && <div className="notice" role="status">{notice}</div>}

      <HomeFront data={data} onRenew={() => setRenewing(true)} />

      <details className="hf-more">
        <summary>Membership, payments and your details</summary>

        <div className="dash-grid three">
          <section className="panel">
            <div className="panel-head"><h2>Your trainer</h2></div>
            {trainer ? (
              <dl className="kv">
                <div><dt>Name</dt><dd>{trainer.name}</dd></div>
                <div><dt>Specialization</dt><dd>{trainer.specialization || "-"}</dd></div>
                <div><dt>Mobile</dt><dd>{trainer.mobile}</dd></div>
              </dl>
            ) : (
              <EmptyState compact icon="users" title="No trainer yet">The gym desk will assign one.</EmptyState>
            )}
          </section>

          <section className="panel">
            <div className="panel-head"><h2>Your details</h2></div>
            <dl className="kv">
              <div><dt>Mobile</dt><dd>{member.mobile}</dd></div>
              <div><dt>Email</dt><dd>{data.email}</dd></div>
              <div><dt>Member since</dt><dd>{fmtDate(member.joinDate)}</dd></div>
            </dl>
          </section>

          <section className="panel stat-panel">
            <b>{data.visitsLast30Days}</b>
            <span>{data.visitsLast30Days === 1 ? "visit" : "visits"} in the last 30 days</span>
          </section>
        </div>

        <section className="panel">
          <div className="panel-head"><h2>Membership history</h2></div>
          {memberships.length === 0 ? (
            <EmptyState compact icon="calendar" title="No membership history yet" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Plan</th><th>Starts</th><th>Ends</th><th>Plan price</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {memberships.map((m) => (
                    <tr key={m._id}>
                      <td data-label="Plan">{m.plan?.name}</td>
                      <td data-label="Starts">{fmtDate(m.startDate)}</td>
                      <td data-label="Ends">{fmtDate(m.endDate)}</td>
                      <td data-label="Plan price">{money(m.amount)}</td>
                      <td data-label="Status"><StatusBadge status={m.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Payment history</h2></div>
          {payments.length === 0 ? (
            <EmptyState compact icon="receipt" title="No payments yet" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Date</th><th>Amount</th><th>Method</th><th>Reference</th></tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p._id}>
                      <td data-label="Date">{fmtDate(p.paymentDate)}</td>
                      <td data-label="Amount">{money(p.amount)}</td>
                      <td data-label="Method">{p.method}</td>
                      <td data-label="Reference">{p.transactionId || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </details>

      {renewing && (
        <RenewDialog
          onClose={() => setRenewing(false)}
          onDone={(msg) => {
            setRenewing(false);
            showNotice(msg);
            load();
          }}
        />
      )}
    </>
  );
}