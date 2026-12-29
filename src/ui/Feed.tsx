import { useState } from 'react';
import type { Activity, Who } from '../lib/types';
import { SPORT } from '../lib/types';
import { api } from '../lib/api';
import { dayLabel } from '../lib/dates';
import { pace, paceText, time } from '../lib/stats';
import { Dot, useBusy } from './bits';

export function Numbers({ a }: { a: Activity }) {
  const p = pace(a);
  return (
    <p className="nums">
      {a.miles ? <b>{a.miles}<small> mi</small></b> : <b>{time(a.minutes)}</b>}
      {a.miles ? <span>{time(a.minutes)}</span> : null}
      {p && a.sport !== 'bike' && a.sport !== 'swim' ? <span>{paceText(p)} a mile</span> : null}
    </p>
  );
}
export function Item({ a, who, me, now, onEdit, onChange, onPerson }: { a: Activity; who: Who; me: string; now: string; onEdit: (a: Activity) => void; onChange: () => Promise<void>; onPerson?: (id: string) => void }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), { busy, err, run } = useBusy();
  const cheered = a.cheers.some(c => c.id === me), mine = a.who === me;
  const others = a.cheers.filter(c => c.id !== me).map(c => c.name);
  const cheerers = [...(cheered ? ['You'] : []), ...others];
  return (
    <article className="item">
      <div className="head-row">
        {onPerson && <button className="bare" onClick={() => onPerson(who.id)} aria-label={`Open ${who.name}`}><Dot p={who} /></button>}
        <div className="grow"><h3>{onPerson ? <>{mine ? 'You' : who.name} {SPORT[a.sport].did}</> : SPORT[a.sport].label}</h3>
          <p className="soft">{dayLabel(a.day, now)}{a.private && ' · Only you'}{a.pending && ' · Waiting for signal'}</p></div>
        {mine && <button className="quiet" onClick={() => onEdit(a)}>Edit</button>}
      </div>
      <Numbers a={a} />
      {a.note && <p className="note">{a.note}</p>}
      {!a.private && !a.pending && (
        <div className="talk">
          {!mine && <button className={`chip ${cheered ? 'on' : ''}`} aria-pressed={cheered} disabled={busy} onClick={() => run(async () => { await api.cheer(a.id, !cheered); await onChange(); })}>{cheered ? 'Cheered' : 'Cheer'}</button>}
          <button className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>{a.comments.length ? `${a.comments.length} ${a.comments.length === 1 ? 'comment' : 'comments'}` : 'Comment'}</button>
          {cheerers.length > 0 && <span className="soft">{cheerers.length > 2 ? `${cheerers.slice(0, 2).join(', ')} and ${cheerers.length - 2} more` : cheerers.join(' and ')} cheered</span>}
        </div>
      )}
      {open && (
        <div className="comments">
          {a.comments.map(c => <p key={c.id}><b>{c.who === me ? 'You' : c.name}</b> {c.body} {c.who === me && <button className="quiet small" onClick={() => run(async () => { await api.uncomment(c.id); await onChange(); })}>Delete</button>}</p>)}
          <form onSubmit={e => { e.preventDefault(); if (text.trim()) void run(async () => { await api.comment(a.id, text.trim()); setText(''); await onChange(); }); }}>
            <input value={text} maxLength={280} onChange={e => setText(e.target.value)} placeholder="Say something nice" aria-label="Comment" /><button className="chip on" disabled={busy || !text.trim()}>Send</button>
          </form>
        </div>
      )}
      {err && <p className="err" role="alert">{err}</p>}
    </article>
  );
}
