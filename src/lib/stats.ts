import type { Activity, Challenge, Goal, Metric, Person } from './types';
import { addDays, addMonths, daysBetween, monthOf, weekStart } from './dates';
import { EFFORTS, MILE } from './gps';

type Act = Pick<Activity, 'day' | 'minutes' | 'miles'>;
export const round1 = (n: number) => Math.round(n * 10) / 10;

/** Progress never rounds up to a goal it hasn't reached: 2.96 of 3 is 2.9, not 3. */
export const down1 = (n: number) => Math.floor(n * 10 + 1e-6) / 10;

export function total(acts: Act[], metric: Metric, from = '0000', to = '9999') {
  const a = acts.filter(x => x.day >= from && x.day <= to);
  if (metric === 'times') return a.length;
  // hundredths, so 0.1 + 0.2 adds up the way a person expects
  return a.reduce((s, x) => s + Math.round((metric === 'minutes' ? x.minutes : x.miles ?? 0) * 100), 0) / 100;
}

/** The goals a week is judged by. A goal changed midweek hands that week to the new one. */
export const goalsFor = (goals: Goal[], week: string) => {
  const end = addDays(week, 6);
  return goals.filter(g => g.started <= end && (!g.ended || g.ended > end));
};
export type GoalProgress = { goal: Goal; done: number; part: number };
export const goalProgress = (goals: Goal[], acts: Act[], week: string): GoalProgress[] =>
  goalsFor(goals, week).map(goal => {
    const done = total(acts, goal.metric, week, addDays(week, 6));
    return { goal, done, part: Math.min(1, done / goal.target) };
  });
/** 0 to 1: how far down the lane this week has gone. Several goals count evenly. */
export const weekPart = (goals: Goal[], acts: Act[], week: string) => {
  const p = goalProgress(goals, acts, week);
  return p.length ? p.reduce((s, x) => s + x.part, 0) / p.length : 0;
};
export const weekHit = (goals: Goal[], acts: Act[], week: string) => {
  const p = goalProgress(goals, acts, week);
  return p.length > 0 && p.every(x => x.part >= 1);
};
/** Weeks in a row on goal. This week only adds to it; it can't break it until it's over. */
export function streak(goals: Goal[], acts: Act[], now: string) {
  let w = weekStart(now), n = 0;
  if (weekHit(goals, acts, w)) n++;
  for (w = addDays(w, -7); weekHit(goals, acts, w); w = addDays(w, -7)) n++;
  return n;
}
/** This month next to the same number of days last month, so the 3rd isn't compared to a whole month. */
export function monthCompare(acts: Act[], now: string) {
  const m = monthOf(now), p = addMonths(m, -1), dd = now.slice(8);
  const row = (mo: string) => ({ times: total(acts, 'times', mo + '-01', `${mo}-${dd}`), minutes: total(acts, 'minutes', mo + '-01', `${mo}-${dd}`), miles: total(acts, 'miles', mo + '-01', `${mo}-${dd}`) });
  return { now: row(m), before: row(p) };
}
export const pace = (a: Act) => (a.miles && a.miles > 0 ? a.minutes / a.miles : null);
export const paceText = (p: number) => { const s = Math.round(p * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function bests<T extends Act>(acts: T[]) {
  const runs = acts.filter(a => a.miles);
  const top = <U>(l: U[], v: (u: U) => number) => l.reduce<U | null>((b, x) => (b === null || v(x) > v(b) ? x : b), null);
  return {
    longest: top(runs, a => a.miles!),
    fastest: top(runs.filter(a => a.miles! >= 1), a => -pace(a)!),
    most: top(acts, a => a.minutes),
  };
}
export function standings(c: Challenge, people: Person[], acts: Activity[]) {
  const rows = people.map(p => ({ p, n: total(acts.filter(a => a.who === p.id && !a.private), c.metric, c.starts, c.ends) })).sort((a, b) => b.n - a.n);
  return { rows, sum: down1(rows.reduce((s, r) => s + r.n, 0)) };
}
export const unit = (m: Metric, n: number) => (m === 'times' ? (n === 1 ? 'run' : 'runs') : m === 'minutes' ? (n === 1 ? 'minute' : 'minutes') : n === 1 ? 'mile' : 'miles');
/** 28.7 is 28:42, 65 is 1:05:00 */
export const clock = (min: number) => { const s = Math.round(min * 60), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = (n: number) => String(n).padStart(2, '0'); return `${h ? `${h}:${two(m)}` : m}:${two(s % 60)}`; };

// ---------- the You page ----------
/** Weeks in a row with a run. This week only adds; it can't break it until it's over. */
export function runStreak(acts: Act[], now: string) {
  const ran = new Set(acts.map(a => weekStart(a.day))); let w = weekStart(now), n = ran.has(w) ? 1 : 0;
  for (w = addDays(w, -7); ran.has(w); w = addDays(w, -7)) n++;
  return n;
}
/** Minutes times how hard it felt. A run with no answer counts as Good. */
const HARD: Record<number, number> = { 3: 0.5, 5: 0.8, 7: 1.3, 9: 2 };
export const effort = (a: Pick<Activity, 'minutes' | 'effort'>) => a.minutes * (HARD[a.effort ?? 5] ?? 0.8);
export const effortSum = (acts: Activity[], from: string, to: string) => Math.round(acts.filter(a => a.day >= from && a.day <= to).reduce((s, a) => s + effort(a), 0));
export type Best = { a: Activity; s: number };
/** Every run's best over one distance, fastest first. A typed-in run counts when it's about that long, at its average pace. */
export const fastest = (acts: Activity[], key: string, m: number): Best[] => acts.flatMap(a => {
  const real = Number(a.bests?.[key]); if (real > 0) return [{ a, s: real }];
  const want = m / MILE, mi = a.miles ?? 0;
  return !a.bests && mi >= want - 0.02 && mi <= want * 1.1 ? [{ a, s: Math.round(a.minutes * 60 * Math.min(1, want / mi)) }] : [];
}).sort((x, y) => x.s - y.s || (x.a.day < y.a.day ? -1 : 1));
export const prs = (acts: Activity[]) => EFFORTS.map(([key, label, m]) => ({ key, label, list: fastest(acts, key, m) })).filter(x => x.list.length);
/** What this run earned: first, second or third fastest at each distance, longest distance first. A second place needs someone to beat. */
export const medals = (acts: Activity[], id: string) => prs(acts).map(({ key, label, list }) => ({ key, label, place: list.findIndex(b => b.a.id === id) + 1, of: list.length })).filter(x => x.place > 0 && x.place <= 3).reverse();
export const hm = (min: number) => { const m = Math.round(min); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
