import { useEffect, useState } from "react";

/**
 * Dependency-free animated donut chart (SVG).
 * segments = [{ label, value, color }]   centre = { top, bottom } (small text inside the ring)
 */
export default function DonutChart({ segments, size = 176, thickness = 24, centre, label }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const visible = segments.filter((s) => s.value > 0);
  const gap = visible.length > 1 ? 3 : 0;
  let offset = 0;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width="100%"
      style={{ maxWidth: size, display: "block", margin: "0 auto" }}
      role="img"
      aria-label={label || segments.map((s) => `${s.label} ${s.value}`).join(", ")}
    >
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--dv-track)" strokeWidth={thickness} />
      {total > 0 && (
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {visible.map((s) => {
            const len = (s.value / total) * c;
            const dash = Math.max(len - gap, 0.5);
            const el = (
              <circle
                key={s.label}
                cx={size / 2} cy={size / 2} r={r} fill="none"
                stroke={s.color} strokeWidth={thickness}
                strokeLinecap="butt"
                strokeDasharray={ready ? `${dash} ${c - dash}` : `0 ${c}`}
                strokeDashoffset={-offset}
                style={{ transition: "stroke-dasharray .9s cubic-bezier(.22,.8,.2,1)" }}
              />
            );
            offset += len;
            return el;
          })}
        </g>
      )}
      {centre && (
        <g textAnchor="middle">
          <text x="50%" y={centre.bottom ? "47%" : "52%"} fontSize={size * 0.15} fontWeight="750" fill="var(--dv-ink)">{centre.top}</text>
          {centre.bottom && <text x="50%" y="62%" fontSize={size * 0.075} fontWeight="600" fill="var(--dv-muted)" letterSpacing=".4">{centre.bottom}</text>}
        </g>
      )}
    </svg>
  );
}
