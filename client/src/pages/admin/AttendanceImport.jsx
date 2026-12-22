import { useRef, useState } from "react";
import api, { errMsg } from "../../services/api";
import { parseCsv, toImportRows } from "../../utils/csv";

const SAMPLE = `Member Name,Mobile,Date,Check In
Kris Patel,9876543210,01-09-2026,07:32 AM
Rahul Sharma,9998887771,01-09-2026,06:00 PM`;

export default function AttendanceImport() {
  const fileRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setResult(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const { headers, rows: parsed } = parseCsv(String(reader.result));
      const need = ["Member Name", "Mobile", "Date", "Check In"];
      const missing = need.filter((h) => !headers.includes(h));
      if (missing.length) {
        setError(`Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`);
        setRows([]);
        return;
      }
      setRows(parsed);
    };
    reader.readAsText(file);
  };

  const reset = () => {
    setRows([]);
    setFileName("");
    setResult(null);
    setError("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await api.post("/attendance/import", { rows: toImportRows(rows) });
      setResult(res.data);
      setRows([]);
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Attendance</h1>
          <p>Import check-in records exported from the fingerprint machine</p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-body">
          <p className="muted" style={{ marginTop: 0 }}>
            Upload a CSV with these columns: <code>Member Name, Mobile, Date, Check In</code>
            <br />
            Date as <code>DD-MM-YYYY</code>, time as <code>hh:mm AM/PM</code>. Example:
          </p>
          <pre className="csv-sample">{SAMPLE}</pre>

          <div className="upload-row">
            <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={onFile} />
            {fileName && (
              <button className="link-btn" onClick={reset}>
                Clear
              </button>
            )}
          </div>

          {error && (
            <div className="form-error" role="alert" style={{ marginTop: 16 }}>
              {error}
            </div>
          )}

          {rows.length > 0 && (
            <>
              <div className="table-wrap" style={{ marginTop: 16 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Member Name</th>
                      <th>Mobile</th>
                      <th>Date</th>
                      <th>Check In</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 10).map((r, i) => (
                      <tr key={i}>
                        <td>{r["Member Name"]}</td>
                        <td>{r["Mobile"]}</td>
                        <td>{r["Date"]}</td>
                        <td>{r["Check In"]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted">
                {rows.length} row{rows.length === 1 ? "" : "s"} found{rows.length > 10 ? ", showing first 10" : ""}.
              </p>
              <button className="btn" onClick={submit} disabled={busy}>
                {busy ? "Importing…" : `Import ${rows.length} row${rows.length === 1 ? "" : "s"}`}
              </button>
            </>
          )}

          {result && (
            <div className="import-result">
              <div className="notice" role="status">
                Imported {result.imported} of {result.total} rows.
              </div>
              {result.skippedCount > 0 && (
                <>
                  <p className="muted" style={{ marginBottom: 8 }}>
                    Skipped {result.skippedCount} row{result.skippedCount === 1 ? "" : "s"}:
                  </p>
                  <ul className="skip-list">
                    {result.skipped.map((s, i) => (
                      <li key={i}>
                        Row {s.row}: {s.reason}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}