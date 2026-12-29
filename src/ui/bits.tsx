import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Who } from '../lib/types';
import { SheetPen } from './Notes';

export const tint = (color: string) => ({ ['--c' as string]: color }) as CSSProperties;
export const Dot = ({ p, size = 40 }: { p: Pick<Who, 'name' | 'color' | 'photo'>; size?: number }) => p.photo
  ? <img className="dot" src={p.photo} width={size} height={size} alt="" style={{ width: size, height: size }} />
  : <span className="dot" style={{ ...tint(p.color), width: size, height: size, fontSize: size * 0.42 }} aria-hidden>{[...p.name.trim()][0]?.toUpperCase()}</span>;
export const Shape = ({ d }: { d: string }) => <svg className="shape" viewBox="0 0 100 100" aria-hidden><path d={d} /></svg>;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Eases toward the value it's given, so a saved run glides the lane forward instead of jumping. */
export function useGlide(to: number, ms = 1100) {
  const [v, setV] = useState(() => (reduced() ? to : 0));
  const at = useRef(v); at.current = v;
  useEffect(() => {
    if (reduced()) { setV(to); return; }
    const from = at.current, t0 = performance.now(); let id = 0;
    const step = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); setV(from + (to - from) * (1 - Math.pow(1 - k, 4))); if (k < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    // a background tab gets no frames: land on the right answer anyway
    const end = setTimeout(() => setV(to), ms + 200);
    return () => { cancelAnimationFrame(id); clearTimeout(end); };
  }, [to, ms]);
  return v;
}
export function Sheet({ title, about, onClose, children }: { title: string; about?: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    addEventListener('keydown', key); document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', key); document.body.style.overflow = ''; before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="veil" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header><h2 className="grow">{title}</h2><SheetPen title={about ?? title} /><button className="quiet" onClick={onClose}>Close</button></header>
        {children}
      </div>
    </div>
  );
}
export function Pick<T extends string | number>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset className="pick"><legend>{label}</legend><div>
      {options.map(([v, l]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}
    </div></fieldset>
  );
}
/** Runs one thing at a time and keeps the server's words when it says no. */
export function useBusy() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const run = async (f: () => Promise<unknown>) => {
    if (busy) return; setBusy(true); setErr('');
    try { await f(); } catch (e) { setErr(e instanceof Error ? e.message : 'Try again'); } finally { setBusy(false); }
  };
  return { busy, err, run, setErr };
}
export const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const standalone = () => (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const inviteLink = (code: string) => `${location.origin}${location.pathname}#/join/${code}`;
