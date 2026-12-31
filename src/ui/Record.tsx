import { useEffect, useRef, useState } from 'react';
import { MILE, summarize, walk, type Pt, type RunData } from '../lib/gps';
import { store } from '../lib/api';
import { clock, paceText } from '../lib/stats';
import { cues, opening, spot, type Session, type Tone } from '../lib/coach';
import { NAME, todo } from '../lib/coachText';
import { loadVoice, says, say, wakeVoice } from '../lib/voice';
import { Blocks } from './Blocks';

// Records a run with the phone's GPS. A web app only hears GPS while it's open with the screen on, so it keeps the screen
// awake and gives it a black, locked face for a pocket. Every few seconds the run is written down, so nothing is lost if it closes.
export type Guide = { s: Session; tone: Tone };
/** `sec` is running time so far, pauses out: what the coach goes by. */
type Kept = { on: boolean; sec?: number; guide?: Guide; pts: [number, number, number | null, number, 0 | 1][] };
const KEY = 'rec', GOOD = 35;
export const recording = () => !!store.get(KEY);
export const clearRecording = () => store.put(KEY, null);
const kept = (): Kept | null => { try { return JSON.parse(store.get(KEY) || 'null'); } catch { return null; } };
const toPts = (k: Kept): Pt[] => k.pts.map(([lat, lon, ele, t, b]) => ({ lat, lon, ele, t, ...(b ? { brk: true } : {}) }));

