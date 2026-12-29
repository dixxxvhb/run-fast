import type { Activity, Challenge, Crew, Goal, Home, Note, PersonPage, Who } from './types';
import { today } from './dates';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
export const store = { get: (k: string) => get('runfast.' + k), put: (k: string, v: string | null) => put('runfast.' + k, v) };
export const token = () => store.get('token');

/** the server answered and said no, as opposed to no signal */
export class Refused extends Error {}
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${URL_}/rest/v1/rpc/runfast_${name}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000) });
  } catch { throw new Error('No signal. Try again in a second.'); }
  const text = await r.text();
  if (r.ok) return (text ? JSON.parse(text) : null) as T;
  if (r.status >= 500 || r.status === 429) throw new Error('The server is having a moment. Try again.');
  let m = ''; try { m = JSON.parse(text).message; } catch { /* not json */ }
  throw new Refused(m && !/violates|syntax|invalid input/i.test(m) ? m : 'That did not work. Check it and try again.');
}
const mine = <T>(name: string, args: Record<string, unknown> = {}) => rpc<T>(name, { p_token: token(), ...args });

export type Draft = Pick<Activity, 'id' | 'sport' | 'day' | 'minutes' | 'miles' | 'effort' | 'note' | 'private'>;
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
  updateMe: (name: string, color: string) => mine<Who>('update_me', { p_name: name, p_color: color }),
  deleteMe: () => mine<void>('delete_me'),
  crewNew: (name: string) => mine<Crew>('crew_new', { p_name: name }),
  join: (code: string) => mine<Crew>('join', { p_code: code }),
  rename: (crew: string, name: string) => mine<Crew>('crew_rename', { p_crew: crew, p_name: name }),
  leave: (crew: string) => mine<void>('leave', { p_crew: crew }),
  save: (d: Draft) => mine<Activity>('save', { p_id: d.id, p_sport: d.sport, p_day: d.day, p_minutes: d.minutes, p_miles: d.miles, p_effort: d.effort, p_note: d.note, p_private: d.private }),
  remove: (id: string) => mine<void>('delete', { p_id: id }),
  cheer: (id: string, on: boolean) => mine<void>('cheer', { p_id: id, p_on: on }),
  comment: (id: string, body: string) => mine<void>('comment', { p_id: id, p_body: body }),
  uncomment: (id: string) => mine<void>('comment_delete', { p_id: id }),
  goalSet: (id: string | null, g: Pick<Goal, 'metric' | 'sport' | 'target'>) => mine<void>('goal_set', { p_id: id, p_metric: g.metric, p_sport: g.sport, p_target: g.target, p_today: today() }),
  goalEnd: (id: string) => mine<void>('goal_end', { p_id: id, p_today: today() }),
  challengeNew: (crew: string, c: Omit<Challenge, 'id' | 'by'>) => mine<void>('challenge_new', { p_crew: crew, p_name: c.name, p_kind: c.kind, p_metric: c.metric, p_sport: c.sport, p_target: c.target, p_starts: c.starts, p_ends: c.ends }),
  challengeDelete: (id: string) => mine<void>('challenge_delete', { p_id: id }),
};

// ---------- saves that wait for signal ----------
// A workout is written to the phone first. The server call is safe to repeat (same id), so it is retried until it lands.
export const waiting = (): Draft[] => { try { return JSON.parse(store.get('waiting') || '[]'); } catch { return []; } };
const setWaiting = (l: Draft[]) => store.put('waiting', l.length ? JSON.stringify(l) : null);
export const hold = (d: Draft) => setWaiting([...waiting().filter(x => x.id !== d.id), d]);
export const drop = (id: string) => setWaiting(waiting().filter(x => x.id !== id));
// Notes to Dixon wait the same way.
export const waitingNotes = (): NoteDraft[] => { try { return JSON.parse(store.get('waitingnotes') || '[]'); } catch { return []; } };
const setNotes = (l: NoteDraft[]) => store.put('waitingnotes', l.length ? JSON.stringify(l) : null);
export const holdNote = (n: NoteDraft) => setNotes([...waitingNotes().filter(x => x.id !== n.id), n]);
export const dropNote = (id: string) => setNotes(waitingNotes().filter(x => x.id !== id));
let flushing: Promise<string | null> | null = null;
/** Sends what's waiting. Returns the server's words if it refused one (that one is dropped: it would never land). */
export function flush(): Promise<string | null> {
  return (flushing ??= (async () => {
    let said: string | null = null;
    for (const d of waiting()) {
      try {
        await api.save(d);
        // edited again while this was sending: the newer one stays in line
        if (JSON.stringify(waiting().find(x => x.id === d.id)) === JSON.stringify(d)) drop(d.id);
      } catch (e) { if (e instanceof Refused && e.message !== 'not signed in') { drop(d.id); said = e.message; } else break; }
    }
    for (const n of waitingNotes()) {
      try { await api.noteSend(n); dropNote(n.id); }
      catch (e) { if (e instanceof Refused && e.message !== 'not signed in') { dropNote(n.id); said = e.message; } else break; }
    }
    return said;
  })().finally(() => { flushing = null; }));
}
export const withWaiting = (acts: Activity[], me: string): Activity[] => {
  const w = waiting(); if (!w.length) return acts;
  const old = new Map(acts.map(a => [a.id, a]));
  return [...w.map((d): Activity => ({ ...(old.get(d.id) ?? { at: new Date().toISOString(), cheers: [], comments: [] }), ...d, who: me, pending: true })), ...acts.filter(a => !w.some(d => d.id === a.id))]
    .sort((a, b) => (a.day === b.day ? (a.at < b.at ? 1 : -1) : a.day < b.day ? 1 : -1));
};
