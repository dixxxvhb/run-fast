import { useEffect, useRef, useState } from 'react';
import type { Map as GL } from 'maplibre-gl';
import type { Line } from '../lib/gps';
import { shape } from '../lib/gps';
import { Shape } from './bits';

export type Pin = { at: [number, number]; badge: string; text: string };
/** The first `n` points of the route. */
const upTo = (l: Line, n: number): Line => { const out: Line = []; for (const s of l) { if (n <= 0) break; out.push(s.slice(0, n)); n -= s.length; } return out.filter(s => s.length > 1); };
type Props = { line: Line; pins: Pin[] };
/** Map from OpenFreeMap (free, no key). No signal or no map: the route's shape is still there. */
export function RouteMap(p: Props) {
  const [big, setBig] = useState(false);
  useEffect(() => { document.body.style.overflow = big ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [big]);
  return <One key={String(big)} {...p} big={big} onBig={() => setBig(!big)} />;
}
// Opening the map makes a new one: Safari's engine can leave a stretched map blank. The route is an SVG over the map, not
// a map layer, for the same reason: a line added after the map had loaded did not always show there (12-29).
function One({ line, pins, big, onBig }: Props & { big: boolean; onBig: () => void }) {
  const box = useRef<HTMLDivElement>(null), draw = useRef<(part: number) => void>(() => {}), [ready, setReady] = useState(false), [playing, setPlaying] = useState(false), frame = useRef(0);
  const n = line.reduce((s, x) => s + x.length, 0);
  useEffect(() => {
    let off = false, m: GL | null = null;
    void (async () => {
      try {
        const [gl, worker] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'), import('maplibre-gl/dist/maplibre-gl.css')]);
        if (off || !box.current) return;
        gl.setWorkerUrl(worker.default);
        const all = line.flat(), la = all.map(x => x[0]), lo = all.map(x => x[1]);
        const map = m = new gl.Map({ container: box.current, style: `https://tiles.openfreemap.org/styles/${matchMedia('(prefers-color-scheme: dark)').matches ? 'fiord' : 'positron'}`, attributionControl: false, interactive: big, pitchWithRotate: false, dragRotate: false, touchPitch: false,
          bounds: [[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], fitBoundsOptions: { padding: { top: 70, bottom: 60, left: 44, right: 44 }, maxZoom: 16 } });
        map.touchZoomRotate.disableRotation();
        const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), edge = document.createElementNS(ns, 'path'), run = document.createElementNS(ns, 'path');
        svg.setAttribute('class', 'route'); edge.setAttribute('class', 'edge'); svg.append(edge, run); map.getCanvasContainer().append(svg);
        let part = 1;
        draw.current = k => { part = k; const d = (k < 1 ? upTo(line, Math.max(2, Math.ceil(n * k))) : line).map(s => 'M' + s.map(([a, o]) => { const q = map.project([o, a]); return `${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }).join('L')).join(''); edge.setAttribute('d', d); run.setAttribute('d', d); };
        const pin = (at: [number, number], cls: string, badge = '', text = '') => { const e = document.createElement('div'); e.className = cls; if (badge) { const b = document.createElement('b'), s = document.createElement('span'); b.textContent = badge; s.textContent = text; e.append(b, s); } new gl.Marker({ element: e, anchor: badge ? 'left' : 'center', offset: badge ? [-15, 0] : [0, 0] }).setLngLat([at[1], at[0]]).addTo(map); };
        const last = line[line.length - 1]; pin(last[last.length - 1], 'mapdot end'); pin(line[0][0], 'mapdot');
        // longest distance first; one that would land on top of another is left to the list below
        const put: { x: number; y: number }[] = [];
        for (const p of pins) { const q = map.project([p.at[1], p.at[0]]); if (put.some(o => Math.abs(o.y - q.y) < 38 && Math.abs(o.x - q.x) < 130)) continue; put.push(q); pin(p.at, 'mappin', p.badge, p.text); }
        draw.current(1); map.on('move', () => draw.current(part)); map.on('resize', () => draw.current(part));
        map.once('load', () => { if (!off) setReady(true); });
      } catch { /* no signal, or a phone that can't draw maps: the shape stays */ }
    })();
    return () => { off = true; cancelAnimationFrame(frame.current); m?.remove(); };
  }, []); // eslint-disable-line
  const play = () => {
    if (playing) return; setPlaying(true); const t0 = performance.now(), ms = 5000;
    const go = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); draw.current(k); if (k < 1) frame.current = requestAnimationFrame(go); else setPlaying(false); };
    frame.current = requestAnimationFrame(go);
  };
  return (
    <div className={`map ${big ? 'open' : ''}`}>
      {!ready && <Shape d={shape(line)} />}
      <div ref={box} className={`gl ${ready ? 'on' : ''}`} role="img" aria-label="Map of the run" />
      {ready && <button className="round play" aria-label="Play the run" disabled={playing} onClick={play}><svg viewBox="0 0 24 24" width="24" height="24"><path d="M8 5.5v13l10.5-6.5Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg></button>}
      {(ready || big) && <button className="chip full" onClick={onBig}>{big ? 'Close map' : 'Explore'}</button>}
      {ready && <span className="credit"><a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">OpenMapTiles</a>, data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></span>}
    </div>
  );
}
