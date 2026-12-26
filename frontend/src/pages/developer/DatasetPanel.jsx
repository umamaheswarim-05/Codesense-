import { useState } from "react";
import { authFetch } from "../../auth";
import { RISK_COLORS } from "./insights";
import { RiskPill } from "./parts";

const API = "/api/developer";
const PAGE = 15;

function downloadCsv(rows, columns, filename) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [columns.join(","), ...rows.map((r) => columns.map((c) => esc(r[c])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export default function DatasetPanel() {
  const [open, setOpen] = useState(false);
  const [dataset, setDataset] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("benchmark");
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState("All");
  const [roleFilter, setRoleFilter] = useState("all");

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && !dataset) {
      setError(""); setLoading(true);
      try {
        const res = await authFetch(`${API}/dataset`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load dataset");
        setDataset(data);
      } catch (err) {
        if (err.message !== "Session expired") setError(err.message);
      } finally {
        setLoading(false);
      }
    }
  };

  const b = dataset && dataset.benchmark;
  const real = (dataset && dataset.real_students) || [];
  const users = (dataset && dataset.users) || [];
  const roleCounts = (dataset && dataset.role_counts) || { student: 0, educator: 0, developer: 0 };
  const shownUsers = users.filter((u) => roleFilter === "all" || u.role === roleFilter);
  const rows = b ? b.records.filter((r) => filter === "All" || r.risk_level === filter) : [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages - 1);
  const shown = rows.slice(current * PAGE, current * PAGE + PAGE);

  return (
    <section className="dv-card" id="dataset">
      <header className="dv-card__head">
        <div>
          <h2 className="dv-card__title">Dataset used</h2>
          <p className="dv-card__sub">Which data the algorithms learn from and which data they predict.</p>
        </div>
        <button className="dv-btn dv-btn--primary" onClick={toggle} disabled={loading}>
          {loading ? "Loading..." : open ? "▲ Hide dataset" : "▼ View dataset"}
        </button>
      </header>
      {error && <div className="dv-error" role="alert">⚠ {error}</div>}

      {open && dataset && (
        <div className="dv-results">
          <div className="dv-tabs" role="tablist">
            <button role="tab" aria-selected={tab === "benchmark"} className={tab === "benchmark" ? "is-active" : ""} onClick={() => { setTab("benchmark"); setPage(0); }}>1 · Training dataset</button>
            <button role="tab" aria-selected={tab === "real"} className={tab === "real" ? "is-active" : ""} onClick={() => { setTab("real"); setPage(0); }}>2 · Students</button>
            <button role="tab" aria-selected={tab === "users"} className={tab === "users" ? "is-active" : ""} onClick={() => setTab("users")}>3 · Users by role</button>
          </div>

          {tab === "benchmark" && (b ? (
            <>
              <div className="dv-grid dv-grid--2">
                <article className="dv-donut-card">
                  <header className="dv-donut-card__head"><h4>About this dataset</h4></header>
                  <dl className="dv-metrics">
                    <div><dt>Source</dt><dd>Augmented data</dd></div>
                    <div><dt>Rows</dt><dd>{b.rows}</dd></div>
                    <div><dt>Input features</dt><dd>{b.features.length}</dd></div>
                    <div><dt>Target column</dt><dd>{b.target}</dd></div>
                  </dl>
                  <p className="dv-foot-text">{b.split}</p>
                </article>
                <article className="dv-donut-card">
                  <header className="dv-donut-card__head"><h4>Rows per risk class</h4></header>
                  {["High", "Medium", "Low"].map((lvl) => {
                    const pct = Math.round((b.class_counts[lvl] / b.rows) * 100);
                    return (
                      <div key={lvl} className="dv-bar">
                        <div className="dv-bar__row"><b style={{ color: RISK_COLORS[lvl] }}>{lvl}</b><span>{b.class_counts[lvl]} rows ({pct}%)</span></div>
                        <div className="dv-bar__track"><div style={{ width: `${pct}%`, background: RISK_COLORS[lvl] }} /></div>
                      </div>
                    );
                  })}
                </article>
              </div>

              <details className="dv-note dv-note--warn">
                <summary>How the label is made</summary>
                {b.label_rule}. The scores shown in the comparison are measured with cross-validation on this augmented data, so they show how well each algorithm learns the pattern, not how accurate it is on real students.
              </details>

              <div className="dv-toolbar dv-toolbar--tight">
                <label className="dv-muted-sm" htmlFor="dv-filter">Show:</label>
                <select id="dv-filter" className="dv-select dv-select--small" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }}>
                  {["All", "High", "Medium", "Low"].map((o) => <option key={o} value={o}>{o === "All" ? "All rows" : `${o} risk only`}</option>)}
                </select>
                <button className="dv-btn dv-btn--small" onClick={() => downloadCsv(b.records, ["name", ...b.features, b.target], "benchmark_dataset.csv")}>⬇ Download CSV</button>
              </div>

              <div className="dv-tablewrap">
                <table className="dv-table dv-table--compact">
                  <thead><tr>{["name", ...b.features, b.target].map((h) => <th key={h}>{h === "name" ? "Name" : h.replace(/_/g, " ")}</th>)}</tr></thead>
                  <tbody>
                    {shown.map((r, i) => (
                      <tr key={`${r.name}-${i}`}>
                        <td><strong>{r.name}</strong></td>
                        {b.features.map((f) => <td key={f}>{f === "error_rate" ? `${(r[f] * 100).toFixed(1)}%` : r[f]}</td>)}
                        <td><RiskPill level={r.risk_level} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="dv-pager">
                <span>Showing {rows.length === 0 ? 0 : current * PAGE + 1}–{Math.min((current + 1) * PAGE, rows.length)} of {rows.length} rows</span>
                <span>
                  <button className="dv-btn dv-btn--small" disabled={current === 0} onClick={() => setPage(current - 1)}>‹ Prev</button>
                  <span> Page {current + 1} / {pages} </span>
                  <button className="dv-btn dv-btn--small" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next ›</button>
                </span>
              </div>
            </>
          ) : (
            <div className="dv-error">⚠ {dataset.ml_error || "Benchmark dataset not available."}</div>
          ))}

          {tab === "real" && (
            <>
              <div className="dv-toolbar dv-toolbar--tight">
                <span className="dv-muted-sm">These numbers are counted live from the executions / errors tables.</span>
                <button className="dv-btn dv-btn--small" onClick={() => downloadCsv(real, ["user_id", "name", "total_submissions", "successful_runs", "failed_runs", "distinct_error_types", "error_rate"], "real_students.csv")}>⬇ Download CSV</button>
              </div>
              <div className="dv-tablewrap">
                <table className="dv-table dv-table--compact">
                  <thead><tr>{["Student", "Total submissions", "Successful", "Failed", "Error types", "Error rate"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {real.length === 0 && <tr><td colSpan={6} className="dv-muted-sm">No students registered yet.</td></tr>}
                    {real.map((r) => (
                      <tr key={r.user_id}>
                        <td><strong>{r.name}</strong></td><td>{r.total_submissions}</td><td>{r.successful_runs}</td>
                        <td>{r.failed_runs}</td><td>{r.distinct_error_types}</td><td>{r.error_rate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === "users" && (
            <>
              <div className="dv-grid dv-grid--3">
                {[["student", "Students"], ["educator", "Educators"], ["developer", "Developers"]].map(([key, label]) => (
                  <article key={key} className="dv-donut-card">
                    <header className="dv-donut-card__head"><h4>{label}</h4></header>
                    <p style={{ fontSize: 32, fontWeight: 700, margin: "4px 0" }}>{roleCounts[key]}</p>
                  </article>
                ))}
              </div>
              <div className="dv-toolbar dv-toolbar--tight">
                <label className="dv-muted-sm" htmlFor="dv-role-filter">Show:</label>
                <select id="dv-role-filter" className="dv-select dv-select--small" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="all">All users ({users.length})</option>
                  <option value="student">Students only ({roleCounts.student})</option>
                  <option value="educator">Educators only ({roleCounts.educator})</option>
                  <option value="developer">Developers only ({roleCounts.developer})</option>
                </select>
                <button className="dv-btn dv-btn--small" onClick={() => downloadCsv(shownUsers, ["user_id", "name", "email", "role"], "users.csv")}>⬇ Download CSV</button>
              </div>
              <div className="dv-tablewrap">
                <table className="dv-table dv-table--compact">
                  <thead><tr>{["Name", "Email", "Role"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {shownUsers.length === 0 && <tr><td colSpan={3} className="dv-muted-sm">No users for this role yet.</td></tr>}
                    {shownUsers.map((u) => (
                      <tr key={u.user_id}><td><strong>{u.name}</strong></td><td>{u.email}</td><td style={{ textTransform: "capitalize" }}>{u.role}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
