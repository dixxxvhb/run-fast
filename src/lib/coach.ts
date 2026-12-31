// The coach. Turns a race, a starting point and a few running days into a week-by-week plan, then re-reads the runs that
// were really done and changes what comes next. Nothing it works out is stored: the same plan and the same runs always give the same weeks.
import { addDays, daysBetween, weekStart, weekday } from './dates';

export type Race = '5k' | '10k';
export type Tone = 'nice' | 'mean';
export type Off = { from: string; to: string; why: 'sick' | 'hurt' | 'away' };
export type Plan = {
  race: Race; /** race day */ day: string; name: string; /** the Monday of week one */ starts: string; /** no runs are set before this day */ from: string;
  /** 0 can run a minute or two, 1 about ten minutes, 2 about twenty, 3 a 5K without stopping */ level: 0 | 1 | 2 | 3;
  /** 0 is Monday */ days: number[]; long: number; tone: Tone;
  moves: Record<string, string>; off: Off[]; nudges: { week: string; by: -1 | 1 }[];
};
export type Ran = { id: string; day: string; minutes: number; miles: number | null; effort: number | null };
export type Kind = 'easy' | 'pickups' | 'steady' | 'long' | 'race';
export type Seg = { k: 'warm' | 'run' | 'walk' | 'fast' | 'steady' | 'cool'; s: number };
/** A timed run lists every piece. A run with `miles` has a warm-up (not on race day) and repeats run and walk until the miles are done. */
export type Session = { key: string; day: string; kind: Kind; run: number; walk: number; segs: Seg[]; miles: number | null; mins: number };
export type State = 'done' | 'missed' | 'off' | 'today' | 'ahead';
export type Planned = Session & { state: State; ran: Ran | null };
export type Role = 'build' | 'cut' | 'taper' | 'race';
export type Change = 'first' | 'up' | 'jump' | 'hard' | 'missed' | 'back' | 'off' | 'cut' | 'taper' | 'race';
export type Week = { i: number; start: string; role: Role; change: Change; rung: number; long: number; list: Planned[] };
export type Built = { weeks: Week[]; /** which week today is in */ at: number; stage: 'before' | 'on' | 'over'; next: Planned | null; /** a missed long run there's still time for */ makeup: boolean; race: Planned; away: Off | null };

export const MILES: Record<Race, number> = { '5k': 3.1, '10k': 6.2 };
export const RACE: Record<Race, string> = { '5k': '5K', '10k': '10K' };
export const FEWEST = 4, MOST = 26;
/** Seconds of running, seconds of walking. One step up a good week. The last is no walk breaks. */
export const LADDER: [number, number][] = [[60, 90], [90, 90], [120, 90], [180, 90], [240, 90], [300, 60], [480, 60], [600, 60], [900, 60], [1200, 60], [0, 0]];
const RUNG = [0, 3, 6, 10], LONG = [1.5, 2, 2.5, 3.5], PEAK: Record<Race, number[]> = { '5k': [3, 3.25, 3.75, 4.5], '10k': [5.5, 5.5, 6, 7] };
const MINS = [19, 22, 26, 30], TOP: Record<Race, number[]> = { '5k': [30, 30, 34, 40], '10k': [35, 38, 40, 45] }, PACE = [15, 14, 13, 12];
const WARM = 300, quarter = (n: number) => Math.round(n * 4) / 4;

export const weeksOf = (p: Pick<Plan, 'starts' | 'day'>) => daysBetween(p.starts, weekStart(p.day)) / 7 + 1;
/** Counts back from the race: a race week, an easier week or two before it, the longest run, and a lighter week every fourth. */
export function roles(n: number): Role[] {
  const peak = n >= 8 ? n - 3 : n - 2;
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? 'race' : i > peak ? 'taper' : i >= 2 && i < peak && (peak - i) % 4 === 3 ? 'cut' : 'build'));
}
/** The day farthest from the long run gets the harder one, so there's an easy day before the long one. */
const hardDay = (p: Pick<Plan, 'days' | 'long'>) => {
  const gap = (d: number) => Math.min((d - p.long + 7) % 7, (p.long - d + 7) % 7);
  return p.days.filter(d => d !== p.long).reduce<number | null>((b, d) => (b === null || gap(d) > gap(b) ? d : b), null);
};

