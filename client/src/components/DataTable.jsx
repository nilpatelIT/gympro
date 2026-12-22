import EmptyState from "./EmptyState";

export default function DataTable({ columns, rows, loading, empty }) {
  return (
    <div className={`table-wrap${loading ? " is-loading" : ""}`}>
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.className}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="table-msg">
                {loading ? "Loading…" : <EmptyState compact title={empty || "Nothing here yet"} />}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row._id}>
                {columns.map((c) => (
                  <td key={c.key} className={c.className} data-label={c.header}>
                    {c.render ? c.render(row) : row[c.key] ?? "-"}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}