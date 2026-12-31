import { useState } from 'react';
import { MILES, RACE, build, check, count, guess, longDay, move, openDays, weeksOf, LADDER, type Built, type Plan, type Planned, type Race, type Ran, type Tone, type Week } from '../lib/coach';
import { FEEL, RACE_PLAN, WHY, doable, headline, len, sessionName, size, tip, todo, weekLine } from '../lib/coachText';
import { addDays, calDay, dayName, daysBetween, shortDay, span, weekStart, weekday } from '../lib/dates';
import { clock, hm } from '../lib/stats';
import { Blocks } from './Blocks';
import { Pick, Sheet, tint, useBusy } from './bits';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'], DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export type Save = (p: Plan | null, said?: string) => Promise<void>;
const BRAG: Record<Tone, string> = { nice: '"Slow is the whole point today."', mean: '"Shoes. Door. Go. I\'m not asking."' };

/** The questions a trainer would ask first, with the plan they add up to right underneath. */
export function PlanForm({ plan, now, onSave }: { plan: Plan | null; now: string; onSave: Save }) {
  const mon = weekStart(now), next = addDays(mon, 7), { busy, err, run } = useBusy();
  const [race, setRace] = useState<Race>(plan?.race ?? '10k'), [name, setName] = useState(plan?.name ?? ''), [level, setLevel] = useState<Plan['level'] | -1>(plan?.level ?? -1), [days, setDays] = useState(plan?.days ?? [1, 3, 5]), [far, setFar] = useState<number | null>(plan?.long ?? null), [tone, setTone] = useState<Tone>(plan?.tone ?? 'nice');
  const [starts, setStarts] = useState(plan?.starts ?? (weekday(now) <= 1 ? mon : next)), [picked, setPicked] = useState(plan?.day ?? ''), day = picked || addDays(starts, (race === '10k' ? 9 : 7) * 7 + 5), long = far !== null && days.includes(far) ? far : longDay(days);
  const next_: Plan = { moves: {}, off: [], nudges: [], ...plan, race, day, name: name.trim(), starts, from: plan?.from ?? (starts < now ? now : starts), level: level < 0 ? 0 : level as Plan['level'], days, long, tone }, bad = check(next_), b = !bad && level >= 0 ? build(next_, [], plan ? now : starts) : null;
  const top = b && b.weeks.flatMap(w => w.list).filter(s => s.kind === 'long').reduce<Planned | null>((a, s) => (!a || s.miles! > a.miles! ? s : a), null), first = b?.weeks[0], last = b?.weeks.at(-1), ratio = (w: Week) => { const [r, k] = LADDER[w.rung]; return r ? `run ${len(r)}, walk ${len(k)}` : 'running the whole way'; };
  const flip = (d: number) => setDays(days.includes(d) ? days.filter(x => x !== d) : [...days, d].sort());
  return (
    <form className="planform" onSubmit={e => { e.preventDefault(); if (!bad && level >= 0) void run(() => onSave(next_, plan ? 'Plan updated' : 'Your plan is ready')); }}>
      <Pick label="What are you training for?" value={race} options={[['5k', '5K'], ['10k', '10K']]} onChange={setRace} />
      <label className="row"><span>Race day</span><input type="date" min={addDays(starts, 21)} max={addDays(starts, 181)} value={day} onChange={e => setPicked(e.target.value)} /></label>
      <p className="soft tight">Don't know it yet? Take a guess. You can move it any time.</p>
      <label className="row"><span>Race name</span><input value={name} maxLength={40} placeholder="Optional" onChange={e => setName(e.target.value)} /></label>
      {!plan && <Pick label="How long can you run right now without stopping?" value={level} options={[[0, 'A minute or two'], [1, 'About 10 minutes'], [2, 'About 20 minutes'], [3, 'A whole 5K']]} onChange={v => setLevel(v as Plan['level'])} />}
      <fieldset className="pick"><legend>Which days can you run?</legend><div className="sevens">{LETTERS.map((l, d) => <button type="button" key={d} aria-label={DAYS[d]} aria-pressed={days.includes(d)} onClick={() => flip(d)}>{l}</button>)}</div></fieldset>
      <p className="soft tight">Three is plenty. Leave a day off between them if you can.</p>
      {days.length > 1 && <Pick label="Which one for the long run?" value={long} options={days.map(d => [d, DAYS[d]] as [number, string])} onChange={setFar} />}
      {!plan && <Pick label="When do you want to start?" value={starts} options={[[mon, 'This week'], [next, calDay(next)], [addDays(next, 7), calDay(addDays(next, 7))]]} onChange={setStarts} />}
      <Pick label="How should your coach talk to you?" value={tone} options={[['nice', 'Nice'], ['mean', 'No mercy']]} onChange={setTone} />
      <p className="soft tight">{BRAG[tone]}</p>
      {b && first && last && top && !plan && <div className="card sum" aria-live="polite"><h2>{weeksOf(next_)} weeks to your {RACE[race]}</h2>
        <Climb b={b} sel={-1} />
        <ul><li><b>Week 1</b><span>{first.list.length} {first.list.length === 1 ? 'run' : 'runs'}, {ratio(first)}</span></li><li><b>Longest run</b><span>{top.miles} miles on {shortDay(top.day)}</span></li><li><b>Race day</b><span>{ratio(last)}</span></li></ul></div>}
      {!plan && <p className="soft">If a doctor has told you to take it easy, or running gives you chest pain or makes you dizzy, talk to them first.</p>}
      <div className={plan ? 'dock' : ''}>{(bad || err) && <p className="err" role="alert">{bad || err}</p>}<button className="big" disabled={busy || !!bad || level < 0}>{plan ? 'Save changes' : level < 0 ? 'Tell me where you are first' : 'Make my plan'}</button></div>
    </form>
  );
}
/** Every week as a bar as tall as its long run, filling in as runs get done, with the race standing at the end. */
function Climb({ b, sel, onPick }: { b: Built; sel: number; onPick?: (i: number) => void }) {
  const most = Math.max(...b.weeks.map(w => w.long)), n = b.weeks.length, Tag = onPick ? 'button' : 'span';
  return (
    <div className="climb">{b.weeks.map(w => { const c = count(w), race = w.role === 'race'; return (
      <Tag key={w.i} className={`${race ? 'race' : ''} ${w.i === b.at && b.stage !== 'before' ? 'here' : ''}`} {...(onPick ? { onClick: () => onPick(w.i), 'aria-pressed': w.i === sel, 'aria-label': `Week ${w.i + 1}, ${race ? 'race week' : `long run ${w.long} miles`}, ${c.done} of ${c.of} runs done` } : {})}>
        <em>{race ? w.long : w.i === sel || (sel < 0 && (w.i === 0 || b.weeks[w.i + 1]?.role === 'taper')) ? w.long : ''}</em>
        <i style={{ height: `${(w.long / most) * 118}px`, ['--w' as string]: c.of ? c.done / c.of : 0 }} /><small>{n <= 13 || w.i === sel || w.i === 0 || race ? w.i + 1 : ''}</small></Tag>); })}</div>
  );
}
function SessionSheet({ s, p, b, now, runs, onStart, onTyped, onSave, onClose }: { s: Planned; p: Plan; b: Built; now: string; runs: Ran[]; onStart: (s: Planned) => void; onTyped: () => void; onSave: Save; onClose: () => void }) {
  const can = doable(s, b, now), race = s.kind === 'race', opts = can && !race ? openDays(p, b, s, now) : [], g = race ? guess(p, runs, now) : null, { busy, err, run } = useBusy();
  return (
    <Sheet title={sessionName(s, p)} about={`Coach: ${sessionName(s, p)}`} onClose={onClose}>
      <p className="soft">{calDay(s.day)}{!race && ` · ${size(s)}`}{s.kind === 'long' && ` · about ${hm(s.mins)}`}</p>
      <Blocks s={s} />
      <p className="lead">{todo(s)}</p>
      {!race && <p>{s.miles !== null ? 'Walk the first 5 minutes to warm up. It counts toward the distance.' : `That's inside a 5 minute walk before and another one after.`}</p>}
      <h3>How it should feel</h3><p>{FEEL[s.kind]}</p>
      <h3>Why you're doing it</h3><p>{WHY[s.kind]}</p>
      {race && <><h3>The plan for the day</h3><ol className="how">{RACE_PLAN.filter(x => s.run || !x.includes('walk breaks')).map(x => <li key={x}>{x}</li>)}</ol>{g && <p>At the pace you've been running, you'd finish in about <b>{hm(g.low)} to {hm(g.high)}</b>.</p>}</>}
      {opts.length > 0 && <Pick label="Move it to" value="" options={opts.map(d => [d, d === now ? 'Today' : dayName(d)] as [string, string])} onChange={d => run(async () => { await onSave(move(p, b, s.key, d), `Moved to ${d === now ? 'today' : dayName(d)}`); onClose(); })} />}
      {err && <p className="err" role="alert">{err}</p>}
      {can && <div className="dock"><button className="big" disabled={busy} onClick={() => onStart(s)}>{s.day === now ? 'Start' : 'Do it now'}</button><button className="quiet" onClick={onTyped}>I already did it</button></div>}
    </Sheet>
  );
}
function ChangeSheet({ p, b, now, onSave, onClose }: { p: Plan; b: Built; now: string; onSave: Save; onClose: () => void }) {
  const [at, setAt] = useState<'' | 'sick' | 'hurt' | 'away' | 'plan' | 'end'>(''), { busy, err, run } = useBusy(), week = b.weeks[b.at].start, nudged = p.nudges.find(x => x.week === week);
  const go = (q: Plan | null, said: string) => run(async () => { await onSave(q, said); onClose(); });
  const nudge = (by: -1 | 1) => go({ ...p, nudges: [...p.nudges.filter(x => x.week !== week), { week, by }] }, by < 0 ? 'Eased it back' : 'Turned it up');
  const rest = (n: number) => go({ ...p, off: [...p.off, { from: now, to: addDays(now, n - 1), why: at as 'sick' }] }, 'Plan paused');
  if (at === 'plan') return <Sheet title="Race and days" about="Changing the plan" onClose={onClose}><PlanForm plan={p} now={now} onSave={async (q, said) => { await onSave(q, said); onClose(); }} /></Sheet>;
  return (
    <Sheet title={at === 'sick' ? "You're sick" : at === 'hurt' ? 'Something hurts' : at === 'away' ? 'Time off' : at === 'end' ? 'End this plan?' : 'Change my plan'} about="Changing the plan" onClose={onClose}>
      {!at && <div className="choices">
        {b.stage === 'on' && <><button onClick={() => nudge(-1)} disabled={busy || nudged?.by === -1}>This is too much</button><button onClick={() => nudge(1)} disabled={busy || nudged?.by === 1}>This is too easy</button></>}
        <button onClick={() => setAt('sick')}>I'm sick</button><button onClick={() => setAt('hurt')}>Something hurts</button><button onClick={() => setAt('away')}>I need some days off</button>
        <button onClick={() => setAt('plan')}>Change my race or days</button><button className="danger" onClick={() => setAt('end')}>End this plan</button></div>}
      {at === 'sick' && <p>Just a runny nose or a scratchy throat? An easy run is fine if you want it. Fever, body aches, a cough in your chest or a bad stomach means no running until you've felt normal for a full day.</p>}
      {at === 'hurt' && <p>Sharp pain, pain in one spot, or anything that changes how you run means stop. Walking is fine if it doesn't hurt. If it's still there in a week, or it hurts to walk, get it looked at.</p>}
      {at === 'away' && <p>Life happens. These days won't count against you.</p>}
      {(at === 'sick' || at === 'hurt' || at === 'away') && <><p className="soft">How long should I pause it? You can come back early.</p><button className="big" disabled={busy} onClick={() => rest(3)}>3 days</button><button className="big second" disabled={busy} onClick={() => rest(7)}>A week</button><button className="big second" disabled={busy} onClick={() => rest(14)}>Two weeks</button></>}
      {at === 'end' && <><p>Your runs stay. Only the plan goes.</p><button className="quiet danger" disabled={busy} onClick={() => go(null, 'Plan ended')}>Yes, end it</button></>}
      {at && <button className="quiet" onClick={() => setAt('')}>Back</button>}
      {err && <p className="err" role="alert">{err}</p>}
    </Sheet>
  );
}
const WORD = { done: 'Done', missed: 'Missed', off: 'Off', today: 'Today', ahead: '' };
export function Coach({ plan, runs, now, color, onSave, onStart, onTyped, onOpen }: { plan: Plan | null; runs: Ran[]; now: string; color: string; onSave: Save; onStart: (s: Planned) => void; onTyped: () => void; onOpen: (id: string) => void }) {
  const [sel, setSel] = useState<number | null>(null), [open, setOpen] = useState<string | null>(null), [change, setChange] = useState(false), { busy, err, run } = useBusy();
  if (!plan) return (
    <main className="coach" style={tint(color)}><h1 className="wordmark">Coach</h1><p className="lead lede">Tell me your race and where you're starting. I'll build your weeks, talk you through every run, and change the plan around what you really do.</p><PlanForm plan={null} now={now} onSave={onSave} /></main>
  );
  const b = build(plan, runs, now), at = sel ?? b.at, w = b.weeks[at], s = b.next, left = daysBetween(now, plan.day), c = count(w), [head, words] = tip(w, b), sheet = b.weeks.flatMap(x => x.list).find(x => x.key === open), started = b.stage !== 'before', g = guess(plan, runs, now), isToday = s?.state === 'today' || b.makeup;
  if (b.stage === 'over') return (
    <main className="coach" style={tint(color)}><h1 className="wordmark">{b.race.ran ? 'You did it' : 'Race day came'}</h1>
      <p className="lead lede">{b.race.ran ? `${plan.name || `Your ${RACE[plan.race]}`}: ${clock(b.race.ran.minutes)}. ${runs.filter(r => r.day >= plan.from).length} runs got you there.` : `Your ${RACE[plan.race]} was ${shortDay(plan.day)}. If you ran it, add it and I'll put it here.`}</p>
      <Climb b={b} sel={-1} /><div className="go">{b.race.ran ? <button className="big" onClick={() => onOpen(b.race.ran!.id)}>See the run</button> : <button className="big" onClick={onTyped}>Add my race</button>}<button className="big second" disabled={busy} onClick={() => run(() => onSave(null, 'Pick your next one'))}>Train for another one</button></div>{err && <p className="err" role="alert">{err}</p>}</main>
  );
  return (
    <main className="coach" style={tint(color)}>
      <header className="count"><p><span className="huge">{left}</span> <b>{left === 1 ? 'day' : 'days'} to {plan.name || `your ${RACE[plan.race]}`}</b></p><p className="soft">{calDay(plan.day)}{g ? `. On track for ${hm(g.low)} to ${hm(g.high)}` : ''}</p></header>
      <p className="says">{headline(b, plan, now)}</p>
      {b.away ? <button className="big" disabled={busy} onClick={() => run(() => onSave({ ...plan, off: plan.off.map(o => (o === b.away ? { ...o, to: addDays(now, -1) } : o)).filter(o => o.to >= o.from) }, 'Welcome back'))}>I'm ready to run again</button>
        : s && <section className="card next"><p className="soft">{b.makeup ? `From ${dayName(s.day)}` : s.state === 'today' ? 'Today' : `Next, ${calDay(s.day)}`}</p><button className="bare" onClick={() => setOpen(s.key)}><h2>{sessionName(s, plan)}</h2><span className="big-n">{size(s)}</span></button>
          <Blocks s={s} /><p>{todo(s)}</p>
          {isToday && doable(s, b, now) && <button className="big" onClick={() => onStart(s)}>Start</button>}
          <button className="quiet" onClick={() => setOpen(s.key)}>{isToday ? 'How it should feel, move it, or mark it done' : started && doable(s, b, now) ? 'See it, move it, or do it now' : 'See the details'}</button></section>}
      {b.away && <p className="soft">Paused through {shortDay(b.away.to)}. Your next run is {s ? calDay(s.day) : 'after that'}.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <section><div className="sec"><h2>The climb</h2><span className="soft">Longest run each week</span></div><Climb b={b} sel={at} onPick={i => setSel(i)} /></section>
      <section className="weeklist"><div className="sec"><h2>{at === b.at && started ? 'This week' : `Week ${at + 1}`}</h2><span className="soft">{c.done > 0 || at < b.at ? `${c.done} of ${c.of} done` : span(w.start)}</span></div>
        <p>{weekLine(w, plan.tone)}</p>
        {w.list.map(x => <button key={x.key} className={`bare day-row ${x.state}`} onClick={() => (x.ran ? onOpen(x.ran.id) : setOpen(x.key))}><span className="when"><b>{dayName(x.day).slice(0, 3)}</b><span className="soft">{+x.day.slice(8)}</span></span><span className="grow"><b>{sessionName(x, plan)}</b><span className="soft">{x.ran ? [x.ran.miles && `${x.ran.miles} mi`, clock(x.ran.minutes)].filter(Boolean).join(', ') : x.kind === 'race' ? `${MILES[plan.race]} miles` : size(x)}</span></span><span className="state">{WORD[x.state]}</span></button>)}
        {!w.list.length && <p className="soft">No runs this week.</p>}</section>
      <section className="tip"><h3>{head}</h3><p>{words}</p></section>
      <button className="chip" onClick={() => setChange(true)}>Change my plan</button>
      {sheet && <SessionSheet s={sheet} p={plan} b={b} now={now} runs={runs} onStart={onStart} onTyped={onTyped} onSave={onSave} onClose={() => setOpen(null)} />}
      {change && <ChangeSheet p={plan} b={b} now={now} onSave={onSave} onClose={() => setChange(false)} />}
    </main>
  );
}
