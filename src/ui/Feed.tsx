import { useState } from 'react';
import type { Activity, Who } from '../lib/types';
import { api } from '../lib/api';
import { dayLabel } from '../lib/dates';
import { clock, pace, paceText } from '../lib/stats';
import { Dot, Shape, tint, useBusy } from './bits';

export function Numbers({ a }: { a: Activity }) {
  const p = pace(a);
  return <span className="nums">{a.miles && <b>{a.miles}<small> mi</small></b>}<span>{clock(a.minutes)}</span>{p && <span>{paceText(p)} a mile</span>}</span>;
}
/** Cheers and comments, on the feed and on a run's own page. */
export function Talk({ a, me, onChange }: { a: Activity; me: string; onChange: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), { busy, err, run } = useBusy();
  const cheered = a.cheers.some(c => c.id === me), mine = a.who === me;
  const cheerers = [...(cheered ? ['You'] : []), ...a.cheers.filter(c => c.id !== me).map(c => c.name)];
  return (
    <>
      {!a.private && !a.pending && (
        <div className="talk">
          {!mine && <button className={`chip ${cheered ? 'on' : ''}`} aria-pressed={cheered} disabled={busy} onClick={() => run(async () => { await api.cheer(a.id, !cheered); await onChange(); })}>{cheered ? 'Cheered' : 'Cheer'}</button>}
          <button className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>{a.comments.length ? `${a.comments.length} ${a.comments.length === 1 ? 'comment' : 'comments'}` : 'Comment'}</button>
          {cheerers.length > 0 && <span className="soft">{cheerers.length > 2 ? `${cheerers.slice(0, 2).join(', ')} and ${cheerers.length - 2} more` : cheerers.join(' and ')} cheered</span>}
        </div>
      )}
      {open && !a.private && (
        <div className="comments">
          {a.comments.map(c => <p key={c.id}><b>{c.who === me ? 'You' : c.name}</b> {c.body} {c.who === me && <button className="quiet small" disabled={busy} onClick={() => run(async () => { await api.uncomment(c.id); await onChange(); })}>Delete</button>}</p>)}
          <form onSubmit={e => { e.preventDefault(); if (text.trim()) void run(async () => { await api.comment(a.id, text.trim()); setText(''); await onChange(); }); }}>
            <input value={text} maxLength={280} onChange={e => setText(e.target.value)} placeholder="Say something nice" aria-label="Comment" /><button className="chip on" disabled={busy || !text.trim()}>Send</button>
          </form>
        </div>
      )}
      {err && <p className="err" role="alert">{err}</p>}
    </>
  );
}
export function Item({ a, who, me, now, onEdit, onChange, onOpen, onPerson }: { a: Activity; who: Who; me: string; now: string; onEdit: (a: Activity) => void; onChange: () => Promise<void>; onOpen: (id: string) => void; onPerson?: (id: string) => void }) {
  const mine = a.who === me, day = dayLabel(a.day, now);
  return (
    <article className="item" style={tint(who.color)}>
      <div className="head-row">
        {onPerson && <button className="bare" onClick={() => onPerson(who.id)} aria-label={`Open ${who.name}`}><Dot p={who} /></button>}
        <div className="grow"><h3>{onPerson ? `${mine ? 'You' : who.name} ran` : a.title || day}</h3>
          <p className="soft">{[(onPerson || a.title) && day, a.private && 'Only you', a.pending && 'Waiting for signal'].filter(Boolean).join(' · ')}</p></div>
        {mine && <button className="quiet" onClick={() => onEdit(a)}>Edit</button>}
      </div>
      <button className="bare open" onClick={() => onOpen(a.id)} aria-label={`Open ${mine ? 'your' : `${who.name}'s`} run, ${a.miles ?? 0} miles, ${day}`}>
        <span className="grow">{onPerson && a.title && <b className="named">{a.title}</b>}<Numbers a={a} />{a.note && <span className="note">{a.note}</span>}</span>
        {a.mini && <Shape d={a.mini} />}
      </button>
      <Talk a={a} me={me} onChange={onChange} />
    </article>
  );
}
