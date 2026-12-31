// Days are plain 'YYYY-MM-DD' strings in the phone's own time zone. All math runs in UTC so daylight saving can't shift a day.
const ms = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const str = (t: number) => new Date(t).toISOString().slice(0, 10);
export const today = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
export const addDays = (d: string, n: number) => str(ms(d) + n * 864e5);
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 864e5);
/** 0 = Monday */
export const weekday = (d: string) => (new Date(ms(d)).getUTCDay() + 6) % 7;
export const weekStart = (d: string) => addDays(d, -weekday(d));
export const monthOf = (d: string) => d.slice(0, 7);
export const addMonths = (m: string, n: number) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o });
export const monthName = (m: string, long = true) => f({ month: long ? 'long' : 'short' }).format(ms(m + '-01'));
export const shortDay = (d: string) => f({ month: 'short', day: 'numeric' }).format(ms(d));
/** Tuesday */
export const dayName = (d: string) => f({ weekday: 'long' }).format(ms(d));
/** Tue, Jan 5 */
export const calDay = (d: string) => f({ weekday: 'short', month: 'short', day: 'numeric' }).format(ms(d));
/** With the year once it's not this one. */
export const dayOf = (d: string, now: string) => (d.slice(0, 4) === now.slice(0, 4) ? shortDay(d) : f({ month: 'short', day: 'numeric', year: 'numeric' }).format(ms(d)));
export const span = (w: string) => { const e = addDays(w, 6); return `${shortDay(w)} to ${w.slice(0, 7) === e.slice(0, 7) ? +e.slice(8) : shortDay(e)}`; };
export const dayLabel = (d: string, now: string) => {
  const n = daysBetween(d, now);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n > 1 && n < 7) return f({ weekday: 'long' }).format(ms(d));
  return f({ weekday: 'short', month: 'short', day: 'numeric', ...(d.slice(0, 4) === now.slice(0, 4) || Math.abs(n) < 60 ? {} : { year: 'numeric' }) }).format(ms(d));
};
