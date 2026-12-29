import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Activity, Home as HomeData, PersonPage as PageData } from './lib/types';
import { api, drop, flush, hold, store, token, waiting, withWaiting, type Draft } from './lib/api';
import { today } from './lib/dates';
import { Sheet, cleanCode, useBusy } from './ui/bits';
import { Home } from './ui/Home';
import { LogSheet } from './ui/LogSheet';
import { Onboard } from './ui/Onboard';
import { PersonPage } from './ui/PersonPage';
import { NewVersion, NoteBar, NoteCtx, NotesPage, Pen } from './ui/Notes';
import { ChallengeSheet, CrewSheet, GoalSheet, MeSheet, forget } from './ui/Sheets';

const readHash = () => { const [, kind, id] = location.hash.split('/'); return { notes: kind === 'notes', person: kind === 'p' && id ? id : null, join: kind === 'join' && id ? cleanCode(id) : null }; };
const saved = (): HomeData | null => { try { return JSON.parse(store.get('home') || 'null'); } catch { return null; } };
type Open = null | 'log' | 'goals' | 'crew' | 'challenge' | 'me' | Activity;

function JoinPrompt({ code, onJoin, onClose }: { code: string; onJoin: (crew: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(''), { busy, err, run, setErr } = useBusy();
  useEffect(() => { api.peek(code).then(c => setName(c.name), e => setErr(e.message)); }, [code]); // eslint-disable-line
  return <Sheet title={name ? `Join ${name}?` : 'Invite'} onClose={onClose}><p className="soft">Everyone in it sees your workouts and goals, except the ones only you can see.</p>{err && <p className="err" role="alert">{err}</p>}<button className="big" disabled={busy || !name} onClick={() => run(async () => { const c = await api.join(code); await onJoin(c.id); onClose(); })}>Join</button></Sheet>;
}
export default function App() {
  const [signed, setSigned] = useState(!!token()), [d, setD] = useState<HomeData | null>(saved), [page, setPage] = useState<PageData | null>(null), [route, setRoute] = useState(readHash);
  const [open, setOpen] = useState<Open>(null), [err, setErr] = useState(''), [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null), [now, setNow] = useState(today);
  const person = useRef(route.person); person.current = route.person;
  const turn = useRef(0), [noting, setNoting] = useState(false), [sheet, setSheet] = useState<string | null>(null), [stamp, setStamp] = useState(0);
  const ctx = useMemo(() => ({ setSheet, open: () => setNoting(true) }), []);
  const seen = useCallback(() => setD(h => (h?.news ? { ...h, news: 0 } : h)), []);
  const gone = useCallback(() => { forget(); setD(null); setPage(null); setOpen(null); setNoting(false); setSigned(false); location.hash = ''; }, []);

  const load = useCallback(async (crew: string | null = store.get('crew')) => {
    if (!token()) return;
    const mine = ++turn.current; setNow(today());
    const said = await flush(); if (said) setToast({ text: said });
    try {
      const [h, p] = await Promise.all([api.home(crew), person.current ? api.person(person.current).catch(e => { if (e.message === 'not in your crew') location.hash = ''; throw e; }) : null]);
      if (mine !== turn.current) return; // a newer load is on its way
      store.put('home', JSON.stringify(h)); store.put('crew', h.crew?.id ?? null);
      setD(h); setPage(p); setErr('');
    } catch (e) {
      if (e instanceof Error && e.message === 'not signed in') gone();
      else if (mine === turn.current) setErr(e instanceof Error ? e.message : 'Try again');
    }
  }, [gone]);
  useEffect(() => { if (signed) void load(); }, [signed, route.person, load]);
  useEffect(() => {
    const hash = () => { setRoute(readHash()); setPage(null); scrollTo(0, 0); };
    const back = () => { if (document.visibilityState === 'visible') void load(); };
    addEventListener('hashchange', hash); document.addEventListener('visibilitychange', back); addEventListener('online', back);
    const tick = setInterval(back, 60000);
    return () => { removeEventListener('hashchange', hash); document.removeEventListener('visibilitychange', back); removeEventListener('online', back); clearInterval(tick); };
  }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.undo ? 7000 : 3500); return () => clearTimeout(t); }, [toast]);

  if (!signed) return <Onboard joining={route.join} onDone={crew => { store.put('crew', crew); history.replaceState(null, '', location.pathname); setRoute(readHash()); setSigned(true); }} />;
  if (!d) return <main className="wait">{err ? <><p>{err}</p><button className="chip on" onClick={() => void load()}>Try again</button></> : <h1 className="wordmark">Run Fast</h1>}</main>;

  const view = { ...d, activities: withWaiting(d.activities, d.me.id) }, me = d.people[0];
  const save = (x: Draft, text = 'Saved') => { hold(x); setOpen(null); setD({ ...d }); setToast({ text: navigator.onLine ? text : 'Saved on your phone. It sends when you have signal.' }); void load(); };
  const remove = async (a: Activity) => {
    setOpen(null);
    try {
      drop(a.id); await flush(); await api.remove(a.id); await load();
      setToast({ text: 'Deleted', undo: () => save({ id: a.id, sport: a.sport, day: a.day, minutes: a.minutes, miles: a.miles, effort: a.effort, note: a.note, private: a.private }, 'Back where it was') });
    } catch (e) { setToast({ text: e instanceof Error ? e.message : 'Try again' }); }
  };
  const go = (id: string | null) => { location.hash = id ? `/p/${id}` : ''; };
  const change = () => load();
  const mineHere = page && page.id === d.me.id ? withWaiting(page.activities, d.me.id) : view.activities.filter(a => a.who === d.me.id);
  const place = sheet ?? (route.notes ? 'Notes page' : !route.person ? 'Crew page' : route.person === d.me.id ? 'Your page' : "A friend's page"), news = d.news ?? 0;
  const list = () => { setNoting(false); setOpen(null); location.hash = '/notes'; };
  return (
    <NoteCtx.Provider value={ctx}>
      <NewVersion />
      {err && <p className="offline" role="status">{waiting().length ? 'No signal. Your workout is safe on this phone.' : err}</p>}
      {route.notes ? <NotesPage stamp={stamp} onBack={() => go(null)} onWrite={() => setNoting(true)} onSeen={seen} /> : route.person ? (page ? <PersonPage p={page.id === d.me.id ? { ...page, activities: mineHere } : page} me={d.me.id} onBack={() => go(null)} onEdit={setOpen} onChange={change} onGoals={() => setOpen('goals')} onMe={() => setOpen('me')} /> : <main className="wait"><p className="soft">{err || 'One sec'}</p></main>)
        : <Home d={view} now={now} onPerson={go} onEdit={setOpen} onChange={change} onCrew={() => setOpen('crew')} onChallenge={() => setOpen('challenge')} onGoals={() => setOpen('goals')} toast={text => setToast({ text })} />}
      <div className="bar"><nav><button aria-current={!route.person && !route.notes ? 'page' : undefined} onClick={() => go(null)}>Crew</button><button className="add" onClick={() => setOpen('log')}>Add</button><button aria-current={route.person === d.me.id ? 'page' : undefined} onClick={() => go(d.me.id)}>You</button></nav>
        <button className="penbtn" aria-label={news ? `Notes for Dixon, ${news} new` : 'Leave Dixon a note'} onClick={() => setNoting(!noting)}><Pen />{news > 0 && <b>{news}</b>}</button></div>
      {noting && <NoteBar place={place} news={news} onClose={() => setNoting(false)} onList={list} onSent={text => { setToast({ text }); setStamp(s => s + 1); }} />}
      {(open === 'log' || (open && typeof open === 'object')) && <LogSheet mine={mineHere} edit={typeof open === 'object' ? open : null} onSave={x => save(x)} onDelete={a => void remove(a)} onClose={() => setOpen(null)} />}
      {open === 'goals' && <GoalSheet goals={me.goals} onDone={change} onClose={() => setOpen(null)} />}
      {open === 'challenge' && d.crew && <ChallengeSheet crew={d.crew} onDone={change} onClose={() => setOpen(null)} />}
      {open === 'crew' && <CrewSheet d={d} onSwitch={load} onClose={() => setOpen(null)} toast={text => setToast({ text })} />}
      {open === 'me' && <MeSheet d={d} onDone={change} onGone={gone} onNotes={list} onClose={() => setOpen(null)} />}
      {route.join && <JoinPrompt code={route.join} onJoin={load} onClose={() => { location.hash = ''; }} />}
      {toast && <div className="toast" role="status"><span>{toast.text}</span>{toast.undo && <button onClick={() => { toast.undo!(); }}>Undo</button>}</div>}
    </NoteCtx.Provider>
  );
}