// ---------- one run ----------
const whole = (s: number) => Math.max(60, Math.round(s / 60) * 60);
function pieces(kind: Kind, mins: number, rung: number): Seg[] {
  const [r, w] = LADDER[rung], main: Seg[] = [], total = (kind === 'pickups' ? Math.max(12, mins - 5) : mins) * 60, walk = (): Seg => ({ k: 'walk', s: w });
  if (kind === 'steady' && (r === 0 || r >= 600)) {
    const s = whole(Math.min(r || 1200, 1200, Math.max(480, total * 0.4)));
    main.push({ k: 'run', s: 480 }, ...(w ? [walk()] : []), { k: 'steady', s }, ...(w ? [walk()] : []), { k: 'run', s: 300 });
  } else if (r === 0) main.push({ k: 'run', s: whole(total) });
  else if (r < 600) {
    const n = Math.max(2, Math.round((total + w) / (r + w)));
    for (let i = 0; i < n; i++) main.push(...(i ? [walk()] : []), { k: kind === 'steady' && i > 0 && i < n - 1 ? 'steady' : 'run', s: r });
  } else for (let t = 0; ;) { const s = Math.min(r, Math.floor((total - t) / 60) * 60); if (s < (main.length ? 300 : 60)) break; main.push(...(main.length ? [walk()] : []), { k: 'run', s }); t += s + w; }
  if (kind === 'pickups') { const n = rung < 6 ? 4 : 6; main.push({ k: 'walk', s: 90 }); for (let i = 0; i < n; i++) main.push(...(i ? [{ k: 'walk', s: 70 } as Seg] : []), { k: 'fast', s: 20 }); }
  return [{ k: 'warm', s: WARM }, ...main, { k: 'cool', s: WARM }];
}
const session = (key: string, day: string, kind: Kind, rung: number, mins: number, miles: number | null, pace: number): Session => {
  const [run, walk] = LADDER[rung];
  if (miles !== null) return { key, day, kind, run, walk, miles, segs: kind === 'race' ? [] : [{ k: 'warm', s: WARM }], mins: Math.round(miles * pace) };
  const segs = pieces(kind, mins, rung); return { key, day, kind, run, walk, miles: null, segs, mins: Math.round(segs.reduce((s, x) => s + x.s, 0) / 60) };
};

// ---------- which run was which ----------
/** Same day first. Then a run on another day fills the long run if it was long enough, or the closest one that's still open. A few minutes out the door isn't the run. */
export function match(list: Session[], runs: Ran[]): Map<string, Ran> {
  const got = new Map<string, Ran>(), used = new Set<string>(), size = (r: Ran) => r.miles ?? r.minutes / 13;
  const enough = (s: Session, r: Ran, part: number) => (s.miles !== null ? (r.miles ?? 0) >= s.miles * part || (r.miles === null && r.minutes >= s.mins * part) : r.minutes >= (s.mins - 10) * part);
  const take = (s: Session, r: Ran) => { got.set(s.key, r); used.add(r.id); }, big = [...runs].sort((a, b) => size(b) - size(a));
  for (const s of list) { const r = big.find(x => !used.has(x.id) && x.day === s.day && enough(s, x, 0.4)); if (r) take(s, r); }
  const open = () => list.filter(s => !got.has(s.key) && s.kind !== 'race');
  for (const r of [...runs].sort((a, b) => (a.day < b.day ? -1 : 1))) {
    if (used.has(r.id)) continue;
    const long = open().find(s => s.kind === 'long' && enough(s, r, 0.75)), near = open().filter(s => s.kind !== 'long' && enough(s, r, 0.4)).sort((a, b) => Math.abs(daysBetween(a.day, r.day)) - Math.abs(daysBetween(b.day, r.day)))[0];
    if (long ?? near) take((long ?? near)!, r);
  }
  return got;
}

