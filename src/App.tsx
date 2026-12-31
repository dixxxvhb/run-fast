import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Activity, Home as HomeData, PersonPage as PageData } from './lib/types';
import { UNDO_MS, api, asActivity, binIt, byDay, flush, hold, myLog, Refused, store, token, unbin, waiting, withWaiting, type Draft } from './lib/api';
import { build, type Plan, type Planned } from './lib/coach';
import { after, sessionName, size } from './lib/coachText';
import { calDay, today } from './lib/dates';
import { keepVoice } from './lib/voice';
import { Coach } from './ui/Coach';
import { partOfDay, runId } from './lib/gps';
import { AddSheet, type Brought } from './ui/AddSheet';
import { Record, clearRecording, recording } from './ui/Record';
import { RunPage } from './ui/RunPage';
import { Sheet, cleanCode, useBusy } from './ui/bits';
import { Home } from './ui/Home';
import { LogSheet, type Fresh } from './ui/LogSheet';
import { Onboard } from './ui/Onboard';
import { PersonPage } from './ui/PersonPage';
import { NewVersion, NoteBar, NoteCtx, NotesPage, Pen } from './ui/Notes';
import { ChallengeSheet, CrewSheet, GoalSheet, MeSheet, forget } from './ui/Sheets';

const readHash = () => { const [, kind, id] = location.hash.split('/'); return { notes: kind === 'notes', coach: kind === 'coach', record: kind === 'record', guide: kind === 'record' && id ? id : null, run: kind === 'r' && id ? id : null, person: kind === 'p' && id ? id : null, join: kind === 'join' && id ? cleanCode(id) : null }; };
const saved = <T,>(k: string): T | null => { try { return JSON.parse(store.get(k) || 'null'); } catch { return null; } };
type Open = null | { fresh: Fresh } | 'add' | 'log' | 'goals' | 'crew' | 'challenge' | 'me' | Activity;

