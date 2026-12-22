/**
 * Segmented 0–120 % gauge: red → amber → green, then amber → red past 100 % (overload).
 * Pure SVG so it renders instantly and animates the needle with CSS.
 */
const SEGMENTS = 24; // 5 % each
const START = 210; // degrees, math orientation (0 = right, CCW positive)
const SWEEP = 240;
const MAX = 120;

const STOPS: [number, string][] = [
  [0, "#e5372b"],
  [12, "#ef6a2a"],
  [25, "#f59e2b"],
  [38, "#f5c42b"],
  [50, "#b5d334"],
  [62, "#6fcf3c"],
  [80, "#3dbb3a"],
  [96, "#5cbf3a"],
  [104, "#d9c22b"],
  [110, "#f08a2a"],
  [120, "#e5372b"],
];

function lerpColor(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(",")})`;
}

function colorAt(v: number) {
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [x0, c0] = STOPS[i - 1];
      const [x1, c1] = STOPS[i];
      return lerpColor(c0, c1, (v - x0) / (x1 - x0));
    }
  }
  return STOPS[STOPS.length - 1][1];
}

const angleOf = (v: number) => START - (Math.min(Math.max(v, 0), MAX) / MAX) * SWEEP;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function PowerGauge({ percent }: { percent: number }) {
  const cx = 150;
  const cy = 128;
  const r = 92;
  const pt = (deg: number, radius = r) => [cx + radius * Math.cos(rad(deg)), cy - radius * Math.sin(rad(deg))] as const;

  const segs = Array.from({ length: SEGMENTS }, (_, i) => {
    const v0 = (i * MAX) / SEGMENTS;
    const v1 = ((i + 1) * MAX) / SEGMENTS;
    const a0 = angleOf(v0) - 0.9;
    const a1 = angleOf(v1) + 0.9;
    const [x0, y0] = pt(a0);
    const [x1, y1] = pt(a1);
    const active = percent >= v0;
    return (
      <path
        key={i}
        d={`M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`}
        stroke={colorAt((v0 + v1) / 2)}
        strokeOpacity={active ? 1 : 0.85}
        strokeWidth={active && percent < v1 && percent > 0 ? 24 : 20}
        fill="none"
      />
    );
  });

  const labels = [0, 20, 40, 60, 80, 100, 120].map((v) => {
    const [x, y] = pt(angleOf(v), r + 26);
    return (
      <text key={v} x={x} y={y} fontSize="11" style={{ fill: "var(--color-muted)" }} textAnchor="middle" dominantBaseline="middle">
        {v}%
      </text>
    );
  });
  const [ox, oy] = pt(angleOf(120), r + 26);

  const needleDeg = -angleOf(percent); // SVG rotate is clockwise
  const display = percent >= 100 ? percent.toFixed(1) : percent.toFixed(2);

  return (
    <svg viewBox="0 0 300 240" className="mx-auto w-full max-w-[320px]" role="img" aria-label={`Output ${display}% of rated capacity`}>
      {segs}
      {labels}
      <text x={ox + 6} y={oy + 17} fontSize="11" fill="#e5372b" textAnchor="middle" fontWeight={600}>
        Overload
      </text>
      <g style={{ transform: `rotate(${needleDeg}deg)`, transformOrigin: `${cx}px ${cy}px`, transition: "transform 700ms cubic-bezier(.2,.8,.2,1)" }}>
        <path d={`M ${cx - 4} ${cy} L ${cx + r - 30} ${cy - 1.2} L ${cx + r - 30} ${cy + 1.2} Z`} style={{ fill: "var(--color-ink)" }} />
        <path d={`M ${cx} ${cy - 4.5} L ${cx + r - 30} ${cy} L ${cx} ${cy + 4.5} Z`} style={{ fill: "var(--color-ink)" }} />
      </g>
      <circle cx={cx} cy={cy} r={5} style={{ fill: "var(--color-ink)" }} />
      <text x={cx} y={cy + 48} fontSize="30" fontWeight={500} style={{ fill: "var(--color-ink)" }} textAnchor="middle" className="tnum">
        {display}%
      </text>
    </svg>
  );
}
