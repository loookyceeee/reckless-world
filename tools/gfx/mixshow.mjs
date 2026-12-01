// Mix-driven light show capture: node tools/gfx/mixshow.mjs <url with &gfxmix=test&gfxdebug> <tag> [mobile]
// Enters the Temple (the test loop restarts at 0 on entry), holds the hero camera and screenshots continuously for SECS
// seconds of track time, logging the detector + light state per frame to <OUT>/mixshow/<tag>_timeline.json.
// Headless Chrome plays audio with --autoplay-policy=no-user-gesture-required (the audio thread runs in real time; the
// analyser lives in an AudioWorklet, so the ~1 fps software renderer doesn't affect detection).
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [url, tag, mob] = process.argv.slice(2); const OUT = (process.env.OUT || '/workspace/reckless-world/overhaul/REVIEW') + '/mixshow'; fs.mkdirSync(OUT, { recursive: true });
const SECS = +(process.env.SECS || 62), FROM = +(process.env.FROM || 0);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage(); if (mob) await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); else await pg.setViewport({ width: 1280, height: 720 });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (/gfx mix|error/i.test(m.text())) errs.push(m.text().slice(0, 200)); });
await pg.evaluateOnNewDocument(() => localStorage.setItem('rw.avatarBase', 'male'));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => window.__rw && window.__rw.ready, { timeout: 300000 });
await pg.evaluate(() => document.getElementById('play').click()); await sleep(3000);
await pg.evaluate(() => window.__rw.enterTemple()); await sleep(6000);
const c = [0.6, 1.5, 24.5, 0, 5.2, 42], O = 4000;
await pg.evaluate((c, O) => { window.__rw.noAutoDance = true; window.__rw.camOverride = [c[0] + O, c[1], c[2], c[3] + O, c[4], c[5]];
  const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden !important} canvas#c, #gfxdbg{visibility:visible !important}'; document.head.appendChild(st);
  window.__rw.gfx.mix && window.__rw.gfx.mix.restart(); }, c, O);
const tl = []; const t0 = Date.now(); let k = 0;
while ((Date.now() - t0) / 1000 < SECS) { const s = await pg.evaluate(() => { const g = window.__rw.gfx, st = g.stats(); const a = g.mix && g.mix.playing ? document.querySelector('audio') : null; return { ...st, track: g.mix ? +(g.mixT ? g.mixT() : 0).toFixed(2) : null }; });
  s.wall = +((Date.now() - t0) / 1000).toFixed(2); tl.push(s);
  if (s.wall >= FROM) { await pg.screenshot({ path: `${OUT}/${tag}_${String(k++).padStart(3, '0')}_${(s.mix && s.mix.state) || 'none'}_${s.section}.png` }); } else await sleep(300); }
fs.writeFileSync(`${OUT}/${tag}_timeline.json`, JSON.stringify({ url, errs, tl }, null, 1)); console.log('frames', k, 'errors', errs.slice(0, 5));
for (const s of tl.filter((x, i) => i % 3 === 0)) console.log(s.wall, 'track', s.track, s.clock, s.section, JSON.stringify(s.mix));
await b.close();
