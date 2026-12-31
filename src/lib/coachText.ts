// Everything the coach says in writing. Two voices: nice, and no mercy. No mercy is about effort and excuses, never about bodies.
import { RACE, count, type Built, type Change, type Plan, type Planned, type Session, type Tone, type Week } from './coach';
import { dayLabel, dayName, daysBetween, shortDay } from './dates';

export const len = (s: number) => (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`);
export const NAME: Record<Session['kind'], string> = { easy: 'Easy run', pickups: 'Easy run with pickups', steady: 'Steady run', long: 'Long run', race: 'Race day' };
export const sessionName = (s: Session, p: Plan) => (s.kind === 'race' ? p.name || `${RACE[p.race]} race day` : NAME[s.kind]);
export const size = (s: Session) => (s.miles !== null ? `${s.miles} ${s.miles === 1 ? 'mile' : 'miles'}` : `${s.mins} min`);
/** What to do, in a breath. */
export function todo(s: Session): string {
  const pair = s.run ? `Run ${len(s.run)}, walk ${len(s.walk)}` : '';
  if (s.kind === 'race') return s.run ? `${pair}, all the way to the finish.` : 'Run it. Start slower than you want to.';
  if (s.miles !== null) return s.run ? `${pair}, until you hit ${size(s)}.` : `Run easy for ${size(s)}.`;
  const main = s.segs.filter(x => x.k === 'run' || x.k === 'steady'), even = main.every(x => x.s === main[0].s), fast = s.segs.filter(x => x.k === 'fast').length;
  const base = even && main.length > 1 ? `${pair}, ${main.length} times` : main.map((x, i) => `${i ? (s.run ? ` walk ${len(s.walk)},` : '') + ' ' : ''}${i ? 'run' : 'Run'} ${len(x.s)}${x.k === 'steady' ? ' stronger' : ''}`).join(',');
  return `${base}${s.kind === 'steady' && even ? '. The middle ones a little stronger' : ''}${fast ? `. Then ${fast} quick pickups, 20 seconds each` : ''}.`;
}
export const FEEL: Record<Session['kind'], string> = {
  easy: "Easy enough to tell someone a whole story. If you can't talk, slow down. There is no too slow.",
  pickups: 'Easy the whole way, then a few short bursts with quick, light feet. About 80 percent, never a sprint. Walk until you feel ready for the next one.',
  steady: "The stronger parts are work you could hold for a while. You can say a sentence, not a story. The rest is easy.",
  long: "Slower than your other runs. The only goal is to cover the distance, and the walk breaks count.",
  race: "The first mile should feel too easy. The middle is steady. If there's anything left at the last mile, use it.",
};
export const WHY: Record<Session['kind'], string> = {
  easy: 'Most of getting fitter happens at this speed. It builds your heart and gives your legs time to catch up with your lungs.',
  pickups: 'Short and quick teaches your legs to turn over without wearing you out.',
  steady: 'This is the one that makes race pace feel normal.',
  long: 'This is the run the whole plan is built around. Each one makes the race distance smaller.',
  race: 'You did all the work already. Today you just go collect it.',
};
export const RACE_PLAN = ['Eat what you ate before your long runs, about two hours ahead. Nothing new today, shoes included.', 'Get there early. Walk ten minutes before the start.', "Take your walk breaks from the very first one, even though you'll feel great.", 'Everyone around you starts too fast. Let them go.', 'With a mile left, pick one person ahead of you and go get them.'];

const pick = (l: string[], n: number) => l[Math.abs(n) % l.length], day = (d: string, now: string) => (daysBetween(now, d) === 1 ? 'tomorrow' : daysBetween(now, d) < 7 ? dayName(d) : shortDay(d));
const TODAY: Record<Tone, Partial<Record<Session['kind'], string[]>>> = {
  nice: { easy: ['Slow is the whole point today.', "Just get out the door. I'll handle the rest.", "Nothing to prove on this one. Keep it comfy."], pickups: ['Easy, then a little bit of zip at the end.'], steady: ['A little stronger today. You can do this one.'], long: ["The big one this week. No rush, just keep going.", "Long run. Put on something good to listen to."], race: ["It's here. You're ready, and I can prove it."] },
  mean: { easy: ["Shoes. Door. Go. I'm not asking.", "If you have time to read this, you have time to run.", "It's the easy one. You have no case."], pickups: ["Easy, then fast. Don't act surprised when I say fast."], steady: ["Today you work. The other days were a gift."], long: ["Long run. Yes, today. Yes, all of it.", "Cancel your excuses. It's the long one."], race: ["Race day. Try to look like you've done this before."] },
};
/** The one line at the top. */
export function headline(b: Built, p: Plan, now: string): string {
  const t = p.tone, mean = t === 'mean', s = b.next, seed = daysBetween('2026-01-01', now), w = b.weeks[b.at];
  if (b.away) return b.away.why === 'away' ? (mean ? "Go have fun. I'll be here when you're back. I'm always here." : "Have a good trip. We'll pick it up when you're back.") : mean ? 'Rest. This is the one time I will say that.' : 'Rest is the training right now. The plan will wait for you.';
  if (!s) return '';
  if (b.stage === 'before') return mean ? `We start ${day(s.day, now)}. Enjoy your freedom.` : `We start ${day(s.day, now)}. Nothing to do until then.`;
  if (b.makeup) return mean ? `You skipped the long run. Lucky for you, there's still today.` : `The long run didn't happen, and that's okay. Today still works if you have it in you.`;
  if (s.state === 'today') return pick(TODAY[t][s.kind]!, seed);
  if (w.list.some(x => x.ran?.day === now)) return mean ? 'Done already? Fine. I have nothing to yell about.' : "Today's done. Go put your feet up.";
  const lost = w.list.find(x => x.state === 'missed' && daysBetween(x.day, now) <= 2);
  if (lost) return mean ? `${dayLabel(lost.day, now)} came and went. I noticed. Don't make it up, just show up ${day(s.day, now)}.` : `${dayLabel(lost.day, now)} didn't happen. That's fine. Don't make it up, just do the next one.`;
  return mean ? pick(['Rest day. That means rest, not "a quick little run."', 'Day off. You get stronger today, so sit down.'], seed) : pick(['Rest day. This is when your legs get stronger.', 'Nothing today. A walk or a stretch is plenty.'], seed);
}
const WEEK: Record<Change, Record<Tone, string>> = {
  first: { nice: 'Week one is supposed to feel almost too easy. Finish wanting more.', mean: "Week one. If it feels too easy, good. Don't get cocky." },
  up: { nice: 'A small step up from last week.', mean: 'A little more than last week. You can take it.' },
  jump: { nice: 'You said last week was easy every time, so I moved you up two steps.', mean: 'You called last week easy. Bold. I moved you up two steps.' },
  hard: { nice: 'Last week was hard, so this one repeats it. Repeating a week is how this works, not a setback.', mean: "Last week kicked your butt, so we're doing it again until it doesn't." },
  missed: { nice: "Last week got away from you, so this one picks up right where you were.", mean: "Last week was a no-show, so we're doing it again. I'm patient. Unfortunately for you." },
  back: { nice: 'You were off a while, so I brought it down a step to ease you back in.', mean: "You vanished, so I took it down a step. Welcome back. Where were you?" },
  off: { nice: 'First week back, so everything is easy and a step down.', mean: 'First week back. All easy. Even I have limits.' },
  cut: { nice: 'A lighter week on purpose. This is when the last few weeks sink in.', mean: "Lighter week. It's planned. Don't thank me and don't add extra." },
  taper: { nice: 'The hard part is over. Shorter runs now, so you show up fresh.', mean: "Shorter runs now. You'll want to do more. Don't." },
  race: { nice: 'Race week. Two little runs to stay loose, then the real thing.', mean: "Race week. You can't get fitter now, but you can definitely mess it up. Rest." },
};
export const weekLine = (w: Week, t: Tone) => WEEK[w.change][t];
const TIPS: [string, string][] = [
  ['Go slower', "Almost every new runner starts out too fast. If you can't talk, that's too fast. Slow all the way down to a shuffle and it still counts."],
  ['Shoes', "If yours are old or were never made for running, a running store will watch you run and fit you for free. It's the one thing worth buying."],
  ['Sore or hurt?', 'Sore on both sides that fades as you warm up is normal. Sharp, in one spot, or changing how you run means stop for the day.'],
  ['Side stitch', 'Slow to a walk, breathe out hard, and press where it hurts. It passes in a minute or two. Leave two hours after a big meal.'],
  ['Shins and knees', 'Twice this week, on a day off: 15 calf raises, 10 squats, and a 30 second plank, two times through. Six minutes, and it saves knees.'],
  ['Eating', 'Once a run goes past 45 minutes, have something small an hour before. Toast or a banana is perfect.'],
  ['Hot days', "Heat makes the same speed feel much harder. Go early, drink through the day, and slow down. Slow is right, not weak."],
  ['Sleep', "It does more than any extra run would. If it's a choice between a bad night and an easy run, take the sleep."],
];
const PRACTICE: [string, string] = ['Practice the race', 'Do a long run at race time, in race clothes, after race breakfast. Then nothing about the day is new.'];
export function tip(w: Week, b: Built): [string, string] {
  if (w.role === 'race') return ['The day before', 'Put your shoes, bib and clothes out. Know where you park. Then do nothing, on purpose.'];
  if (w.role === 'taper') return ['Heavy legs', "Feeling slow or twitchy this week is normal. Every runner thinks they've lost it. You haven't."];
  return b.weeks[w.i + 1]?.role === 'taper' ? PRACTICE : TIPS[w.i % TIPS.length];
}
/** Right after a run is saved. */
export function after(b: Built, id: string, p: Plan): string | null {
  const w = b.weeks[b.at], s = w.list.find(x => x.ran?.id === id); if (!s) return null;
  const c = count(w), mean = p.tone === 'mean', hard = (s.ran!.effort ?? 0) >= 9 && s.kind !== 'steady' && s.kind !== 'race';
  if (s.kind === 'race') return mean ? 'You did it. I never doubted you. Okay, once.' : 'You did it. Every bit of that was you.';
  if (hard) return mean ? "All out? On an easy day? Next week holds still until that's easy." : "That sounds rough. I'll hold next week where it is.";
  if (c.done === c.of) return mean ? `All ${c.of} this week. Who are you?` : `All ${c.of} runs this week. That's how it's done.`;
  return `${c.done} of ${c.of} this week. ${mean ? 'Keep it coming.' : 'Nice work.'}`;
}
export const raceLine = (r: { race: Plan['race']; day: string; starts: string } | null | undefined, now: string) => { if (!r || r.day < now) return ''; const n = daysBetween(now, r.day); return n === 0 ? `${RACE[r.race]} today` : `${RACE[r.race]} in ${n} ${n === 1 ? 'day' : 'days'}`; };
export const doable = (s: Planned, b: Built, now: string) => !s.ran && b.stage !== 'over' && s.state !== 'off' && b.weeks[b.at].list.includes(s) && (s.kind !== 'race' || s.day === now);
