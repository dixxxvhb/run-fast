export const SPORTS = ['run', 'walk', 'gym', 'yoga', 'pilates', 'dance', 'bike', 'hike', 'swim', 'other'] as const;
export type Sport = (typeof SPORTS)[number];
export type Metric = 'times' | 'minutes' | 'miles';
export type Goal = { id: string; metric: Metric; sport: Sport | null; target: number; started: string; ended: string | null };
export type Who = { id: string; name: string; color: string };
export type Person = Who & { goals: Goal[] };
export type Activity = {
  id: string; who: string; sport: Sport; day: string; minutes: number; miles: number | null; effort: number | null; note: string | null;
  private: boolean; at: string; cheers: { id: string; name: string }[]; comments: { id: string; who: string; name: string; body: string; at: string }[];
  /** saved on this phone, waiting for signal */
  pending?: boolean;
};
export type Challenge = { id: string; by: string | null; name: string; kind: 'together' | 'most'; metric: Metric; sport: Sport | null; target: number | null; starts: string; ends: string };
export type Crew = { id: string; name: string; code: string; size: number };
export type Note = { id: string; words: string; place: string; stage: 'sent' | 'working' | 'question' | 'live' | 'aside'; reply: string | null; options: string[]; answer: string | null; at: string; fresh: boolean; pending?: boolean };
export type Home = { news?: number; me: Who; crews: Crew[]; crew: Crew | null; people: Person[]; activities: Activity[]; challenges: Challenge[] };
export type PersonPage = Person & { activities: Activity[] };

/** name on the button, what they did in the feed, and whether miles make sense */
export const SPORT: Record<Sport, { label: string; did: string; miles: boolean; usual: number }> = {
  run: { label: 'Run', did: 'ran', miles: true, usual: 30 },
  walk: { label: 'Walk', did: 'walked', miles: true, usual: 30 },
  gym: { label: 'Gym', did: 'hit the gym', miles: false, usual: 45 },
  yoga: { label: 'Yoga', did: 'did yoga', miles: false, usual: 45 },
  pilates: { label: 'Pilates', did: 'did Pilates', miles: false, usual: 45 },
  dance: { label: 'Dance', did: 'danced', miles: false, usual: 60 },
  bike: { label: 'Bike', did: 'biked', miles: true, usual: 30 },
  hike: { label: 'Hike', did: 'hiked', miles: true, usual: 60 },
  swim: { label: 'Swim', did: 'swam', miles: true, usual: 30 },
  other: { label: 'Something else', did: 'got moving', miles: false, usual: 30 },
};
export const COLORS = ['#2E5BFF', '#FF6B1A', '#8B3DFF', '#F0304A', '#00A896', '#2FB4F5', '#E0309E', '#35B84B'];
