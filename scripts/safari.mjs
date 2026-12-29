// The new screens in Safari's engine. Usage: node scripts/safari.mjs [url]. Clean up with clean-qa.mjs.
import { webkit, devices } from 'playwright';
import { gpx } from './fake-run.mjs';
const base = process.argv[2] || 'http://127.0.0.1:5194/', b = await webkit.launch(), c = await b.newContext({ ...devices['iPhone 15'] }), p = await c.newPage(), errs = [];
p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !m.text().includes('interactive-widget') && errs.push(m.text()));
const btn = n => p.getByRole('button', { name: n, exact: true });
try {
  await p.goto(base); await p.getByLabel('Your name').fill('ZZSafari'); await btn('Get started').click(); await btn('Add').click();
  await p.getByLabel('Run files').setInputFiles({ name: '5k.gpx', mimeType: '', buffer: Buffer.from(gpx({ name: '5k', start: new Date(Date.now() - 864e5).toISOString() })) }); await btn('Save').click(); await p.getByRole('button', { name: /^Open your run/ }).click();
  await p.locator('.gl.on').waitFor(); await p.waitForTimeout(3000); await p.screenshot({ path: 'shots/safari-run.png' }); await btn('Explore').click(); await p.waitForTimeout(1500); await p.screenshot({ path: 'shots/safari-map.png' }); await btn('Close map').click();
  await btn('You').last().click(); await p.getByRole('heading', { name: 'Training log' }).waitFor(); await p.waitForTimeout(1500); await p.screenshot({ path: 'shots/safari-you.png', fullPage: true });
  await btn('Add').click(); await btn('Record a run').click(); await p.waitForTimeout(1000); await p.screenshot({ path: 'shots/safari-record.png' }); console.log(errs.length ? errs : 'SAFARI PASSED');
} catch (e) { console.log('FAILED', e.message.slice(0, 500), errs); await p.screenshot({ path: 'shots/safari-fail.png' }); process.exitCode = 1; }
await b.close();
