import type { Track } from './gps';
import type { Activity, Challenge, Crew, Goal, Home, Note, PersonPage, RunPage, Who } from './types';
import { today } from './dates';
import type { Plan, Ran } from './coach';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
// A phone that won't store anything (storage full or blocked) still works until the app closes.
const mem = new Map<string, string | null>();
const get = (k: string) => { if (mem.has(k)) return mem.get(k)!; try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { mem.delete(k); try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { mem.set(k, v); } };
export const store = { get: (k: string) => get('runfast.' + k), put: (k: string, v: string | null) => put('runfast.' + k, v) };
export const token = () => store.get('token');

/** the server answered and said no, as opposed to no signal */
export class Refused extends Error {}
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${URL_}/rest/v1/rpc/runfast_${name}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000) });
  } catch { throw new Error('No signal. Try again in a second.'); }
  let j: { code?: string; message?: string } | null;
  // a gym's sign-in page answers 200 with a web page: that's no signal, not an answer
  try { const text = await r.text(); j = text ? JSON.parse(text) : null; } catch { throw new Error('No signal. Try again in a second.'); }
  if (r.ok) return j as T;
  // Only the database's own no counts as one (ours is P0001, bad values are 22 and 23). Anything else is the server's trouble, and what's waiting keeps waiting.
  if (!/^(P0001|22|23)/.test(j?.code ?? '')) throw new Error('The server is having a moment. Try again.');
  throw new Refused(j!.code === 'P0001' && j!.message ? j!.message : 'That did not work. Check it and try again.');
}
const mine = <T>(name: string, args: Record<string, unknown> = {}) => rpc<T>(name, { p_token: token(), ...args });

export type Draft = Pick<Activity, 'id' | 'day' | 'minutes' | 'miles' | 'effort' | 'note' | 'private' | 'title' | 'started' | 'elapsed' | 'gain' | 'high' | 'steps' | 'bests' | 'mini'> & { track?: Track; /** the whole shape, for its runner */ mine?: string };
export type NoteDraft = Pick<Note, 'id' | 'words' | 'place'> & { info: Record<string, unknown> };
export const api = {
  notes: () => mine<Note[]>('notes'),
  noteSend: (n: NoteDraft) => mine<void>('note_send', { p_id: n.id, p_words: n.words, p_place: n.place, p_info: n.info }),
  noteRemove: (id: string) => mine<void>('note_remove', { p_id: id }),
  noteAnswer: (id: string, answer: string) => mine<void>('note_answer', { p_id: id, p_answer: answer }),
  signup: (name: string, color: string, times: number) => rpc<{ token: string; me: Who }>('signup', { p_name: name, p_color: color, p_times: times, p_today: today() }),
  peek: (code: string) => rpc<{ name: string; people: Who[] }>('peek', { p_code: code }),
  linkCode: () => mine<string>('link_code'),
  redeem: (code: string) => rpc<{ token: string }>('redeem_code', { p_code: code }),
  home: (crew: string | null) => mine<Home>('home', { p_crew: crew, p_today: today() }),
  person: (id: string) => mine<PersonPage>('person', { p_person: id }),
  /** photo: undefined leaves it, '' takes it off */
  updateMe: (name: string, color: string, photo?: string) => mine<Who>('update_me', { p_name: name, p_color: color, p_photo: photo ?? null }),
  run: (id: string) => mine<RunPage>('run', { p_id: id }),
  deleteMe: () => mine<void>('delete_me'),
  crewNew: (name: string) => mine<Crew>('crew_new', { p_name: name }),
  join: (code: string) => mine<Crew>('join', { p_code: code }),
  rename: (crew: string, name: string) => mine<Crew>('crew_rename', { p_crew: crew, p_name: name }),
  leave: (crew: string) => mine<void>('leave', { p_crew: crew }),
  save: (d: Draft) => mine<void>('save', { p_id: d.id, p_run: d }),
  remove: (id: string) => mine<void>('delete', { p_id: id }),
  cheer: (id: string, on: boolean) => mine<void>('cheer', { p_id: id, p_on: on }),
  comment: (id: string, body: string) => mine<void>('comment', { p_id: id, p_body: body }),
  uncomment: (id: string) => mine<void>('comment_delete', { p_id: id }),
  planSet: (plan: Plan | null) => mine<void>('plan_set', { p_plan: plan }),
  goalSet: (id: string | null, g: Pick<Goal, 'metric' | 'target'>) => mine<void>('goal_set', { p_id: id, p_metric: g.metric, p_sport: null, p_target: g.target, p_today: today() }),
  goalEnd: (id: string) => mine<void>('goal_end', { p_id: id, p_today: today() }),
  challengeNew: (crew: string, c: Omit<Challenge, 'id' | 'by'>) => mine<void>('challenge_new', { p_crew: crew, p_name: c.name, p_kind: c.kind, p_metric: c.metric, p_sport: null, p_target: c.target, p_starts: c.starts, p_ends: c.ends }),
  challengeDelete: (id: string) => mine<void>('challenge_delete', { p_id: id }),
};

