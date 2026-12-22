import { useNavigate } from "react-router-dom";
import useList from "../../hooks/useList";
import { fmtDate } from "../../utils/format";
import Pagination from "../../components/Pagination";
import SearchBox from "../../components/SearchBox";
import StatusBadge from "../../components/StatusBadge";
import "../../styles/stage6.css";
import EmptyState from "../../components/EmptyState";

const initials = (name) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

export default function TrainerMembers() {
  const navigate = useNavigate();
  const list = useList("/trainer/members", { search: "" });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>My members</h1>
          <p>Members assigned to you. Open one to assign a workout plan and see their progress.</p>
        </div>
      </div>

      <section className="panel">
        <div className="toolbar">
          <SearchBox onSearch={(v) => list.setFilter("search", v)} placeholder="Search by name or mobile" />
        </div>
        {list.error && <div className="form-error" style={{ margin: 16 }}>{list.error}</div>}

        {list.loading && list.data.length === 0 ? (
          <div className="splash">Loading…</div>
        ) : list.data.length === 0 ? (
          <EmptyState icon="users" title="No members assigned yet">The gym owner assigns members to trainers from the Members page.</EmptyState>
        ) : (
          <div className="mcards">
            {list.data.map((m) => (
              <article key={m._id} className="mcard">
                <div className="mcard-top">
                  <span className="avatar" aria-hidden="true">{initials(m.name)}</span>
                  <div>
                    <div className="mcard-name">{m.name}</div>
                    <span className="mcard-sub">{m.mobile}</span>
                  </div>
                  <StatusBadge status={m.status} />
                </div>
                <dl className="mcard-rows">
                  <div>
                    <dt>Workout plan</dt>
                    <dd>{m.activePlan || <span className="muted-text">No plan yet</span>}</dd>
                  </div>
                  <div>
                    <dt>Membership ends</dt>
                    <dd>{m.membershipEnds ? fmtDate(m.membershipEnds) : <span className="muted-text">No active plan</span>}</dd>
                  </div>
                </dl>
                <button className="btn ghost" onClick={() => navigate(`/trainer/members/${m._id}`)}>
                  Open {m.name.split(" ")[0]}
                </button>
              </article>
            ))}
          </div>
        )}
        <Pagination page={list.page} pages={list.pages} total={list.total} limit={list.limit} onPage={list.setPage} />
      </section>
    </>
  );
}