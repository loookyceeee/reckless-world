// GFX NEXT check: fixed-camera Temple screenshots, light-show frames, heap + draw calls.
// node tools/gfx/check.mjs <url> <tag> [mobile] [--show] [--views=nave,stage]   (SwiftShader; numbers are CPU-renderer relative)
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const args = process.argv.slice(2); const [url, tag] = args; const mob = args.includes('mobile'); const show = args.includes('--show');
const vw = (args.find(a => a.startsWith('--views=')) || '--views=nave,stage,side,roof').slice(8).split(',');
const OUT = process.env.OUT || '/workspace/reckless-world/overhaul/REVIEW'; fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
const pg = await b.newPage(); if (mob) await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); else await pg.setViewport({ width: 1280, height: 720 });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { const t = m.text(); if ((m.type() === 'error' || /gfx/.test(t)) && !/Failed to load resource/.test(t)) errs.push(m.type() + ': ' + t.slice(0, 200)); });
await pg.evaluateOnNewDocument(() => { localStorage.setItem('rw.avatarBase', 'male'); });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => window.__rw && window.__rw.ready, { timeout: 300000 });
const cdp = await pg.target().createCDPSession(); await cdp.send('HeapProfiler.enable');
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await pg.metrics(); return Math.round(m.JSHeapUsedSize / 1e6); };
await pg.evaluate(() => document.getElementById('play').click()); await sleep(4000);
const hOut = await heap();
await pg.evaluate(() => window.__rw.enterTemple()); await sleep(3000);
const T0 = Date.now(); await pg.waitForFunction(() => window.__rw.scene.isReady(), { timeout: Number(process.env.READY_MS || 240000) }).catch(async () => errs.push('scene not ready: ' + JSON.stringify(await pg.evaluate(() => { const sc = window.__rw.scene;
  return { meshes: sc.meshes.filter(m => m.isEnabled() && m.isVisible && m.subMeshes && !m.isReady(true)).map(m => m.name + ':' + (m.material && m.material.name)).slice(0, 12), tex: sc.textures.filter(t => t.isReady && !t.isReady()).map(t => t.name).slice(0, 12) }; }))));
const readyS = (Date.now() - T0) / 1000;
await sleep(3000);
await pg.evaluate(() => { window.__rw.noAutoDance = true; const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden !important} canvas#c{visibility:visible !important}'; document.head.appendChild(st); });
const hIn = await heap();
const O = 4000; const V = { nave: [2.4, 1.8, 2.2, -0.6, 4.8, 40], stage: [0, 2.6, 26, 0, 4.2, 42], side: [8.3, 2.0, 7, -1.5, 5.5, 32], roof: [0, 1.6, 10, 0, 14.5, 26], hero: [0.6, 1.5, 24.5, 0, 5.2, 42] };
const res = { tag, url, readyS, heapOutMB: hOut, heapTempleMB: hIn, views: {} };
const shot = async (name) => { const p = `${OUT}/${tag}_${name}.png`; await pg.screenshot({ path: p }); return p; };
for (const v of vw) { const c = V[v]; await pg.evaluate((c, O) => { window.__rw.camOverride = [c[0] + O, c[1], c[2], c[3] + O, c[4], c[5]]; }, c, O);
  await pg.evaluate(() => window.__rw.gfx && window.__rw.gfx.cue('drop')); await sleep(2500);
  if (v === 'hero') { await pg.evaluate(() => { const g = window.__rw.gfx; if (g) { g.cue('co2'); g.holdCO2(0.8); } }); await sleep(2500); } // plume pinned at 0.8 s (software renderer ~1 fps)
  const st = await pg.evaluate(() => window.__rw.stats());
  await shot(v + (await pg.evaluate(() => window.__rw.gfx ? '' : '')) ); await pg.evaluate(() => window.__rw.gfx && window.__rw.gfx.holdCO2(null)); res.views[v] = { drawCalls: st.drawCalls, activeIndices: st.activeIndices, activeMeshes: st.activeMeshes }; }
// fps (SwiftShader: relative only)
res.fps = await pg.evaluate(async () => { let n = 0; const t0 = performance.now(); await new Promise(r => { const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); return +(n / ((performance.now() - t0) / 1000)).toFixed(2); });
res.gfx = await pg.evaluate(() => window.__rw.gfx ? window.__rw.gfx.stats() : null);
if (show) { // light-show frames from the hero (crowd) view: intro (red) -> build (red) -> DROP (white cut + CO2 + strobes) -> groove
  const c = V[process.env.SHOWV || 'hero']; await pg.evaluate((c, O) => { window.__rw.camOverride = [c[0] + O, c[1], c[2], c[3] + O, c[4], c[5]]; }, c, O);
  const seq = [['intro', 3], ['build', 4], ['drop', 7], ['groove', 3]]; let k = 0;
  for (const [cue, n] of seq) { await pg.evaluate((q) => window.__rw.gfx.cue(q), cue); await sleep(k === 0 ? 1500 : 0); for (let i = 0; i < n; i++) { await sleep(350); const s = await pg.evaluate(() => window.__rw.gfx.stats()); await pg.screenshot({ path: `${OUT}/show/${tag}_${String(k++).padStart(3, '0')}_${s.section}.png`.replace('/show/', (fs.mkdirSync(OUT + '/show', { recursive: true }), '/show/')) }); } }
}
// exit + re-enter (LITE disposes): leak check
await pg.evaluate(() => window.__rw.exitTemple()); await sleep(3000); res.heapAfterExitMB = await heap();
res.errors = errs.slice(0, 12);
console.log(JSON.stringify(res));
fs.writeFileSync(`${OUT}/${tag}_stats.json`, JSON.stringify(res, null, 1));
await b.close();