// ---------- saves that wait for signal ----------
// A run is written to the phone first. The server call is safe to repeat (same id), so it is retried until it lands.
const list = <T>(k: string): T[] => { try { return JSON.parse(store.get(k) || '[]'); } catch { return []; } };
const setList = (k: string, l: unknown[]) => store.put(k, l.length ? JSON.stringify(l) : null);
const without = <T extends { id: string }>(l: T[], id: string) => l.filter(x => x.id !== id);
export const waiting = () => list<Draft>('waiting');
export const hold = (d: Draft) => { unbin(d.id); setList('waiting', [...without(waiting(), d.id), d]); };
export const drop = (id: string) => setList('waiting', without(waiting(), id));
// Notes to Dixon wait the same way.
export const waitingNotes = () => list<NoteDraft>('waitingnotes');
export const holdNote = (n: NoteDraft) => setList('waitingnotes', [...without(waitingNotes(), n.id), n]);
export const dropNote = (id: string) => setList('waitingnotes', without(waitingNotes(), id));
// A delete waits too: until the Undo is gone, so undoing keeps the cheers and comments, and until there's signal.
export const UNDO_MS = 7000;
const bin = () => list<{ id: string; at: number }>('bin');
export const binIt = (id: string) => { drop(id); setList('bin', [...without(bin(), id), { id, at: Date.now() }]); };
export const unbin = (id: string) => setList('bin', without(bin(), id));

const no = (e: unknown): e is Refused => e instanceof Refused && e.message !== 'not signed in';
/** Sends a line one at a time, picking up anything added or changed while it was sending. Stops at the first one with no signal. */
async function sendAll<T extends { id: string }>(next: () => T | undefined, send: (x: T) => Promise<unknown>, done: (id: string) => void): Promise<string | null> {
  let said: string | null = null;
  for (let x = next(); x; x = next()) {
    const was = JSON.stringify(x);
    try { await send(x); } catch (e) { if (!no(e)) break; said = e.message; }
    const now = next();
    if (now?.id === x.id && JSON.stringify(now) !== was) continue; // edited while it was sending: the newer one goes next
    done(x.id);
  }
  return said;
}
let flushing: Promise<string | null> | null = null;
/** Sends what's waiting. Returns the server's words if it refused one (that one is dropped: it would never land). */
export function flush(): Promise<string | null> {
  return (flushing ??= (async () => {
    const said = await sendAll(() => waiting()[0], d => api.save(d), drop);
    await sendAll(() => bin().find(b => Date.now() - b.at > UNDO_MS), b => api.remove(b.id), unbin);
    return (await sendAll(() => waitingNotes()[0], api.noteSend, dropNote)) ?? said;
  })().finally(() => { flushing = null; }));
}
export const byDay = (a: Activity, b: Activity) => (a.day === b.day ? (a.at < b.at ? 1 : -1) : a.day < b.day ? 1 : -1);
export const asActivity = (d: Draft, me: string, old?: Activity): Activity => { const { track: _, mine, ...run } = d; return { ...(old ?? { at: new Date().toISOString(), cheers: [], comments: [] }), ...run, mini: mine || run.mini || old?.mini || null, who: me }; };
/** Every run of mine the coach should read: the server's list, minus what was deleted here, with this phone's newer copy of anything recent. */
export const myLog = (log: Ran[], recent: Activity[], me: string): Ran[] => {
  const b = new Set(bin().map(x => x.id)), l = new Map(log.filter(r => !b.has(r.id)).map(r => [r.id, r]));
  for (const a of recent) if (a.who === me) l.set(a.id, { id: a.id, day: a.day, minutes: a.minutes, miles: a.miles, effort: a.effort });
  return [...l.values()];
};
/** What the server last said, plus what's still on this phone, minus what was just deleted here. */
export const withWaiting = (acts: Activity[], me: string): Activity[] => {
  const w = waiting(), b = new Set(bin().map(x => x.id)); if (!w.length && !b.size) return acts;
  const old = new Map(acts.map(a => [a.id, a]));
  return [...w.map((d): Activity => ({ ...asActivity(d, me, old.get(d.id)), pending: true })), ...acts.filter(a => !b.has(a.id) && !w.some(d => d.id === a.id))].sort(byDay);
};
