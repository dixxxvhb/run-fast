import { useMemo, useState } from 'react';
import { SPORT, SPORTS, type Activity, type Sport } from '../lib/types';
import type { Draft } from '../lib/api';
import { addDays, today } from '../lib/dates';
import { Pick, Sheet } from './bits';

const usual = (mine: Activity[], s: Sport) => { const l = mine.find(a => a.sport === s); return { minutes: String(l?.minutes ?? SPORT[s].usual), miles: l?.miles ? String(l.miles) : '' }; };
export function LogSheet({ mine, edit, onSave, onDelete, onClose }: { mine: Activity[]; edit: Activity | null; onSave: (d: Draft) => void; onDelete: (a: Activity) => void; onClose: () => void }) {
  const first = useMemo<Sport>(() => {
    const n = new Map<Sport, number>(); mine.forEach(a => n.set(a.sport, (n.get(a.sport) ?? 0) + 1));
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'run';
  }, []); // eslint-disable-line
  const [sport, setSport] = useState<Sport>(edit?.sport ?? first);
  const start = edit ? { minutes: String(edit.minutes), miles: edit.miles ? String(edit.miles) : '' } : usual(mine, sport);
  const [minutes, setMinutes] = useState(start.minutes), [miles, setMiles] = useState(start.miles), [touched, setTouched] = useState(!!edit);
  const now = today(), [day, setDay] = useState(edit?.day ?? now), [effort, setEffort] = useState(edit?.effort ?? 0);
  const [note, setNote] = useState(edit?.note ?? ''), [priv, setPriv] = useState(edit?.private ?? false), [other, setOther] = useState(!!edit && edit.day < addDays(now, -1));
  const choose = (s: Sport) => { setSport(s); if (!touched) { const u = usual(mine, s); setMinutes(u.minutes); setMiles(u.miles); } };
  const min = Math.round(Number(minutes)), mi = Math.round(Number(miles.replace(',', '.')) * 100) / 100, takesMiles = SPORT[sport].miles;
  const bad = !(min >= 1 && min <= 1440) ? 'Minutes go from 1 to 1440' : takesMiles && miles && !(mi > 0 && mi <= 300) ? 'Check the miles' : !day || day > now ? 'Pick today or earlier' : day < addDays(now, -729) ? 'Pick a day in the last two years' : '';
  const step = (n: number) => { setTouched(true); setMinutes(String(Math.max(5, Math.min(1440, (min || 0) + n)))); };
  return (
    <Sheet title={edit ? 'Edit workout' : 'What did you do?'} about={edit ? 'Editing a workout' : 'Adding a workout'} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (!bad) onSave({ id: edit?.id ?? crypto.randomUUID(), sport, day, minutes: min, miles: takesMiles && mi > 0 ? mi : null, effort: effort || null, note: note.trim() || null, private: priv }); }}>
        <div className="sports" role="group" aria-label="Workout">{SPORTS.map(s => <button type="button" key={s} aria-pressed={s === sport} onClick={() => choose(s)}>{SPORT[s].label}</button>)}</div>
        <div className="dial">
          <button type="button" onClick={() => step(-5)} aria-label="5 minutes less">−</button>
          <label><input inputMode="numeric" value={minutes} aria-label="Minutes" onFocus={e => e.target.select()} onChange={e => { setTouched(true); setMinutes(e.target.value.replace(/\D/g, '').slice(0, 4)); }} /><span>minutes</span></label>
          <button type="button" onClick={() => step(5)} aria-label="5 minutes more">+</button>
        </div>
        {takesMiles && <label className="row"><span>Miles</span><input inputMode="decimal" placeholder="Skip if you don't know" value={miles} onChange={e => { setTouched(true); setMiles(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6)); }} /></label>}
        <Pick label="When" value={other ? 'other' : day} options={[[now, 'Today'], [addDays(now, -1), 'Yesterday'], ['other', 'Another day']]} onChange={v => { if (v === 'other') setOther(true); else { setOther(false); setDay(v); } }} />
        {other && <label className="row"><span>Day</span><input type="date" max={now} value={day} onChange={e => setDay(e.target.value)} /></label>}
        <Pick label="How did it feel?" value={effort} options={[[3, 'Easy'], [5, 'Good'], [7, 'Hard'], [9, 'All out']]} onChange={v => setEffort(v === effort ? 0 : v)} />
        <label className="row"><span>Note</span><input value={note} maxLength={280} placeholder="Optional" onChange={e => setNote(e.target.value)} /></label>
        <label className="row toggle"><span>Only I can see this</span><input type="checkbox" checked={priv} onChange={e => setPriv(e.target.checked)} /></label>
        <div className="dock">{bad && <p className="err" role="alert">{bad}</p>}<button className="big" disabled={!!bad}>{edit ? 'Save changes' : 'Save'}</button>
          {edit && <button type="button" className="quiet danger" onClick={() => onDelete(edit)}>Delete this workout</button>}</div>
      </form>
    </Sheet>
  );
}
