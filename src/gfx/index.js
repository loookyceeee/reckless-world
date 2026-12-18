// GFX NEXT entry point. Loaded ONLY with ?gfx=next (dynamic import in main.js), so the default bundle and live behaviour
// are unchanged. Owns: quality preset, KTX2 + meshopt kit preload, the venue post stack, the cue engine hooks,
// REDUCED FLASHING, and window.__rw.gfx for QA / DJ cues.
import { GFX_TIERS, pickTier, FLASH } from './presets.js';
import { loadKit } from './kit.js';
import { buildTempleNext } from './templeNext.js';
import { createMix, resolveMix } from './mix.js';

export async function initGfx(ctx) {
  const { scene, pipe, glow, cam, LITE, isTouch, getTier, clock, au } = ctx; const Q = new URLSearchParams(location.search);
  const base = import.meta.env.BASE_URL; const tierName = pickTier({ LITE, gameTier: getTier ? getTier() : 'high', isTouch }); const preset = GFX_TIERS[tierName];
  const kit = await loadKit(scene, base, 'temple_kit.glb.json');
  // the post stack (SSR / VLS / depth) is its own chunk: LITE never downloads or parses it
  const post = preset.tex === 'lite' ? { depthTex: null, enter() { }, exit() { } } : (await import('./post.js')).createPost({ scene, cam, pipe, glow, preset, Q });
  let T = null;
  // ---- mix-driven lights (optional): ?gfxmix=test, or public/gfx/mix/mix.json enabled. Radio has priority. ----
  const mixCfg = await resolveMix(base, Q); const MIX = mixCfg ? createMix(mixCfg) : null; const MAP = { intro: 'intro', groove: 'groove', build: 'build', drop: 'drop' };
  const radioOn = () => !!(window.__rw && window.__rw.MU && window.__rw.MU.playing);
  const synthMute = (on) => { const A = au && au(); if (A) A.beatOff = on || radioOn() || radioWas; };
  let mixWas = null, radioWas = false, handT = 0; const MUo = () => window.__rw && window.__rw.MU;
  // hand-over (same pattern as the dance mode): a configured mix takes the Temple, the radio is paused on entry and resumed on
  // exit. If the player restarts the radio inside (K / radio button), the radio wins and the lights fall back to the synth clock.
  function mixTick() { // per frame while inside: radio priority, detector state -> cue sections, energy feed
    if (!MIX || !T) { G.mixFeed = null; return; }
    if (radioOn() && performance.now() - handT > 3000) { if (MIX.playing || mixWas !== 'radio') { MIX.pause(); mixWas = 'radio'; } G.mixFeed = null; return; }
    if (mixWas === 'radio' && !radioOn()) { mixWas = null; MIX.play(); synthMute(true); }
    if (mixWas === 'radio') { G.mixFeed = null; return; }
    if (MIX.playing) synthMute(true); // the radio's onState hook resets beatOff; keep the synth beat silent under the mix
    const m = MIX.read(); if (!m) { G.mixFeed = null; return; }
    G.mixFeed = { energy: m.energy || 0, bass: m.bass || 0, onset: m.onset || 0, state: m.state, bpm: m.bpm, conf: m.conf };
    if (MIX.locked()) { const want = MAP[m.state] || 'groove'; if (T._x.cues.S.section !== want) T._x.cues.cue(want); }
  }
  const mixClock = () => { if (MIX && T && MIX.playing && MIX.locked()) { const b = MIX.beat(); if (b != null) { G.clockSrc = 'mix'; return b; } } G.clockSrc = 'synth'; return clock ? clock() : null; };
  // debug overlay (?gfxdebug): BPM, confidence, energy, bass, detector state, light section, clock source, flashing mode. Never a title.
  let dbg = null; if (Q.has('gfxdebug')) { dbg = document.createElement('div'); dbg.id = 'gfxdbg';
    dbg.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;pointer-events:none;font:12px/1.35 ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,.62);padding:6px 9px;border-left:3px solid #e01;white-space:pre;visibility:visible';
    document.body.appendChild(dbg);
    const bar = (v) => '█'.repeat(Math.max(0, Math.min(10, Math.round((v || 0) * 10)))).padEnd(10, '·');
    setInterval(() => { const f = G.mixFeed, S = T ? T._x.cues.S : null;
      dbg.textContent = `GFX NEXT · ${tierName.toUpperCase()}\nAUDIO  ${MIX ? (mixWas === 'radio' ? 'RADIO (not analysed)' : MIX.playing ? MIX.label : MIX.blocked ? MIX.label + ' (tap to start)' : MIX.label + ' (idle)') : 'none (synth clock)'}\n` +
        `BPM    ${f && f.bpm ? f.bpm.toFixed(1) : '---'}  conf ${f ? (f.conf || 0).toFixed(2) : '-'}\nENERGY ${bar(f && f.energy)}\nBASS   ${bar(f && f.bass)}\nONSET  ${bar(f && f.onset)}\n` +
        `STATE  ${f ? String(f.state).toUpperCase() : '-'}\nLIGHTS ${S ? S.section.toUpperCase() + ' bar ' + S.bar : '-'}  clock ${G.clockSrc || '-'}\n${FLASH.reduced ? 'FLASHING: REDUCED' : 'FLASHING: FULL'}`; }, 120); }
  // crowd silhouettes against the rig: darker clay + a cue-coloured fresnel rim (updated per frame in templeNext). The crowd
  // shares the game's 'clay'/'face' materials, so only uniforms change (no new effects, 0 heap) and they're restored on exit.
  function silhouette(V, on) { const m = scene.getMaterialByName('clay'), f = scene.getMaterialByName('face'); if (!m || !m.emissiveFresnelParameters) return;
    if (on) { const keep = (x) => x && { d: x.diffuseColor.clone(), e: x.emissiveColor.clone(), l: x.emissiveFresnelParameters.leftColor.clone(), p: x.emissiveFresnelParameters.power, b: x.emissiveFresnelParameters.bias };
      V._x.clay = { m, f: f && f.emissiveFresnelParameters ? f : null, k: keep(m), kf: f && f.emissiveFresnelParameters ? keep(f) : null };
      for (const x of [m, V._x.clay.f]) { if (!x) continue; x.diffuseColor.scaleInPlace(0.42); x.emissiveColor.set(0.004, 0.004, 0.006); x.emissiveFresnelParameters.power = 2.2; x.emissiveFresnelParameters.bias = 0.02; } }
    else if (V._x.clay) { const C = V._x.clay; const put = (x, k) => { if (!x || !k) return; x.diffuseColor.copyFrom(k.d); x.emissiveColor.copyFrom(k.e); x.emissiveFresnelParameters.leftColor.copyFrom(k.l); x.emissiveFresnelParameters.power = k.p; x.emissiveFresnelParameters.bias = k.b; };
      put(C.m, C.k); put(C.f, C.kf); V._x.clay = null; } }
  const G = { preset, tierName, kit, base, cam, pipe, glow, clock: mixClock, clockSrc: null, mixFeed: null, mix: MIX, mixTick, mixT: () => (MIX ? MIX.time() : 0),
    buildTemple: (sc, opts) => buildTempleNext(sc, opts, G),
    enter(V) { if (!V || !V._x) return; T = V; post.enter(V._x.glassEast, V._x.occluders); silhouette(V, true);
      if (!pipe && preset.tex === 'lite') { const ip = scene.imageProcessingConfiguration; V._x.ip0 = ip.contrast; ip.contrast = 1.42; } // LITE grade: crushed blacks (uniform only, no recompiles)
      if (post.depthTex) { for (const m of [V._x.beamM, V._x.laserM, V._x.hazeM]) m.setTexture('depthTex', post.depthTex); V._x.depthOn = true; }
      for (const ps of V._x.co2) ps.start();
      if (MIX) { radioWas = radioOn(); if (radioWas) MUo().pause(); handT = performance.now(); mixWas = null; MIX.restart(); MIX.play(); synthMute(true); } },
    exit(V) { if (!V || !V._x) return; post.exit(); silhouette(V, false); if (V._x.ip0) scene.imageProcessingConfiguration.contrast = V._x.ip0; for (const ps of V._x.co2) { ps.emitRate = 0; ps.stop(); ps.reset(); }
      if (!pipe) scene.imageProcessingConfiguration.exposure = 1.4; T = null; if (MIX) { MIX.pause(); G.mixFeed = null; if (radioWas && mixWas !== 'radio' && MUo()) MUo().start(); radioWas = false; mixWas = null; synthMute(false); } },
    cue: (n) => T && T._x.cues.cue(n), co2Hold: null, holdCO2(sec) { G.co2Hold = sec == null ? null : +sec; },
    flash: { get: () => FLASH.reduced, set: (v) => { FLASH.reduced = !!v; }, label: () => 'FLASHING: ' + (FLASH.reduced ? 'REDUCED' : 'FULL') },
    stats: () => ({ tier: tierName, inside: !!T, section: T ? T._x.cues.S.section : null, bar: T ? T._x.cues.S.bar : null, reduced: FLASH.reduced, clock: G.clockSrc, mix: G.mixFeed ? { bpm: +(G.mixFeed.bpm || 0).toFixed(1), conf: +(G.mixFeed.conf || 0).toFixed(2), state: G.mixFeed.state, energy: +(G.mixFeed.energy || 0).toFixed(2) } : null }),
  };
  window.__rw = window.__rw || {}; window.__rw.gfx = G;
  return G;
}
