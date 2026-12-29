import { describe, expect, it } from 'vitest';
import { MILE, metres, runId, shape, summarize, type Pt } from './gps';

const LAT = 28.5, LON = -81.4, M = 1 / 111195; // one metre north, in degrees
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
/** Straight north, one fix a second. `at` gives metres and height for each second. */
const make = (secs: number, at: (s: number) => [number, number], jitter = 0): Pt[] => Array.from({ length: secs + 1 }, (_, s) => { const [m, ele] = at(s); return { lat: LAT + (m + rnd() * jitter) * M, lon: LON + (rnd() * jitter * M) / Math.cos(LAT * Math.PI / 180), ele, t: 1_800_000_000 + s }; });

describe('reading a run from GPS', () => {
  it('a steady 3 m/s hour: distance, time, pace, splits and bests agree', () => {
    const r = summarize(make(3600, s => [s * 3, 30]))!;
    expect(r.miles).toBeCloseTo((3600 * 3) / MILE, 1); expect(r.minutes).toBeCloseTo(60, 1);
    expect(r.track.splits.length).toBe(7); expect(r.track.splits[0][1]).toBeCloseTo(MILE / 3, -1);
    expect(r.bests['5k']).toBeCloseTo(5000 / 3, -1); expect(r.bests['10k']).toBeCloseTo(10000 / 3, -1); expect(r.bests.hm).toBeUndefined();
    expect(r.gain).toBe(0);
  });
  it('GPS wobble adds almost nothing to the distance', () => {
    const r = summarize(make(1800, s => [s * 3, 30], 3))!;
    expect(r.miles / ((1800 * 3) / MILE)).toBeGreaterThan(0.98); expect(r.miles / ((1800 * 3) / MILE)).toBeLessThan(1.04);
  });
  it('a five minute stop counts in the whole time, not the moving time', () => {
    const r = summarize(make(1500, s => [s < 600 ? s * 3 : s < 900 ? 1800 : 1800 + (s - 900) * 3, 30]))!;
    expect(r.elapsed).toBe(1500); expect(r.minutes).toBeGreaterThan(19.8); expect(r.minutes).toBeLessThan(20.6);
  });
  it('one wild fix does not add a mile, and a pause does not draw a line', () => {
    const p = make(1200, s => [s * 3, 30]); p[500] = { ...p[500], lat: p[500].lat + 0.02 };
    expect(summarize(p)!.miles).toBeCloseTo(3600 / MILE, 1);
    const q = [...make(600, s => [s * 3, 30]), ...make(600, s => [5000 + s * 3, 30]).map((x, i) => ({ ...x, t: x.t + 900, ...(i ? {} : { brk: true }) }))], r = summarize(q)!;
    expect(r.miles).toBeCloseTo(3600 / MILE, 1); expect(r.track.line!.length).toBe(2);
  });
  it('climbs a hill once, and ignores a jittery flat road', () => {
    const hill = summarize(make(1800, s => [s * 3, 30 + 30 * Math.sin(Math.PI * s / 1800)]))!; expect(hill.gain! / (30 / 0.3048)).toBeGreaterThan(0.93); expect(hill.gain! / (30 / 0.3048)).toBeLessThan(1.05);
    expect(summarize(make(1800, s => [s * 3, 30 + rnd() * 3]))!.gain).toBeLessThan(15);
    expect(summarize(make(600, s => [s * 3, 0]).map(x => ({ ...x, ele: null })))!.gain).toBeNull();
  });
  it('a fast mile inside a slow run is found', () => {
    const r = summarize(make(2600, s => [s < 1000 ? s * 2 : s < 1500 ? 2000 + (s - 1000) * 3.5 : 3750 + (s - 1500) * 2, 30]))!;
    expect(r.bests['1mi']).toBeCloseTo(MILE / 3.5, -1);
  });
  it('friends never get a point near the start or the end, and the shape says nothing about where', () => {
    for (let k = 0; k < 40; k++) {
      const off = k * 0.00017, p = make(1500, s => [s * 3, 30]).map(x => ({ ...x, lat: x.lat + off, lon: x.lon + off * 1.3 })), r = summarize(p)!, pts = r.track.shared.line.flat();
      expect(pts.length).toBeGreaterThan(100);
      for (const [lat, lon] of [...pts, ...Object.values(r.track.shared.marks)]) for (const h of [p[0], p[p.length - 1]]) expect(metres(h, { lat, lon })).toBeGreaterThan(185);
      expect(r.mini).toMatch(/^[ML0-9 .-]*$/); expect(r.mini).toBe(shape(r.track.shared.line));
    }
  });
  it('a run around the block at home shares no map at all', () => {
    const r = summarize(make(1200, s => [50 * Math.sin(s / 20), 30]))!; expect(r.track.shared.line).toEqual([]); expect(r.mini).toBe('');
  });
  it('says no to nothing, a short walk to the car, and a flight', () => {
    expect(summarize([])).toBeNull(); expect(summarize(make(30, s => [s, 30]))).toBeNull(); expect(summarize(make(6000, s => [s * 100, 30]))).toBeNull();
  });
  it('stays inside what the database takes, even three hours with a pause every minute', () => {
    const r = summarize(make(10800, s => [s * 2.6, 30], 2).map((x, i) => (i % 60 === 0 && i ? { ...x, brk: true } : x)))!;
    expect(JSON.stringify(r.track).length).toBeLessThan(250000); expect(r.mini.length).toBeLessThanOrEqual(1200); expect(JSON.stringify(r.bests).length).toBeLessThan(1000);
  });
  it('the same run gets the same id, someone else\'s does not', async () => {
    const a = await runId('kay', '2026-05-02T11:15:00Z'); expect(a).toBe(await runId('kay', '2026-05-02T11:15:00.000Z')); expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/); expect(a).not.toBe(await runId('mike', '2026-05-02T11:15:00Z'));
  });
});
