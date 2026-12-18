// GFX NEXT PBR material library: Poly Haven CC0 sets as KTX2 (public/gfx/tex/<id>_<tier>_{albedo,normal,orm}.ktx2),
// ORM = Poly Haven "arm" (R ambient occlusion, G roughness, B metal). Self-hosted KTX2 transcoders (no CDN).
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { KhronosTextureContainer2 } from '@babylonjs/core/Misc/khronosTextureContainer2';
import '@babylonjs/core/Materials/Textures/Loaders/ktxTextureLoader';

let configured = false;
export function configureKTX2(base) {
  if (configured) return; configured = true;
  const d = base + 'gfx/ktx2/';
  Object.assign(KhronosTextureContainer2.URLConfig, {
    jsDecoderModule: d + 'babylon.ktx2Decoder.js', jsMSCTranscoder: d + 'msc_basis_transcoder.js', wasmMSCTranscoder: d + 'msc_basis_transcoder.wasm',
    wasmUASTCToASTC: d + 'uastc_astc.wasm', wasmUASTCToBC7: d + 'uastc_bc7.wasm', wasmUASTCToRGBA_UNORM: d + 'uastc_rgba8_unorm_v2.wasm',
    wasmUASTCToRGBA_SRGB: d + 'uastc_rgba8_srgb_v2.wasm', wasmUASTCToR8_UNORM: d + 'uastc_r8_unorm.wasm', wasmUASTCToRG8_UNORM: d + 'uastc_rg8_unorm.wasm', wasmZSTDDecoder: d + 'zstddec.wasm',
  });
  KhronosTextureContainer2.DefaultNumWorkers = 1; // one transcoder worker: lower peak memory on phones
}

// name -> recipe. tile = metres per texture repeat (kit UVs are in metres). tint multiplies the albedo.
export const RECIPES = {
  stone_wall:   { set: 'red_sandstone_wall', tile: 2.6, tint: [0.62, 0.52, 0.46], rough: 1.0 },
  stone_pale:   { set: 'old_sandstone_02', tile: 1.6, tint: [0.92, 0.84, 0.74], rough: 1.0 },
  stone_red:    { set: 'old_sandstone_02', tile: 1.6, tint: [0.78, 0.46, 0.36], rough: 1.0 },
  stone_dark:   { set: 'old_sandstone_02', tile: 1.6, tint: [0.42, 0.37, 0.33], rough: 1.0 },
  floor:        { set: 'slab_tiles', tile: 3.2, tint: [0.62, 0.66, 0.72], rough: 0.5 },
  timber:       { set: 'dark_wooden_planks', tile: 2.0, tint: [0.3, 0.24, 0.2], rough: 1.0 },
  timber_board: { set: 'dark_wooden_planks', tile: 2.4, tint: [0.18, 0.15, 0.13], rough: 1.0 },
  door:         { set: 'dark_wooden_planks', tile: 1.5, tint: [0.32, 0.25, 0.2], rough: 1.0 },
  plywood_black:{ set: 'rough_wood', tile: 2.0, tint: [0.09, 0.09, 0.1], rough: 1.0 },
  // untextured hard-surface materials (gear, rigging, PA)
  black:        { c: [0.012, 0.012, 0.014], r: 0.85, m: 0 },
  black_metal:  { c: [0.03, 0.03, 0.032], r: 0.42, m: 0.75 },
  iron:         { c: [0.05, 0.05, 0.055], r: 0.5, m: 0.9 },
  alu:          { c: [0.78, 0.79, 0.8], r: 0.32, m: 1 },
  steel:        { c: [0.55, 0.56, 0.58], r: 0.45, m: 1 },
  gear_body:    { c: [0.025, 0.025, 0.028], r: 0.38, m: 0.35 },
  gear_top:     { c: [0.018, 0.018, 0.02], r: 0.55, m: 0.1 },
  gear_knob:    { c: [0.05, 0.05, 0.055], r: 0.45, m: 0.2 },
  gear_metal:   { c: [0.62, 0.63, 0.66], r: 0.22, m: 1 },
  cab:          { c: [0.02, 0.02, 0.022], r: 0.8, m: 0 },
  mesh_grille:  { c: [0.025, 0.025, 0.028], r: 0.65, m: 0.6 },
  cone:         { c: [0.03, 0.03, 0.03], r: 0.7, m: 0 },
  case:         { c: [0.03, 0.03, 0.033], r: 0.5, m: 0 },
};

