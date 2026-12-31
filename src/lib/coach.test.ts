import { describe, expect, it } from 'vitest';
import { build, check, count, cues, match, move, openDays, opening, roles, spot, weeksOf, LADDER, MILES, type Plan, type Ran, type Session } from './coach';
import { addDays, daysBetween, weekday } from './dates';

const plan = (o: Partial<Plan> = {}): Plan => ({ race: '10k', day: '2027-03-13', name: '', starts: '2027-01-04', from: '2027-01-04', level: 0, days: [1, 3, 5], long: 5, tone: 'nice', moves: {}, off: [], nudges: [], ...o });
let n = 0; const ran = (day: string, minutes: number, miles: number | null, effort: number | null = 5): Ran => ({ id: `r${n++}`, day, minutes, miles, effort });
/** Does every run of the first `weeks` weeks just as asked. */
const follow = (p: Plan, weeks: number, effort: number | null = 5) => { let runs: Ran[] = []; for (let i = 0; i < weeks; i++) runs = [...runs, ...build(p, runs, addDays(p.starts, i * 7)).weeks[i].list.map(s => ran(s.day, s.mins, s.miles ?? s.mins / 14, effort))]; return runs; };
const every: Plan[] = []; for (const race of ['5k', '10k'] as const) for (const level of [0, 1, 2, 3] as const) for (const weeks of [4, 5, 7, 8, 10, 12, 18, 26]) for (const days of [[1, 5], [1, 3, 5], [0, 2, 4, 6], [0, 1, 3, 4, 6]]) for (const wd of [0, 5, 6]) every.push(plan({ race, level, days, long: days[days.length - 1], day: addDays('2027-01-04', (weeks - 1) * 7 + wd) }));

