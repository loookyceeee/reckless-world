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
  const G = { preset, tierName, kit, base, cam, pipe, glow, clock,
    buildTemple: (sc, opts) => buildTempleNext(sc, opts, G),
    enter(V) { if (!V || !V._x) return; T = V; post.enter(V._x.glassEast, V._x.occluders);
      if (post.depthTex) { for (const m of [V._x.beamM, V._x.laserM, V._x.hazeM]) m.setTexture('depthTex', post.depthTex); V._x.depthOn = true; }
      for (const ps of V._x.co2) ps.start(); },
    exit(V) { if (!V || !V._x) return; post.exit(); for (const ps of V._x.co2) { ps.emitRate = 0; ps.stop(); ps.reset(); }
      if (!pipe) scene.imageProcessingConfiguration.exposure = 1.4; T = null; },
    cue: (n) => T && T._x.cues.cue(n),
    flash: { get: () => FLASH.reduced, set: (v) => { FLASH.reduced = !!v; }, label: () => 'FLASHING: ' + (FLASH.reduced ? 'REDUCED' : 'FULL') },
    stats: () => ({ tier: tierName, inside: !!T, section: T ? T._x.cues.S.section : null, bar: T ? T._x.cues.S.bar : null, reduced: FLASH.reduced }),
  };
  window.__rw = window.__rw || {}; window.__rw.gfx = G;
  return G;
}
