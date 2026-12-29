import { useId, type ReactNode } from 'react';
import type { Person } from '../lib/types';
import { lane, laneAt } from '../lib/track';
import { useGlide } from './bits';

const W = 340, H = 400, PAD = 6;
function Runner({ p, part, i, gap, moved }: { p: Person; part: number; i: number; gap: number; moved: boolean }) {
  const t = useGlide(part), l = lane(W, H, PAD, i, gap), at = laneAt(l, t), w = gap * 0.72;
  return (
    <g style={{ color: p.color }}>
      {t > 0.004 && <path d={l.path} pathLength={1} strokeDasharray={`${t} 2`} className="run" strokeWidth={w} />}
      {moved && <circle cx={at.x} cy={at.y} r={w * 0.72} className="pulse" />}
      <circle cx={at.x} cy={at.y} r={w * 0.62} className="head" />
      <circle cx={at.x} cy={at.y} r={w * 0.34} fill="currentColor" />
    </g>
  );
}
export function Track({ runners, children }: { runners: { p: Person; part: number; moved: boolean }[]; children: ReactNode }) {
  const id = useId(), n = Math.max(runners.length, 1), gap = n <= 3 ? 24 : n <= 5 ? 18 : n <= 7 ? 13 : 9.5;
  const out = lane(W, H, PAD, 0, gap), inn = lane(W, H, PAD, n - 1, gap);
  return (
    <div className="track">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={id}>
        <title id={id}>{runners.map(r => `${r.p.name}: ${Math.round(r.part * 100)}% of this week's goal`).join('. ')}</title>
        {Array.from({ length: n }, (_, i) => <path key={i} d={lane(W, H, PAD, i, gap).path} className="bed" strokeWidth={gap * 0.72} />)}
        <line x1={inn.cx + inn.r - gap / 2} x2={out.cx + out.r + gap / 2} y1={out.start} y2={out.start} className="line" />
        {runners.map((r, i) => <Runner key={r.p.id} {...r} i={i} gap={gap} />)}
      </svg>
      <div className="infield" style={{ inset: `${((PAD + gap * n) / H) * 100}% ${((PAD + gap * n) / W) * 100}%` }}>{children}</div>
    </div>
  );
}
