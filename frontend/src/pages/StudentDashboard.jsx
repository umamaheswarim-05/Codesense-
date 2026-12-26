import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authFetch } from "../auth";
import { AppNav, Loading, currentUser } from "../components/Shell";

const NAV = [{ label: "Editor", to: "/editor" }, { label: "Dashboard", to: "/dashboard" }];
const ERR_COLOR = { Syntax: "#e5484d", Runtime: "#7c5ce0", Logic: "#f0a020" };
const LANG_COLOR = { python: "#4f5bd5", java: "#f0a020", cpp: "#22a875", javascript: "#7c5ce0" };
const LANG_LABEL = { python: "Python", java: "Java", cpp: "C++", javascript: "JavaScript" };
const ERR_BADGE = { Syntax: "high", Runtime: "info", Logic: "medium" };

function timeAgo(d) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(d)) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export default function StudentDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [subs, setSubs] = useState([]);
  const [errs, setErrs] = useState([]);
  const [langs, setLangs] = useState([]);
  const [risk, setRisk] = useState(null);
  const [loading, setLoading] = useState(true);
  const user = currentUser();

  useEffect(() => {
    (async () => {
      try {
        const get = async (p) => { const r = await authFetch(`/api/dashboard/${p}`); return r.ok ? r.json() : null; };
        const [s, sub, err, lang, rk] = await Promise.all([get("stats"), get("submissions"), get("errors"), get("languages"), get("risk")]);
        setStats(s); setRisk(rk);
        setSubs(Array.isArray(sub) ? sub : []); setErrs(Array.isArray(err) ? err : []); setLangs(Array.isArray(lang) ? lang : []);
      } catch (e) { console.error("Dashboard fetch error:", e); } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return (<><AppNav links={NAV} active="Dashboard" /><Loading text="Loading your progress…" /></>);

  const fallback = stats ? Math.min(100, Math.round((stats.errors_detected / Math.max(stats.total_submissions, 1)) * 100)) : 0;
  const score = risk ? risk.risk_score : fallback;
  const level = risk ? risk.risk_level : fallback >= 60 ? "High" : fallback >= 30 ? "Medium" : "Low";
  const maxErr = Math.max(...errs.map((e) => Number(e.count)), 1);
  const maxLang = Math.max(...langs.map((l) => Number(l.count)), 1);
  const advice = { High: "Many runs are failing. Read each error message slowly and fix one problem at a time.", Medium: "You are getting there. Look at your most common error type below and practise it.", Low: "Great work. Your code runs cleanly most of the time." }[level];

  return (
    <>
      <AppNav links={NAV} active="Dashboard" />
      <main className="cs-page">
        <header className="cs-head">
          <div><h1>Hi {user.firstName || "there"}, here is your progress</h1><p>Your runs, errors and learning risk in one place.</p></div>
          <button className="cs-btn cs-btn--accent" onClick={() => navigate("/editor")}>Open editor</button>
        </header>

        {stats && (
          <section className="cs-grid cs-grid--stats">
            <div className="cs-stat"><div className="cs-stat__label">Total runs</div><div className="cs-stat__value">{stats.total_submissions}</div></div>
            <div className="cs-stat cs-stat--good"><div className="cs-stat__label">Successful</div><div className="cs-stat__value">{stats.successful_runs}</div></div>
            <div className="cs-stat cs-stat--high"><div className="cs-stat__label" title="Count of code runs that failed, not the number of unique error types">Errors</div><div className="cs-stat__value">{stats.errors_detected}</div></div>
            <div className="cs-stat"><div className="cs-stat__label">Success rate</div><div className="cs-stat__value">{stats.success_rate}%</div></div>
          </section>
        )}

        <section className={`cs-card cs-risk cs-risk--${level.toLowerCase()}`} style={{ marginBottom: 18 }}>
          <div className="cs-risk__num">{score}<small>/ 100</small></div>
          <div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <h2 className="cs-card__title">{risk ? "Learning risk score" : "Risk estimate (error rate)"}</h2>
              <span className={`cs-badge cs-badge--${level.toLowerCase()}`}>{level} risk</span>
            </div>
            <div className="cs-bar"><i style={{ width: `${score}%` }} /></div>
            <p className="cs-muted" style={{ margin: 0 }}>
              {risk ? advice : "Run some code and the model will score you."}
              {risk && risk.common_error ? ` Most common error: ${risk.common_error}.` : ""}
            </p>
          </div>
        </section>

        <section className="cs-grid cs-grid--2-1">
          <div className="cs-card cs-card--flush">
            <div className="cs-card__head"><h2 className="cs-card__title">Recent runs</h2></div>
            {subs.length === 0 ? <div className="cs-empty"><b>No runs yet</b>Open the editor and run your first program.</div> : (
              <div className="cs-tablewrap">
                <table className="cs-table">
                  <thead><tr><th>Language</th><th>Result</th><th>Error type</th><th className="num">When</th></tr></thead>
                  <tbody>
                    {subs.map((r) => (
                      <tr key={r.exec_id}>
                        <td><b>{LANG_LABEL[r.language] || r.language}</b></td>
                        <td><span className={`cs-badge cs-badge--${r.is_success ? "low" : "high"}`}>{r.is_success ? "Success" : "Failed"}</span></td>
                        <td>{r.error_type ? <span className={`cs-badge cs-badge--${ERR_BADGE[r.error_type] || "info"}`}>{r.error_type}</span> : <span className="cs-muted">None</span>}</td>
                        <td className="num cs-muted">{timeAgo(r.executed_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="cs-card">
            <div className="cs-card__head"><h2 className="cs-card__title">Error breakdown</h2></div>
            {errs.length === 0 ? <div className="cs-empty"><b>No errors</b>Nice and clean.</div> : (
              <div className="cs-meter">
                {errs.map((e) => (
                  <div key={e.error_type}>
                    <div className="cs-meter__row"><b>{e.error_type}</b><span>{e.count}</span></div>
                    <div className="cs-bar"><i style={{ width: `${(Number(e.count) / maxErr) * 100}%`, background: ERR_COLOR[e.error_type] || "#9aa4bd" }} /></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="cs-card">
          <div className="cs-card__head"><h2 className="cs-card__title">Languages you use</h2></div>
          {langs.length === 0 ? <div className="cs-empty"><b>No data yet</b></div> : (
            <div className="cs-meter">
              {langs.map((l) => (
                <div key={l.language}>
                  <div className="cs-meter__row"><b>{LANG_LABEL[l.language] || l.language}</b><span>{l.count} runs</span></div>
                  <div className="cs-bar"><i style={{ width: `${(Number(l.count) / maxLang) * 100}%`, background: LANG_COLOR[l.language] || "#9aa4bd" }} /></div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