const CALL = { warm: 'Warm-up walk', run: 'Run', walk: 'Walk', fast: 'Quick feet', steady: 'Run stronger', cool: 'Cool-down walk', end: 'Done' };
export function Record({ guide, onDone, onLeave }: { guide: Guide | null; onDone: (d: RunData, guide: Guide | null) => void; onLeave: () => void }) {
  const run = useRef<Kept | null>(kept()), since = useRef<number | null>(run.current?.on ? Date.now() : null), heard = useRef(-1), far = useRef(0), was = useRef(0), [line, setLine] = useState(''), brk = useRef(!!run.current), [going, setGoing] = useState(!!run.current?.on), [, tick] = useState(0);
  const [fix, setFix] = useState<number | null>(null), [msg, setMsg] = useState(''), [awake, setAwake] = useState(true), [locked, setLocked] = useState(false), [sure, setSure] = useState(false), hold = useRef(0), on = useRef(going); on.current = going;
  const g = run.current ? run.current.guide ?? null : guide, secs = () => (run.current?.sec ?? 0) + (since.current ? (Date.now() - since.current) / 1000 : 0);
  const speak = (ids: string[]) => { if (!ids.length) return; void say(ids); const w = ids.filter(i => i !== 'tick'); if (w.length) setLine(w.map(says).join(' ')); };
  const keep = () => { if (!run.current) return; run.current.sec = secs(); since.current = since.current && Date.now(); store.put(KEY, JSON.stringify(run.current)); };
  useEffect(() => { if (g) loadVoice(); }, [!!g]); // eslint-disable-line
  // Once a second: everything the coach would have said since the last look. A slow second or a skipped one loses nothing.
  const listen = useRef(() => {}); listen.current = () => {
    if (!g || !run.current || !on.current) return; const t = secs(), mi = far.current;
    if (heard.current >= 0) speak(cues(g.s, g.tone, heard.current, t, was.current, mi)); heard.current = t; was.current = mi;
  };
  useEffect(() => {
    if (!navigator.geolocation) { setMsg("This phone won't share where it is."); return; }
    const w = navigator.geolocation.watchPosition(p => {
      const c = p.coords; setFix(c.accuracy); setMsg('');
      if (!on.current || !run.current || c.accuracy > GOOD) return;
      const t = Math.abs(p.timestamp - Date.now()) < 60000 ? p.timestamp / 1000 : Date.now() / 1000;
      run.current.pts.push([c.latitude, c.longitude, c.altitude, Math.round(t * 10) / 10, brk.current ? 1 : 0]); brk.current = false;
    }, e => setMsg(e.code === 1 ? 'Run Fast needs your location to record. On an iPhone: Settings, Privacy & Security, Location Services, Safari Websites, While Using.' : 'Looking for GPS. It works best outside.'), { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    return () => navigator.geolocation.clearWatch(w);
  }, []);
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, off = false;
    const stay = async () => { if (document.visibilityState !== 'visible') { keep(); since.current = null; return; } if (on.current) since.current ??= Date.now(); try { const l = await navigator.wakeLock.request('screen'); if (off) void l.release(); else { lock = l; setAwake(true); } } catch { setAwake(false); } };
    void stay(); document.addEventListener('visibilitychange', stay); addEventListener('pagehide', keep);
    const a = setInterval(() => { tick(n => n + 1); listen.current(); }, 1000), b = setInterval(() => { if (on.current) keep(); }, 5000);
    return () => { off = true; keep(); void lock?.release().catch(() => {}); document.removeEventListener('visibilitychange', stay); removeEventListener('pagehide', keep); clearInterval(a); clearInterval(b); };
  }, []);
  const pts = run.current ? toPts(run.current) : [], w = pts.length ? walk(pts) : null, mi = (w?.d.at(-1) ?? 0) / MILE, min = (w?.moving.at(-1) ?? 0) / 60;
  far.current = mi; const now = g ? spot(g.s, secs(), mi) : null, left = now?.left != null ? clock(Math.ceil(now.left) / 60) : null;
  // the last quarter mile or so, not a jumpy instant
  const back = w ? w.d.findIndex(d => d >= w.d[w.d.length - 1] - 400) : 0, gone = w ? (w.d[w.d.length - 1] - w.d[back]) / MILE : 0, lately = w && gone > 0.05 ? (w.moving[w.moving.length - 1] - w.moving[back]) / 60 / gone : 0;
  const start = () => { const first = !run.current; run.current ??= { on: true, sec: 0, pts: [], ...(guide ? { guide } : {}) }; run.current.on = true; since.current = Date.now(); if (g) { wakeVoice(); heard.current = secs(); was.current = mi; if (first) speak(opening(g.s)); } brk.current = run.current.pts.length > 0; setGoing(true); setSure(false); keep(); };
  const pause = () => { if (run.current) run.current.on = false; keep(); since.current = null; setGoing(false); keep(); };
  const finish = () => { keep(); const d = summarize(pts); if (d) onDone(d, g); else setMsg("There isn't enough of a run here to save yet."); };
  const press = () => { hold.current = window.setTimeout(() => setLocked(false), 900); }, let_go = () => clearTimeout(hold.current);
  if (locked) return (
    <div className="record pocket" onPointerDown={press} onPointerUp={let_go} onPointerCancel={let_go} onContextMenu={e => e.preventDefault()}>
      {now && <p className="call">{CALL[now.k]}{left && <b>{left}</b>}</p>}
      <p><b>{mi.toFixed(2)}</b> mi</p><p>{clock(min)}</p><p className="hint">Hold anywhere to unlock</p>
    </div>);
  return (
    <div className="record">
      <header><button className="quiet" onClick={onLeave} disabled={going}>{run.current ? (going ? 'Recording' : 'Leave it for now') : 'Back'}</button><span className="soft" role="status">{fix === null ? 'Finding you' : fix <= 12 ? 'GPS is strong' : fix <= GOOD ? 'GPS is okay' : 'GPS is weak'}</span></header>
      {g && <div className="guide"><h2>{NAME[g.s.kind]}</h2>{!run.current && <p className="soft">{todo(g.s)}</p>}<Blocks s={g.s} at={run.current ? (g.s.miles !== null ? mi / g.s.miles : secs() / (g.s.mins * 60)) : undefined} /></div>}
      {now && run.current && left ? <div className="far timed" data-k={now.k}><span>{CALL[now.k]}{now.of && now.of > 1 && now.n > 0 && now.k !== 'cool' ? `, ${now.n} of ${now.of}` : ''}</span><b>{left}</b><span>{mi.toFixed(2)} miles</span></div>
        : <div className="far">{now && run.current && <span>{CALL[now.k]}</span>}<b>{mi.toFixed(2)}</b><span>{g?.s.miles != null ? `of ${g.s.miles} miles` : 'miles'}</span></div>}
      {going && line && <p className="caption" aria-live="polite">{line}</p>}
      <dl><div><dd>{clock(min)}</dd><dt>Time</dt></div><div><dd>{lately ? paceText(lately) : '-:--'}</dd><dt>Pace now</dt></div><div><dd>{mi > 0.05 ? paceText(min / mi) : '-:--'}</dd><dt>Average</dt></div></dl>
      {msg && <p className="err" role="alert">{msg}</p>}
      {!awake && <p className="soft">This phone may turn its screen off, and that stops the recording. Set Auto-Lock to Never for the run: Settings, Display & Brightness.</p>}
      {g && !run.current && <div className="hear"><button className="chip" onClick={() => { wakeVoice(); speak(['tick', 'hello']); }}>Hear your coach</button><p className="soft">Plays over your music. Take your phone off silent or you won't hear it.</p></div>}
      {!run.current && <p className="soft">Keep Run Fast open while you run. The screen stays on, so use the pocket lock. Switching to another app or locking the phone pauses the GPS.</p>}
      <div className="go">
        {going ? <><button className="big" onClick={() => setLocked(true)}>Lock for my pocket</button><button className="big second" onClick={pause}>Pause</button></>
          : run.current ? <><button className="big" onClick={start}>Keep going</button><button className="big second" onClick={finish}>Finish</button>
            {sure ? <button className="quiet danger" onClick={() => { run.current = null; clearRecording(); onLeave(); }}>Yes, throw this run away</button> : <button className="quiet" onClick={() => setSure(true)}>Throw it away</button>}</>
            : <button className="big start" disabled={fix === null} onClick={start}>Start</button>}
      </div>
    </div>
  );
}
