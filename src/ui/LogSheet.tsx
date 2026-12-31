import { useState } from 'react';
import type { Activity } from '../lib/types';
import type { Draft } from '../lib/api';
import type { RunData } from '../lib/gps';
import { addDays, today } from '../lib/dates';
import { partOfDay } from '../lib/gps';
import { clock, paceText } from '../lib/stats';
import { Pick, Sheet } from './bits';

const digits = (s: string, n: number) => s.replace(/\D/g, '').slice(0, n);
export type Fresh = { id: string; name: string; data: RunData; /** from Record, not a file */ rec?: boolean };
/** Types a run in, edits one, or names one that was just recorded or brought in (its miles and time are what the GPS says). */
export function LogSheet({ edit, fresh, coached, onSave, onDelete, onClose }: { edit: Activity | null; fresh: Fresh | null; /** the coach reads how it felt */ coached: boolean; onSave: (d: Draft) => void; onDelete: (a: Activity) => void; onClose: () => void }) {
  const from = edit ?? fresh?.data, secs = from ? Math.round(from.minutes * 60) : 0, now = today(), began = fresh ? new Date(fresh.data.started) : null, gps = !!fresh || !!edit?.started;
  const [title, setTitle] = useState(edit?.title ?? (fresh && began ? fresh.name || partOfDay(began) : ''));
  const [miles, setMiles] = useState(from?.miles ? String(from.miles) : ''), [min, setMin] = useState(from ? String(Math.floor(secs / 60)) : ''), [sec, setSec] = useState(from ? String(secs % 60).padStart(2, '0') : '');
  const [day, setDay] = useState(edit?.day ?? (began ? today(began) : now)), [effort, setEffort] = useState(edit?.effort ?? 0), [note, setNote] = useState(edit?.note ?? ''), [priv, setPriv] = useState(edit?.private ?? false), [other, setOther] = useState(!!edit && edit.day < addDays(now, -1));
  const mi = Math.round(Number(miles.replace(',', '.')) * 100) / 100, time = Number(min || 0) * 60 + Number(sec || 0), pace = mi > 0 && time ? time / 60 / mi : 0;
  const bad = miles && !(mi > 0 && mi <= 300) ? 'Check the miles' : Number(sec) > 59 ? 'Seconds go up to 59' : time > 86400 ? 'A day is the longest' : min && sec && time < 60 ? 'A minute is the shortest'
    : !day || day > now ? 'Pick today or earlier' : day < addDays(now, -3650) ? 'Pick a day in the last ten years' : '';
  const ready = !bad && mi > 0 && time >= 60;
  return (
    <Sheet title={edit ? 'Edit run' : fresh ? 'Nice run' : 'Type in a run'} about={edit ? 'Editing a run' : fresh ? 'Saving a recorded run' : 'Typing in a run'} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (ready) onSave({
        id: edit?.id ?? fresh?.id ?? crypto.randomUUID(), day, minutes: gps ? from!.minutes : Math.round((time / 60) * 100) / 100, miles: mi, effort: effort || null, note: note.trim() || null, private: priv, title: title.trim() || null,
        started: from?.started ?? null, elapsed: from?.elapsed ?? null, gain: from?.gain ?? null, high: from?.high ?? null, steps: from?.steps ?? null, bests: from?.bests ?? null, mini: fresh?.data.mini || null, ...(fresh ? { track: fresh.data.track, mine: fresh.data.mine } : {}),
      }); }}>
        {gps ? <p className="nums"><b>{mi}<small> mi</small></b><span>{clock(from!.minutes)}</span><span>{paceText(pace)} a mile</span></p> : <>
        <label className="dial"><input inputMode="decimal" value={miles} placeholder="0" aria-label="Miles" autoComplete="off" onFocus={e => e.target.select()} onChange={e => setMiles(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} /><span>miles</span></label>
        <div className="clock" role="group" aria-label="Time">
          <label><input inputMode="numeric" value={min} placeholder="0" aria-label="Minutes" autoComplete="off" onFocus={e => e.target.select()} onChange={e => setMin(digits(e.target.value, 4))} /><span>min</span></label>
          <label><input inputMode="numeric" value={sec} placeholder="00" aria-label="Seconds" autoComplete="off" onFocus={e => e.target.select()} onChange={e => setSec(digits(e.target.value, 2))} /><span>sec</span></label>
        </div>
        <p className="pace" role="status">{pace && !bad ? <><b>{paceText(pace)}</b> a mile{(pace < 4 || pace > 30) && '. Does that look right?'}</> : 'Your pace shows up here'}</p>
        </>}
        {!gps && <Pick label="When" value={other ? 'other' : day} options={[[now, 'Today'], [addDays(now, -1), 'Yesterday'], ['other', 'Another day']]} onChange={v => { if (v === 'other') setOther(true); else { setOther(false); setDay(v); } }} />}
        {other && !gps && <label className="row"><span>Day</span><input type="date" max={now} value={day} onChange={e => setDay(e.target.value)} /></label>}
        <Pick label="How did it feel?" value={effort} options={[[3, 'Easy'], [5, 'Good'], [7, 'Hard'], [9, 'All out']]} onChange={v => setEffort(v === effort ? 0 : v)} />{coached && <p className="soft">Your coach sets next week by this, so tell the truth.</p>}
        <label className="row"><span>Name</span><input value={title} maxLength={60} placeholder="Optional" onChange={e => setTitle(e.target.value)} /></label>
        <label className="row"><span>Note</span><input value={note} maxLength={280} placeholder="Optional" onChange={e => setNote(e.target.value)} /></label>
        <label className="row toggle"><span>Only I can see this</span><input type="checkbox" checked={priv} onChange={e => setPriv(e.target.checked)} /></label>
        <div className="dock">{bad && <p className="err" role="alert">{bad}</p>}<button className="big" disabled={!ready}>{edit ? 'Save changes' : 'Save'}</button>
          {edit && <button type="button" className="quiet danger" onClick={() => onDelete(edit)}>Delete this run</button>}</div>
      </form>
    </Sheet>
  );
}
