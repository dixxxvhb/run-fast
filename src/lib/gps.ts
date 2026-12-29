// Turns raw GPS points into a run: distance, moving time, splits, pace, climb, best efforts, and a route that's safe to share.
export type Pt = { lat: number; lon: number; ele: number | null; t: number; cad?: number; /** tracking was paused before this one */ brk?: boolean };
export type Line = [number, number][][];
export type Marks = Record<string, [number, number]>;
/** mile, pace in minutes a mile, feet above the sea */
export type Sample = [number, number, number | null];
export type Track = { line?: Line; marks?: Marks; shared: { line: Line; marks: Marks }; series: Sample[]; splits: [number, number, number | null][] };
export type RunData = { started: string; miles: number; minutes: number; elapsed: number; gain: number | null; high: number | null; steps: number | null; bests: Record<string, number>; mini: string; mine: string; track: Track };

export const MILE = 1609.344, FOOT = 0.3048;
export const EFFORTS: [string, string, number][] = [['half', 'Half mile', MILE / 2], ['1k', '1K', 1000], ['1mi', '1 mile', MILE], ['2mi', '2 miles', MILE * 2], ['5k', '5K', 5000], ['10k', '10K', 10000], ['15k', '15K', 15000], ['10mi', '10 miles', MILE * 10], ['hm', 'Half marathon', 21097.5], ['fm', 'Marathon', 42195]];
const rad = Math.PI / 180;
export const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const s = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(s)));
};
const STEP = 4, STOPPED = 0.6, TOO_FAST = 12, HIDE = 300; // metres, metres a second, metres a second, metres around home

