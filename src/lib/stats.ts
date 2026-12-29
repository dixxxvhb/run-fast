import type { Activity, Challenge, Goal, Metric, Person, Sport } from './types';
import { addDays, addMonths, daysBetween, monthOf, weekStart } from './dates';

type Act = Pick<Activity, 'sport' | 'day' | 'minutes' | 'miles'>;
export const round1 = (n: number) => Math.round(n * 10) / 10;

export function total(acts: Act[], metric: Metric, sport: Sport | null = null, from = '0000', to = '9999') {
  const a = acts.filter(x => x.day >= from && x.day <= to && (!sport || x.sport === sport));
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
    const done = total(acts, goal.metric, goal.sport, week, addDays(week, 6));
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
  const row = (mo: string) => ({ times: total(acts, 'times', null, mo + '-01', `${mo}-${dd}`), minutes: total(acts, 'minutes', null, mo + '-01', `${mo}-${dd}`), miles: total(acts, 'miles', null, mo + '-01', `${mo}-${dd}`) });
  return { now: row(m), before: row(p) };
}
export const pace = (a: Act) => (a.miles && a.miles > 0 ? a.minutes / a.miles : null);
export const paceText = (p: number) => { const s = Math.round(p * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function bests<T extends Act>(acts: T[]) {
  const runs = acts.filter(a => a.sport === 'run' && a.miles);
  const top = <U>(l: U[], v: (u: U) => number) => l.reduce<U | null>((b, x) => (b === null || v(x) > v(b) ? x : b), null);
  return {
    longest: top(runs, a => a.miles!),
    fastest: top(runs.filter(a => a.miles! >= 1), a => -pace(a)!),
    most: top(acts, a => a.minutes),
  };
}
export function standings(c: Challenge, people: Person[], acts: Activity[]) {
  const rows = people.map(p => ({ p, n: total(acts.filter(a => a.who === p.id && !a.private), c.metric, c.sport, c.starts, c.ends) })).sort((a, b) => b.n - a.n);
  return { rows, sum: round1(rows.reduce((s, r) => s + r.n, 0)) };
}
export const unit = (m: Metric, n: number) => (m === 'times' ? (n === 1 ? 'workout' : 'workouts') : m === 'minutes' ? (n === 1 ? 'minute' : 'minutes') : n === 1 ? 'mile' : 'miles');
export const time = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
