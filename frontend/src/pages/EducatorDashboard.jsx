import { useEffect, useMemo, useState } from "react";
import { authFetch } from "../auth";
import { AppNav, RiskBadge, Loading, currentUser, initialsOf } from "../components/Shell";

const PAGE_SIZE = 10;
const LEVELS = ["High", "Medium", "Low"];
const ERR_COLOR = { Syntax: "#e5484d", Runtime: "#7c5ce0", Logic: "#f0a020" };
const LANG_COLOR = { python: "#4f5bd5", java: "#f0a020", cpp: "#22a875", javascript: "#7c5ce0" };
const LANG_LABEL = { python: "Python", java: "Java", cpp: "C++", javascript: "JavaScript" };

const successRate = (s) => (s.total_submissions ? Math.round((s.successful_runs / s.total_submissions) * 100) : 0);
const nameOf = (s) => `${s.first_name} ${s.last_name}`.trim();

export default function EducatorDashboard() {
  const [stats, setStats] = useState(null);
  const [students, setStudents] = useState([]);
  const [errorDist, setErrDist] = useState([]);
  const [langData, setLangData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("All");
  const [sort, setSort] = useState({ key: "risk_score", dir: "desc" });
  const [page, setPage] = useState(1);

  const user = currentUser();

  useEffect(() => {
    (async () => {
      try {
        const get = async (p) => { const r = await authFetch(`/api/dashboard/educator/${p}`); return r.ok ? r.json() : null; };
        const [s, err, lang, list] = await Promise.all([get("stats"), get("errors"), get("languages"), get("students")]);
        setStats(s);
        setErrDist(Array.isArray(err) ? err : []);
        setLangData(Array.isArray(lang) ? lang : []);
        setStudents(Array.isArray(list) ? list : []);
        setFailed(!s && !list);
      } catch (e) {
        if (e.message !== "Session expired") setFailed(true);
      } finally { setLoading(false); }
    })();
  }, []);

  const counts = useMemo(() => {
    const c = { High: 0, Medium: 0, Low: 0, None: 0 };
    students.forEach((s) => { c[s.risk_level] !== undefined ? (c[s.risk_level] += 1) : (c.None += 1); });
    return c;
  }, [students]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = students.filter((s) =>
      (level === "All" || s.risk_level === level) && (!q || `${nameOf(s)} ${s.email}`.toLowerCase().includes(q)));
    const val = {
      name: (s) => nameOf(s).toLowerCase(), total_submissions: (s) => s.total_submissions,
      success: successRate, risk_score: (s) => s.risk_score ?? -1,
    }[sort.key];
    list = [...list].sort((a, b) => {
      const d = (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * (sort.dir === "asc" ? 1 : -1);
      return d || nameOf(a).localeCompare(nameOf(b));
    });
    return list;
  }, [students, query, level, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const shown = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const attention = useMemo(() => [...students].filter((s) => s.risk_level === "High")
    .sort((a, b) => b.risk_score - a.risk_score).slice(0, 10), [students]);

  const sortBy = (key) => { setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" })); setPage(1); };
  const arrow = (key) => (sort.key === key ? (sort.dir === "asc" ? "↑" : "↓") : "");
  const pick = (l) => { setLevel((cur) => (cur === l ? "All" : l)); setPage(1); };

  if (loading) return (<><AppNav links={[{ label: "Dashboard", to: "/educator" }]} active="Dashboard" /><Loading text="Loading class data…" /></>);

  const totalErr = errorDist.reduce((a, e) => a + Number(e.count), 0) || 1;
  const maxLang = Math.max(...langData.map((l) => Number(l.count)), 1);
  const classTotal = students.length || 1;
  const pageButtons = Array.from({ length: pages }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === pages || Math.abs(p - safePage) <= 1);

  return (
    <>
      <AppNav links={[{ label: "Dashboard", to: "/educator" }]} active="Dashboard" />
      <main className="cs-page">
        <header className="cs-head">
          <div>
            <h1>Welcome, {user.firstName || "Educator"}</h1>
            <p>See who needs help first. Click a risk band to filter the class.</p>
          </div>
          <div className="cs-date">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
        </header>

        {failed && <div className="cs-alert cs-alert--err">Could not load the class data. Check that the backend is running on port 5000, then refresh.</div>}

        {stats && (
          <section className="cs-grid cs-grid--stats" aria-label="Class summary">
            <div className="cs-stat"><div className="cs-stat__label">Students</div><div className="cs-stat__value">{stats.total_students.toLocaleString()}</div><div className="cs-stat__hint">enrolled in CodeSense</div></div>
            <div className="cs-stat"><div className="cs-stat__label">Runs today</div><div className="cs-stat__value">{stats.submissions_today.toLocaleString()}</div><div className="cs-stat__hint">code submissions</div></div>
            <div className="cs-stat cs-stat--high"><div className="cs-stat__label">Need support</div><div className="cs-stat__value">{stats.at_risk_count.toLocaleString()}</div><div className="cs-stat__hint">medium or high risk</div></div>
            <div className="cs-stat cs-stat--good"><div className="cs-stat__label">Average success rate</div><div className="cs-stat__value">{stats.avg_success_rate}%</div><div className="cs-stat__hint">runs without an error</div></div>
          </section>
        )}

        <section className="cs-card" style={{ marginBottom: 18 }} aria-label="Risk spectrum">
          <div className="cs-card__head">
            <div>
              <h2 className="cs-card__title">Class risk spectrum</h2>
              <p className="cs-card__sub">Predicted by the Random Forest model from each student's error rate and error variety.</p>
            </div>
          </div>
          <div className="cs-spectrum" role="group" aria-label="Filter students by risk">
            {LEVELS.map((l) => counts[l] > 0 && (
              <button key={l} className={`cs-spectrum__seg cs-spectrum__seg--${l.toLowerCase()}${level === l ? " is-on" : ""}`}
                style={{ flex: counts[l] }} aria-pressed={level === l} onClick={() => pick(l)}
                title={`${counts[l]} students · ${l} risk`}>
                {Math.round((counts[l] / classTotal) * 100)}% {l}
              </button>
            ))}
          </div>
          <div className="cs-legend">
            {LEVELS.map((l) => <span key={l}><i className={`cs-dot cs-dot--${l.toLowerCase()}`} /><b>{counts[l]}</b> {l.toLowerCase()} risk</span>)}
            {counts.None > 0 && <span><i className="cs-dot" /><b>{counts.None}</b> not scored yet</span>}
          </div>
        </section>

        <section className="cs-grid cs-grid--2-1">
          <div className="cs-card cs-card--flush">
            <div className="cs-card__head">
              <div>
                <h2 className="cs-card__title">All students</h2>
                <p className="cs-card__sub">{rows.length === students.length ? `${students.length} students` : `${rows.length} of ${students.length} students`}</p>
              </div>
            </div>
            <div className="cs-toolbar">
              <label className="cs-search">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                <input type="search" placeholder="Search by name or email" value={query} aria-label="Search students"
                  onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
              </label>
              <div className="cs-chips" role="group" aria-label="Risk filter">
                {["All", ...LEVELS].map((l) => (
                  <button key={l} className={`cs-chip${level === l ? " is-on" : ""}`} aria-pressed={level === l}
                    onClick={() => { setLevel(l); setPage(1); }}>{l}</button>
                ))}
              </div>
            </div>
            {rows.length === 0 ? (
              <div className="cs-empty"><b>No students match</b>Try a different name or clear the risk filter.</div>
            ) : (
              <div className="cs-tablewrap">
                <table className="cs-table">
                  <thead>
                    <tr>
                      <th aria-sort={sort.key === "name" ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}><button onClick={() => sortBy("name")}>Student {arrow("name")}</button></th>
                      <th className="num"><button onClick={() => sortBy("total_submissions")}>Runs {arrow("total_submissions")}</button></th>
                      <th className="num"><button onClick={() => sortBy("success")}>Success {arrow("success")}</button></th>
                      <th>Common error</th>
                      <th className="num"><button onClick={() => sortBy("risk_score")}>Risk {arrow("risk_score")}</button></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s) => (
                      <tr key={s.user_id}>
                        <td>
                          <div className="cs-who">
                            <div className={`cs-avatar cs-avatar--sm cs-avatar--${(s.risk_level || "none").toLowerCase()}`}>{initialsOf(nameOf(s))}</div>
                            <div><b>{nameOf(s)}</b><small>{s.email}</small></div>
                          </div>
                        </td>
                        <td className="num">{s.total_submissions}</td>
                        <td className="num">
                          <div className="cs-rate"><div className="cs-bar"><i style={{ width: `${successRate(s)}%` }} /></div><span>{successRate(s)}%</span></div>
                        </td>
                        <td>{s.common_error || <span className="cs-muted">None</span>}</td>
                        <td className="num"><div className="cs-risk-cell"><span className="cs-score">{s.risk_score ?? "–"}</span><RiskBadge level={s.risk_level} /></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {rows.length > 0 && (
              <div className="cs-pager">
                <span>Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, rows.length)} of {rows.length}</span>
                <div className="cs-pager__btns">
                  <button disabled={safePage === 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page">‹</button>
                  {pageButtons.map((p, i) => (
                    <span key={p} style={{ display: "contents" }}>
                      {i > 0 && p - pageButtons[i - 1] > 1 && <button disabled>…</button>}
                      <button className={p === safePage ? "is-on" : ""} onClick={() => setPage(p)} aria-current={p === safePage ? "page" : undefined}>{p}</button>
                    </span>
                  ))}
                  <button disabled={safePage === pages} onClick={() => setPage(safePage + 1)} aria-label="Next page">›</button>
                </div>
              </div>
            )}
          </div>

          <aside className="cs-card" aria-label="Needs attention">
            <div className="cs-card__head">
              <div><h2 className="cs-card__title">Needs attention</h2><p className="cs-card__sub">Highest risk scores right now</p></div>
            </div>
            {attention.length === 0 ? <div className="cs-empty"><b>Nobody is at high risk</b>Scores update after every code run.</div> : (
              <ul className="cs-list">
                {attention.map((s) => (
                  <li key={s.user_id}>
                    <div className="cs-avatar cs-avatar--sm cs-avatar--high">{initialsOf(nameOf(s))}</div>
                    <div className="grow"><b>{nameOf(s)}</b><small>{s.failed_runs} of {s.total_submissions} runs failed{s.common_error ? ` · mostly ${s.common_error.toLowerCase()}` : ""}</small></div>
                    <span className="cs-score" style={{ color: "var(--high)" }}>{s.risk_score}</span>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </section>

        <section className="cs-grid cs-grid--2">
          <div className="cs-card">
            <div className="cs-card__head"><div><h2 className="cs-card__title">Error types</h2><p className="cs-card__sub">Across every failed run</p></div></div>
            {errorDist.length === 0 ? <div className="cs-empty"><b>No errors yet</b></div> : (
              <>
                <div className="cs-bar" style={{ display: "flex", height: 12, marginBottom: 18 }}>
                  {errorDist.map((e) => <i key={e.error_type} style={{ flex: Number(e.count), background: ERR_COLOR[e.error_type] || "#9aa4bd", borderRadius: 0 }} />)}
                </div>
                <div className="cs-meter">
                  {errorDist.map((e) => (
                    <div key={e.error_type}>
                      <div className="cs-meter__row"><b><i className="cs-dot" style={{ background: ERR_COLOR[e.error_type] }} />{e.error_type}</b><span>{Number(e.count).toLocaleString()} · {Math.round((Number(e.count) / totalErr) * 100)}%</span></div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="cs-card">
            <div className="cs-card__head"><div><h2 className="cs-card__title">Languages</h2><p className="cs-card__sub">Code runs per language</p></div></div>
            {langData.length === 0 ? <div className="cs-empty"><b>No runs yet</b></div> : (
              <div className="cs-meter">
                {langData.map((l) => (
                  <div key={l.language}>
                    <div className="cs-meter__row"><b>{LANG_LABEL[l.language] || l.language}</b><span>{Number(l.count).toLocaleString()} runs</span></div>
                    <div className="cs-bar"><i style={{ width: `${(Number(l.count) / maxLang) * 100}%`, background: LANG_COLOR[l.language] || "#9aa4bd" }} /></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
