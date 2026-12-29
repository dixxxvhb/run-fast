// A running track from above: straights up the sides, bends at the top and bottom. Lane 0 is the outside.
// Everyone starts on the right-hand straight and runs up it, counterclockwise, the way tracks do.
export type Lane = { cx: number; r: number; top: number; bottom: number; start: number; length: number; path: string };
export function lane(w: number, h: number, pad: number, i: number, gap: number): Lane {
  const inset = pad + gap * (i + 0.5), cx = w / 2, r = cx - inset, top = inset + r, bottom = h - inset - r;
  const start = top + (bottom - top) * 0.7;
  return {
    cx, r, top, bottom, start, length: 2 * (bottom - top) + 2 * Math.PI * r,
    path: `M${cx + r} ${start}L${cx + r} ${top}A${r} ${r} 0 0 0 ${cx - r} ${top}L${cx - r} ${bottom}A${r} ${r} 0 0 0 ${cx + r} ${bottom}Z`,
  };
}
export function laneAt(l: Lane, t: number) {
  const bend = Math.PI * l.r, side = l.bottom - l.top;
  let d = Math.max(0, Math.min(1, t)) * l.length;
  if (d <= l.start - l.top) return { x: l.cx + l.r, y: l.start - d };
  d -= l.start - l.top;
  if (d <= bend) return { x: l.cx + l.r * Math.cos(d / l.r), y: l.top - l.r * Math.sin(d / l.r) };
  d -= bend;
  if (d <= side) return { x: l.cx - l.r, y: l.top + d };
  d -= side;
  if (d <= bend) return { x: l.cx - l.r * Math.cos(d / l.r), y: l.bottom + l.r * Math.sin(d / l.r) };
  return { x: l.cx + l.r, y: l.bottom - (d - bend) };
}
