// Flag-off golden check: proves the default game (no ?gfx=next) is unchanged by the overhaul branch.
// node tools/gfx/golden.mjs <urlA = main build> <urlB = overhaul build> <outdir>      (SwiftShader, ~2 min)
// 1) isolation: B must not request any GFX NEXT file (gfx/ assets, kit, KTX2, gfx chunks) and must not define __rw.gfx.
// 2) scene inventory (deterministic): mesh / material / texture / light names and counts on the street and inside the Temple
//    must match A exactly (async far-LOD 'Decimated' crowd meshes, 'stream-' city chunks and texture counts are timing-dependent: reported, not gated).
// 3) pixels (informational only): same fixed cameras, render loop stopped, fixed dt. The Temple rig and traffic run on the
//    wall-clock beat, and A/B differ in Babylon version (7.54 -> 9.38), so pixel mismatch is reported, never gated.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
const [A, B, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const VIEWS = { street: null, temple: [2.4, 1.8, 2.2, -0.6, 4.8, 40], stage: [0, 2.6, 26, 0, 4.2, 42] };
const inv = () => { const s = window.__rw.scene; const names = (a) => a.map(x => x.name).sort();
  const cnt = (a) => { const o = {}; for (const n of a) o[n] = (o[n] || 0) + 1; return o; };
  const ms = s.meshes.filter(m => !/Decimated|^stream-/.test(m.name)); // far-LOD crowd decimation and city stream chunks load asynchronously: timing, not content
  return { meshes: ms.length, mats: cnt(names(s.materials)), tex: s.textures.length, lights: names(s.lights), meshNames: cnt(names(ms).map(n => n.replace(/[0-9]+/g, '#'))) }; };
async function grab(url, tag) {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 450 }); const reqs = [];
  pg.on('request', r => { const u = r.url(); if (/\/gfx\/|gfx-|templeNext|temple_kit|\.ktx2/.test(u)) reqs.push(u.replace(/^.*?\/\/[^/]+/, '')); });
  await pg.evaluateOnNewDocument(() => { localStorage.setItem('rw.avatarBase', 'male'); let s = 12345; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; });
  await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => window.__rw && window.__rw.ready, { timeout: 300000 });
  await pg.evaluate(() => { const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden !important} canvas#c{visibility:visible !important}'; document.head.appendChild(st); document.getElementById('play').click(); });
  await new Promise(r => setTimeout(r, 4000));
  const out = { shots: {}, inv: {} }; out.inv.street = await pg.evaluate(inv);
  for (const [v, c] of Object.entries(VIEWS)) {
    if (v === 'temple') { await pg.evaluate(() => window.__rw.enterTemple()); await new Promise(r => setTimeout(r, 8000)); out.inv.temple = await pg.evaluate(inv); }
    await pg.evaluate((c) => { const w = window.__rw, s = w.scene; s.getEngine().stopRenderLoop(); w.fixedDt = 1 / 30; if (w.weather) w.weather.set(0);
      if (c) w.camOverride = [c[0] + 4000, c[1], c[2], c[3] + 4000, c[4], c[5]]; for (let i = 0; i < 30; i++) s.render(); }, c);
    const p = `${OUT}/${tag}_${v}.png`; await pg.screenshot({ path: p }); out.shots[v] = p;
    await pg.evaluate(() => { const w = window.__rw; w.scene.getEngine().runRenderLoop(() => w.scene.render()); });
  }
  out.gfxDefined = await pg.evaluate(() => !!(window.__rw && window.__rw.gfx)); out.gfxRequests = reqs;
  await b.close(); return out;
}
const a = await grab(A, 'A'), bb = await grab(B, 'B'); const res = { pixelsMismatchPct: {}, inventory: {}, isolation: { gfxDefined: bb.gfxDefined, gfxRequests: bb.gfxRequests } };
for (const v of Object.keys(VIEWS)) { const ia = PNG.sync.read(fs.readFileSync(a.shots[v])), ib = PNG.sync.read(fs.readFileSync(bb.shots[v])); const d = new PNG({ width: ia.width, height: ia.height });
  const n = pixelmatch(ia.data, ib.data, d.data, ia.width, ia.height, { threshold: 0.1 }); fs.writeFileSync(`${OUT}/diff_${v}.png`, PNG.sync.write(d)); res.pixelsMismatchPct[v] = +(100 * n / (ia.width * ia.height)).toFixed(3); }
for (const k of ['street', 'temple']) { const x = a.inv[k], y = bb.inv[k]; const diff = (p, q) => { const o = {}; for (const n of new Set([...Object.keys(p), ...Object.keys(q)])) if (p[n] !== q[n]) o[n] = [p[n] || 0, q[n] || 0]; return o; };
  res.inventory[k] = { meshes: [x.meshes, y.meshes], tex: [x.tex, y.tex], lightsSame: JSON.stringify(x.lights) === JSON.stringify(y.lights), matDiff: diff(x.mats, y.mats), meshNameDiff: diff(x.meshNames, y.meshNames) }; }
const invOK = Object.values(res.inventory).every(r => r.meshes[0] === r.meshes[1] && r.lightsSame && !Object.keys(r.matDiff).length && !Object.keys(r.meshNameDiff).length);
res.pass = invOK && !bb.gfxDefined && bb.gfxRequests.length === 0;
fs.writeFileSync(`${OUT}/golden.json`, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); console.log(res.pass ? 'GOLDEN PASS' : 'GOLDEN FAIL');
