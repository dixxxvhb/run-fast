import { useId, useRef, useState, type PointerEvent } from 'react';
import type { Sample } from '../lib/gps';
import { monthName, monthOf, span } from '../lib/dates';
import { round1 } from '../lib/stats';

const W = 350;
/** Drag along a chart to read it. Up and down still scrolls the page. */
function useScrub(pick: (x: number) => void, clear?: () => void) {
  const on = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); pick(((e.clientX - r.left) / r.width) * W); };
  return { onPointerDown: on, onPointerMove: (e: PointerEvent<SVGSVGElement>) => { if (e.pointerType === 'mouse' || e.buttons) on(e); }, onPointerLeave: clear, onPointerCancel: clear };
}
const TOPS = [2, 4, 6, 10, 20, 30, 40, 60, 80, 100, 150, 200, 300, 500, 1000, 2000];
export function WeekLine({ weeks, at, onPick }: { weeks: { w: string; mi: number }[]; at: number; onPick: (i: number) => void }) {
  const H = 192, L = 10, R = 292, T = 14, B = 158, top = TOPS.find(t => t >= Math.max(...weeks.map(w => w.mi))) ?? 5000;
  const x = (i: number) => L + ((R - L) * i) / (weeks.length - 1), y = (n: number) => B - ((B - T) * n) / top;
  const scrub = useScrub(px => onPick(Math.max(0, Math.min(weeks.length - 1, Math.round(((px - L) / (R - L)) * (weeks.length - 1))))));
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} {...scrub} role="img" aria-label={`Miles a week. ${weeks.map(w => `${span(w.w)}: ${round1(w.mi)}`).join('. ')}`}>
      {[0, top / 2, top].map(t => <g key={t}><line x1={L} x2={R} y1={y(t)} y2={y(t)} className="grid" /><text x={R + 14} y={y(t) + 5}>{t} mi</text></g>)}
      <path d={`M${weeks.map((w, i) => `${x(i)} ${y(w.mi)}`).join('L')}V${B}H${L}Z`} className="under" />
      <line x1={x(at)} x2={x(at)} y1={T} y2={B} className="cursor" />
      <path d={`M${weeks.map((w, i) => `${x(i)} ${y(w.mi)}`).join('L')}`} className="stroke" />
      {weeks.map((w, i) => <circle key={w.w} cx={x(i)} cy={y(w.mi)} r={i === at ? 7 : 4.5} className={i === at ? 'pt on' : 'pt'} />)}
      {weeks.map((w, i) => i > 0 && monthOf(w.w) !== monthOf(weeks[i - 1].w) && i < weeks.length ? <text key={w.w} x={Math.min(x(i), R - 8)} y={H - 8} textAnchor="middle">{monthName(monthOf(w.w), false)}</text> : null)}
    </svg>
  );
}
const step = (range: number, most: number, of: number[]) => of.find(s => range / s <= most) ?? of[of.length - 1];
/** A filled line along the run. `back` is the hills drawn quietly behind it. */
export function Along({ series, value, lo, hi, every, label, read, back, plain }: { series: Sample[]; value: (s: Sample) => number; lo: number; hi: number; every: number; label: (n: number) => string; read: (s: Sample) => string; back?: boolean; plain?: boolean }) {
  const H = 250, L = 52, R = W - 2, T = 8, B = 214, id = useId(), [i, setI] = useState<number | null>(null), end = series[series.length - 1][0];
  const x = (m: number) => L + ((R - L) * m) / end, clamp = (n: number) => Math.max(0, Math.min(1, n)), y = (n: number) => B - (B - T) * clamp((n - lo) / (hi - lo));
  const area = (f: (s: Sample) => number) => `M${L} ${B}L${series.map(s => `${x(s[0]).toFixed(1)} ${f(s).toFixed(1)}`).join('L')}L${R} ${B}Z`;
  const ele = series.map(s => s[2] ?? 0), low = Math.min(...ele), rise = Math.max(...ele) - low;
  const scrub = useScrub(px => setI(Math.max(0, Math.min(series.length - 1, Math.round(((px - L) / (R - L)) * (series.length - 1))))), () => setI(null));
  const ticks: number[] = []; for (let t = Math.min(lo, hi) + every; t < Math.max(lo, hi) - every * 0.2; t += every) ticks.push(t);
  const mi = step(end, 7, [0.1, 0.25, 0.5, 1, 2, 5, 10]), marks: number[] = []; for (let m = mi; m < end - mi * 0.3; m += mi) marks.push(Math.round(m * 100) / 100);
  return (
    <>
      <p className="read" id={id}>{i === null ? <span className="soft">Drag along it to read any point</span> : read(series[i])}</p>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} {...scrub} role="img" aria-labelledby={id}>
        {back && rise > 0 && <path d={area(s => B - (B - T) * 0.92 * (((s[2] ?? 0) - low) / rise))} className="hills" />}
        <path d={area(s => y(value(s)))} className={plain ? 'hills solid' : 'fill'} />
        {ticks.map(t => <g key={t}><line x1={L} x2={R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 8} y={y(t) + 5} textAnchor="end">{label(t)}</text></g>)}
        {marks.map(m => <g key={m}><line x1={x(m)} x2={x(m)} y1={T} y2={B} className="grid" /><text x={x(m)} y={B + 22} textAnchor="middle">{m}</text></g>)}
        <text x={L - 8} y={B + 22} textAnchor="end">mi</text><line x1={L} x2={R} y1={B} y2={B} className="axis" />
        {i !== null && <><line x1={x(series[i][0])} x2={x(series[i][0])} y1={T} y2={B} className="cursor" /><circle cx={x(series[i][0])} cy={y(value(series[i]))} r={6} className="pt on" /></>}
      </svg>
    </>
  );
}
export { step };
