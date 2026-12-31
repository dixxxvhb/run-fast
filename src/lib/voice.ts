// The coach's voice. Recorded lines (scripts/voice.py) played on top of whatever she's listening to.
import LINES from './voice-lines.json';
const VOICE = './voice/1/', words = LINES as Record<string, string>;
const lengths = [90, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 60)].map(s => `d${s}`);
export const says = (id: string) => (id[0] === 'd' ? (id === 'd90' ? '90 seconds.' : `${+id.slice(1) / 60} ${id === 'd60' ? 'minute' : 'minutes'}.`) : words[id] ?? '');
let ctx: AudioContext | null = null, free = 0; const got = new Map<string, Promise<AudioBuffer | null>>();
const context = () => {
  if (!ctx) {
    // "transient" plays over her music without stopping it. The phone's silent switch still silences it.
    try { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s) s.type = 'transient'; } catch { /* older phones */ }
    ctx = new AudioContext();
  }
  return ctx;
};
const clip = (id: string) => { if (!got.has(id)) got.set(id, fetch(`${VOICE}${id}.mp3`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(id)))).then(b => context().decodeAudioData(b)).catch(() => { got.delete(id); return null; })); return got.get(id)!; };
/** Keeps every line on the phone while there's signal, so a run with none still has its coach. */
export const keepVoice = () => { void (async () => { for (const id of [...Object.keys(words), ...lengths]) await fetch(`${VOICE}${id}.mp3`).catch(() => {}); })(); };
export const loadVoice = () => { try { [...Object.keys(words), ...lengths].forEach(clip); } catch { /* no sound on this phone */ } };
/** Phones only allow sound after a tap: call this in one. */
export const wakeVoice = () => { try { void context().resume(); } catch { /* no sound on this phone */ } };
function beep(at: number) {
  const c = context(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; o.connect(g).connect(c.destination);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.14); o.start(at); o.stop(at + 0.16);
}
/** One after another, never on top of each other. */
export async function say(ids: string[]) {
  try {
    const c = context(); if (c.state !== 'running') await Promise.race([c.resume(), new Promise(r => setTimeout(r, 400))]);
    const clips = await Promise.all(ids.map(id => (id === 'tick' ? null : clip(id))));
    for (const [i, id] of ids.entries()) {
      const at = Math.max(c.currentTime + 0.02, free), b = clips[i];
      if (id === 'tick') { if (free <= c.currentTime + 0.05) beep(c.currentTime + 0.02); continue; }
      if (!b) { beep(at); free = at + 0.3; continue; }
      const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(at); free = at + b.duration + 0.12;
    }
  } catch { /* the screen still says it */ }
}
