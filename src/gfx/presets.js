// GFX NEXT quality presets (docs: overhaul/AUDIT_AND_PLAN.md §3c). Only used when the game runs with ?gfx=next.
// lite = iPhone app / iOS / safe (memory-capped), then low / med / high / ultra. ?gfxq=<tier> pins one for QA.
export const GFX_TIERS = {
  lite:  { tex: 'lite', beams: 12, side: 4, lasers: 6,  haze: 8,  co2: 140, spots: 2, shadows: false, ssr: false, vls: false, depthFade: false, bloom: null, ssao: false, flares: true, maxLights: 4 },
  low:   { tex: 'med',  beams: 10, side: 4, lasers: 6,  haze: 8,  co2: 220, spots: 2, shadows: false, ssr: false, vls: false, depthFade: false, bloom: { th: 0.62, w: 0.45, k: 32, s: 0.5 }, ssao: false, flares: true, maxLights: 5 },
  med:   { tex: 'med',  beams: 12, side: 6, lasers: 8,  haze: 12, co2: 360, spots: 3, shadows: false, ssr: false, vls: { r: 0.25, n: 40 }, depthFade: false, bloom: { th: 0.55, w: 0.55, k: 48, s: 0.5 }, ssao: false, flares: true, maxLights: 6 },
  high:  { tex: 'high', beams: 14, side: 6, lasers: 10, haze: 16, co2: 600, spots: 4, shadows: true,  ssr: true,  vls: { r: 0.5, n: 64 },  depthFade: false,  bloom: { th: 0.5, w: 0.65, k: 64, s: 0.5 }, ssao: true, flares: true, maxLights: 7 },
  ultra: { tex: 'high', beams: 18, side: 8, lasers: 14, haze: 24, co2: 900, spots: 4, shadows: true,  ssr: true,  vls: { r: 0.5, n: 90 },  depthFade: true,  bloom: { th: 0.48, w: 0.7, k: 64, s: 0.6 }, ssao: true, flares: true, maxLights: 7 },
};
export function pickTier({ LITE, gameTier, isTouch }) {
  const q = new URLSearchParams(location.search).get('gfxq');
  if (q && GFX_TIERS[q] && !(LITE && q !== 'lite' && !new URLSearchParams(location.search).has('full'))) return q; // LITE can never be pinned above lite
  if (LITE) return 'lite';
  if (gameTier === 'low') return 'low';
  if (gameTier === 'med' || isTouch) return 'med';
  return 'high';
}
// photosensitivity: full-screen flashes never exceed 3 per second (WCAG 2.3.1 general flash threshold).
// REDUCED: no full-screen flashes at all, strobe fixtures pulse at <= 1 Hz at 40 %.
export const FLASH = {
  get reduced() { try { const v = localStorage.getItem('rw.reduceFlash'); if (new URLSearchParams(location.search).has('reduceflash') || v === '1') return true; if (v === '0') return false; return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } /* unset: follow the OS reduced-motion setting */ catch (e) { return false; } },
  set reduced(v) { try { localStorage.setItem('rw.reduceFlash', v ? '1' : '0'); } catch (e) { } },
  MAX_HZ: 3, REDUCED_HZ: 1,
};
