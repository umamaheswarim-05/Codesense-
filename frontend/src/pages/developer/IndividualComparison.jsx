import { useEffect, useState } from "react";
import { authFetch } from "../../auth";
import { AnswerBox, DonutCard, MetricRows, ParamChips, Stage, riskSegments } from "./parts";
import { KMEANS_COLORS, MODEL_KEYS, MODEL_LABELS, changedModels, fmtDelta, individualAnswer } from "./insights";

const API = "/api/developer";

export default function IndividualComparison() {
  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);       // { stats, name, models, kmeans, data_note }
  const [tuned, setTuned] = useState(false);    // stage 2 (after tuning) visible?

  useEffect(() => {
    (async () => {
      try {
        const res = await authFetch(`${API}/students`);
        if (!res.ok) throw new Error("Failed to fetch students");
        setStudents(await res.json());
      } catch (err) {
        if (err.message !== "Session expired") setError("Could not load the student list.");
      }
    })();
  }, []);

  const run = async () => {
    if (!selected) return setError("Please select a student first.");
    setError(""); setLoading(true); setData(null); setTuned(false);
    try {
      const statsRes = await authFetch(`${API}/student-stats/${selected}`);
      if (!statsRes.ok) throw new Error("Failed to fetch student stats");
      const stats = await statsRes.json();
      if (stats.total_submissions === 0) {
        throw new Error("This student has not run any code yet, so there is nothing to compare");
      }
      const res = await authFetch(`${API}/compare`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(stats),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to run the comparison");
      const st = students.find((s) => String(s.user_id) === String(selected));
      setData({ ...body, stats, name: st ? `${st.first_name} ${st.last_name}`.trim() : "" });
    } catch (err) {
      if (err.message !== "Session expired") setError(err.message || "Something went wrong while running the comparison.");
    } finally {
      setLoading(false);
    }
  };

  const stats = data && data.stats;
  const errRate = stats && stats.total_submissions ? Math.round((stats.failed_runs / stats.total_submissions) * 1000) / 10 : 0;
  const changed = data ? changedModels(data.models) : [];

  const cards = (stage) => data && (
    <>
      {MODEL_KEYS.map((k) => {
        const m = data.models[k][stage];
        return (
          <DonutCard
            key={k}
            title={MODEL_LABELS[k]}
            badge=""
            badgeTone={stage === "before" ? "neutral" : "good"}
            segments={riskSegments(m.probabilities)}
            legendText={(s) => `${s.value}%`}
            centre={{ top: m.risk_level, bottom: `${m.confidence}% sure` }}
            footer={
              <>
                <MetricRows m={m} />
                {stage === "after" && <ParamChips params={data.models[k].best_params} />}
              </>
            }
          />
        );
      })}
    </>
  );

  const kmeansCards = () => (
    <>
      {data.kmeans && !data.kmeans.error && (
        <DonutCard
          title="K-Means"
          badge={`k = ${data.kmeans.k}`}
          badgeTone="info"
          segments={data.kmeans.profile.map((p) => ({ label: p.label.replace("-error group", ""), value: p.students, color: KMEANS_COLORS[p.label] }))}
          legendText={(s) => `${s.value} students`}
          centre={{ top: data.kmeans.cluster_label.replace("-error group", ""), bottom: "group" }}
          footer={
            <dl className="dv-metrics">
              <div><dt>Cluster avg error</dt><dd>{data.kmeans.cluster ? data.kmeans.cluster.avg_error_rate : "-"}%</dd></div>
              <div><dt>Silhouette</dt><dd>{data.kmeans.silhouette}</dd></div>
              <div><dt>Learning type</dt><dd>unsupervised</dd></div>
            </dl>
          }
        />
      )}
    </>
  );

  return (
    <section className="dv-card" id="individual">
      <header className="dv-card__head">
        <div>
          <h2 className="dv-card__title">Individual student comparison</h2>
          <p className="dv-card__sub">Pick one student and see how every algorithm rates their risk, before and after hyper-parameter tuning.</p>
        </div>
      </header>

      <div className="dv-toolbar">
        <select className="dv-select" value={selected} onChange={(e) => setSelected(e.target.value)} aria-label="Select a student">
          <option value="">Select a student...</option>
          {students.map((st) => (
            <option key={st.user_id} value={st.user_id}>{st.first_name} {st.last_name} ({st.email})</option>
          ))}
        </select>
        <button className="dv-btn dv-btn--primary" onClick={run} disabled={loading}>{loading ? "Running..." : "▶ Run comparison"}</button>
      </div>
      {error && <div className="dv-error" role="alert">⚠ {error}</div>}

      {data && (
        <div className="dv-results">
          <div className="dv-kpis">
            <div><span>Student</span><b>{data.name || "-"}</b></div>
            <div><span>Total runs</span><b>{stats.total_submissions}</b></div>
            <div><span>Successful</span><b>{stats.successful_runs}</b></div>
            <div><span>Failed</span><b>{stats.failed_runs}</b></div>
            <div><span>Error rate</span><b>{errRate}%</b></div>
            <div><span>Error types</span><b>{stats.distinct_error_types}</b></div>
          </div>

          <Stage
            tone="before" step="1" title="Before hyper-tuning"
            subtitle="Every model uses its default library settings."
            answer={(() => {
              const a = individualAnswer(data.name, data.models, "before");
              return <AnswerBox level={a.level} headline={a.headline} lines={a.lines} badge="· before tuning" />;
            })()}
          >
            {cards("before")}
          </Stage>

          {!tuned ? (
            <button className="dv-btn dv-btn--tune" onClick={() => setTuned(true)}>
              ⚙ Apply hyper-parameter tuning <small>GridSearchCV · see the new chart</small>
            </button>
          ) : (
            <>
              <Stage
                tone="after" step="2" title="After hyper-tuning"
                subtitle="Best settings found by GridSearchCV (nested cross-validation, no data leakage)."
                answer={(() => {
                  const a = individualAnswer(data.name, data.models, "after");
                  const lines = [...a.lines];
                  lines.splice(2, 0, changed.length
                    ? `Tuning changed ${changed.length} prediction${changed.length > 1 ? "s" : ""}: ${changed.map((c) => `${c.label} ${c.from} → ${c.to}`).join(", ")}.`
                    : "Tuning did not change any model's prediction for this student.");
                  return <AnswerBox level={a.level} headline={a.headline} lines={lines} badge="· after tuning" />;
                })()}
              >
                {cards("after")}
              </Stage>

              <div className="dv-delta">
                <div className="dv-delta__title">What tuning changed (cross-validated F1-score)</div>
                <div className="dv-delta__row">
                  {MODEL_KEYS.map((k) => {
                    const d = fmtDelta(data.models[k].before.f1_score, data.models[k].after.f1_score);
                    return (
                      <div key={k} className="dv-delta__item">
                        <span>{MODEL_LABELS[k]}</span>
                        <b>{data.models[k].before.f1_score}% → {data.models[k].after.f1_score}%</b>
                        <em className={`dv-delta__tag dv-delta__tag--${d.tone}`}>{d.text}</em>
                      </div>
                    );
                  })}
                </div>
              </div>
              <button className="dv-btn dv-btn--ghost" onClick={() => setTuned(false)}>▲ Hide tuned results</button>
            </>
          )}

          {data.kmeans && !data.kmeans.error && (
            <Stage
              tone="cluster" step="K" title="K-Means clustering"
              subtitle="Unsupervised grouping by error rate, shown separately from the classification models."
            >
              {kmeansCards()}
            </Stage>
          )}
        </div>
      )}
    </section>
  );
}
