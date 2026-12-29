import { describe, expect, it } from 'vitest';
import { addDays, addMonths, dayLabel, weekStart, weekday } from './dates';
import { bests, monthCompare, paceText, standings, streak, total, weekHit, weekPart } from './stats';
import { lane, laneAt } from './track';
import type { Activity, Goal } from './types';

let n = 0;
const act = (day: string, o: Partial<Activity> = {}): Activity => ({ id: `a${n++}`, who: 'k', sport: 'run', day, minutes: 30, miles: null, effort: null, note: null, private: false, at: day + 'T12:00:00Z', cheers: [], comments: [], ...o });
const goal = (o: Partial<Goal> = {}): Goal => ({ id: 'g', metric: 'times', sport: null, target: 3, started: '2026-01-01', ended: null, ...o });

describe('dates', () => {
  it('weeks start Monday, across a year and a clock change', () => {
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
    expect(weekday('2026-12-28')).toBe(0);
    expect(weekStart('2026-03-08')).toBe('2026-03-02');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(dayLabel('2026-12-28', '2026-12-29')).toBe('Yesterday');
  });
});
describe('goals', () => {
  const week = ['2026-12-21', '2026-12-23', '2026-12-27'].map(d => act(d));
  it('hits on the third, Sunday counts, the next Monday does not', () => {
    expect(weekHit([goal()], week, '2026-12-21')).toBe(true);
    expect(weekHit([goal()], [...week.slice(0, 2), act('2026-12-28')], '2026-12-21')).toBe(false);
  });
  it('two goals share the lane, and extra on one never covers the other', () => {
    const g = [goal(), goal({ id: 'm', metric: 'miles', sport: 'run', target: 10 })];
    expect(weekPart(g, week, '2026-12-21')).toBe(0.5);
    expect(weekHit(g, [...week, act('2026-12-22')], '2026-12-21')).toBe(false);
  });
  it('a past week keeps the goal it was run under', () => {
    const g = [goal({ ended: '2026-12-29' }), goal({ id: 'g2', target: 9, started: '2026-12-29' })];
    expect(weekHit(g, week, '2026-12-21')).toBe(true);
    expect(weekHit(g, [act('2026-12-28'), act('2026-12-29'), act('2026-12-30')], '2026-12-28')).toBe(false);
  });
  it('this week cannot break a streak before it is over', () => {
    const prev = ['2026-12-14', '2026-12-15', '2026-12-16'].map(d => act(d));
    expect(streak([goal()], [...prev, ...week], '2026-12-29')).toBe(2);
    expect(streak([goal()], [...prev, ...week], '2027-01-05')).toBe(0);
  });
});
describe('numbers', () => {
  it('adds miles without float dust and compares like days', () => {
    expect(total([act('2026-12-01', { miles: 0.1 }), act('2026-12-02', { miles: 0.2 })], 'miles')).toBe(0.3);
    const c = monthCompare([act('2026-11-29'), act('2026-11-30'), act('2026-12-29')], '2026-12-29');
    expect([c.now.times, c.before.times]).toEqual([1, 1]);
  });
  it('pace and bests', () => {
    expect(paceText(9.9999)).toBe('10:00');
    const b = bests([act('2026-12-01', { miles: 3, minutes: 33 }), act('2026-12-02', { miles: 0.5, minutes: 3 }), act('2026-12-03', { miles: 1, minutes: 9 })]);
    expect([b.longest?.miles, b.fastest?.minutes]).toEqual([3, 9]);
    expect(bests([]).longest).toBeNull();
  });
  it('a private workout never moves a shared challenge', () => {
    const p = [{ id: 'k', name: 'K', color: '#000000', goals: [] }, { id: 'm', name: 'M', color: '#000000', goals: [] }];
    const c = { id: 'c', by: 'k', name: '', kind: 'together' as const, metric: 'miles' as const, sport: null, target: 10, starts: '2026-12-01', ends: '2026-12-31' };
    const s = standings(c, p, [act('2026-12-02', { miles: 2 }), act('2026-12-02', { miles: 5, private: true }), act('2026-12-02', { who: 'm', miles: 3 }), act('2026-11-30', { miles: 9 })]);
    expect([s.sum, s.rows[0].p.id]).toEqual([5, 'm']);
  });
});
describe('the track', () => {
  const l = lane(320, 380, 10, 0, 18);
  it('starts on the right straight, runs up it, and finishes where it began', () => {
    const a = laneAt(l, 0), b = laneAt(l, 0.02), z = laneAt(l, 1);
    expect(b.y).toBeLessThan(a.y); expect(b.x).toBeCloseTo(a.x);
    expect(z.x).toBeCloseTo(a.x); expect(z.y).toBeCloseTo(a.y);
  });
  it('never jumps where a straight meets a bend', () => {
    let p = laneAt(l, 0);
    for (let i = 1; i <= 1000; i++) { const q = laneAt(l, i / 1000); expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(l.length / 1000 + 0.01); p = q; }
  });
  it('inner lanes stay inside outer ones, ten of them still leave an infield', () => {
    for (let i = 1; i < 10; i++) expect(laneAt(lane(320, 380, 10, i, 9), 0.4).x).toBeGreaterThan(laneAt(lane(320, 380, 10, i - 1, 9), 0.4).x);
    expect(lane(320, 380, 10, 9, 9).r).toBeGreaterThan(50);
  });
});
