// node src/qa.cjs [base] : behaviour + layout checks on every page, desktop and phone. Exits 1 on any failure.
const fs = require('fs'), pp = require('C:/Claude Code/snoo-instant/node_modules/puppeteer-core');
const base = process.argv[2] || 'http://localhost:8124/rietveld/', out = __dirname + '/t/'; fs.mkdirSync(out, { recursive: true });
const pages = [...fs.readFileSync(__dirname + '/../sitemap.xml', 'utf8').matchAll(/<loc>[^<]*?rietveld\/([^<]*)<\/loc>/g)].map(m => m[1]);
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
(async () => {
  const b = await pp.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--ignore-gpu-blocklist', '--hide-scrollbars'], protocolTimeout: 120000 });
  for (const [tag, w, h] of [['d', 1440, 900], ['m', 390, 844]]) for (const pg of pages) {
    const p = await b.newPage(), id = `${tag} /${pg}`; await p.setViewport({ width: w, height: h, isMobile: tag === 'm', hasTouch: tag === 'm' });
    p.on('pageerror', e => ok(0, id + ' js ' + e.message)); p.on('response', r => r.status() >= 400 && ok(0, `${id} ${r.status()} ${r.url()}`)); p.on('console', m => m.type() === 'error' && ok(0, `${id} console ${m.text().slice(0, 200)}`));
    await p.goto(base + pg); await p.waitForFunction(() => !document.querySelector('[data-3d]') || document.querySelector('.s3d.live'), { timeout: 15000 }).catch(() => {}); await sleep(1500);
    const n = await p.evaluate(async () => { document.documentElement.style.scrollBehavior = 'auto'; for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise(r => setTimeout(r, 90)); }
      return { sw: document.documentElement.scrollWidth, iw: innerWidth, H: document.body.scrollHeight, broken: [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src), stages: document.querySelectorAll('[data-3d]').length, live: document.querySelectorAll('.s3d.live').length,
        cut: [...document.querySelectorAll('h1,h2,h3,p,a,button,dd,td,th')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.giant,.rail,.skip,.fbot,.sp:not(.on)') && !e.matches('.giant') && (r.right > innerWidth + 1 || r.left < -1 || /^H\d$/.test(e.tagName) && e.scrollWidth > e.clientWidth + 2); }).map(e => e.tagName + ':' + e.textContent.slice(0, 40)),
        small: innerWidth < 800 ? [...document.querySelectorAll('.btn,.rb,summary')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 44; }).map(e => e.textContent.slice(0, 20)) : [] }; });
    ok(n.sw <= n.iw, `${id} overflow ${n.sw}>${n.iw}`); ok(!n.broken.length, `${id} broken ${n.broken}`); ok(n.stages === n.live, `${id} 3D live ${n.live}/${n.stages}`); ok(!n.cut.length, `${id} cut ${n.cut.slice(0, 4)}`); ok(!n.small.length, `${id} small ${n.small}`);
    for (let i = 0, y = 0; y < n.H; i++, y += h) { await p.evaluate(y => scrollTo(0, y), y); await sleep(i ? 260 : 500); await p.screenshot({ path: `${out}${tag}-${(pg || 'home').replace('/', '')}-${String(i).padStart(2, '0')}.png` }); }
    await p.close();
  }
  // form
  const p = await b.newPage(); await p.goto(base + 'contact/?kenteken=xx123x'); await sleep(400);
  const r = await p.evaluate(() => { const f = document.querySelector('[data-form]'), el = f.elements, res = [el.kenteken.value]; f.requestSubmit(); res.push([...f.querySelectorAll('.err')].filter(e => e.textContent).length, document.activeElement.name);
    for (const v of ['12ab34', 'ab1234', '1abc23', 'abc12d']) { el.kenteken.value = v; el.kenteken.dispatchEvent(new Event('change')); res.push(el.kenteken.value); } return res; });
  ok(JSON.stringify(r) === JSON.stringify(['XX-123-X', 3, 'naam', '12-AB-34', 'AB-12-34', '1-ABC-23', 'ABC-12-D']), 'form ' + JSON.stringify(r));
  // carousel and scroll steps
  await p.setViewport({ width: 1440, height: 900 }); await p.goto(base); await sleep(2500);
  const c = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), box = document.querySelector('[data-show]'); box.querySelector('.next').click(); await w(600); const a = [box.querySelector('.giant').textContent, box.querySelector('.s3d').stage.name];
    document.documentElement.style.scrollBehavior = 'auto'; const t = document.querySelector('[data-track]'), y = t.offsetTop, H = t.offsetHeight - innerHeight; for (const f of [.1, .5, .98]) { scrollTo(0, y + H * f); await w(1500); a.push([...t.querySelectorAll('.steps li')].findIndex(l => l.classList.contains('on'))); } return a; });
  ok(JSON.stringify(c) === JSON.stringify(['48 VOLT', 'bsg48', 0, 2, 4]), 'interaction ' + JSON.stringify(c));
  await b.close(); console.log(fails ? fails + ' failures' : `ALL OK, ${pages.length} pages x 2`); process.exit(fails ? 1 : 0);
})();
