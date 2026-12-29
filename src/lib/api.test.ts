import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { binIt, drop, flush, hold, unbin, waiting, withWaiting, type Draft } from './api';
import type { Activity } from './types';

// What waits for signal. Each of these was a real bug: lost, stuck or vanished runs.
const kept = new Map<string, string>(); let full = false;
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('quota'); kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
const d = (id: string, o: Partial<Draft> = {}): Draft => ({ id, day: '2026-12-29', minutes: 28.7, miles: 2.4, effort: null, note: null, private: false, title: null, started: null, elapsed: null, gain: null, high: null, steps: null, bests: null, mini: null, ...o });
const said = (status: number, body: string) => ({ ok: status < 300, status, text: async () => body }) as Response;
const sent = () => fetchy.mock.calls.map(c => `${String(c[0]).split('runfast_')[1]}:${JSON.parse(c[1].body).p_id}`);
const fetchy = vi.fn(); vi.stubGlobal('fetch', fetchy);
beforeEach(() => { kept.clear(); full = false; fetchy.mockReset(); fetchy.mockImplementation(async () => said(200, '')); });
afterEach(() => { vi.useRealTimers(); for (const w of waiting()) drop(w.id); });

describe('runs that wait for signal', () => {
  it.each([['no signal', () => { throw new TypeError('x'); }], ['a function the server does not have', async () => said(404, '{"code":"PGRST202","message":"x"}')], ['a server error', async () => said(500, '{"code":"57014"}')], ['a sign-in page', async () => said(200, '<html>')], ['signed out', async () => said(400, '{"code":"P0001","message":"not signed in"}')]])('%s keeps the run', async (_, f) => {
    fetchy.mockImplementation(f as never); hold(d('a')); await flush(); expect(waiting().map(w => w.id)).toEqual(['a']);
  });
  it('a real no from the server lets it go and says why, and the next one still sends', async () => {
    fetchy.mockImplementationOnce(async () => said(400, '{"code":"P0001","message":"Pick a day"}')); hold(d('a')); hold(d('b'));
    expect(await flush()).toBe('Pick a day'); expect(waiting()).toEqual([]); expect(sent()).toEqual(['save:a', 'save:b']);
  });
  it('one saved while another is sending goes too', async () => {
    fetchy.mockImplementationOnce(async () => { hold(d('b')); return said(200, ''); }); hold(d('a')); await flush(); expect(waiting()).toEqual([]); expect(sent()).toEqual(['save:a', 'save:b']);
  });
  it('an edit made while it was sending is sent after it', async () => {
    fetchy.mockImplementationOnce(async () => { hold(d('a', { miles: 9 })); return said(200, ''); }); hold(d('a')); await flush();
    expect(sent()).toEqual(['save:a', 'save:a']); expect(JSON.parse(fetchy.mock.calls[1][1].body).p_run.miles).toBe(9); expect(waiting()).toEqual([]);
  });
  it('a delete waits out its Undo, hides right away, and undo sends nothing', async () => {
    vi.useFakeTimers(); const a = { ...d('a'), who: 'k', at: '', cheers: [], comments: [] } as Activity;
    binIt('a'); expect(withWaiting([a], 'k')).toEqual([]); await flush(); expect(sent()).toEqual([]);
    unbin('a'); expect(withWaiting([a], 'k')).toEqual([a]); vi.advanceTimersByTime(8000); await flush(); expect(sent()).toEqual([]);
    binIt('a'); vi.advanceTimersByTime(8000); await flush(); expect(sent()).toEqual(['delete:a']);
  });
  it('a phone with no room still holds it until the app closes', () => { full = true; hold(d('a')); expect(waiting().map(w => w.id)).toEqual(['a']); });
  it('the map goes to the server and stays out of the lists', async () => {
    hold(d('a', { track: { shared: { line: [], marks: {} }, series: [], splits: [] } })); expect('track' in withWaiting([], 'k')[0]).toBe(false); await flush(); expect(JSON.parse(fetchy.mock.calls[0][1].body).p_run.track).toBeTruthy();
  });
});