// ---------- the weeks ----------
/** Minutes a mile lately, walk breaks and all, or a guess for someone just starting. */
export function paceNow(p: Pick<Plan, 'level'>, runs: Ran[], now: string) {
  const l = runs.filter(r => (r.miles ?? 0) >= 1 && r.day >= addDays(now, -28) && r.day <= now), mi = l.reduce((s, r) => s + r.miles!, 0);
  return l.length >= 2 ? { pace: Math.min(20, Math.max(6, l.reduce((s, r) => s + r.minutes, 0) / mi)), n: l.length } : { pace: PACE[p.level], n: 0 };
}
const inOff = (off: Off[], d: string) => off.find(o => d >= o.from && d <= o.to) ?? null;
type How = 'good' | 'easy' | 'hard' | 'light' | 'none' | 'off';
function review(w: Week): How {
  const l = w.list.filter(s => s.kind !== 'race'), on = l.filter(s => s.state !== 'off'), done = on.filter(s => s.ran), felt = done.filter(s => s.ran!.effort !== null);
  if (l.length && !on.length) return l.some(s => s.ran) ? 'light' : 'off';
  if (!done.length) return 'none';
  if (felt.some(s => s.ran!.effort! >= 9) || felt.filter(s => s.ran!.effort! >= 7 && s.kind !== 'steady').length >= 2) return 'hard';
  if (on.length < l.length || done.length < on.length / 2) return 'light';
  return done.length === on.length && felt.length >= 2 && felt.every(s => s.ran!.effort! <= 3) ? 'easy' : 'good';
}
export function build(p: Plan, runs: Ran[], now: string): Built {
  const n = weeksOf(p), role = roles(n), peak = role.lastIndexOf('build'), hard = hardDay(p), pace = paceNow(p, runs, now).pace, peakMi = PEAK[p.race][p.level], top = TOP[p.race][p.level];
  const weeks: Week[] = []; let rung = RUNG[p.level], long = LONG[p.level], mins = MINS[p.level], bad = 0, tough = 0;
  for (let i = 0; i < n; i++) {
    const start = addDays(p.starts, i * 7), end = addDays(start, 6), before = weeks[i - 1], over = before && addDays(before.start, 6) < now; let change: Change = i ? 'up' : 'first';
    if (before) {
      const how = over ? review(before) : 'good', left = role.slice(i, peak + 1).filter(r => r === 'build').length;
      let step = how === 'good' ? 1 : how === 'easy' ? 2 : 0;
      if (how === 'none' || how === 'off') { if (++bad >= 2 || how === 'off') step = -1; } else bad = 0;
      if (how === 'easy') change = 'jump'; else if (how === 'hard') change = 'hard'; else if (how === 'off') change = 'off'; else if (how === 'none' || how === 'light') change = step < 0 ? 'back' : 'missed';
      if (role[i] !== 'build') step = Math.min(0, step);
      rung = Math.max(0, Math.min(LADDER.length - 1, rung + step));
      const lastLong = before.list.find(s => s.kind === 'long'), didLong = !over || !lastLong || !!lastLong.ran;
      if (step > 0) { if (didLong && left) long += Math.min(step > 1 ? 1 : 0.75, Math.max(0, peakMi - long) / left); if (left) mins += Math.min(4, Math.max(0, top - mins) / left); }
      if (step < 0) { long = Math.max(1, long * 0.8); mins = Math.max(15, mins * 0.85); }
    }
    for (const x of p.nudges) if (x.week === start) { rung = Math.max(0, Math.min(LADDER.length - 1, rung + x.by)); long = Math.max(1, x.by > 0 ? Math.min(peakMi, long + 0.5) : long * 0.85); mins = Math.max(15, x.by > 0 ? Math.min(top, mins + 3) : mins * 0.85); }
    if (role[i] !== 'build') change = role[i] as Change;
    const list: Session[] = [], k = role[i] === 'cut' ? 0.8 : role[i] === 'taper' ? 0.75 : 1, miles = quarter(long * (role[i] === 'cut' ? 0.7 : role[i] === 'taper' ? 0.6 : 1));
    const harder = role[i] === 'taper' || (role[i] === 'build' && (p.level >= 2 ? i >= 1 : i >= 2 && rung >= 2)), spare = p.days.filter(d => d !== p.long);
    if (role[i] === 'build' && harder) tough++;
    let warmups = 0;
    for (const d of p.days) {
      const set = addDays(start, d), key = `${start}.${d}`, day = p.moves[key] ?? set, off = inOff(p.off, day), toRace = daysBetween(day, p.day);
      if (day < p.from || day > end || day < start || toRace < 2) continue; // nothing the day before the race, or after it
      if (role[i] === 'race') { if (warmups < 2) list.push(session(key, day, 'easy', rung, warmups++ ? 12 : 18, null, pace)); continue; }
      if (d === p.long) { list.push(toRace < 6 ? session(key, day, 'easy', rung, 18, null, pace) : session(key, day, 'long', rung, 0, miles, pace)); continue; }
      const back = p.off.some(o => !off && o.to < day && daysBetween(o.to, day) <= 7 && daysBetween(o.from, o.to) >= 2); // first week back is all easy
      const kind: Kind = d === hard && harder && !back && (spare.length > 1 || i % 2 === 0) ? (role[i] === 'taper' || rung < 4 || i < peak / 2 || tough % 2 ? 'pickups' : 'steady') : 'easy';
      list.push(session(key, day, kind, rung, Math.round(mins * k * (spare.length > 2 && d === spare[spare.length - 1] ? 0.8 : 1)), null, pace));
    }
    if (role[i] === 'race') list.push(session('race', p.day, 'race', rung, 0, MILES[p.race], pace));
    list.sort((a, b) => (a.day < b.day ? -1 : 1));
    const got = match(list, runs.filter(r => r.day >= start && r.day <= end && r.day >= p.from));
    weeks.push({ i, start, role: role[i], change, rung, long: role[i] === 'race' ? MILES[p.race] : miles, list: list.map((s): Planned => {
      const ran = got.get(s.key) ?? null; return { ...s, ran, state: ran ? 'done' : s.kind !== 'race' && inOff(p.off, s.day) ? 'off' : s.day === now ? 'today' : s.day < now ? 'missed' : 'ahead' };
    }) });
  }
  const race = weeks[n - 1].list.find(s => s.kind === 'race')!, at = Math.max(0, Math.min(n - 1, Math.floor(daysBetween(p.starts, now) / 7))), all = weeks.flatMap(w => w.list), stage = now > p.day || race.ran ? 'over' : now < p.from ? 'before' : 'on';
  const today = all.find(s => s.state === 'today'), ahead = all.find(s => s.state === 'ahead'), away = inOff(p.off, now);
  const late = !today && !away && stage === 'on' ? weeks[at].list.find(s => s.kind === 'long' && s.state === 'missed' && daysBetween(s.day, now) <= 2) : undefined, makeup = !!late && ahead?.day !== addDays(now, 1) && !all.some(s => s.ran?.day === now);
  return { weeks, at, stage, next: stage === 'over' ? null : today ?? (makeup ? late! : ahead ?? null), makeup, race, away };
}
export const count = (w: Week) => { const l = w.list.filter(s => s.state !== 'off'); return { done: l.filter(s => s.ran).length, of: l.length }; };
/** Where a run lands if it's moved: swapping with whatever is already there. */
export function move(p: Plan, b: Built, key: string, to: string): Plan {
  const w = b.weeks.find(x => x.list.some(s => s.key === key))!, me = w.list.find(s => s.key === key)!, other = w.list.find(s => s.day === to && s.key !== key && s.kind !== 'race');
  return { ...p, moves: { ...p.moves, [key]: to, ...(other ? { [other.key]: me.day } : {}) } };
}
/** Days this week a run can still move to. */
export const openDays = (p: Plan, b: Built, s: Planned, now: string) => { const w = b.weeks.find(x => x.list.some(y => y.key === s.key))!; return Array.from({ length: 7 }, (_, i) => addDays(w.start, i)).filter(d => d !== s.day && d >= now && d >= p.from && daysBetween(d, p.day) >= 2 && !w.list.some(x => x.day === d && x.ran) && !(w.list.some(x => x.day === d) && s.day < now)); };
/** Minutes, low and high, once there's something real to go on. */
export const guess = (p: Plan, runs: Ran[], now: string) => { const { pace, n } = paceNow(p, runs, now); return n >= 3 ? { low: Math.round(pace * MILES[p.race] * 0.94), high: Math.round(pace * MILES[p.race] * 1.03) } : null; };
export function check(p: Pick<Plan, 'day' | 'starts' | 'days'>): string {
  if (!p.day) return 'Pick a race day'; const n = weeksOf(p);
  return n < FEWEST ? `That's too soon to train for. Give it at least ${FEWEST} weeks.` : n > MOST ? 'Six months out is the most. Come back closer to it.' : p.days.length < 2 ? 'Pick at least two days' : p.days.length > 5 ? 'Five days is the most. You need days off.' : '';
}
export const longDay = (days: number[]) => (days.includes(5) ? 5 : days.includes(6) ? 6 : days[days.length - 1] ?? 5);

