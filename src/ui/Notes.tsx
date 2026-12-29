import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Note } from '../lib/types';
import { api, dropNote, flush, holdNote, store, waitingNotes } from '../lib/api';
import { shortDay, today } from '../lib/dates';
import { standalone, useBusy } from './bits';

// A note button on every screen. The bar it opens is not a dialog: the app underneath keeps working and the bar stays
// from page to page, so someone can walk through the whole app and say things as they notice them.
declare const __BUILD__: string;
export const NoteCtx = createContext<{ setSheet: (title: string | null) => void; open: () => void } | null>(null);
export const Pen = () => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-1.5 1.5v-9A7.5 7.5 0 0 1 11 4h1.5a7.5 7.5 0 0 1 7.5 7.5Z" /><path d="M8.5 10h7M8.5 13.5h4" /></svg>;
/** In a sheet's header: names the sheet for any note written while it's open. */
export function SheetPen({ title }: { title: string }) {
  const c = useContext(NoteCtx);
  useEffect(() => { c?.setSheet(title); return () => c?.setSheet(null); }, [title]); // eslint-disable-line
  return c && <button type="button" className="quiet pen" aria-label="Leave a note about this" onClick={c.open}><Pen /></button>;
}
let lastError = '';
addEventListener('error', e => { lastError = String(e.message).slice(0, 200); });
addEventListener('unhandledrejection', e => { lastError = String(e.reason?.message ?? e.reason).slice(0, 200); });
const info = () => ({ build: __BUILD__, screen: `${innerWidth}x${innerHeight}`, app: standalone(), dark: matchMedia('(prefers-color-scheme: dark)').matches, phone: navigator.userAgent.slice(0, 200), ...(lastError ? { error: lastError } : {}) });

