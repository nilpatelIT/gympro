// A tiny trend line for stat cards. Decorative: the number next to it carries the meaning.
export default function Sparkline({ data }) {
  if (!data || data.length < 2 || data.every((v) => v === 0)) return null;
  const w = 120;
  const h = 32;
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 3 - (v / max) * (h - 8)}`).join(" ");
  const last = pts.split(" ").pop().split(",");
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="3" fill="var(--accent)" />
    </svg>
  );
}