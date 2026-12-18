// GFX NEXT post stack for the venue (applied on enter, restored on exit, so the street look is untouched).
// high/ultra: bloom tuned for emissive beams, ACES, crushed blacks (ColorCurves), vignette, SSR on the stone flags, VLS
// god-rays from the east lancets, depth renderer for soft beam/haze intersections. med: bloom + VLS. low: bloom.
// lite (iPhone app): no post at all (memory) - lens-flare sprites + additive cones carry the glow instead.
import { ColorCurves } from '@babylonjs/core/Materials/colorCurves';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { VolumetricLightScatteringPostProcess } from '@babylonjs/core/PostProcesses/volumetricLightScatteringPostProcess';
import { SSRRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssrRenderingPipeline';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';

const KEYS = ['bloomEnabled', 'bloomThreshold', 'bloomWeight', 'bloomKernel', 'bloomScale', 'grainEnabled'];
const IPK = ['exposure', 'contrast', 'vignetteWeight', 'vignetteStretch', 'colorCurves', 'colorCurvesEnabled', 'vignetteEnabled'];
export function createPost({ scene, cam, pipe, glow, preset, Q }) {
  let saved = null, vls = null, ssr = null, depth = null, glowWas = null;
  const P = {
    depthTex: null,
    enter(vlsMesh, occluders) {
      if (pipe) {
        saved = { p: {}, ip: {} }; for (const k of KEYS) saved.p[k] = pipe[k]; for (const k of IPK) saved.ip[k] = pipe.imageProcessing[k];
        const B = preset.bloom; if (B) { pipe.bloomEnabled = true; pipe.bloomThreshold = B.th; pipe.bloomWeight = B.w; pipe.bloomKernel = B.k; pipe.bloomScale = B.s; } else pipe.bloomEnabled = false;
        const ip = pipe.imageProcessing; ip.contrast = 1.35; ip.vignetteEnabled = true; ip.vignetteWeight = 3.2; ip.vignetteStretch = 0.35; ip.vignetteColor = new Color4(0, 0, 0, 0);
        const cc = new ColorCurves(); cc.globalSaturation = 6; cc.shadowsDensity = -18; cc.shadowsExposure = -35; cc.highlightsExposure = 8; cc.highlightsSaturation = 10; ip.colorCurves = cc; ip.colorCurvesEnabled = true;
        pipe.grainEnabled = preset.ssao; // film grain only on high/ultra
      }
      if (glow && pipe) { glowWas = glow.isEnabled; glow.isEnabled = false; } // bloom replaces the old glow layer inside
      if (preset.vls && vlsMesh && !Q.has('novls')) try { vls = new VolumetricLightScatteringPostProcess('gfxVLS', preset.vls.r, cam, vlsMesh, preset.vls.n, 1, scene.getEngine(), false, scene);
        vls.exposure = 0.22; vls.decay = 0.965; vls.weight = 0.55; vls.density = 0.9; vls.useCustomMeshPosition = false; if (occluders && occluders.length) vls.includedMeshes = occluders; } catch (e) { console.warn('gfx vls', e); vls = null; }
      if (preset.ssr && !Q.has('nossr')) try { ssr = new SSRRenderingPipeline('gfxSSR', scene, [cam], false);
        ssr.thickness = 0.4; ssr.selfCollisionNumSkip = 2; ssr.maxSteps = 120; ssr.maxDistance = 40; ssr.step = 1; ssr.strength = 0.9; ssr.reflectionSpecularFalloffExponent = 2;
        ssr.blurDispersionStrength = 0.03; ssr.roughnessFactor = 0.15; ssr.ssrDownsample = 1; ssr.blurDownsample = 1; ssr.enableAutomaticThicknessComputation = false; ssr.reflectivityThreshold = 0.02; } catch (e) { console.warn('gfx ssr', e); ssr = null; }
      if (preset.depthFade) try { depth = scene.enableDepthRenderer(cam, false); P.depthTex = depth.getDepthMap(); } catch (e) { depth = null; P.depthTex = null; }
    },
    exit() {
      if (pipe && saved) { for (const k of KEYS) pipe[k] = saved.p[k]; for (const k of IPK) pipe.imageProcessing[k] = saved.ip[k]; saved = null; }
      if (glow && glowWas !== null) { glow.isEnabled = glowWas; glowWas = null; }
      if (vls) { try { vls.dispose(cam); } catch (e) { } vls = null; }
      if (ssr) { try { ssr.dispose(); } catch (e) { } ssr = null; }
      if (depth) { try { scene.disableDepthRenderer(cam); } catch (e) { } depth = null; P.depthTex = null; }
    },
    get vls() { return vls; }, get ssr() { return ssr; },
  };
  return P;
}
