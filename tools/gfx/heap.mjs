// GFX NEXT heap probe: node tools/gfx/heap.mjs <url> [mobile]  -> JS heap (after GC) outside, in the Temple at 6 s and 20 s, after exit.
import puppeteer from 'puppeteer-core';
const [url, mob] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage(); if (mob) await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); else await pg.setViewport({ width: 1280, height: 720 });
await pg.evaluateOnNewDocument(() => localStorage.setItem('rw.avatarBase', 'male'));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => window.__rw && window.__rw.ready, { timeout: 300000 });
const cdp = await pg.target().createCDPSession(); await cdp.send('HeapProfiler.enable');
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await pg.metrics(); return Math.round(m.JSHeapUsedSize / 1e6); };
await pg.evaluate(() => document.getElementById('play').click()); await sleep(4000);
const r = { out: await heap() };
await pg.evaluate(() => window.__rw.enterTemple()); await sleep(6000); r.in6 = await heap(); await sleep(14000); r.in20 = await heap();
r.scene = await pg.evaluate(() => { const s = window.__rw.scene; return { meshes: s.meshes.length, mats: s.materials.length, tex: s.textures.length, verts: s.getTotalVertices(), effects: Object.keys(s.getEngine()._compiledEffects || {}).length }; });
await pg.evaluate(() => window.__rw.exitTemple()); await sleep(3000); r.exit = await heap();
console.log(url.replace(/^.*\?/, '?'), JSON.stringify(r)); await b.close();