describe('the plan', () => {
  it("Kaley's: ten weeks to a 10K from almost nothing", () => {
    const b = build(plan(), [], '2026-12-31'), w = b.weeks;
    expect(w.map(x => x.role)).toEqual(['build', 'build', 'build', 'build', 'cut', 'build', 'build', 'build', 'taper', 'race']);
    expect(w[0].list.map(s => s.kind)).toEqual(['easy', 'easy', 'long']);
    expect(w[0].list[0]).toMatchObject({ day: '2027-01-05', run: 60, walk: 90, mins: 29 });
    expect(w[0].list[0].segs.filter(s => s.k === 'run')).toHaveLength(8);
    expect(w.map(x => x.long)).toEqual([1.5, 2.25, 2.75, 3.5, 2.5, 4.25, 4.75, 5.5, 3.25, 6.2]);
    expect(LADDER[w[9].rung]).toEqual([480, 60]);
    expect(b.stage).toBe('before'); expect(b.next?.day).toBe('2027-01-05'); expect(b.race.day).toBe('2027-03-13');
  });
  it('holds for every race, level, length, set of days and race day', () => {
    for (const p of every) {
      expect(check(p)).toBe(''); const w = build(p, [], '2026-12-31').weeks, all = w.flatMap(x => x.list), builds = w.filter(x => x.role === 'build');
      expect(w).toHaveLength(weeksOf(p)); expect(all.filter(s => s.kind === 'race')).toHaveLength(1);
      for (const s of all) { if (s.kind !== 'race') expect(daysBetween(s.day, p.day)).toBeGreaterThanOrEqual(2); expect(s.mins).toBeGreaterThan(9); expect(s.mins).toBeLessThan(110); for (const x of s.segs) expect(x.s > 0 && Number.isInteger(x.s)).toBe(true); if (s.miles === null) expect([s.segs[0].k, s.segs.at(-1)!.k]).toEqual(['warm', 'cool']); }
      for (let i = 1; i < builds.length; i++) { expect(builds[i].long - builds[i - 1].long).toBeLessThanOrEqual(1); expect(builds[i].rung - builds[i - 1].rung).toBeLessThanOrEqual(1); }
      expect(Math.max(...builds.map(x => x.long))).toBeLessThanOrEqual(7);
      expect(w.filter(x => x.role === 'race' || x.role === 'taper').every(x => x.list.filter(s => s.kind === 'long').every(s => daysBetween(s.day, p.day) >= 6))).toBe(true);
      const hard = w.map(x => x.list.filter(s => s.kind === 'pickups' || s.kind === 'steady').length); expect(Math.max(...hard)).toBeLessThanOrEqual(1);
    }
  }, 60000);
  it('a lighter week never lands on the longest run, or in the first two weeks', () => { for (let k = 4; k <= 26; k++) { const r = roles(k); expect(r[r.lastIndexOf('build') + 1]).not.toBe('cut'); expect(r.slice(0, 2)).toEqual(['build', 'build']); } });
  it('puts the harder run away from the long one', () => { const w = build(plan(), [], '2026-12-31').weeks[2]; expect(w.list[0].kind).toBe('pickups'); expect(w.list[1].kind).toBe('easy'); });
  it('says no to a race that is too close, too far, or no days off', () => { expect(check(plan({ day: '2027-01-23' }))).toMatch(/too soon/); expect(check(plan({ day: '2027-09-01' }))).toMatch(/most/); expect(check(plan({ days: [0, 1, 2, 3, 4, 5] }))).toMatch(/days off/); });
  it('started midweek, it only sets the days that are left', () => { expect(build(plan({ from: '2027-01-07' }), [], '2027-01-07').weeks[0].list.map(s => s.day)).toEqual(['2027-01-07', '2027-01-09']); });
});
describe('reading what was really run', () => {
  const p = plan(), at = (runs: Ran[], wk: number, q = p) => build(q, runs, addDays(q.starts, wk * 7)).weeks[wk];
  it('a good week steps up, and following it all lands on the plan', () => { expect(at(follow(p, 1), 1).rung).toBe(1); expect(at(follow(p, 8), 8).rung).toBe(6); expect(at(follow(p, 7), 7).long).toBe(5.5); });
  it('a hard week repeats, an all-easy one jumps', () => { expect(at(follow(p, 1, 7), 1)).toMatchObject({ rung: 0, change: 'hard', long: 1.5 }); expect(at(follow(p, 1, 3), 1)).toMatchObject({ rung: 2, change: 'jump' }); });
  it('one missed run changes nothing, a missed week repeats, two go back a step', () => {
    expect(at(follow(p, 1).slice(1), 1).rung).toBe(1);
    expect(at(follow(p, 1).slice(0, 1), 1)).toMatchObject({ rung: 0, change: 'missed' });
    const three = follow(p, 3); expect(at(three, 3).rung).toBe(3); expect(build(p, three, '2027-02-01').weeks[4].rung).toBe(3);
    expect(at(follow(p, 2), 4).change).toBe('cut'); expect(build(p, follow(p, 2), '2027-01-26').weeks[3]).toMatchObject({ rung: 2, change: 'missed' });
const q = plan({ day: '2027-04-10' }), four = follow(q, 4); expect(at(four, 5, q)).toMatchObject({ rung: 3, change: 'missed' }); expect(at(four, 6, q)).toMatchObject({ rung: 2, change: 'back' });
  });
  it('a missed long run holds the long run but not the rest', () => { const r = follow(p, 1).filter(x => weekday(x.day) !== 5); expect(at(r, 1)).toMatchObject({ rung: 1, long: 1.5 }); });
  it('sick days are off, not missed, and the first week back has nothing hard', () => {
    const q = plan({ off: [{ from: '2027-01-18', to: '2027-01-24', why: 'sick' }] }), b = build(q, follow(p, 2), '2027-01-25');
    expect(b.weeks[2].list.every(s => s.state === 'off')).toBe(true); expect(b.weeks[3]).toMatchObject({ change: 'off', rung: 1 }); expect(b.weeks[3].list.some(s => s.kind === 'pickups' || s.kind === 'steady')).toBe(false);
  });
  it("this week can't change under her while she's in it", () => { const r = follow(p, 2), w = (d: string, x: Ran[] = []) => build(p, [...r, ...x], d).weeks[2].list.map(s => [s.key, s.kind, s.mins, s.miles]); const mon = w('2027-01-18').map(x => x.slice(0, 2)); expect(w('2027-01-21', [ran('2027-01-19', 30, 2, 9)]).map(x => x.slice(0, 2))).toEqual(mon); });
  it('counts a run on the wrong day, not a trip around the block, and one run only once', () => {
    const l = build(p, [], p.starts).weeks[0].list as Session[], [tue, thu, sat] = l.map(s => s.key);
    expect([...match(l, [ran('2027-01-06', 30, 2)]).keys()]).toEqual([sat]);
    expect([...match(l, [ran('2027-01-06', 20, 1)]).keys()]).toEqual([tue]);
    expect(match(l, [ran('2027-01-05', 4, 0.2)]).size).toBe(0);
    expect([...match(l, [ran('2027-01-05', 25, 1.4), ran('2027-01-05', 20, 1.1), ran('2027-01-09', 24, 1.6)]).keys()].sort()).toEqual([tue, thu, sat].sort());
  });
  it('too much and too easy move it right away', () => { expect(at(follow(p, 3), 3, plan({ nudges: [{ week: '2027-01-25', by: -1 }] })).rung).toBe(2); expect(at([], 0, plan({ nudges: [{ week: '2027-01-04', by: 1 }] })).rung).toBe(1); });
});
describe('today', () => {
  const p = plan();
  it('moves swap, and stay inside the week', () => { const b = build(p, [], '2027-01-05'), q = move(p, b, '2027-01-04.5', '2027-01-07'), w = build(q, [], '2027-01-05').weeks[0]; expect(w.list.map(s => [s.day, s.kind])).toEqual([['2027-01-05', 'easy'], ['2027-01-07', 'long'], ['2027-01-09', 'easy']]); expect(openDays(p, b, b.weeks[0].list[2], '2027-01-05')).toEqual(['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-10']); });
  it('offers a missed long run the next day, never a missed easy one', () => { const b = build(p, [], '2027-01-10'); expect(b.next?.kind).toBe('long'); expect(b.makeup).toBe(true); const c = build(p, [], '2027-01-06'); expect(c.next?.day).toBe('2027-01-07'); expect(c.makeup).toBe(false); });
  it('ends when the race is run, or the day after', () => { expect(build(p, [], '2027-03-13').next?.kind).toBe('race'); expect(build(p, [ran('2027-03-13', 80, 6.25)], '2027-03-13').stage).toBe('over'); expect(build(p, [], '2027-03-14').stage).toBe('over'); expect(count(build(p, [], '2027-03-14').weeks[9]).of).toBe(3); });
});
describe('talking through a run', () => {
  const play = (s: Session, pace = 14, step = 1) => { const out: [number, string][] = opening(s).map(c => [0, c]); const end = s.miles === null ? s.segs.reduce((a, x) => a + x.s, 0) + 5 : s.miles * pace * 60 + 30; for (let t = 0; t < end; t += step) for (const c of cues(s, 'nice', t, t + step, t / 60 / pace, (t + step) / 60 / pace)) out.push([t + step, c]); return out; };
  const words = (l: [number, string][]) => l.map(x => x[1]).filter(c => c !== 'tick');
  it('calls every run and walk on time, once, even if the phone hiccups', () => {
    const s = build(plan(), [], '2026-12-31').weeks[0].list[0], a = play(s); expect(words(a).slice(0, 8)).toEqual(['warm', 'go', 'run', 'd60', 'talk', 'walk', 'd90', 'run']);
    expect(a.filter(x => x[1] === 'run').map(x => x[0])).toEqual(Array.from({ length: 8 }, (_, i) => 300 + i * 150)); expect(a.filter(x => x[1] === 'half')).toHaveLength(1); expect(words(a).slice(-5)).toEqual(['last', 'run', 'd60', 'cool', 'nice-done']);
    expect(words(play(s, 14, 7)).sort()).toEqual(words(a).sort());
  });
  it('long runs go until the miles are done, and call each one', () => { const s = build(plan(), [], '2026-12-31').weeks[7].list[2], a = words(play(s)); expect(s.miles).toBe(5.5); for (const m of ['m1', 'm2', 'm3', 'm4', 'm5']) expect(a.filter(x => x === m)).toHaveLength(1); expect(a.at(-1)).toBe('far'); expect(words(play(s, 14, 7)).sort()).toEqual([...a].sort()); });
  it('knows where she is', () => { const s = build(plan(), [], '2026-12-31').weeks[0].list[0]; expect(spot(s, 10, 0)).toMatchObject({ k: 'warm', left: 290 }); expect(spot(s, 330, 0.2)).toMatchObject({ k: 'run', left: 30, n: 1, of: 8 }); expect(spot(s, 361, 0.2).k).toBe('walk'); expect(spot(s, 9999, 2).k).toBe('end'); expect(spot({ ...s, miles: MILES['10k'], segs: [], kind: 'race' }, 0, 0).k).toBe('run'); });
  it('has a recording for everything it could ever say', () => {
    const need = new Set<string>(); for (const p of every) for (const w of build(p, [], '2026-12-31').weeks) for (const s of w.list) for (const [, c] of play(s, 14, 11)) if (c !== 'tick') { need.add(c); if (c.startsWith('nice-')) need.add(c.replace('nice', 'mean')); }
    const have = Object.keys(import.meta.glob('../../public/voice/1/*.mp3')).map(f => f.split('/').pop()!.slice(0, -4)); expect([...need].filter(c => !have.includes(c))).toEqual([]);
  }, 60000);
});
