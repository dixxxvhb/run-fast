import type { Track } from './gps';
import type { Plan, Race, Ran } from './coach';
export type Metric = 'times' | 'minutes' | 'miles';
export type Goal = { id: string; metric: Metric; target: number; started: string; ended: string | null };
export type Who = { id: string; name: string; color: string; photo?: string | null };
/** What friends see of someone's plan. */
export type RaceOn = { race: Race; day: string; starts: string };
export type Person = Who & { goals: Goal[]; race?: RaceOn | null };
export type Activity = {
  id: string; who: string; day: string; /** to the second: 28:42 is 28.7 */ minutes: number; miles: number | null; effort: number | null; note: string | null;
  private: boolean; at: string;
  title: string | null; started: string | null; elapsed: number | null; gain: number | null; high: number | null; steps: number | null;
  /** best times over set distances, in seconds */ bests: Record<string, number> | null; /** the route's shape, no location in it */ mini: string | null; cheers: { id: string; name: string }[]; comments: { id: string; who: string; name: string; body: string; at: string }[];
  /** saved on this phone, waiting for signal */
  pending?: boolean;
};
export type Challenge = { id: string; by: string | null; name: string; kind: 'together' | 'most'; metric: Metric; target: number | null; starts: string; ends: string };
export type Crew = { id: string; name: string; code: string; size: number };
export type Note = { id: string; words: string; place: string; stage: 'sent' | 'working' | 'question' | 'live' | 'aside'; reply: string | null; options: string[]; answer: string | null; at: string; fresh: boolean; pending?: boolean };
export type Home = { news?: number; /** the coach's plan, and my own runs since it started */ plan?: Plan | null; log?: Ran[]; me: Who; crews: Crew[]; crew: Crew | null; people: Person[]; activities: Activity[]; challenges: Challenge[] };
export type RunPage = Activity & { person: Who; track: Track | null };
export type PersonPage = Person & { activities: Activity[] };

export const COLORS = ['#2E5BFF', '#FF6B1A', '#8B3DFF', '#F0304A', '#00A896', '#2FB4F5', '#E0309E', '#35B84B'];