type Walked = { p: Pt[]; d: number[]; moving: number[] };
/** Points that really moved, with distance and moving seconds so far. Standing still wanders a few metres, so a step under 4 m doesn't count yet. */
export function walk(raw: Pt[]): Walked {
  const p: Pt[] = [], d: number[] = [], moving: number[] = []; let odd = 0, brk = false;
  for (const x of raw) {
    if (!p.length) { p.push(x); d.push(0); moving.push(0); continue; }
    const a = p[p.length - 1], dt = x.t - a.t; brk ||= !!x.brk;
    if (dt <= 0) continue;
    const m = metres(a, x);
    if (brk) { p.push({ ...x, brk: true }); d.push(d[d.length - 1]); moving.push(moving[moving.length - 1]); brk = false; continue; }
    if (m / dt > TOO_FAST && ++odd < 5) continue; // a bad fix jumps away and back; five in a row is really somewhere else
    if (m / dt > TOO_FAST) { p.push({ ...x, brk: true }); d.push(d[d.length - 1]); moving.push(moving[moving.length - 1]); odd = 0; continue; }
    odd = 0;
    if (m < STEP) continue;
    p.push(x); d.push(d[d.length - 1] + m); moving.push(moving[moving.length - 1] + (m / dt >= STOPPED ? dt : Math.min(dt, m / STOPPED / 4)));
  }
  return { p, d, moving };
}
/** The value of `ys` where `xs` reaches x; both climb together. */
const at = (xs: number[], ys: number[], x: number) => {
  let lo = 0, hi = xs.length - 1; if (x <= xs[0]) return ys[0]; if (x >= xs[hi]) return ys[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  const w = xs[hi] - xs[lo]; return w ? ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / w : ys[hi];
};
function heights(p: Pt[], d: number[]): number[] | null {
  if (p.filter(x => x.ele !== null).length < p.length * 0.8) return null;
  let last = p.find(x => x.ele !== null)!.ele!; const e = p.map(x => (last = x.ele ?? last)), out: number[] = []; let a = 0, b = 0, sum = 0;
  for (let i = 0; i < p.length; i++) { // the average of 40 m either way: phone heights jitter
    while (b < p.length && d[b] <= d[i] + 40) sum += e[b++];
    while (d[a] < d[i] - 40) sum -= e[a++];
    out.push(sum / (b - a));
  }
  return out;
}
/** Climb adds up only once it's a real rise, so jitter on a flat road isn't a hill. */
const climb = (e: number[]) => { let low = e[0], top = e[0], sum = 0; for (const x of e) { if (x > top) top = x; if (top - x > 2 || x < low) { if (top - low >= 2) sum += top - low; low = top = x; } } return sum + (top - low >= 2 ? top - low : 0); };
/** Fastest time over a distance, clock running through stops, the way races are timed. */
function best(p: Pt[], d: number[], want: number): { s: number; end: number } | null {
  let r: { s: number; end: number } | null = null; const t = p.map(x => x.t);
  for (let j = 1, i = 0; j < p.length; j++) {
    if (d[j] < want) continue;
    while (i + 1 < j && d[j] - d[i + 1] >= want) i++;
    const from = d[j] - want, w = d[i + 1] - d[i], s = t[j] - (w ? t[i] + ((t[i + 1] - t[i]) * (from - d[i])) / w : t[i + 1]);
    if (!r || s < r.s) r = { s, end: j };
  }
  return r;
}
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;
function thin(l: Line, most: number): Line { const n = l.reduce((s, x) => s + x.length, 0), k = Math.max(1, Math.ceil(n / most)); return l.map(s => s.filter((_, i) => i % k === 0 || i === s.length - 1)); }
/** The route's shape in a 100 by 100 box, with nothing in it that says where it is. */
export function shape(l: Line): string {
  const all = l.flat(); if (all.length < 2) return '';
  const lat = all.map(x => x[0]), lon = all.map(x => x[1]), min = (n: number[]) => n.reduce((a, b) => Math.min(a, b)), max = (n: number[]) => n.reduce((a, b) => Math.max(a, b));
  const k = Math.cos(((min(lat) + max(lat)) / 2) * rad), w = (max(lon) - min(lon)) * k, h = max(lat) - min(lat), big = Math.max(w, h); if (!big) return '';
  const xy = ([a, o]: [number, number]) => `${Math.round(50 + (((o - min(lon)) * k - w / 2) / big) * 92)} ${Math.round(50 - ((a - min(lat) - h / 2) / big) * 92)}`;
  const out = thin(l, 90).filter(s => s.length > 1).map(s => 'M' + s.map(xy).join('L')).join(''); return out.length > 1200 ? '' : out;
}
export function summarize(raw: Pt[]): RunData | null {
  const pts = raw.filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon) && Math.abs(x.lat) <= 90 && Math.abs(x.lon) <= 180 && Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
  if (pts.length < 2) return null;
  const { p, d, moving } = walk(pts), total = d[d.length - 1] ?? 0, time = moving[moving.length - 1] ?? 0; if (total < 50 || time < 60 || total > 300 * MILE || time > 86400) return null;
  const e = heights(p, d), feet = (m: number) => Math.round(m / FOOT), mi = total / MILE;
  const splits: Track['splits'] = [];
  for (let k = 0; k < mi - 0.02; k++) { const a = k * MILE, b = Math.min(total, a + MILE); splits.push([Math.round(((b - a) / MILE) * 100) / 100, Math.round(at(d, moving, b) - at(d, moving, a)), e ? feet(at(d, e, b) - at(d, e, a)) : null]); }
  const n = Math.min(180, Math.max(20, Math.round(mi * 45))), w = Math.max(35, total / n);
  const series = Array.from({ length: n + 1 }, (_, i): Sample => { const x = (total * i) / n, a = Math.max(0, x - w), b = Math.min(total, x + w); return [Math.round((x / MILE) * 1000) / 1000, Math.min(60, Math.round(((at(d, moving, b) - at(d, moving, a)) / 60 / ((b - a) / MILE)) * 100) / 100), e ? feet(at(d, e, x)) : null]; });
  const bests: Record<string, number> = {}, marks: Marks = {};
  for (const [k, , m] of EFFORTS) { const b = best(p, d, m); if (b) { bests[k] = Math.round(b.s); marks[k] = [r5(p[b.end].lat), r5(p[b.end].lon)]; } }
  const line: Line = []; for (const x of p) { if (x.brk || !line.length) line.push([]); line[line.length - 1].push([r5(x.lat), r5(x.lon)]); }
  // Friends never see at least 190 m around where it started or ended, wherever in the run it passes through.
  // The hidden circle sits on a grid corner near home, not on home, so a pile of runs can't be used to find its middle.
  const corner = ({ lat, lon }: Pt) => { const a = Math.round(lat / 0.0014) * 0.0014, g = 0.0014 / Math.max(0.1, Math.cos(a * rad)); return { lat: a, lon: Math.round(lon / g) * g }; }, homes = [corner(p[0]), corner(p[p.length - 1])];
  const near = ([lat, lon]: [number, number]) => homes.some(h => metres(h, { lat, lon }) < HIDE);
  const open: Line = []; for (const s of line) { let on = false; for (const x of s) { if (near(x)) on = false; else { if (!on) open.push([]); open[open.length - 1].push(x); on = true; } } }
  const shared = thin(open.filter(s => s.length > 1), 700), cad = pts.filter(x => x.cad);
  // cadence in run files counts one foot, so steps are twice it
  const steps = cad.length > pts.length / 2 ? Math.round(pts.reduce((s, x, i) => (i && !x.brk && x.cad ? s + (x.cad * 2 * Math.min(10, x.t - pts[i - 1].t)) / 60 : s), 0)) : null;
  return { started: new Date(pts[0].t * 1000).toISOString(), miles: Math.round(mi * 100) / 100, minutes: Math.round((time / 60) * 100) / 100, elapsed: Math.min(864000, Math.round(pts[pts.length - 1].t - pts[0].t)), gain: e ? feet(climb(e)) : null, high: e ? feet(e.reduce((a, b) => Math.max(a, b))) : null, steps, bests, mini: shape(shared), mine: shape(line),
    track: { line: thin(line, 900), marks, shared: { line: shared, marks: Object.fromEntries(Object.entries(marks).filter(([, x]) => !near(x))) }, series, splits } };
}
/** A run file from Strava, Garmin or anything else that exports GPX. */
export function readGpx(text: string): { name: string; pts: Pt[] } {
  const x = new DOMParser().parseFromString(text, 'text/xml'), tag = (e: Element | Document, n: string) => [...e.getElementsByTagNameNS('*', n)];
  const pts: Pt[] = [];
  for (const seg of tag(x, 'trkseg')) tag(seg, 'trkpt').forEach((q, i) => {
    const t = Date.parse(tag(q, 'time')[0]?.textContent ?? '') / 1000, ele = parseFloat(tag(q, 'ele')[0]?.textContent ?? ''), cad = parseFloat(tag(q, 'cad')[0]?.textContent ?? '');
    if (Number.isFinite(t)) pts.push({ lat: parseFloat(q.getAttribute('lat') ?? ''), lon: parseFloat(q.getAttribute('lon') ?? ''), ele: Number.isFinite(ele) ? ele : null, t, ...(cad > 0 ? { cad } : {}), ...(i === 0 && pts.length ? { brk: true } : {}) });
  });
  const trk = tag(x, 'trk')[0]; return { name: (trk && [...trk.children].find(c => c.localName === 'name')?.textContent?.trim()) || '', pts };
}
/** The same run always gets the same id, so bringing a file in twice can't make two. */
export async function runId(who: string, started: string) {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${who}|${Date.parse(started)}`)))].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
export const partOfDay = (d: Date) => { const h = d.getHours(); return h < 4 || h >= 21 ? 'Night run' : h < 12 ? 'Morning run' : h < 17 ? 'Afternoon run' : 'Evening run'; };
