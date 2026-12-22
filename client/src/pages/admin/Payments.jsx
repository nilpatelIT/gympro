import useList from "../../hooks/useList";
import { fmtDate, money } from "../../utils/format";
import DataTable from "../../components/DataTable";
import Pagination from "../../components/Pagination";

export default function Payments() {
  const list = useList("/payments", { method: "" });

  const columns = [
    {
      key: "member",
      header: "Member",
      render: (p) => (
        <>
          {p.member?.name}
          <span className="cell-sub">{p.member?.mobile}</span>
        </>
      ),
    },
    { key: "plan", header: "Plan", render: (p) => p.membership?.plan?.name || "-" },
    { key: "amount", header: "Amount", render: (p) => money(p.amount) },
    { key: "method", header: "Method" },
    { key: "transactionId", header: "Reference", render: (p) => p.transactionId || "-" },
    { key: "paymentDate", header: "Date", render: (p) => fmtDate(p.paymentDate) },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Payments</h1>
          <p>{list.total} recorded</p>
        </div>
      </div>

      <section className="panel">
        <div className="toolbar">
          <select value={list.filters.method} onChange={(e) => list.setFilter("method", e.target.value)} aria-label="Filter by method">
            <option value="">All methods</option>
            <option>Cash</option>
            <option>UPI</option>
            <option>Card</option>
            <option>Online</option>
          </select>
        </div>
        {list.error && <div className="form-error" style={{ margin: 16 }}>{list.error}</div>}
        <DataTable columns={columns} rows={list.data} loading={list.loading} empty="No payments recorded yet." />
        <Pagination page={list.page} pages={list.pages} total={list.total} limit={list.limit} onPage={list.setPage} />
      </section>
    </>
  );
}