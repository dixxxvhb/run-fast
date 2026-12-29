import { useState } from 'react';
import type { Activity, PersonPage as P } from '../lib/types';
import { SPORT } from '../lib/types';
import { addDays, addMonths, monthName, monthOf, shortDay, today, weekStart, weekday } from '../lib/dates';
import { bests, goalProgress, monthCompare, pace, paceText, round1, streak, time, total, unit, weekHit } from '../lib/stats';
import { Dot, tint } from './bits';
import { Item } from './Feed';

export function PersonPage({ p, me, onBack, onEdit, onChange, onGoals, onMe }: { p: P; me: string; onBack: () => void; onEdit: (a: Activity) => void; onChange: () => Promise<void>; onGoals: () => void; onMe: () => void }) {
  const now = today(), mine = p.id === me, acts = p.activities, week = weekStart(now), [month, setMonth] = useState(monthOf(now)), [n, setN] = useState(15);
  const weeks = Array.from({ length: 8 }, (_, i) => { const w = addDays(week, (i - 7) * 7); return { w, min: total(acts, 'minutes', null, w, addDays(w, 6)), hit: weekHit(p.goals, acts, w) }; });
  const top = Math.max(60, ...weeks.map(w => w.min)), s = streak(p.goals, acts, now), c = monthCompare(acts, now), b = bests(acts);
  const first = month + '-01', days = +addDays(addMonths(month, 1) + '-01', -1).slice(8), blank = weekday(first);
  const dayMin = (d: string) => total(acts, 'minutes', null, d, d);
  const oldest = acts.at(-1)?.day ?? now;
  return (
    <main className="person" style={tint(p.color)}>
      <header className="top"><button className="quiet" onClick={onBack}>Back</button>{mine && <button className="quiet" onClick={onMe}>Settings</button>}</header>
      <div className="who"><Dot p={p} size={64} /><div><h1>{p.name}</h1><p className="soft">{s ? `${s} ${s === 1 ? 'week' : 'weeks'} in a row on goal` : 'Working on this week'}</p></div></div>
      <section><div className="sec"><h2>{mine ? 'Your week' : 'This week'}</h2>{mine && <button className="quiet" onClick={onGoals}>Change goals</button>}</div>
        {goalProgress(p.goals, acts, week).map(g => <div className="goal" key={g.goal.id}><p><b>{round1(g.done)}</b> of {g.goal.target} {g.goal.sport ? SPORT[g.goal.sport].label.toLowerCase() + ' ' : ''}{unit(g.goal.metric, g.goal.target)}</p><i style={{ ['--w' as string]: g.part }} /></div>)}</section>
      <section><div className="sec"><h2>Last 8 weeks</h2><span className="soft">Filled means on goal</span></div>
        <ol className="bars">{weeks.map(w => <li key={w.w} aria-label={`Week of ${shortDay(w.w)}: ${time(w.min)}${w.hit ? ', on goal' : ''}`}><span className="soft">{w.min || ''}</span><i className={w.hit ? 'hit' : ''} style={{ height: `${Math.max(4, (w.min / top) * 100)}%` }} /><span className="soft">{shortDay(w.w)}</span></li>)}</ol></section>
      <section><div className="sec"><button className="quiet" disabled={month <= monthOf(oldest)} onClick={() => setMonth(addMonths(month, -1))}>Earlier</button><h2>{monthName(month)} {month.slice(0, 4)}</h2><button className="quiet" disabled={month >= monthOf(now)} onClick={() => setMonth(addMonths(month, 1))}>Later</button></div>
        <div className="cal">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={i} className="soft" aria-hidden>{x}</span>)}{Array.from({ length: blank }, (_, i) => <span key={'b' + i} />)}
          {Array.from({ length: days }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`, m = dayMin(d); return <span key={d} className={`day ${m ? 'on' : ''} ${d === now ? 'now' : ''} ${d > now ? 'ahead' : ''}`} aria-label={m ? `${shortDay(d)}: ${time(m)}` : undefined}>{m > 0 && <i style={{ transform: `scale(${Math.min(1, 0.62 + m / 160)})` }} />}<b>{i + 1}</b></span>; })}</div></section>
      <section><div className="sec"><h2>{monthName(monthOf(now))} so far</h2><span className="soft">vs. {monthName(addMonths(monthOf(now), -1))} by this day</span></div>
        <dl className="stats">{([['Workouts', c.now.times, c.before.times], ['Minutes', c.now.minutes, c.before.minutes], ['Miles', round1(c.now.miles), round1(c.before.miles)]] as const).map(([l, a, z]) => <div key={l}><dt>{l}</dt><dd>{a}</dd><dd className="soft">{z} then</dd></div>)}</dl></section>
      {(b.longest || b.most) && <section><div className="sec"><h2>Personal bests</h2></div><dl className="bests">
        {b.longest && <div><dt>Longest run</dt><dd>{b.longest.miles} mi</dd><dd className="soft">{shortDay(b.longest.day)}</dd></div>}
        {b.fastest && <div><dt>Fastest pace, a mile or more</dt><dd>{paceText(pace(b.fastest)!)}</dd><dd className="soft">{shortDay(b.fastest.day)}</dd></div>}
        {b.most && <div><dt>Longest workout</dt><dd>{time(b.most.minutes)}</dd><dd className="soft">{shortDay(b.most.day)}</dd></div>}</dl></section>}
      <section><div className="sec"><h2>Every workout</h2><span className="soft">{acts.length}</span></div>
        {acts.slice(0, n).map(a => <Item key={a.id} a={a} who={p} me={me} now={now} onEdit={onEdit} onChange={onChange} />)}
        {!acts.length && <p className="soft">Nothing logged yet.</p>}
        {acts.length > n && <button className="chip" onClick={() => setN(n + 30)}>Show more</button>}</section>
    </main>
  );
}
