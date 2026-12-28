// Renders the static fallbacks of the 3D models. Serve the project root on :8123 first, then: node src/render.mjs <out dir> [jobs.json]
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
const pp = createRequire('C:/Claude Code/snoo-instant/package.json')('puppeteer-core');
const out = process.argv[2], names = ['alt12', 'bsg48', 'alt24', 'starter', 'compressor', 'battery'];
const jobs = process.argv[3] ? JSON.parse(readFileSync(process.argv[3])) : [
  ...names.map(m => ({ f: m, m, w: 1000, h: 1000 })),
  ...names.map(m => ({ f: m + '-b', m, mode: 'breath', w: 1000, h: 1000 })),
  ...['alt12', 'starter'].map(m => ({ f: m + '-open', m, mode: 'scrub', u: 1, w: 1800, h: 1000 }))];
const b = await pp.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 300000 });
const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('CON', m.text()));
await p.goto('http://localhost:8123/src/render.html'); await p.waitForFunction('window.shot', { timeout: 60000 });
mkdirSync(out, { recursive: true });
for (const j of jobs) { const d = await p.evaluate(o => window.shot(o), j); writeFileSync(`${out}/${j.f}.png`, Buffer.from(d.split(',')[1], 'base64')); console.log(j.f); }
await b.close();