// ---------- during the run ----------
export type Spot = { k: Seg['k'] | 'end'; left: number | null; /** which run, of how many */ n: number; of: number | null };
const RUNS = ['run', 'steady', 'fast'];
export function spot(s: Session, t: number, mi: number): Spot {
  if (s.miles !== null) {
    if (mi >= s.miles) return { k: 'end', left: null, n: 0, of: null };
    const warm = s.segs[0]?.s ?? 0; if (t < warm) return { k: 'warm', left: warm - t, n: 0, of: null };
    if (!s.run) return { k: 'run', left: null, n: 1, of: null };
    const c = (t - warm) % (s.run + s.walk), n = Math.floor((t - warm) / (s.run + s.walk)) + 1; return c < s.run ? { k: 'run', left: s.run - c, n, of: null } : { k: 'walk', left: s.run + s.walk - c, n, of: null };
  }
  const of = s.segs.filter(x => RUNS.includes(x.k)).length; let at = 0, n = 0;
  for (const x of s.segs) { if (RUNS.includes(x.k)) n++; if (t < at + x.s) return { k: x.k, left: at + x.s - t, n, of }; at += x.s; }
  return { k: 'end', left: null, n: of, of };
}
/** What's said the moment it starts. */
export const opening = (s: Session): string[] => (s.kind === 'race' ? ['race', ...(s.run ? ['run', `d${s.run}`] : [])] : ['warm']);
/** Everything said between two moments, in order. `tick` is a beep, three of them before each change. */
export function cues(s: Session, tone: Tone, t0: number, t1: number, mi0: number, mi1: number): string[] {
  const said: [number, string[]][] = [], add = (at: number, ...l: string[]) => { if (at > t0 && at <= t1) said.push([at, l]); }, change = (at: number, ...l: string[]) => { for (const b of [3, 2, 1]) add(at - b, 'tick'); add(at, ...l); };
  const cheer = (i: number) => `${tone}-keep${(i % 6) + 1}`;
  if (s.miles !== null) {
    if (mi0 >= s.miles) return [];
    const warm = s.segs[0]?.s ?? 0, lap = s.run + s.walk;
    if (warm) change(warm, 'go', ...(s.run ? ['run', `d${s.run}`] : ['nobreak']));
    add(warm + 20, 'talk');
    if (s.run) for (let i = Math.max(0, Math.floor((t0 - warm) / lap) - 1); warm + i * lap <= t1 + 3; i++) { const a = warm + i * lap; if (i) change(a, 'run', `d${s.run}`); change(a + s.run, 'walk', `d${s.walk}`); if (i % 4 === 2) add(a + 25, cheer(i >> 2)); }
    else for (let i = Math.max(1, Math.floor((t0 - warm) / 480)); warm + i * 480 <= t1; i++) add(warm + i * 480, cheer(i - 1));
    const out = said.sort((a, b) => a[0] - b[0]).flatMap(x => x[1]);
    if (mi1 >= s.miles) return [s.kind === 'race' ? 'finish' : 'far'];
    for (let m = Math.floor(mi0) + 1; m <= mi1 && m <= 6; m++) out.push(`m${m}`);
    return out;
  }
  const runs = s.segs.filter(x => x.k === 'run' || x.k === 'steady').length; let at = 0, i = 0;
  for (const [j, x] of s.segs.entries()) {
    const last = s.segs[j - 1]?.k, length = `d${x.s}`;
    if (x.k === 'run' || x.k === 'steady') {
      i++; const lead = i === 1 ? ['go'] : i === runs ? ['last'] : runs >= 4 && i === Math.floor(runs / 2) + 1 ? ['half'] : [];
      change(at, ...lead, ...(runs === 1 && x.k === 'run' && !s.run ? ['nobreak'] : [x.k, length]));
      if (i === 1) add(at + 20, 'talk'); else if (i % 3 === 0 && x.s >= 60) add(at + 25, cheer(i / 3 - 1));
      if (runs === 1) add(at + x.s / 2, 'half'); else if (x.s >= 480) add(at + x.s / 2, cheer(i + 1));
    } else if (x.k === 'walk') change(at, ...(last === 'fast' ? ['ease'] : ['walk', length]));
    else if (x.k === 'fast') change(at, 'fast');
    else if (x.k === 'cool') change(at, 'cool');
    at += x.s;
  }
  change(at, `${tone}-done`);
  return said.sort((a, b) => a[0] - b[0]).flatMap(x => x[1]);
}
