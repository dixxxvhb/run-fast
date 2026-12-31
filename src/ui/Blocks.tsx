import type { Session } from '../lib/coach';
const TALL = { warm: 26, cool: 26, walk: 26, run: 74, steady: 90, fast: 100 };
/** The shape of a run: tall is running, low is walking, wide is long. `at` is how far along she is, 0 to 1. */
export function Blocks({ s, at }: { s: Session; at?: number }) {
  let l = s.segs;
  if (s.miles !== null) { // no set end, so it draws about as many as it will take
    l = [...s.segs]; let t = l.reduce((a, x) => a + x.s, 0);
    while (t < s.mins * 60) { const r = s.run || s.mins * 60 - t; l.push({ k: 'run', s: r }); t += r; if (s.walk && t < s.mins * 60) { l.push({ k: 'walk', s: s.walk }); t += s.walk; } }
  }
  const sum = l.reduce((a, x) => a + x.s, 0); let t = 0;
  return <div className="blocks" aria-hidden>{l.map((x, i) => { const from = t / sum; t += x.s; const past = at === undefined || at >= t / sum || (at > from && x.k !== 'walk' && at - from > (t / sum - from) / 2); return <i key={i} className={`${x.k} ${past ? '' : 'later'}`} style={{ flexGrow: x.s, height: `${TALL[x.k]}%` }} />; })}</div>;
}
