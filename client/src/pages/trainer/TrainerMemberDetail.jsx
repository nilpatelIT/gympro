import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import { fmtDate } from "../../utils/format";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import PlanBuilder from "../../components/PlanBuilder";
import PlanView from "../../components/PlanView";
import StatusBadge from "../../components/StatusBadge";
import "../../styles/workout.css";
import TemplatePicker from "../../components/TemplatePicker";
import MemberProgressPanel from "../../components/MemberProgressPanel";

export default function TrainerMemberDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [builder, setBuilder] = useState(null); // {} = new plan, plan object = edit
  const [picking, setPicking] = useState(false);
  const [completing, setCompleting] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [notice, showNotice] = useNotice();

  const load = () => {
    setError("");
    api
      .get(`/trainer/members/${id}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  };
  useEffect(load, [id]);

  if (error)
    return (
      <>
        <Link to="/trainer/members" className="back-link">← My members</Link>
        <div className="panel">
          <p className="empty">
            {error} <button className="link-btn" onClick={load}>Try again</button>
          </p>
        </div>
      </>
    );
  if (!data) return <div className="splash">Loading…</div>;

  const { member, membership, activePlan, plans, logs, visitsLast30Days } = data;
  const history = plans.filter((p) => p._id !== activePlan?._id);

  return (
    <>
      <Link to="/trainer/members" className="back-link">← My members</Link>
      <div className="page-head">
        <div>
          <h1>{member.name}</h1>
          <p>
            {member.mobile}
            {member.user?.email ? ` · ${member.user.email}` : ""}
          </p>
        </div>
         <button className="btn" onClick={() => setPicking(true)}>
          {activePlan ? "Assign new plan" : "Assign workout plan"}
        </button>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}

      <div className="dash-grid three">
        <section className="panel stat-panel">
          <b>{visitsLast30Days}</b>
          <span>{visitsLast30Days === 1 ? "gym visit" : "gym visits"} in the last 30 days</span>
        </section>
        <section className="panel stat-panel">
          <b>{logs.length}</b>
          <span>recent workout {logs.length === 1 ? "log" : "logs"}</span>
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>Membership</h2>
          </div>
          {membership ? (
            <dl className="kv">
              <div>
                <dt>Plan</dt>
                <dd>{membership.plan || "-"}</dd>
              </div>
              <div>
                <dt>Ends</dt>
                <dd>{fmtDate(membership.endDate)}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd><StatusBadge status={membership.status} /></dd>
              </div>
            </dl>
          ) : (
            <p className="empty">No membership yet.</p>
          )}
        </section>
      </div>

            <h2 style={{ margin: "24px 0 12px" }}>Progress</h2>
      <MemberProgressPanel memberId={id} />
      <div style={{ height: 20 }} />

      <section className="panel">
        <div className="panel-head">
          <h2>{activePlan ? activePlan.title : "Current workout plan"}</h2>
          {activePlan && (
            <div>
              <button className="link-btn" onClick={() => setBuilder(activePlan)}>Edit</button>
              <button className="link-btn" onClick={() => setCompleting(activePlan)}>Mark completed</button>
            </div>
          )}
        </div>
        {activePlan ? (
          <>
            <p className="muted" style={{ margin: "0 20px" }}>
              Started {fmtDate(activePlan.startDate)}
              {activePlan.endDate ? ` · ends ${fmtDate(activePlan.endDate)}` : ""}
            </p>
            <PlanView plan={activePlan} />
          </>
        ) : (
          <p className="empty">No active plan. Pick a ready-made template or build one. It appears on the member's "My workout" page.</p>        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Recent workout logs</h2>
        </div>
        {logs.length === 0 ? (
          <p className="empty">This member hasn't logged any workouts yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Exercise</th>
                  <th>Sets × reps</th>
                  <th>Weight</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l._id}>
                    <td>{fmtDate(l.date)}</td>
                    <td>{l.exercise}</td>
                    <td>{l.sets} × {l.reps}</td>
                    <td>{l.weight != null ? `${l.weight} kg` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2>Earlier plans</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Started</th>
                  <th>Days</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {history.map((p) => (
                  <tr key={p._id}>
                    <td>{p.title}</td>
                    <td>{fmtDate(p.startDate)}</td>
                    <td>{p.days.length}/week</td>
                    <td className="actions">
                      <button className="link-btn danger" onClick={() => setDeleting(p)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

            {picking && (
        <Modal title={`Assign a workout plan to ${member.name}`} wide onClose={() => setPicking(false)}>
          <TemplatePicker
            memberId={member._id}
            hasActivePlan={!!activePlan}
            onScratch={() => {
              setPicking(false);
              setBuilder({});
            }}
            onCustomize={(t) => {
              setPicking(false);
              setBuilder({ prefill: { title: t.title, days: t.days } });
            }}
            onAssigned={(msg) => {
              setPicking(false);
              showNotice(msg);
              load();
            }}
          />
        </Modal>
      )}

      {builder && (
        <Modal title={builder._id ? "Edit workout plan" : `Workout plan for ${member.name}`} wide onClose={() => setBuilder(null)}>
          <PlanBuilder
            memberId={member._id}
            plan={builder._id ? builder : null}
            prefill={builder.prefill}
            onCancel={() => setBuilder(null)}
            onSaved={(msg) => {
              setBuilder(null);
              showNotice(msg);
              load();
            }}
          />
        </Modal>
      )}

      {completing && (
        <ConfirmDialog
          title="Mark plan completed"
          message={`Mark "${completing.title}" as completed? The member will no longer see it on their workout page.`}
          confirmLabel="Mark completed"
          onClose={() => setCompleting(null)}
          onConfirm={async () => {
            await api.put(`/trainer/plans/${completing._id}`, { status: "Completed" });
            setCompleting(null);
            showNotice("Plan marked completed");
            load();
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete plan"
          message={`Delete "${deleting.title}"? This cannot be undone.`}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api.delete(`/trainer/plans/${deleting._id}`);
            setDeleting(null);
            showNotice("Plan deleted");
            load();
          }}
        />
      )}
    </>
  );
}