import { lazy, Suspense, useEffect, useState } from 'react';
import type { Activity, RunPage as Run, Who } from '../lib/types';
import type { Track } from '../lib/gps';
import { Refused, api, waiting } from '../lib/api';
import { dayOf } from '../lib/dates';
import { clock, medals, pace, paceText } from '../lib/stats';
import { Dot, tint } from './bits';
import { Along, step } from './Charts';
import { Talk } from './Feed';

const RouteMap = lazy(() => import('./RouteMap').then(m => ({ default: m.RouteMap })));
export const PLACE = ['', 'PR', '2nd', '3rd'];
const Row = ({ k, v }: { k: string; v: string }) => <div className="line-row"><span>{k}</span><b>{v}</b></div>;
export function RunPage({ id, seen, who, theirs, me, now, onBack, onEdit, onChange, onPerson }: { id: string; seen: Activity | undefined; who: Who | undefined; theirs: Activity[]; me: string; now: string; onBack: () => void; onEdit: (a: Activity) => void; onChange: () => Promise<void>; onPerson: (id: string) => void }) {
  const [got, setGot] = useState<Run | null>(null), [err, setErr] = useState(''), held = waiting().find(w => w.id === id), key = JSON.stringify(seen ?? null);
  useEffect(() => { let off = false; if (held) return; api.run(id).then(r => { if (!off) { setGot(r); setErr(''); } }, e => { if (!off) setErr(!seen || e instanceof Refused ? e.message : 'No signal, so the map and charts have to wait.'); }); return () => { off = true; }; }, [id, key, !!held]); // eslint-disable-line
  const a = seen ?? got, p = who ?? got?.person, t: Track | null = held?.track ?? got?.track ?? null;
  if (!a || !p) return <main><header className="top"><button className="quiet" onClick={onBack}>Back</button></header><p className="soft">{err || 'One sec'}</p></main>;
  const line = t?.line ?? t?.shared.line ?? [], marks = t?.marks ?? t?.shared.marks ?? {}, won = medals(theirs, a.id), top = won[0], pc = pace(a), mine = a.who === me, whose = mine ? 'Your' : 'Their', far = top?.label.replace('1 mile', 'mile');
  const pins = won.filter(w => marks[w.key]).filter((w, i, l) => l.findIndex(x => String(marks[x.key]) === String(marks[w.key])) === i).map(w => ({ at: marks[w.key], badge: w.place === 1 ? 'PR' : String(w.place), text: w.label }));
  const boxes = [['Distance', a.miles ? `${a.miles} mi` : ''], ['Average pace', pc ? `${paceText(pc)} /mi` : ''], ['Moving time', clock(a.minutes)], ['Elevation gain', a.gain !== null ? `${a.gain} ft` : ''], ['Highest point', a.high !== null ? `${a.high} ft` : ''], ['Steps', a.steps ? a.steps.toLocaleString('en-US') : '']].filter(x => x[1]);
  const at = a.started ? new Date(a.started).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
  const s = t?.series ?? [], ps = s.map(x => x[1]).sort((x, y) => x - y), fast = Math.floor(ps[Math.floor(ps.length * 0.02)] ?? 0), slow = Math.max(fast + 4, Math.ceil(Math.min(ps[Math.floor(ps.length * 0.96)] ?? 0, fast + 14)));
  const hills = s.length > 0 && s.every(x => x[2] !== null), el = s.map(x => x[2] ?? 0), lo = Math.floor((Math.min(...el) - 4) / 10) * 10, hi = Math.max(lo + 50, Math.ceil((Math.max(...el) + 4) / 10) * 10);
  const sp = t?.splits ?? [], per = sp.map(x => x[1] / 60 / x[0]), quick = Math.min(...per), lag = Math.max(...per), whole = per.filter((_, i) => sp[i][0] === 1);
  return (
    <main className={`onerun ${line.length ? 'mapped' : ''}`} style={tint(p.color)}>
      {line.length > 0 && <Suspense fallback={<div className="map" />}><RouteMap key={a.id + line.length} line={line} pins={pins} /></Suspense>}
      <header className="top over"><button className="chip" onClick={onBack}>Back</button>{mine && <button className="chip" onClick={() => onEdit(a)}>Edit</button>}</header>
      <button className="bare who small" onClick={() => onPerson(p.id)}><Dot p={p} size={52} /><span className="grow"><b>{p.name}</b><span className="soft">{[dayOf(a.day, now) + (at && ` at ${at}`), a.private && 'Only you', held && 'Waiting for signal'].filter(Boolean).join(' · ')}</span></span></button>
      <h1>{a.title || 'Run'}</h1>
      {a.note && <p className="note">{a.note}</p>}
      {top && (top.place === 1 || top.of > 1) && <p className="won"><b className={`medal m${top.place}`}>{top.place === 1 ? 'PR' : top.place}</b><span>{top.place === 1 ? (top.of === 1 ? `${whose} first ${far} on the books` : `${whose} fastest ${far} yet`) : `${whose} ${PLACE[top.place]} fastest ${far}`}</span></p>}
      <dl className="six">{boxes.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {err && <p className="soft" role="status">{err}</p>}
      <Talk a={a} me={me} onChange={onChange} />
      {sp.length > 0 && <section><h2>Splits</h2><table className="splits"><thead><tr><th>Mile</th><th>Pace</th><th aria-hidden /><th>{hills ? 'Climb' : ''}</th></tr></thead>
        <tbody>{sp.map(([d, , e], i) => <tr key={i}><td>{d === 1 ? i + 1 : d}</td><td>{paceText(per[i])}</td><td aria-hidden><i style={{ width: `${lag === quick ? 100 : 100 - ((per[i] - quick) / (lag - quick)) * 70}%` }} /></td><td>{hills ? e : ''}</td></tr>)}</tbody></table></section>}
      {s.length > 1 && <section><h2>Pace</h2>
        <Along series={s} value={x => -x[1]} lo={-slow} hi={-fast} every={step(slow - fast, 7, [1, 2, 4])} label={n => paceText(-n)} read={x => `${x[0].toFixed(2)} mi in, ${paceText(x[1])} a mile`} back={hills} />
        <Row k="Average pace" v={pc ? `${paceText(pc)} /mi` : ''} /><Row k="Moving time" v={clock(a.minutes)} />
        {a.elapsed && a.miles ? <><Row k="Pace with stops" v={`${paceText(a.elapsed / 60 / a.miles)} /mi`} /><Row k="Time with stops" v={clock(a.elapsed / 60)} /></> : null}
        {whole.length > 0 && <Row k="Fastest split" v={`${paceText(Math.min(...whole))} /mi`} />}</section>}
      {hills && s.length > 1 && <section><h2>Elevation</h2>
        <Along series={s} value={x => x[2] ?? 0} lo={lo} hi={hi} every={step(hi - lo, 6, [10, 20, 50, 100, 200, 500, 1000, 2000])} label={n => `${n}`} read={x => `${x[0].toFixed(2)} mi in, ${x[2]} ft up`} plain />
        <Row k="Elevation gain" v={`${a.gain} ft`} /><Row k="Highest point" v={`${a.high} ft`} /></section>}
      {won.length > 0 && t && <section><h2>Best efforts</h2>{won.map(w => <div className="line-row" key={w.key}><span><b className={`medal m${w.place}`}>{w.place === 1 ? 'PR' : w.place}</b> {w.label}</span><b>{clock((a.bests?.[w.key] ?? 0) / 60)}</b></div>)}</section>}
      {!mine && line.length > 0 && <p className="soft lede">The map leaves out the area around where they started and ended.</p>}
    </main>
  );
}
