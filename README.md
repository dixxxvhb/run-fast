# Run Fast

A private Home Screen app (PWA) for a few friends to track runs, keep weekly goals and push each other along.
The home screen is a running track from above: one lane per person, filled by how much of their own weekly goal is done.

Free stack: GitHub Pages plus an existing free Supabase project, walled into its own `runfast` schema.

- `supabase/runfast.sql`: tables and the `public.runfast_*` functions, the only way in. Every one but signup, peek and redeem takes a secret device token.
- `node scripts/check-sql.mjs`: proves the SQL and its tests in a transaction that rolls back. Apply with `node scripts/sb.mjs sql supabase/runfast.sql`.
- `src/lib`: dates, stats, track geometry, API. Tests: `npm test`.
- A run is written to the phone first and sent when there is signal. The phone makes its id, so a retry lands once.
- `node scripts/qa.mjs [url]`: two test people end to end on a phone-sized screen. Always run `node scripts/clean-qa.mjs` after. `scripts/safari.mjs` does the new screens in Safari's engine.
- Runs come in three ways: recorded (`Record.tsx`, GPS while the app is open with the screen on), a GPX file, or typed. `src/lib/gps.ts` turns points into distance, moving time, splits, climb, best efforts and the route.
- Friends never get the part of a route near where it started or ended (`shared` and `mini`); the whole one (`line`, `mine`) goes only to its runner. The database enforces it, and its tests prove it.
- Maps: MapLibre with OpenFreeMap tiles (free, no key), loaded only on a run's page.
- Notes: anyone can leave one from any screen. `node scripts/notes.mjs` lists them; `show`, `take`, `ask`, `live`, `aside` move them. Mark one live only after it is deployed.
- Deploy: `bash scripts/deploy.sh` (tests, builds, pushes `gh-pages`).
