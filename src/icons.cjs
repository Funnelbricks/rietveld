// favicons and the share image, both from the real fonts and renders (server on :8123 = project root, :8124 = parent folder)
const pp = require('C:/Claude Code/snoo-instant/node_modules/puppeteer-core');
(async () => { const b = await pp.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--ignore-gpu-blocklist'] }), p = await b.newPage();
  for (const s of [512, 192, 180, 32]) { await p.setViewport({ width: 512, height: 512, deviceScaleFactor: s / 512 }); await p.goto('http://localhost:8123/src/icons.html'); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `img/icon-${s}.png` }); }
  await p.setViewport({ width: 1200, height: 630 }); await p.goto('http://localhost:8124/rietveld/'); await p.addStyleTag({ content: '.nav,.hfoot .btns,.hfoot p{display:none!important}.hero{min-height:630px!important}.hero .giant{top:40px!important}.hfoot{grid-template-columns:1fr!important}' }); await new Promise(r => setTimeout(r, 4000));
  await p.screenshot({ path: 'img/og.jpg', type: 'jpeg', quality: 84 }); await b.close(); })();
