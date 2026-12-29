import { useEffect, useState } from 'react';
import { COLORS, type Who } from '../lib/types';
import { api, store } from '../lib/api';
import { Dot, Pick, cleanCode, isIOS, standalone, useBusy } from './bits';
import { Swatches } from './Sheets';

export function Onboard({ joining, onDone }: { joining: string | null; onDone: (crew: string | null) => void }) {
  const [mode, setMode] = useState<'new' | 'code'>('new'), [name, setName] = useState(''), [times, setTimes] = useState(3), [crew, setCrew] = useState(''), [code, setCode] = useState('');
  const [invite, setInvite] = useState<{ name: string; people: Who[] } | null>(null), [color, setColor] = useState(COLORS[0]), [bad, setBad] = useState(''), { busy, err, run, setErr } = useBusy();
  useEffect(() => { if (joining) api.peek(joining).then(i => { setInvite(i); setColor(COLORS.find(c => !i.people.some(p => p.color === c)) ?? COLORS[0]); }, e => setBad(e.message)); }, [joining]);
  const go = () => run(async () => {
    if (!store.get('token')) { const r = await api.signup(name, color, times); store.put('token', r.token); }
    // signed up already if this part fails: trying again picks up from here
    const c = joining && !bad ? await api.join(joining) : await api.crewNew(crew.trim() || `${name.trim().slice(0, 20)}'s crew`);
    onDone(c.id);
  });
  return (
    <main className="onboard">
      <h1 className="wordmark">Run Fast</h1>
      {mode === 'code' ? <form onSubmit={e => { e.preventDefault(); if (code.length === 6) void run(async () => { store.put('token', (await api.redeem(code)).token); onDone(null); }); }}>
        <p className="lead">Type the code from where you already use Run Fast.</p>
        <input className="codebox" aria-label="Code" autoFocus autoCapitalize="characters" autoComplete="one-time-code" placeholder="ABC123" value={code} onChange={e => setCode(cleanCode(e.target.value))} />
        <p className="soft">It's on the card under the track, or in Settings on your page.</p>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="big" disabled={busy || code.length < 6}>That's me</button><button type="button" className="quiet" onClick={() => { setMode('new'); setErr(''); }}>I'm new here</button>
      </form> : <form onSubmit={e => { e.preventDefault(); if (name.trim()) void go(); }}>
        {invite ? <><p className="lead">You're invited to {invite.name}.</p><p className="faces">{invite.people.map((p, i) => <Dot key={i} p={p} />)}<span className="soft">{invite.people.map(p => p.name).join(', ')}</span></p></>
          : <p className="lead">{bad ? `${bad}. You can still start your own.` : 'Your week, and your friends right beside you.'}</p>}
        {isIOS() && standalone() && <button type="button" className="keep as-btn" onClick={() => setMode('code')}>Signed up in Safari already? Tap here and type your code.</button>}
        <label className="row"><span>Your name</span><input value={name} maxLength={24} autoComplete="given-name" onChange={e => setName(e.target.value)} /></label>
        <Swatches value={color} onChange={setColor} />
        <Pick label="Workouts a week to aim for" value={times} options={[1, 2, 3, 4, 5, 6].map(n => [n, String(n)] as [number, string])} onChange={setTimes} />
        <p className="soft">Start easy. You can change it any time, or count miles or minutes instead.</p>
        {!(joining && !bad) && <label className="row"><span>Crew name</span><input value={crew} maxLength={30} placeholder="Optional" onChange={e => setCrew(e.target.value)} /></label>}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="big" disabled={busy || !name.trim()}>{invite ? `Join ${invite.name}` : 'Get started'}</button>
        <button type="button" className="quiet" onClick={() => { setMode('code'); setErr(''); }}>I already have Run Fast</button>
        {joining && !bad && isIOS() && !standalone() && <p className="soft">Have it on your Home Screen? Open it there, tap your crew's name, and join with {joining}.</p>}
      </form>}
    </main>
  );
}