// std = true (LITE / iPhone app): the same KTX2 sets on StandardMaterial (albedo + normal, constant specular) - no PBR
// shader chunk or PBR effect variants in memory, which keeps the app's Temple heap inside the 175 MB gate.
export function createLibrary(scene, { base, tier, env, maxLights = 6, std = false }) {
  configureKTX2(base);
  const texCache = new Map(), mats = new Map();
  const tex = (set, kind, tile, srgb) => {
    const k = set + kind + tile; if (texCache.has(k)) return texCache.get(k);
    const t = new Texture(base + 'gfx/tex/' + set + '_' + tier + '_' + kind + '.ktx2', scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.uScale = t.vScale = 1 / tile; t.anisotropicFilteringLevel = tier === 'lite' ? 2 : 8; if (!srgb) t.gammaSpace = false;
    texCache.set(k, t); return t;
  };
  function getStd(name) {
    const R = RECIPES[name]; const m = new StandardMaterial('gfx-' + name, scene); m.maxSimultaneousLights = maxLights;
    if (R && R.set) { m.diffuseTexture = tex(R.set, 'albedo', R.tile, true); m.bumpTexture = tex(R.set, 'normal', R.tile, false); m.diffuseColor = new Color3(...R.tint).scale(1.15);
      m.specularColor = new Color3(0.05, 0.05, 0.05).scale(name === 'floor' ? 3 : 1); m.specularPower = name === 'floor' ? 48 : 16; }
    else if (R) { m.diffuseColor = new Color3(...R.c).scale(R.m > 0.5 ? 0.6 : 1); const sp = R.m > 0.5 ? 0.5 * (1 - R.r) + 0.15 : 0.08 * (1 - R.r); m.specularColor = new Color3(sp, sp, sp); m.specularPower = 8 + (1 - R.r) * 80; }
    else m.diffuseColor = new Color3(0.2, 0.2, 0.2);
    mats.set(name, m); return m;
  }
  function solid(name, c, rough = 0.6, metal = 0) { RECIPES[name] = RECIPES[name] || { c, r: rough, m: metal }; return get(name); }
  function get(name) {
    if (mats.has(name)) return mats.get(name);
    if (std) return getStd(name);
    const R = RECIPES[name]; const m = new PBRMaterial('gfx-' + name, scene); m.maxSimultaneousLights = maxLights;
    if (env) { m.reflectionTexture = env; m.environmentIntensity = 0.12; }
    m.usePhysicalLightFalloff = false; // game-scale light ranges (falloff by range like the rest of the game)
    if (R && R.set) {
      m.albedoTexture = tex(R.set, 'albedo', R.tile, true); m.bumpTexture = tex(R.set, 'normal', R.tile, false); m.metallicTexture = tex(R.set, 'orm', R.tile, false);
      m.useAmbientOcclusionFromMetallicTextureRed = true; m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true;
      m.metallic = 1; m.roughness = R.rough; m.albedoColor = new Color3(...R.tint); m.bumpTexture.level = 1.0;
    } else if (R) { m.albedoColor = new Color3(...R.c); m.roughness = R.r; m.metallic = R.m; }
    else { m.albedoColor = new Color3(0.2, 0.2, 0.2); m.roughness = 0.7; m.metallic = 0; }
    mats.set(name, m); return m;
  }
  // emissive / unlit materials (glass, LEDs, lenses, screens): colour driven by the cue system
  function emissive(name, color = [1, 1, 1], tex = null) {
    if (mats.has(name)) return mats.get(name);
    const m = new StandardMaterial('gfx-' + name, scene); m.disableLighting = true; m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = new Color3(...color);
    if (tex) m.emissiveTexture = tex; m.backFaceCulling = false; m.fogEnabled = false; mats.set(name, m); return m;
  }
  return { get, solid, emissive, mats, textures: texCache };
}
