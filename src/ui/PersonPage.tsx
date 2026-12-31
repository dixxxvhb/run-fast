import { useState } from 'react';
import type { Activity, PersonPage as P } from '../lib/types';
import { RACE, weeksOf } from '../lib/coach';
import { addDays, addMonths, dayOf, daysBetween, monthName, monthOf, shortDay, span, today, weekStart, weekday } from '../lib/dates';
import { clock, down1, effortSum, goalProgress, hm, monthCompare, prs, round1, runStreak, total, unit } from '../lib/stats';
import { Dot, tint } from './bits';
import { WeekLine } from './Charts';
import { Item } from './Feed';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** A goal as a ring cut into its parts: four runs, four pieces. */
function Ring({ part, cuts }: { part: number; cuts: number }) {
  const n = cuts > 1 && cuts <= 8 ? cuts : 1, r = 34, c = 2 * Math.PI * r, gap = n > 1 ? 11 : 0, len = c / n - gap;
  return <svg className="ring" viewBox="0 0 80 80" aria-hidden>{Array.from({ length: n }, (_, i) => { const f = Math.max(0, Math.min(1, part * n - i)), at = { strokeDashoffset: -(c / n) * i - gap / 2 }; return <g key={i}><circle cx={40} cy={40} r={r} strokeDasharray={`${len} ${c}`} style={at} />{f > 0 && <circle cx={40} cy={40} r={r} className="on" strokeDasharray={`${len * f} ${c}`} style={at} />}</g>; })}</svg>;
}
export function PersonPage({ p, me, onBack, onEdit, onChange, onGoals, onMe, onOpen }: { p: P; me: string; onBack: () => void; onEdit: (a: Activity) => void; onChange: () => Promise<void>; onGoals: () => void; onMe: () => void; onOpen: (id: string) => void }) {
  const now = today(), mine = p.id === me, acts = p.activities, week = weekStart(now), [tab, setTab] = useState<'progress' | 'runs'>('progress'), [n, setN] = useState(15);
  const weeks = Array.from({ length: 12 }, (_, i) => { const w = addDays(week, (i - 11) * 7); return { w, mi: total(acts, 'miles', w, addDays(w, 6)) }; });
  const [at, setAt] = useState(11), w = weeks[at].w, wEnd = addDays(w, 6), gain = acts.filter(a => a.day >= w && a.day <= wEnd).reduce((s, a) => s + (a.gain ?? 0), 0);
  const [month, setMonth] = useState(monthOf(now)), first = month + '-01', days = +addDays(addMonths(month, 1) + '-01', -1).slice(8), oldest = acts.at(-1)?.day ?? now;
  const [log, setLog] = useState(0), lw = addDays(week, -7 * log), day = (d: string) => { const l = acts.filter(a => a.day === d); return { n: l.length, mi: total(l, 'miles'), id: l[0]?.id }; }, tops = Array.from({ length: 7 }, (_, i) => day(addDays(lw, i))), far = Math.max(4, ...tops.map(x => x.mi));
  const best = prs(acts), [all, setAll] = useState(false), [open, setOpen] = useState<string | null>(null), order = ['5k', '1mi', '10k', '2mi', 'hm', 'fm', '10mi', '15k', '1k', 'half'], shown = all ? best : [...best].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)).slice(0, 3);
  const s = runStreak(acts, now), c = monthCompare(acts, now), goals = goalProgress(p.goals, acts, week), e1 = effortSum(acts, week, addDays(week, 6)), last = addDays(week, -7), e0 = effortSum(acts, last, addDays(last, 6));
  return (
    <main className="person" style={tint(p.color)}>
      <header className="top"><button className="quiet" onClick={onBack}>Back</button>{mine && <button className="quiet" onClick={onMe}>Settings</button>}</header>
      <div className="who"><Dot p={p} size={76} /><div className="grow"><h1>{p.name}</h1><p className="soft">{acts.length} {unit('times', acts.length)}</p>{p.race && p.race.day >= now && <p className="soft">{p.race.starts > now ? `Training for a ${RACE[p.race.race]} on ${shortDay(p.race.day)}` : `Training for a ${RACE[p.race.race]} on ${shortDay(p.race.day)}, week ${daysBetween(p.race.starts, week) / 7 + 1} of ${weeksOf(p.race)}`}</p>}</div></div>
      <div className="tabs" role="tablist">{([['progress', 'Progress'], ['runs', 'Runs']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'runs' ? <section className="list">
        {acts.slice(0, n).map(a => <Item key={a.id} a={a} who={p} me={me} now={now} onEdit={onEdit} onChange={onChange} onOpen={onOpen} />)}
        {!acts.length && <p className="soft">No runs yet.</p>}
        {acts.length > n && <button className="chip" onClick={() => setN(n + 30)}>Show more</button>}
      </section> : <>
        <section className="card"><h2>{at === 11 ? 'This week' : span(w)}</h2>
          <dl className="trio"><div><dt>Distance</dt><dd>{round1(weeks[at].mi)} mi</dd></div><div><dt>Time</dt><dd>{hm(total(acts, 'minutes', w, wEnd))}</dd></div><div><dt>Elevation gain</dt><dd>{gain.toLocaleString('en-US')} ft</dd></div></dl>
          <p className="soft">Past 12 weeks</p><WeekLine weeks={weeks} at={at} onPick={setAt} /></section>
        <section className="card"><div className="sec"><h2>Streak</h2><span className="soft">{s === 0 ? 'One run starts it' : 'Weeks in a row with a run'}</span></div>
          <p className="fire"><b>{s}</b> {s === 1 ? 'week' : 'weeks'}</p>
          <div className="sec"><button className="quiet" aria-label="Month before" disabled={month <= monthOf(oldest)} onClick={() => setMonth(addMonths(month, -1))}>Earlier</button><h3>{monthName(month)} {month.slice(0, 4)}</h3><button className="quiet" aria-label="Month after" disabled={month >= monthOf(now)} onClick={() => setMonth(addMonths(month, 1))}>Later</button></div>
          <div className="cal">{DAYS.map((x, i) => <span key={i} className="soft" aria-hidden>{x}</span>)}{Array.from({ length: weekday(first) }, (_, i) => <span key={'b' + i} />)}
            {Array.from({ length: days }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`, m = day(d); return <span key={d} className={`day ${m.n ? 'on' : ''} ${d === now ? 'now' : ''} ${d > now ? 'ahead' : ''}`} aria-label={m.n ? `${shortDay(d)}: ${round1(m.mi)} ${unit('miles', m.mi)}` : undefined}>{m.n > 0 && <i />}<b>{i + 1}</b></span>; })}</div></section>
        {best.length > 0 && <section className="card"><h2>Best efforts</h2>
          {shown.map(({ key, label, list }) => <div key={key} className="best"><button className="bare" aria-expanded={open === key} onClick={() => (list.length > 1 ? setOpen(open === key ? null : key) : onOpen(list[0].a.id))}><b className="medal m1">PR</b><span className="grow"><b>{label}</b><span className="soft">{dayOf(list[0].a.day, now)}</span></span><b className="t">{clock(list[0].s / 60)}</b></button>
            {(open === key ? list.slice(0, 5) : []).map((b, i) => <button key={b.a.id} className="bare next" onClick={() => onOpen(b.a.id)}><b className={`medal m${Math.min(i + 1, 4)}`}>{i ? i + 1 : 'PR'}</b><span className="grow soft">{dayOf(b.a.day, now)}</span><b className="t">{clock(b.s / 60)}</b></button>)}</div>)}
          {best.length > 3 && <button className="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `All ${best.length} distances`}</button>}</section>}
        <div className="pair">
          <section className="card"><h2>Goals</h2>{goals.map(g => <div key={g.goal.id} className="goalring"><Ring part={g.part} cuts={g.goal.metric === 'times' ? g.goal.target : 1} /><p><b>{down1(g.done)}/{g.goal.target}</b><span className="soft">{unit(g.goal.metric, g.goal.target)} this week</span></p></div>)}{mine && <button className="quiet" onClick={onGoals}>Change goals</button>}</section>
          <section className="card"><h2>Effort</h2><p className="eff"><b>{e1}</b><span className="soft">{span(week)}</span></p><p className="eff was"><b>{e0}</b><span className="soft">{span(last)}</span></p><p className="soft">Minutes times how hard it felt</p></section>
        </div>
        <section className="card"><div className="sec"><h2>Training log</h2><b>{round1(total(acts, 'miles', lw, addDays(lw, 6)))} mi</b></div>
          <div className="week">{tops.map((x, i) => <span key={i}><span className="soft">{DAYS[i]}</span><span className="hole">{x.n > 0 && <button className="ball" style={{ width: `${28 + 72 * Math.sqrt(Math.min(1, x.mi / far))}%` }} onClick={() => onOpen(x.id!)} aria-label={`${shortDay(addDays(lw, i))}: ${round1(x.mi)} ${unit('miles', x.mi)}`} />}</span><span className="mi">{x.n > 0 && round1(x.mi)}</span></span>)}</div>
          <div className="sec"><button className="quiet" disabled={lw <= oldest} onClick={() => setLog(log + 1)}>Earlier</button><span className="soft">{span(lw)}</span><button className="quiet" disabled={!log} onClick={() => setLog(log - 1)}>Later</button></div></section>
        <section className="card"><div className="sec"><h2>{monthName(monthOf(now))} so far</h2><span className="soft">vs. {monthName(addMonths(monthOf(now), -1))}</span></div>
          <dl className="stats">{([['Miles', round1(c.now.miles), round1(c.before.miles)], ['Runs', c.now.times, c.before.times], ['Hours', round1(c.now.minutes / 60), round1(c.before.minutes / 60)]] as const).map(([l, a, z]) => <div key={l}><dt>{l}</dt><dd>{a}</dd><dd className="soft">{z} then</dd></div>)}</dl></section>
      </>}
    </main>
  );
}
