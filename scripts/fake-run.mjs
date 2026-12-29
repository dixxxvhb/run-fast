// Made-up runs for the checks: loops around Lake Eola in downtown Orlando, as a GPX file like Strava's export.
export function gpx({ name = 'Lake run', start = '2026-05-02T11:15:00Z', miles = 3.23, pace = 10.8, stop = 0, seed = 3 } = {}) {
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647 - 0.5;
  const C = [28.5437, -81.3729], RX = 260, RY = 210, total = miles * 1609.344, pts = []; let d = 0, t = Date.parse(start) / 1000;
  while (d < total) {
    // out a street, laps of the lake
    const lead = 700, m = Math.max(0, d - lead), a = m / 236, k = 1 + 0.12 * Math.sin(3 * a), x = d < lead ? RX + (lead - d) : RX * k * Math.cos(a), y = d < lead ? 0 : RY * k * Math.sin(a);
    const lat = C[0] + (y + rnd() * 2) / 111195, lon = C[1] + (x + rnd() * 2) / (111195 * Math.cos(C[0] * Math.PI / 180));
    pts.push(`<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${(29 + 1.6 * Math.sin(d / 420) + rnd() * 0.3).toFixed(1)}</ele><time>${new Date(t * 1000).toISOString().replace('.000', '')}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:cad>80</gpxtpx:cad></gpxtpx:TrackPointExtension></extensions></trkpt>`);
    const p = pace * (1 + 0.16 * Math.sin(d / 900 + seed) + 0.05 * Math.sin(d / 130)); d += 1609.344 / (p * 60); t += 1;
    if (stop && d > total / 2) { t += stop; stop = 0; }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx creator="StravaGPX iPhone" version="1.1" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><metadata><time>${start}</time></metadata><trk><name>${name}</name><type>running</type><trkseg>${pts.join('')}</trkseg></trk></gpx>`;
}
