import puppeteer from 'puppeteer-core';
const url = process.argv[2]; const code = process.argv[3]; const shot = process.argv[4]; const cam = process.argv[5];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage(); if (process.env.MOB) await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); else await pg.setViewport({ width: 960, height: 540 });
pg.on('pageerror', e => console.log('ERR', e.message)); pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') console.log(m.type(), m.text().slice(0, 200)); });
await pg.evaluateOnNewDocument(() => localStorage.setItem('rw.avatarBase', 'male'));
await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => window.__rw && window.__rw.ready, { timeout: 300000 });
await pg.evaluate(() => document.getElementById('play').click()); await new Promise(r => setTimeout(r, 3000));
await pg.evaluate(() => window.__rw.enterTemple()); await new Promise(r => setTimeout(r, 12000));
if (cam) await pg.evaluate((c) => { const o = c.split(',').map(Number); window.__rw.camOverride = [o[0] + 4000, o[1], o[2], o[3] + 4000, o[4], o[5]]; window.__rw.noAutoDance = true; const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden !important} canvas#c{visibility:visible !important}'; document.head.appendChild(st); }, cam);
console.log(JSON.stringify(await pg.evaluate(code), null, 0));
if (process.env.CODE2) { await new Promise(r => setTimeout(r, +(process.env.WAIT2 || 0))); console.log(JSON.stringify(await pg.evaluate(process.env.CODE2))); }
if (shot) { await new Promise(r => setTimeout(r, +(process.env.WAIT || 3000))); await pg.screenshot({ path: shot }); }
await b.close();