function JoinPrompt({ code, onJoin, onClose }: { code: string; onJoin: (crew: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(''), { busy, err, run, setErr } = useBusy();
  useEffect(() => { api.peek(code).then(c => setName(c.name), e => setErr(e.message)); }, [code]); // eslint-disable-line
  return <Sheet title={name ? `Join ${name}?` : 'Invite'} onClose={onClose}><p className="soft">Everyone in it sees your runs and goals, except the ones only you can see.</p>{err && <p className="err" role="alert">{err}</p>}<button className="big" disabled={busy || !name} onClick={() => run(async () => { const c = await api.join(code); await onJoin(c.id); onClose(); })}>Join</button></Sheet>;
}
export default function App() {
  const [signed, setSigned] = useState(!!token()), [d, setD] = useState<HomeData | null>(() => saved('home')), [pages, setPages] = useState<Record<string, PageData>>(() => { const p = saved<PageData>('mypage'); return p ? { [p.id]: p } : {}; }), [route, setRoute] = useState(readHash);
  const [open, setOpen] = useState<Open>(null), [err, setErr] = useState(''), [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null), [now, setNow] = useState(today);
  const person = useRef<string | null>(null); person.current = route.person ?? (route.run ? [...(d?.activities ?? []), ...Object.values(pages).flatMap(p => p.activities)].find(a => a.id === route.run)?.who ?? null : null);
  const turn = useRef(0), [noting, setNoting] = useState(false), [sheet, setSheet] = useState<string | null>(null), [stamp, setStamp] = useState(0);
  const ctx = useMemo(() => ({ setSheet, open: () => setNoting(true) }), []);
  const seen = useCallback(() => setD(h => (h?.news ? { ...h, news: 0 } : h)), []);
  useEffect(() => { if (token() && recording()) location.hash = '/record'; }, []); // it closed in the middle of a run
  const gone = useCallback(() => { turn.current++; forget(); setD(null); setPages({}); setOpen(null); setNoting(false); setSigned(false); location.hash = ''; }, []);

  const load = useCallback(async (crew: string | null = store.get('crew')) => {
    if (!token()) return;
    const mine = ++turn.current; setNow(today()); store.put('crew', crew);
    const said = await flush(); if (said) setToast({ text: said });
    try {
      const [h, p] = await Promise.all([api.home(crew), person.current ? api.person(person.current).catch(e => { if (!(e instanceof Refused) || e.message === 'not signed in') throw e; location.hash = ''; return null; }) : null]);
      if (mine !== turn.current) return; // a newer load is on its way
      store.put('home', JSON.stringify(h)); store.put('crew', h.crew?.id ?? null);
      if (p) { setPages(all => ({ ...all, [p.id]: p })); if (p.id === h.me.id) store.put('mypage', JSON.stringify(p)); }
      setD(h); setErr('');
    } catch (e) {
      if (e instanceof Error && e.message === 'not signed in') gone();
      else if (mine === turn.current) setErr(e instanceof Error ? e.message : 'Try again');
    }
  }, [gone]);
  useEffect(() => { if (signed) void load(); }, [signed, route.person, route.run, load]);
  useEffect(() => {
    const hash = () => { setRoute(readHash()); setOpen(null); scrollTo(0, 0); };
    const back = () => { if (document.visibilityState === 'visible') void load(); };
    addEventListener('hashchange', hash); document.addEventListener('visibilitychange', back); addEventListener('online', back);
    const tick = setInterval(back, 60000);
    return () => { removeEventListener('hashchange', hash); document.removeEventListener('visibilitychange', back); removeEventListener('online', back); clearInterval(tick); };
  }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.undo ? UNDO_MS : 3500); return () => clearTimeout(t); }, [toast]);

  if (!signed) return <Onboard joining={route.join} onDone={(crew, keep) => { store.put('crew', crew); if (!keep) history.replaceState(null, '', location.pathname); setRoute(readHash()); setSigned(true); }} />;
  const seenActs = d ? withWaiting(d.activities, d.me.id) : [], plan = d?.plan ?? null, runs = d ? myLog(d.log ?? [], seenActs, d.me.id) : [], coach = plan ? build(plan, runs, now) : null;
  if (d && route.record) { const s = coach?.weeks.flatMap(w => w.list).find(x => x.key === route.guide); return <Record guide={s && plan ? { s, tone: plan.tone } : null} onLeave={() => { location.hash = route.guide ? '/coach' : ''; }} onDone={(data, g) => void (async () => { const id = await runId(d.me.id, data.started); location.hash = g ? '/coach' : ''; setTimeout(() => setOpen({ fresh: { id, name: g && plan ? sessionName(g.s, plan).slice(0, 60) : '', data, rec: true } }), 60); })()} />; }
  if (!d) return <main className="wait">{err ? <><p>{err}</p><button className="chip on" onClick={() => void load()}>Try again</button></> : <h1 className="wordmark">Run Fast</h1>}</main>;

  const view = { ...d, activities: seenActs }, me = d.people[0];
  // Shown and kept right away, so nothing blinks out between the save landing and the next refresh.
  const patch = (f: (l: Activity[]) => Activity[]) => {
    const h = { ...d, activities: f(d.activities) }, p = pages[d.me.id]; setD(h); store.put('home', JSON.stringify(h));
    if (p) { const q = { ...p, activities: f(p.activities) }; setPages(all => ({ ...all, [p.id]: q })); store.put('mypage', JSON.stringify(q)); }
  };
  const save = (x: Draft) => {
    hold(x); if (open && typeof open === 'object' && 'fresh' in open && open.fresh.rec) clearRecording(); // let go only once the run is safely in line
    setOpen(null); patch(l => [asActivity(x, d.me.id, l.find(a => a.id === x.id)), ...l.filter(a => a.id !== x.id)].sort(byDay));
    const said = plan && after(build(plan, [...runs.filter(r => r.id !== x.id), x], now), x.id, plan);
    setToast({ text: navigator.onLine ? said || 'Saved' : 'Saved on your phone. It sends when you have signal.' }); void load();
  };
  const remove = (a: Activity) => {
    if (route.run === a.id) location.hash = `/p/${d.me.id}`;
    const unsent = waiting().find(w => w.id === a.id);
    setOpen(null); binIt(a.id); setD({ ...d });
    const later = setTimeout(() => void load(), UNDO_MS + 300);
    setToast({ text: 'Deleted', undo: () => { clearTimeout(later); unbin(a.id); if (unsent) hold(unsent); setToast({ text: 'Back where it was' }); void load(); } });
  };
  const go = (id: string | null) => { location.hash = id ? `/p/${id}` : ''; }, openRun = (id: string) => { location.hash = `/r/${id}`; };
  const back = () => (history.length > 1 ? history.back() : go(null));
  // One file opens so it can be named. Several just go in, each under the name it came with.
  const brought = async (l: Brought[]) => {
    const mine = await api.person(d.me.id), all = await Promise.all(l.map(async b => ({ ...b, id: await runId(d.me.id, b.data.started) }))), fresh = all.filter((b, i) => !mine.activities.some(a => a.id === b.id) && all.findIndex(x => x.id === b.id) === i);
    setPages(p => ({ ...p, [mine.id]: mine }));
    if (!fresh.length) throw new Error(l.length === 1 ? 'You already have that run.' : 'You already have all of those.');
    if (fresh.length === 1) return setOpen({ fresh: fresh[0] });
    const runs = fresh.map(({ id, name, data: { track, mini, ...r } }): Draft => ({ ...r, id, day: today(new Date(r.started)), title: name.slice(0, 60) || partOfDay(new Date(r.started)), effort: null, note: null, private: false, mini: mini || null, track }));
    runs.forEach(hold); setOpen(null); patch(o => [...runs.map(x => asActivity(x, d.me.id)), ...o].sort(byDay)); setToast({ text: `${runs.length} runs added` }); void load(); go(d.me.id);
  };
  const change = () => load();
  const savePlan = async (p: Plan | null, said?: string) => {
    await api.planSet(p); if (p) keepVoice();
    // the weekly goal follows the plan, so the lane fills with the runs the coach asked for
    const g = p && me.goals.find(x => !x.ended && x.metric === 'times'); if (g && p && g.target !== p.days.length && p.days.join() !== plan?.days.join()) await api.goalSet(g.id, { metric: 'times', target: p.days.length }).catch(() => {});
    const h = { ...d, plan: p }; setD(h); store.put('home', JSON.stringify(h)); if (said) setToast({ text: said }); scrollTo(0, 0); void load();
  };
  const guided = (s: Planned) => { setOpen(null); location.hash = `/record/${s.key}`; }, due = coach && (coach.next?.state === 'today' || coach.makeup) ? coach.next : null;
  const strip = coach?.next && plan ? { when: coach.away ? 'Plan paused' : due ? (coach.makeup ? 'You can still do this today' : 'Today') : `Next run, ${calDay(coach.next.day)}`, what: `${sessionName(coach.next, plan)}, ${size(coach.next)}` } : null;
  const page = route.person ? pages[route.person] : null;
  const runOf = route.run ? [...view.activities, ...Object.values(pages).flatMap(p => withWaiting(p.activities, d.me.id).filter(a => a.who === p.id))].find(a => a.id === route.run) : undefined, owner = runOf && d.people.find(p => p.id === runOf.who), theirs = runOf ? (pages[runOf.who]?.id === d.me.id ? withWaiting(pages[runOf.who].activities, d.me.id) : pages[runOf.who]?.activities) ?? view.activities.filter(a => a.who === runOf.who) : [];
  const place = sheet ?? (route.run ? "A run's page" : route.notes ? 'Notes page' : route.coach ? 'Coach page' : !route.person ? 'Crew page' : route.person === d.me.id ? 'Your page' : "A friend's page"), news = d.news ?? 0;
  const list = () => { setNoting(false); setOpen(null); location.hash = '/notes'; };
  return (
    <NoteCtx.Provider value={ctx}>
      <NewVersion />
      {err && <p className="offline" role="status">{waiting().length ? 'No signal. Your run is safe on this phone.' : err}</p>}
      {route.run ? <RunPage key={route.run} id={route.run} seen={runOf} who={owner} theirs={theirs} me={d.me.id} now={now} onBack={back} onEdit={setOpen} onChange={change} onPerson={go} />
        : route.notes ? <NotesPage stamp={stamp + news} onBack={() => go(null)} onWrite={() => setNoting(true)} onSeen={seen} /> : route.person ? (page ? <PersonPage key={page.id} p={page.id === d.me.id ? { ...page, activities: withWaiting(page.activities, d.me.id) } : page} me={d.me.id} onBack={() => go(null)} onEdit={setOpen} onOpen={openRun} onChange={change} onGoals={() => setOpen('goals')} onMe={() => setOpen('me')} /> : <main className="wait"><p className="soft">{err || 'One sec'}</p></main>)
        : route.coach ? <Coach plan={plan} runs={runs} now={now} color={d.me.color} onSave={savePlan} onStart={guided} onTyped={() => setOpen('log')} onOpen={openRun} />
        : <Home d={view} today={strip} onCoach={() => { location.hash = '/coach'; }} now={now} onPerson={go} onOpen={openRun} onEdit={setOpen} onChange={change} onCrew={() => setOpen('crew')} onChallenge={() => setOpen('challenge')} onGoals={() => setOpen('goals')} toast={text => setToast({ text })} />}
      <div className="bar"><nav><button aria-current={!route.person && !route.notes && !route.run && !route.coach ? 'page' : undefined} onClick={() => go(null)}>Crew</button><button aria-current={route.coach ? 'page' : undefined} onClick={() => { location.hash = '/coach'; }}>Coach</button><button className="add" onClick={() => setOpen('add')}>Add</button><button aria-current={route.person === d.me.id ? 'page' : undefined} onClick={() => go(d.me.id)}>You</button></nav>
        <button className="penbtn" aria-label={news ? `Notes for Dixon, ${news} new` : 'Leave Dixon a note'} onClick={() => setNoting(!noting)}><Pen />{news > 0 && <b>{news}</b>}</button></div>
      {noting && <NoteBar place={place} news={news} onClose={() => setNoting(false)} onList={list} onSent={text => { setToast({ text }); setStamp(s => s + 1); }} />}
      {open === 'add' && <AddSheet planned={due && plan ? `${sessionName(due, plan)}, ${size(due)}` : null} onPlanned={() => due && guided(due)} onRecord={() => { setOpen(null); location.hash = '/record'; }} onType={() => setOpen('log')} onFiles={brought} onClose={() => setOpen(null)} />}
      {(open === 'log' || (open && typeof open === 'object')) && <LogSheet coached={!!plan && coach?.stage !== 'over'} edit={typeof open === 'object' && !('fresh' in open) ? open : null} fresh={typeof open === 'object' && 'fresh' in open ? open.fresh : null} onSave={save} onDelete={remove} onClose={() => setOpen(null)} />}
      {open === 'goals' && <GoalSheet goals={me.goals} onDone={change} onClose={() => setOpen(null)} />}
      {open === 'challenge' && d.crew && <ChallengeSheet crew={d.crew} onDone={change} onClose={() => setOpen(null)} />}
      {open === 'crew' && <CrewSheet d={d} onSwitch={load} onClose={() => setOpen(null)} toast={text => setToast({ text })} />}
      {open === 'me' && <MeSheet d={d} onDone={change} onGone={gone} onNotes={list} onClose={() => setOpen(null)} />}
      {route.join && <JoinPrompt code={route.join} onJoin={load} onClose={() => { location.hash = ''; }} />}
      {toast && <div className={`toast ${noting ? 'high' : ''}`} role="status"><span>{toast.text}</span>{toast.undo && <button onClick={() => { toast.undo!(); }}>Undo</button>}</div>}
    </NoteCtx.Provider>
  );
}
