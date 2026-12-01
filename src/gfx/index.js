// GFX NEXT entry point. Loaded ONLY with ?gfx=next (dynamic import in main.js), so the default bundle and live behaviour
// are unchanged. Owns: quality preset, KTX2 + meshopt kit preload, the venue post stack, the cue engine hooks,
// REDUCED FLASHING, and window.__rw.gfx for QA / DJ cues.
import { GFX_TIERS, pickTier, FLASH } from './presets.js';
import { loadKit } from './kit.js';
import { buildTempleNext } from './templeNext.js';

export async function initGfx(ctx) {
  const { scene, pipe, glow, cam, LITE, isTouch, getTier, clock } = ctx; const Q = new URLSearchParams(location.search);
  const base = import.meta.env.BASE_URL; const tierName = pickTier({ LITE, gameTier: getTier ? getTier() : 'high', isTouch }); const preset = GFX_TIERS[tierName];
  const kit = await loadKit(scene, base, 'temple_kit.glb.json');
  // the post stack (SSR / VLS / depth) is its own chunk: LITE never downloads or parses it
  const post = preset.tex === 'lite' ? { depthTex: null, enter() { }, exit() { } } : (await import('./post.js')).createPost({ scene, cam, pipe, glow, preset, Q });
  let T = null;
  // crowd silhouettes against the rig: darker clay + a cue-coloured fresnel rim (updated per frame in templeNext). The crowd
  // shares the game's 'clay'/'face' materials, so only uniforms change (no new effects, 0 heap) and they're restored on exit.
  function silhouette(V, on) { const m = scene.getMaterialByName('clay'), f = scene.getMaterialByName('face'); if (!m || !m.emissiveFresnelParameters) return;
    if (on) { const keep = (x) => x && { d: x.diffuseColor.clone(), e: x.emissiveColor.clone(), l: x.emissiveFresnelParameters.leftColor.clone(), p: x.emissiveFresnelParameters.power, b: x.emissiveFresnelParameters.bias };
      V._x.clay = { m, f: f && f.emissiveFresnelParameters ? f : null, k: keep(m), kf: f && f.emissiveFresnelParameters ? keep(f) : null };
      for (const x of [m, V._x.clay.f]) { if (!x) continue; x.diffuseColor.scaleInPlace(0.42); x.emissiveColor.set(0.004, 0.004, 0.006); x.emissiveFresnelParameters.power = 2.2; x.emissiveFresnelParameters.bias = 0.02; } }
    else if (V._x.clay) { const C = V._x.clay; const put = (x, k) => { if (!x || !k) return; x.diffuseColor.copyFrom(k.d); x.emissiveColor.copyFrom(k.e); x.emissiveFresnelParameters.leftColor.copyFrom(k.l); x.emissiveFresnelParameters.power = k.p; x.emissiveFresnelParameters.bias = k.b; };
      put(C.m, C.k); put(C.f, C.kf); V._x.clay = null; } }
  const G = { preset, tierName, kit, base, cam, pipe, glow, clock,
    buildTemple: (sc, opts) => buildTempleNext(sc, opts, G),
    enter(V) { if (!V || !V._x) return; T = V; post.enter(V._x.glassEast, V._x.occluders); silhouette(V, true);
      if (!pipe && preset.tex === 'lite') { const ip = scene.imageProcessingConfiguration; V._x.ip0 = ip.contrast; ip.contrast = 1.42; } // LITE grade: crushed blacks (uniform only, no recompiles)
      if (post.depthTex) { for (const m of [V._x.beamM, V._x.laserM, V._x.hazeM]) m.setTexture('depthTex', post.depthTex); V._x.depthOn = true; }
      for (const ps of V._x.co2) ps.start(); },
    exit(V) { if (!V || !V._x) return; post.exit(); silhouette(V, false); if (V._x.ip0) scene.imageProcessingConfiguration.contrast = V._x.ip0; for (const ps of V._x.co2) { ps.emitRate = 0; ps.stop(); ps.reset(); }
      if (!pipe) scene.imageProcessingConfiguration.exposure = 1.4; T = null; },
    cue: (n) => T && T._x.cues.cue(n), co2Hold: null, holdCO2(sec) { G.co2Hold = sec == null ? null : +sec; },
    flash: { get: () => FLASH.reduced, set: (v) => { FLASH.reduced = !!v; }, label: () => 'FLASHING: ' + (FLASH.reduced ? 'REDUCED' : 'FULL') },
    stats: () => ({ tier: tierName, inside: !!T, section: T ? T._x.cues.S.section : null, bar: T ? T._x.cues.S.bar : null, reduced: FLASH.reduced }),
  };
  window.__rw = window.__rw || {}; window.__rw.gfx = G;
  return G;
}
