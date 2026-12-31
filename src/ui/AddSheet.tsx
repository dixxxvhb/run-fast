import { useRef, useState } from 'react';
import { readGpx, summarize, type RunData } from '../lib/gps';
import { Sheet, useBusy } from './bits';
import { recording } from './Record';

export type Brought = { name: string; data: RunData };
export function AddSheet({ planned, onPlanned, onRecord, onType, onFiles, onClose }: { /** today's run from the coach */ planned: string | null; onPlanned: () => void; onRecord: () => void; onType: () => void; onFiles: (l: Brought[]) => Promise<void>; onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null), [how, setHow] = useState(false), { busy, err, run } = useBusy();
  const read = (list: FileList | null) => { const files = [...(list ?? [])]; if (!files.length) return; void run(async () => {
    const got: Brought[] = [], bad: string[] = [];
    for (const f of files) { let d: RunData | null = null, name = ''; if (f.size < 40e6) { try { const g = readGpx(await f.text()); name = g.name; d = summarize(g.pts); } catch { /* not a run file */ } } if (d) got.push({ name, data: d }); else bad.push(f.name); }
    if (file.current) file.current.value = '';
    if (got.length) await onFiles(got);
    if (bad.length) throw new Error(`${bad.join(', ')} ${bad.length === 1 ? "isn't a run" : "aren't runs"} we can read. It needs to be a GPX file of a run you did, with GPS.`);
  }); };
  return (
    <Sheet title="Add a run" onClose={onClose}>
      {planned && !recording() && <button className="big two" onClick={onPlanned}>Today's run, with your coach<span>{planned}</span></button>}
      <button className={`big ${planned && !recording() ? 'second' : ''}`} onClick={onRecord}>{recording() ? 'Back to the run you were recording' : 'Record a run'}</button>
      <button className="big second" onClick={onType}>Type one in</button>
      <button className="big second" disabled={busy} onClick={() => file.current?.click()}>{busy ? 'Reading it' : 'Bring in a run file'}</button>
      {/* no accept list: an iPhone greys out GPX files when there is one */}
      <input ref={file} type="file" multiple hidden aria-label="Run files" onChange={e => read(e.target.files)} />
      {err && <p className="err" role="alert">{err}</p>}
      {how ? <ol className="how"><li>On a computer, open the run on strava.com.</li><li>Tap the three dots, then Export GPX.</li><li>Get the file to your phone (AirDrop or email works), then pick it here. You can pick several at once.</li></ol> : <button className="quiet" onClick={() => setHow(true)}>How do I get my runs out of Strava?</button>}
    </Sheet>
  );
}
