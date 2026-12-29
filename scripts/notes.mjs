// Notes people leave in the app, from Dixon's side. The app shows them each change.
//   node scripts/notes.mjs                       what is waiting        (all = everything)
//   node scripts/notes.mjs show 4                one note, with the screen, phone and any error the app saw
//   node scripts/notes.mjs take 4 5              Working on it (their words are locked from here)
//   node scripts/notes.mjs ask 4 "One question?" "This|That"
//   node scripts/notes.mjs live 4 "What changed and where to look."     after it is deployed, never before
//   node scripts/notes.mjs aside 4 "Why not, kindly."
import { execFileSync } from 'node:child_process';
const run = q => { const o = execFileSync('node', ['scripts/sb.mjs', 'sql', q], { env: { ...process.env, SB_FULL: '1' }, maxBuffer: 16 << 20 }).toString(); if (!o.startsWith('201')) throw new Error(o.slice(0, 500)); return JSON.parse(o.slice(4)); };
const lit = s => `'${String(s).replace(/'/g, "''")}'`; // standard_conforming_strings is on, so quotes are the only thing to double
const num = n => { if (!/^\d+$/.test(n ?? '')) throw new Error('which note? give its number'); return n; };
const [cmd = 'list', ...a] = process.argv.slice(2);
const set = (n, sets) => { const r = run(`update runfast.notes set ${sets} where n = ${num(n)} returning n, stage, words`); if (!r.length) throw new Error(`no note ${n}`); console.log(`${r[0].n}  ${r[0].stage}  ${r[0].words}`); };
const say = (n, stage, words, more = '') => { if (!words?.trim()) throw new Error('they read this: say something'); if (/[\u2013\u2014]/.test(words)) throw new Error('no long dashes in words people read'); set(n, `stage = '${stage}', reply = ${lit(words)}, desk_at = now()${more}`); };
if (cmd === 'list' || cmd === 'all') {
  const r = run(`select n.n, n.stage, p.name, n.place, n.words, n.reply, n.answer, to_char(n.created_at at time zone 'America/New_York', 'Mon DD HH12:MI am') as at from runfast.notes n join runfast.people p on p.id = n.person_id ${cmd === 'all' ? '' : "where n.stage in ('sent','working','question')"} order by n.n`);
  if (!r.length) console.log('Nothing waiting.');
  for (const x of r) console.log(`${x.n}  ${x.stage}  ${x.name}, ${x.at}, ${x.place}: ${x.words}${x.reply ? `\n     we said: ${x.reply}` : ''}${x.answer ? `\n     they said: ${x.answer}` : ''}`);
} else if (cmd === 'show') console.log(JSON.stringify(run(`select n.*, p.name from runfast.notes n join runfast.people p on p.id = n.person_id where n.n = ${num(a[0])}`)[0] ?? 'no such note', null, 1));
else if (cmd === 'take') a.forEach(n => set(n, "stage = 'working'"));
else if (cmd === 'ask') say(a[0], 'question', a[1], `, answer = null, options = ${lit(JSON.stringify((a[2] ?? '').split('|').filter(Boolean)))}::jsonb`);
else if (cmd === 'live' || cmd === 'aside') say(a[0], cmd, a[1], ", options = '[]'");
else throw new Error('list, all, show, take, ask, live or aside');
