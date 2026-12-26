import DonutChart from "./DonutChart";
import { RISK_COLORS, RISK_LEVELS } from "./insights";

/** One stage of a comparison ("Before tuning" / "After tuning"): title, chart cards, then the answer. */
export function Stage({ tone, step, title, subtitle, children, answer }) {
  return (
    <section className={`dv-stage dv-stage--${tone}`}>
      <header className="dv-stage__head">
        <span className="dv-stage__step">{step}</span>
        <div>
          <h3 className="dv-stage__title">{title}</h3>
          <p className="dv-stage__sub">{subtitle}</p>
        </div>
      </header>
      <div className="dv-grid">{children}</div>
      {answer}
    </section>
  );
}

/** The answer that sits directly below a chart row. */
export function AnswerBox({ level, headline, lines, badge }) {
  return (
    <div className={`dv-answer dv-answer--${level || "None"}`}>
      <div className="dv-answer__label">Answer {badge}</div>
      <div className="dv-answer__headline">{headline}</div>
      <ul className="dv-answer__list">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
}

export function NoteBox({ title, children }) {
  return (
    <aside className="dv-note">
      <div className="dv-note__title"><span aria-hidden="true">ⓘ</span> {title}</div>
      <div className="dv-note__body">{children}</div>
    </aside>
  );
}

export function Legend({ items }) {
  return (
    <ul className="dv-legend">
      {items.map((it) => (
        <li key={it.label}>
          <i style={{ background: it.color }} />
          <span>{it.label}</span>
          <b>{it.text}</b>
        </li>
      ))}
    </ul>
  );
}

/** Card with a donut + legend + footer for one model. */
export function DonutCard({ title, badge, badgeTone, segments, centre, legendText, footer }) {
  return (
    <article className="dv-donut-card">
      <header className="dv-donut-card__head">
        <h4>{title}</h4>
        {badge && <span className={`dv-chip dv-chip--${badgeTone || "neutral"}`}>{badge}</span>}
      </header>
      <DonutChart segments={segments} centre={centre} label={`${title}: ${segments.map((s) => `${s.label} ${s.value}`).join(", ")}`} />
      <Legend items={segments.map((s) => ({ label: s.label, color: s.color, text: legendText ? legendText(s) : s.value }))} />
      {footer && <div className="dv-donut-card__foot">{footer}</div>}
    </article>
  );
}

export const riskSegments = (counts, unit = "") =>
  RISK_LEVELS.map((l) => ({ label: l, value: counts[l] || 0, color: RISK_COLORS[l], unit }));

export function MetricRows({ m }) {
  return (
    <dl className="dv-metrics">
      <div><dt>Accuracy</dt><dd>{m.accuracy}%</dd></div>
      <div><dt>Precision</dt><dd>{m.precision}%</dd></div>
      <div><dt>Recall</dt><dd>{m.recall}%</dd></div>
      <div><dt>F1-score</dt><dd>{m.f1_score}%</dd></div>
    </dl>
  );
}

export function ParamChips({ params }) {
  return (
    <div className="dv-params">
      <span className="dv-params__label">Tuned settings</span>
      {Object.entries(params).map(([k, v]) => (
        <code key={k}>{k.replace(/_/g, " ")} = {v === null ? "None" : String(v)}</code>
      ))}
    </div>
  );
}

export function RiskPill({ level }) {
  return <span className={`dv-pill dv-pill--${level}`}>{level}</span>;
}