export function NoteBar({ place, news, onClose, onList, onSent }: { place: string; news: number; onClose: () => void; onList: () => void; onSent: (text: string) => void }) {
  const box = useRef<HTMLFormElement>(null), field = useRef<HTMLTextAreaElement>(null);
  const [text, setTextRaw] = useState(() => store.get('notetext') ?? ''), [at, setAt] = useState<string | null>(() => (store.get('notetext') ? store.get('noteplace') : null));
  const about = at ?? place;
  // half a note outlives a closed app, and stays about the screen it was started on
  const setText = (v: string) => { setTextRaw(v); store.put('notetext', v || null); if (!v.trim()) { setAt(null); store.put('noteplace', null); } else if (!at) { setAt(place); store.put('noteplace', place); } };
  useLayoutEffect(() => { const f = field.current; if (f) { f.style.height = 'auto'; f.style.height = `${Math.min(f.scrollHeight, 140)}px`; } }, [text]);
  useEffect(() => { field.current?.focus({ preventScroll: true }); }, []);
  useLayoutEffect(() => { // with the keyboard up, sit right on top of it
    const vv = visualViewport; if (!vv) return;
    const fit = () => { if (box.current && vv.scale < 1.01) box.current.style.bottom = innerHeight - vv.height > 80 ? `${Math.max(0, innerHeight - vv.height - vv.offsetTop) + 8}px` : ''; };
    fit(); vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);
  return (
    <form className="notebar" ref={box} aria-label="Note for Dixon" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} onSubmit={e => {
      e.preventDefault(); if (!text.trim()) return;
      holdNote({ id: crypto.randomUUID(), words: text.trim(), place: about, info: info() }); setText(''); field.current?.focus();
      void flush().then(said => onSent(said ?? (waitingNotes().length ? 'Saved. It sends when you have signal.' : 'Sent to Dixon')));
    }}>
      <div className="head-row"><span className="grow soft">About: {about}</span><button type="button" className="quiet" onClick={onClose}>Close</button></div>
      <textarea ref={field} rows={2} value={text} maxLength={2000} placeholder="What's broken, or what would be better?" aria-label="Your note" onChange={e => setText(e.target.value)} />
      <div className="head-row"><button type="button" className="quiet grow left" onClick={onList}>{news ? `${news} ${news === 1 ? 'answer' : 'answers'} from Dixon` : 'Your notes'}</button><button className="chip on" disabled={!text.trim()}>Send</button></div>
    </form>
  );
}
const STAGES: [Note['stage'], string, string][] = [['question', 'A question for you', ''], ['working', 'Working on it', ''], ['sent', 'Sent', "Dixon has these. You can still change or remove them."], ['live', 'Live', ''], ['aside', 'Not this one', '']];
function Card({ n, onChange }: { n: Note; onChange: () => Promise<void> }) {
  const [text, setText] = useState(''), [edit, setEdit] = useState<string | null>(null), { busy, err, run } = useBusy();
  const answer = (a: string) => run(async () => { await api.noteAnswer(n.id, a); await onChange(); });
  return (
    <article className="item">
      <p className="soft">{n.place} · {n.pending ? 'Waiting for signal' : shortDay(today(new Date(n.at)))}{n.fresh && <b className="new"> New</b>}</p>
      {edit === null ? <p className="words">{n.words}</p> : <textarea value={edit} rows={4} maxLength={2000} aria-label="Your note" onChange={e => setEdit(e.target.value)} />}
      {n.reply && <p className="reply"><b>Dixon:</b> {n.reply}</p>}
      {n.answer && <p className="soft">You said: {n.answer}</p>}
      {n.stage === 'question' && <><div className="talk">{n.options.map(o => <button key={o} className="chip" disabled={busy} onClick={() => answer(o)}>{o}</button>)}</div>
        <form className="row" onSubmit={e => { e.preventDefault(); if (text.trim()) void answer(text); }}><input value={text} maxLength={1000} placeholder="Or say it your way" aria-label="Your answer" onChange={e => setText(e.target.value)} /><button className="chip on" disabled={busy || !text.trim()}>Send</button></form></>}
      {n.stage === 'sent' && !n.answer && (edit === null
        ? <div className="talk"><button className="chip" onClick={() => setEdit(n.words)}>Change</button><button className="chip" disabled={busy} onClick={() => run(async () => { dropNote(n.id); await api.noteRemove(n.id).catch(e => { if (!n.pending) throw e; }); await onChange(); })}>Remove</button></div>
        : <div className="talk"><button className="chip on" disabled={busy || !edit.trim()} onClick={() => run(async () => { holdNote({ id: n.id, words: edit.trim(), place: n.place, info: info() }); const said = await flush(); setEdit(null); await onChange(); if (said) throw new Error(said); })}>Save</button><button className="chip" onClick={() => setEdit(null)}>Cancel</button></div>)}
      {err && <p className="err" role="alert">{err}</p>}
    </article>
  );
}
export function NotesPage({ stamp, onBack, onWrite, onSeen }: { stamp: number; onBack: () => void; onWrite: () => void; onSeen: () => void }) {
  const [list, setList] = useState<Note[] | null>(null), [err, setErr] = useState('');
  const load = useCallback(async () => {
    try {
      await flush();
      const got = await api.notes();
      // reading marks them seen on the server, so remember here what was new until this page closes
      setList(old => got.map(n => ({ ...n, fresh: n.fresh || !!old?.find(o => o.id === n.id && o.fresh && o.stage === n.stage) }))); setErr(''); onSeen();
    } catch (e) { setErr(e instanceof Error ? e.message : 'Try again'); }
  }, [onSeen]);
  useEffect(() => { void load(); }, [load, stamp]);
  const held = waitingNotes().map((w): Note => ({ ...w, stage: 'sent', reply: null, options: [], answer: null, at: new Date().toISOString(), fresh: false, pending: true }));
  const all = [...held, ...(list ?? []).filter(n => !held.some(h => h.id === n.id))];
  return (
    <main>
      <header className="top"><button className="quiet" onClick={onBack}>Back</button></header>
      <h1>Notes for Dixon</h1>
      <p className="soft lede">Something broken, confusing, or missing? Tap the note button on any screen and say it. Dixon gets your words, the screen you were on, and what kind of phone you have. Your friends don't see these.</p>
      <button className="big" onClick={onWrite}>Write a note</button>
      {err && <p className="err" role="alert">{err}</p>}
      {STAGES.map(([s, title, says]) => { const l = all.filter(n => n.stage === s); return l.length > 0 && <section key={s}><div className="sec"><h2>{title}</h2></div>{says && <p className="soft">{says}</p>}{l.map(n => <Card key={n.id} n={n} onChange={load} />)}</section>; })}
    </main>
  );
}
/** An open Home Screen app never reloads by itself, so it says when there's a newer one. It asks for the page itself, the
 * same thing a reload gets, so tapping never lands back on the old version. */
export function NewVersion() {
  const [is, setIs] = useState(false);
  useEffect(() => {
    const look = async () => { if (document.visibilityState !== 'visible' || !import.meta.env.PROD) return; try { const r = await fetch('./', { cache: 'no-store' }), t = r.ok ? await r.text() : ''; if (/assets\/index-/.test(t) && !t.includes(new URL(import.meta.url).pathname.split('/').pop()!)) setIs(true); } catch { /* no signal */ } };
    void look(); const t = setInterval(look, 300000); document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, []);
  return is ? <button className="newver" onClick={() => location.reload()}>New version ready. Tap to update.</button> : null;
}
