import { useState } from "react";
import { authFetch } from "../../auth";
import { AnswerBox, DonutCard, MetricRows, ParamChips, RiskPill, Stage, riskSegments } from "./parts";
import { MODEL_KEYS, MODEL_LABELS, fmtDelta, overallAnswer, studentsChangedByTuning } from "./insights";

const API = "/api/developer";

export default function OverallComparison() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tuned, setTuned] = useState(false);
  const [showTable, setShowTable] = useState(false);

  const run = async () => {
    setError(""); setLoading(true); setData(null); setTuned(false); setShowTable(false);
    try {
      const res = await authFetch(`${API}/compare-all`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to compare all students");
      setData(body);
    } catch (err) {
      if (err.message !== "Session expired") setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const compared = data ? data.students.filter((st) => st.results) : [];
  const hasModels = data && data.models && compared.length > 0;

  const cards = (stage) => (
    <>
      {MODEL_KEYS.map((k) => (
        <DonutCard
          key={k}
          title={MODEL_LABELS[k]}
          badge={stage === "before" ? "" : "Tuned"}
          badgeTone={stage === "before" ? "neutral" : "good"}
          segments={riskSegments(data.summary[stage][k])}
          legendText={(s) => `${s.value} student${s.value === 1 ? "" : "s"}`}
          centre={{ top: compared.length, bottom: "students" }}
          footer={
            <>
              <MetricRows m={data.models[k][stage]} />
              {stage === "after" && <ParamChips params={data.models[k].best_params} />}
            </>
          }
        />
      ))}
    </>
  );

  const kmeansCards = () => (
    <>
      <DonutCard
        title="K-Means"
        badge=""
        badgeTone="info"
        segments={riskSegments(data.summary.kmeans)}
        legendText={(s) => `${s.value} student${s.value === 1 ? "" : "s"}`}
        centre={{ top: compared.length, bottom: "students" }}
        footer={<p className="dv-foot-text">Unsupervised: tuning does not apply. Groups named by average error rate (High-error group = High).</p>}
      />
    </>
  );

  return (
    <section className="dv-card" id="overall">
      <header className="dv-card__head">
        <div>
          <h2 className="dv-card__title">All students comparison</h2>
          <p className="dv-card__sub">How many students each algorithm puts in High, Medium and Low risk, before and after tuning.</p>
        </div>
        <button className="dv-btn dv-btn--primary" onClick={run} disabled={loading}>{loading ? "Comparing..." : "▶ Compare all students"}</button>
      </header>
      {error && <div className="dv-error" role="alert">⚠ {error}</div>}

      {data && !hasModels && (
        <div className="dv-empty">No student has run any code yet, so there is nothing to compare. Ask students to run some code first.</div>
      )}

      {hasModels && (
        <div className="dv-results">
          <div className="dv-kpis">
            <div><span>Students</span><b>{data.students.length}</b></div>
            <div><span>Compared</span><b>{compared.length}</b></div>
            <div><span>Algorithms</span><b>4</b></div>
          </div>

          <Stage
            tone="before" step="1" title="Before hyper-tuning"
            subtitle="Default settings: how many students fall in each risk level, per algorithm."
            answer={(() => {
              const a = overallAnswer(data, "before");
              return <AnswerBox level={a.level} headline={a.headline} lines={a.lines} badge="· before tuning" />;
            })()}
          >
            {cards("before")}
          </Stage>

          {!tuned ? (
            <button className="dv-btn dv-btn--tune" onClick={() => setTuned(true)}>Apply hyper-parameter tuning</button>
          ) : (
            <>
              <Stage
                tone="after" step="2" title="After hyper-tuning"
                subtitle="Same students, models re-run with their best grid-search settings."
                answer={(() => {
                  const a = overallAnswer(data, "after");
                  const n = studentsChangedByTuning(data);
                  const lines = [...a.lines];
                  lines.push(n ? `Tuning changed the label for ${n} of ${a.total} students (for at least one model).` : "Tuning did not change any student's label.");
                  return <AnswerBox level={a.level} headline={a.headline} lines={lines} badge="· after tuning" />;
                })()}
              >
                {cards("after")}
              </Stage>

              <div className="dv-tablewrap">
                <table className="dv-table dv-table--compact">
                  <thead>
                    <tr><th>Algorithm</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1-score</th></tr>
                  </thead>
                  <tbody>
                    {MODEL_KEYS.map((k) => (
                      <tr key={k}>
                        <td><strong>{MODEL_LABELS[k]}</strong></td>
                        {["accuracy", "precision", "recall", "f1_score"].map((f) => {
                          const d = fmtDelta(data.models[k].before[f], data.models[k].after[f]);
                          return (
                            <td key={f}>
                              {data.models[k].before[f]}% → <strong>{data.models[k].after[f]}%</strong>{" "}
                              <em className={`dv-delta__tag dv-delta__tag--${d.tone}`}>{d.text}</em>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button className="dv-btn dv-btn--ghost" onClick={() => setTuned(false)}>▲ Hide tuned results</button>
            </>
          )}

          <Stage
            tone="cluster" step="K" title="K-Means clustering"
            subtitle="Unsupervised grouping of the same students by error rate, shown separately from the classification models."
          >
            {kmeansCards()}
          </Stage>

          <button className="dv-btn dv-btn--wide" onClick={() => setShowTable((v) => !v)}>
            {showTable ? "▲ Hide detailed comparison" : `▼ Show detailed comparison (${data.students.length} students)`}
          </button>

          {showTable && (
            <div className="dv-tablewrap">
              <table className="dv-table">
                <thead>
                  <tr>
                    <th>Student</th><th>Runs</th><th>Error rate</th>
                    {MODEL_KEYS.map((k) => <th key={k}>{MODEL_LABELS[k]}</th>)}
                    <th>K-Means group</th><th>Agree?</th>
                  </tr>
                </thead>
                <tbody>
                  {data.students.map((st) => {
                    const r = st.results;
                    const after = r && MODEL_KEYS.map((k) => r[k].after.risk_level);
                    const agree = r && after.every((l) => l === after[0]);
                    return (
                      <tr key={st.user_id}>
                        <td><strong>{st.name}</strong><div className="dv-muted-sm">{st.email}</div></td>
                        <td>{st.total_submissions}</td>
                        <td>{r ? `${st.error_rate}%` : "—"}</td>
                        {r ? (
                          <>
                            {MODEL_KEYS.map((k) => (
                              <td key={k}>
                                <RiskPill level={r[k].after.risk_level} />
                                {r[k].before.risk_level !== r[k].after.risk_level && <div className="dv-muted-sm">was {r[k].before.risk_level}</div>}
                              </td>
                            ))}
                            <td>{r.kmeans}</td>
                            <td className={agree ? "dv-yes" : "dv-differ"}>{agree ? "✓ Yes" : "≠ Differ"}</td>
                          </>
                        ) : (
                          <td colSpan={5} className="dv-muted-sm">No submissions yet - nothing to compare</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="dv-foot-text">Risk levels shown are the tuned (after) predictions; "was …" marks a label that tuning changed.</p>
            </div>
          )}


        </div>
      )}
    </section>
  );
}
