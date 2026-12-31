import { useState } from 'react';
import type { Activity, Challenge, Home as HomeData } from '../lib/types';
import { api, store } from '../lib/api';
import { daysBetween, shortDay, weekStart, weekday } from '../lib/dates';
import { down1, goalProgress, round1, standings, unit, weekPart } from '../lib/stats';
import { Dot, inviteLink, isIOS, standalone, tint, useBusy } from './bits';
import { raceLine } from '../lib/coachText';
import { Track } from './Track';
import { Item } from './Feed';

export const shareInvite = async (name: string, code: string) => {
  const url = inviteLink(code);
  if (navigator.share) { try { await navigator.share({ title: 'Run Fast', text: `Join ${name} on Run Fast`, url }); } catch { /* closed the share box */ } return ''; }
  try { await navigator.clipboard.writeText(url); return 'Invite link copied'; } catch { return `Couldn't copy the link. The invite code is ${code}`; }
};
function KeepIt() {
  const [hide, setHide] = useState(() => store.get('keepit') === '1' || standalone() || !isIOS()), [code, setCode] = useState(''), { busy, err, run } = useBusy();
  if (hide) return null;
  return (
    <section className="keep"><h3>Put this on your Home Screen</h3>
      <p>Tap Share, then Add to Home Screen. The first time you open it there, it asks for a code so it knows you're you.</p>
      {code ? <p className="code">{code}</p> : <button className="chip on" disabled={busy} onClick={() => run(async () => setCode(await api.linkCode()))}>Get my code</button>}
      {code && <p className="soft">Good for 30 minutes.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="quiet" onClick={() => { store.put('keepit', '1'); setHide(true); }}>Not now</button>
    </section>
  );
}
function ChallengeRow({ c, d, now, onChange }: { c: Challenge; d: HomeData; now: string; onChange: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [sure, setSure] = useState(false), { busy, err, run } = useBusy();
  const s = standings(c, d.people, d.activities), left = daysBetween(now, c.ends), most = Math.max(...s.rows.map(r => r.n), 0);
  const when = left < 0 ? `Ended ${shortDay(c.ends)}` : now < c.starts ? `Starts ${shortDay(c.starts)}` : left === 0 ? 'Last day' : `${left} ${left === 1 ? 'day' : 'days'} left`;
  const done = c.kind === 'together' && s.sum >= c.target!;
  const lead = s.rows.filter(r => r.n === most && most > 0).map(r => (r.p.id === d.me.id ? 'You' : r.p.name));
  const line = c.kind === 'together' ? (done ? `Done. ${s.sum} ${unit(c.metric, s.sum)} together` : `${s.sum} of ${c.target} ${unit(c.metric, c.target!)} together`)
    : !lead.length ? 'Nobody has started yet' : lead.length > 1 ? `${lead.join(' and ')} are tied` : left < 0 ? `${lead[0]} won` : `${lead[0]} ${lead[0] === 'You' ? 'lead' : 'leads'} with ${round1(most)} ${unit(c.metric, most)}`;
  return (
    <div className="challenge">
      <button className="bare" aria-expanded={open} onClick={() => setOpen(!open)}><span className="grow"><b>{c.name}</b><span className="soft">{line}</span></span><span className="soft">{when}</span></button>
      {c.kind === 'together' && <div className="stack">{s.rows.filter(r => r.n > 0).map(r => <i key={r.p.id} style={{ ...tint(r.p.color), flexBasis: `${(r.n / Math.max(c.target!, s.sum)) * 100}%` }} />)}</div>}
      {(open || c.kind === 'most') && <ul className="board">{s.rows.map(r => <li key={r.p.id}><span>{r.p.id === d.me.id ? 'You' : r.p.name}</span><i style={{ ...tint(r.p.color), ['--w' as string]: most ? r.n / most : 0 }} /><b>{round1(r.n)}</b></li>)}</ul>}
      {open && c.by === d.me.id && (sure ? <button className="quiet danger" disabled={busy} onClick={() => run(async () => { await api.challengeDelete(c.id); await onChange(); })}>Yes, take it down</button> : <button className="quiet" onClick={() => setSure(true)}>Take it down</button>)}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}
export function Home({ d, now, onPerson, onOpen, onEdit, onChange, onCrew, onChallenge, onGoals, today, onCoach, toast }: { d: HomeData; now: string; onPerson: (id: string) => void; onOpen: (id: string) => void; onEdit: (a: Activity) => void; onChange: () => Promise<void>; onCrew: () => void; onChallenge: () => void; onGoals: () => void; today: { when: string; what: string } | null; onCoach: () => void; toast: (s: string) => void }) {
  const week = weekStart(now), acts = (id: string) => d.activities.filter(a => a.who === id);
  const runners = d.people.map(p => ({ p, part: weekPart(p.goals, acts(p.id), week), moved: acts(p.id).some(a => a.day === now) }));
  const mine = goalProgress(d.people[0].goals, acts(d.me.id), week), all = mine.length > 0 && mine.every(g => g.part >= 1), left = 7 - weekday(now);
  const [more, setMore] = useState(false), feed = d.activities.filter(a => d.people.some(p => p.id === a.who)), shown = more ? feed : feed.slice(0, 12);
  const invite = async () => { const said = d.crew && (await shareInvite(d.crew.name, d.crew.code)); if (said) toast(said); };
  return (
    <main>
      <header className="top"><button className="bare crewname" onClick={onCrew}><h1>{d.crew?.name ?? 'Run Fast'}</h1><span className="soft">{d.crew ? `${d.crew.size} ${d.crew.size === 1 ? 'person' : 'people'} · Crew settings` : 'Start or join a crew'}</span></button>
        {d.crew && <button className="chip on" onClick={invite}>Invite</button>}</header>
      {today && <button className="bare todayrow" style={tint(d.me.color)} onClick={onCoach}><span className="grow"><span className="soft">{today.when}</span><b>{today.what}</b></span><span className="chip on">Open</span></button>}
      <Track runners={runners}>
        <button className="bare mine" onClick={onGoals}>
          {mine.length === 1 ? <><span className="huge" style={{ ['--n' as string]: `${down1(mine[0].done)}`.length + `${mine[0].goal.target}/`.length * 0.5 }}>{down1(mine[0].done)}<em>/{mine[0].goal.target}</em></span><span>{unit(mine[0].goal.metric, mine[0].goal.target)}</span></>
            : mine.map(g => <span key={g.goal.id} className="multi"><b>{down1(g.done)}<em>/{g.goal.target}</em></b> {unit(g.goal.metric, g.goal.target)}</span>)}
          <span className="soft">{all ? 'Done for the week' : left === 1 ? 'Last day of the week' : `${left} days left`}</span>
        </button>
      </Track>
      <ul className="lanes">{runners.map(r => { const g = goalProgress(r.p.goals, acts(r.p.id), week); return (
        <li key={r.p.id}><button className="bare" onClick={() => onPerson(r.p.id)}><Dot p={r.p} size={36} /><span className="grow"><b>{r.p.id === d.me.id ? 'You' : r.p.name}</b>
          <span className="soft">{g.map(x => `${down1(x.done)} of ${x.goal.target} ${unit(x.goal.metric, x.goal.target)}`).concat(raceLine(r.p.race, now) || []).join(', ')}</span></span>
          {r.moved && <span className="today" style={tint(r.p.color)}>Today</span>}</button></li>); })}
        {d.crew && d.people.length === 1 && <li><button className="bare invite" onClick={invite}><span className="dot empty" /><span className="grow"><b>Invite someone</b><span className="soft">They get the next lane in</span></span></button></li>}
      </ul>
      <KeepIt />
      {d.crew && <section><div className="sec"><h2>Challenges</h2><button className="quiet" onClick={onChallenge}>Start one</button></div>
        {d.challenges.length ? d.challenges.map(c => <ChallengeRow key={c.id} c={c} d={d} now={now} onChange={onChange} />) : <p className="soft">Pick a number to hit together, or see who does the most.</p>}</section>}
      <section><div className="sec"><h2>Lately</h2></div>
        {shown.map(a => <Item key={a.id} a={a} who={d.people.find(p => p.id === a.who)!} me={d.me.id} now={now} onEdit={onEdit} onChange={onChange} onOpen={onOpen} onPerson={onPerson} />)}
        {!feed.length && <p className="soft">Nothing yet. Tap Add after your next run.</p>}
        {feed.length > shown.length && <button className="chip" onClick={() => setMore(true)}>Show more</button>}</section>
    </main>
  );
}
