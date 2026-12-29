import { useState } from 'react';
import { COLORS, SPORT, SPORTS, type Crew, type Goal, type Home, type Metric, type Sport } from '../lib/types';
import { api, store } from '../lib/api';
import { addDays, monthName, monthOf, shortDay, today } from '../lib/dates';
import { unit } from '../lib/stats';
import { Dot, Pick, Sheet, cleanCode, useBusy } from './bits';
import { shareInvite } from './Home';

const METRICS: [Metric, string][] = [['times', 'Workouts'], ['minutes', 'Minutes'], ['miles', 'Miles']];
const DEFAULT: Record<Metric, string> = { times: '3', minutes: '120', miles: '6' };
const num = (s: string) => Math.round(Number(s.replace(',', '.')) * 10) / 10;
function SportSelect({ value, onChange }: { value: Sport | null; onChange: (s: Sport | null) => void }) {
  return <label className="row"><span>Counts</span><select value={value ?? ''} onChange={e => onChange((e.target.value || null) as Sport | null)}><option value="">Everything</option>{SPORTS.map(s => <option key={s} value={s}>{SPORT[s].label} only</option>)}</select></label>;
}
export function Swatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return <div className="swatches" role="group" aria-label="Your color">{COLORS.map((c, i) => <button type="button" key={c} style={{ background: c }} aria-pressed={c === value} aria-label={`Color ${i + 1}`} onClick={() => onChange(c)} />)}</div>;
}
export function GoalSheet({ goals, onDone, onClose }: { goals: Goal[]; onDone: () => Promise<void>; onClose: () => void }) {
  const live = goals.filter(g => !g.ended), [edit, setEdit] = useState<Goal | 'new' | null>(null), { busy, err, run, setErr } = useBusy();
  const [metric, setMetric] = useState<Metric>('times'), [sport, setSport] = useState<Sport | null>(null), [target, setTarget] = useState('3');
  const open = (g: Goal | 'new') => { setErr(''); setEdit(g); setMetric(g === 'new' ? 'miles' : g.metric); setSport(g === 'new' ? 'run' : g.sport); setTarget(g === 'new' ? '6' : String(g.target)); };
  const t = num(target), ok = t > 0 && t <= 10000 && (metric === 'miles' || Number.isInteger(t));
  return (
    <Sheet title={edit ? (edit === 'new' ? 'Add a goal' : 'Change goal') : 'Weekly goals'} onClose={onClose}>
      {!edit ? <>
        {live.map(g => <div className="row" key={g.id}><span><b>{g.target} {g.sport ? SPORT[g.sport].label.toLowerCase() + ' ' : ''}{unit(g.metric, g.target)}</b> a week</span><button className="quiet" onClick={() => open(g)}>Change</button></div>)}
        <p className="soft">Weeks run Monday to Sunday. Your lane fills as you get closer, and with more than one goal they count evenly.</p>
        {live.length < 3 && <button className="chip" onClick={() => open('new')}>Add a goal</button>}
      </> : <form onSubmit={e => { e.preventDefault(); if (ok) void run(async () => { await api.goalSet(edit === 'new' ? null : edit.id, { metric, sport, target: t }); await onDone(); setEdit(null); }); }}>
        <Pick label="Count" options={METRICS} value={metric} onChange={m => { setMetric(m); setTarget(DEFAULT[m]); if (m === 'miles' && sport && !SPORT[sport].miles) setSport(null); }} />
        <label className="row"><span>{metric === 'times' ? 'How many a week' : `${METRICS.find(m => m[0] === metric)![1]} a week`}</span><input inputMode="decimal" value={target} onFocus={e => e.target.select()} onChange={e => setTarget(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} /></label>
        <SportSelect value={sport} onChange={setSport} />
        <div className="dock"><button className="big" disabled={!ok || busy}>Save goal</button>
          {edit !== 'new' && live.length > 1 && <button type="button" className="quiet danger" disabled={busy} onClick={() => run(async () => { await api.goalEnd(edit.id); await onDone(); setEdit(null); })}>Remove this goal</button>}
          <button type="button" className="quiet" onClick={() => setEdit(null)}>Back</button></div>
      </form>}
      {err && <p className="err" role="alert">{err}</p>}
    </Sheet>
  );
}
export function ChallengeSheet({ crew, onDone, onClose }: { crew: Crew; onDone: () => Promise<void>; onClose: () => void }) {
  const now = today(), { busy, err, run } = useBusy(), monthEnd = addDays(addDays(monthOf(now) + '-01', 31).slice(0, 7) + '-01', -1);
  const [kind, setKind] = useState<'together' | 'most'>('together'), [metric, setMetric] = useState<Metric>('miles'), [sport, setSport] = useState<Sport | null>(null), [target, setTarget] = useState('40');
  const [len, setLen] = useState<'7' | '30' | 'date'>('30'), [date, setDate] = useState(monthEnd > addDays(now, 6) ? monthEnd : addDays(now, 13)), [name, setName] = useState('');
  const ends = len === 'date' ? date : addDays(now, +len - 1), t = num(target);
  const auto = kind === 'together' ? `${t || ''} ${unit(metric, t)} together` : `Most ${unit(metric, 2)} by ${shortDay(ends || now)}`;
  const bad = kind === 'together' && !(t > 0 && t <= 999999) ? 'Pick a number to hit' : !ends || ends < now ? 'Pick an end date that is still ahead' : ends > addDays(now, 62) ? 'Two months is the longest' : '';
  return (
    <Sheet title="Start a challenge" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (!bad) void run(async () => { await api.challengeNew(crew.id, { name: name.trim() || auto.slice(0, 40), kind, metric, sport, target: kind === 'together' ? t : null, starts: now, ends }); await onDone(); onClose(); }); }}>
        <Pick label="What kind" value={kind} options={[['together', 'Hit it together'], ['most', 'Who does the most']]} onChange={setKind} />
        <Pick label="Count" options={METRICS} value={metric} onChange={m => { setMetric(m); setTarget({ times: '20', minutes: '1000', miles: '40' }[m]); }} />
        {kind === 'together' && <label className="row"><span>Goal for everyone</span><input inputMode="decimal" value={target} onFocus={e => e.target.select()} onChange={e => setTarget(e.target.value.replace(/[^\d.,]/g, '').slice(0, 7))} /></label>}
        <SportSelect value={sport} onChange={setSport} />
        <Pick label="How long" value={len} options={[['7', 'One week'], ['30', '30 days'], ['date', 'Pick an end date']]} onChange={setLen} />
        {len === 'date' && <label className="row"><span>Ends</span><input type="date" min={now} max={addDays(now, 62)} value={date} onChange={e => setDate(e.target.value)} /></label>}
        <label className="row"><span>Name</span><input value={name} maxLength={40} placeholder={auto} onChange={e => setName(e.target.value)} /></label>
        <p className="soft">Starts today. Workouts marked "Only I can see this" don't count toward it.</p>
        <div className="dock">{(bad || err) && <p className="err" role="alert">{bad || err}</p>}<button className="big" disabled={!!bad || busy}>Start it</button></div>
      </form>
    </Sheet>
  );
}
export function CrewSheet({ d, onSwitch, onClose, toast }: { d: Home; onSwitch: (id: string | null) => Promise<void>; onClose: () => void; toast: (s: string) => void }) {
  const [name, setName] = useState(d.crew?.name ?? ''), [fresh, setFresh] = useState(''), [code, setCode] = useState(''), [sure, setSure] = useState(false), { busy, err, run } = useBusy();
  const c = d.crew;
  return (
    <Sheet title={c ? 'Your crew' : 'Start or join a crew'} onClose={onClose}>
      {c && <>
        <form className="row" onSubmit={e => { e.preventDefault(); void run(async () => { await api.rename(c.id, name); await onSwitch(c.id); toast('Renamed'); }); }}><input aria-label="Crew name" value={name} maxLength={30} onChange={e => setName(e.target.value)} />{name.trim() && name.trim() !== c.name && <button className="chip on" disabled={busy}>Rename</button>}</form>
        <div className="row"><span>Invite code <b className="codeline">{c.code}</b></span><button className="chip on" onClick={async () => { if (await shareInvite(c.name, c.code)) toast('Invite link copied'); }}>Share invite</button></div>
        <ul className="mates">{d.people.map(p => <li key={p.id}><Dot p={p} size={32} /> {p.name}{p.id === d.me.id && ' (you)'}</li>)}</ul>
      </>}
      {d.crews.length > 1 && <Pick label="Your crews" value={c?.id ?? ''} options={d.crews.map(x => [x.id, x.name] as [string, string])} onChange={id => run(async () => { await onSwitch(id); onClose(); })} />}
      <h3>{c ? 'Another crew' : 'Join with a code'}</h3>
      <form className="row" onSubmit={e => { e.preventDefault(); if (code.length === 6) void run(async () => { const x = await api.join(code); await onSwitch(x.id); onClose(); }); }}><input aria-label="Invite code" autoCapitalize="characters" placeholder="Invite code" value={code} onChange={e => setCode(cleanCode(e.target.value))} /><button className="chip" disabled={busy || code.length < 6}>Join</button></form>
      <form className="row" onSubmit={e => { e.preventDefault(); if (fresh.trim()) void run(async () => { const x = await api.crewNew(fresh); await onSwitch(x.id); onClose(); }); }}><input aria-label="New crew name" placeholder="Name a new crew" maxLength={30} value={fresh} onChange={e => setFresh(e.target.value)} /><button className="chip" disabled={busy || !fresh.trim()}>Start</button></form>
      {err && <p className="err" role="alert">{err}</p>}
      {c && (sure ? <button className="quiet danger" disabled={busy} onClick={() => run(async () => { await api.leave(c.id); await onSwitch(null); onClose(); })}>Yes, leave {c.name}</button> : <button className="quiet" onClick={() => setSure(true)}>Leave this crew</button>)}
    </Sheet>
  );
}
export function MeSheet({ d, onDone, onGone, onNotes, onClose }: { d: Home; onDone: () => Promise<void>; onGone: () => void; onNotes: () => void; onClose: () => void }) {
  const [name, setName] = useState(d.me.name), [color, setColor] = useState(d.me.color), [code, setCode] = useState(''), [sure, setSure] = useState(false), { busy, err, run } = useBusy();
  return (
    <Sheet title="Settings" onClose={onClose}>
      <label className="row"><span>Name</span><input value={name} maxLength={24} onChange={e => setName(e.target.value)} /></label>
      <Swatches value={color} onChange={setColor} />
      <button className="big" disabled={busy || !name.trim() || (name.trim() === d.me.name && color === d.me.color)} onClick={() => run(async () => { await api.updateMe(name, color); await onDone(); onClose(); })}>Save</button>
      <h3>Something off, or missing?</h3>
      <button className="chip" onClick={onNotes}>Notes for Dixon</button>
      <h3>Use it on another phone or browser</h3>
      <p className="soft">Open Run Fast there, tap "I already have Run Fast", and type this code.</p>
      {code ? <p className="code">{code}</p> : <button className="chip" disabled={busy} onClick={() => run(async () => setCode(await api.linkCode()))}>Get a code</button>}
      <h3>Who sees what</h3>
      <p className="soft">People in your crews see your workouts, notes and goals. Anything marked "Only I can see this" stays with you, though it still counts toward your own goal.</p>
      {err && <p className="err" role="alert">{err}</p>}
      {sure ? <button className="quiet danger" disabled={busy} onClick={() => run(async () => { await api.deleteMe(); onGone(); })}>Yes, delete everything of mine for good</button> : <button className="quiet" onClick={() => setSure(true)}>Delete my account</button>}
    </Sheet>
  );
}
export const forget = () => ['token', 'home', 'waiting', 'waitingnotes', 'notetext', 'noteplace', 'crew', 'keepit'].forEach(k => store.put(k, null));
