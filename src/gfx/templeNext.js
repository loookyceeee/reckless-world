// GFX NEXT: THE TEMPLE (Carlisle Memorial, W.H. Lynn c.1875) rebuilt from the reusable kit (tools/blender/temple_kit.py)
// with PBR stone/timber and the first-pass photoreal rave rig. Same gameplay contract as temple.js buildTempleInterior
// (root at INTERIOR_ORIGIN, segs, spawn, exit, dance floor, bar, crowd, dancers, lights{}), so main.js treats it the same.
// Deviation noted: the real Catherine-wheel window is in the south transept; the kit puts it over the west doors.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Scene } from '@babylonjs/core/scene';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import { rng, box, plane, cyl, xf, merge, toMesh, hex } from '../geo.js';
import { INTERIOR_ORIGIN as OFF } from '../temple.js';
import { createLibrary } from './pbr.js';
import { beamMaterial, hazeMaterial, flareMaterial, spotMaterial, coneMesh, quadMesh, instanced } from './fx.js';
import { createCues, RED, WHITE } from './cues.js';
import { GFX_TIERS } from './presets.js';
const GFX_ULTRA = GFX_TIERS.ultra;

const NW = 5, AW = 9.6, LZ = 40, CH = 46, PZ = 0.9, TH = 5.2, TZ = 42.6, TX = 4.1; // nave half-width, aisle wall, nave length, chancel back, deck top, truss height/z/half-span
const Y = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);
const M4 = (x, y, z, ry = 0, s = [1, 1, 1], rx = 0, rz = 0) => Matrix.Compose(new Vector3(...s), Quaternion.FromEulerAngles(rx, ry, rz), new Vector3(x, y, z));

function canvasTex(scene, name, w, h, draw, opts = {}) { const t = new DynamicTexture(name, { width: w, height: h }, scene, opts.mips !== false); const c = t.getContext(); draw(c, w, h); t.update(); t.hasAlpha = !!opts.alpha; return t; }
// leaded quarry glazing: diamond lattice, each quarry slightly different (cathedral glass), 1 texture = 0.9 m
function quarryTex(scene, name, seed) { const R = rng(seed); return canvasTex(scene, name, 256, 256, (c, w, h) => {
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h); const n = 3, s = w / n, L = 7; // coarse quarries + heavy cames: the lattice survives mip-mapping at nave distance
  for (let i = -1; i <= n; i++) for (let j = -1; j <= n * 2; j++) { const cx = i * s + (j % 2 ? s / 2 : 0), cy = j * s / 2; const v = 0.62 + R() * 0.38;
    c.fillStyle = `rgb(${Math.round(255 * v)},${Math.round(255 * v * (0.93 + R() * 0.07))},${Math.round(255 * v * (0.88 + R() * 0.12))})`;
    c.beginPath(); c.moveTo(cx, cy - s / 2 + L); c.lineTo(cx + s / 2 - L, cy); c.lineTo(cx, cy + s / 2 - L); c.lineTo(cx - s / 2 + L, cy); c.closePath(); c.fill();
    const g = c.createRadialGradient(cx - 6, cy - 6, 1, cx, cy, s / 2); g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0.25)'); c.fillStyle = g; c.fill(); } }); }
function ledTex(scene) { return canvasTex(scene, 'gfxLedPx', 64, 128, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { c.fillStyle = '#fff'; c.fillRect(x + 0.5, y + 0.5, 3, 3); } }); }
function noiseTex(scene) { const R = rng(21); return canvasTex(scene, 'gfxHazeNoise', 256, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const x = R() * w, y = R() * h, r = 12 + R() * 60; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
    g.addColorStop(0, `rgba(255,255,255,${0.05 + R() * 0.08})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } } }); }
function puffTex(scene) { const R = rng(5); return canvasTex(scene, 'gfxPuff', 128, 128, (c, w, h) => { c.clearRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = R() * 26, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 18 + R() * 26; const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); } }, { alpha: true }); }
function signTex(scene, txt, fg, bg, w = 256, h = 96, font = 'bold 60px "DM Sans", Arial') { return canvasTex(scene, 'gfxSign-' + txt, w, h, (c) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 2); }); }
function unlit(scene, name, { e = new Color3(1, 1, 1), tex = null, alpha = false } = {}) { const m = new StandardMaterial(name, scene); m.disableLighting = true; m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black();
  m.emissiveColor = e; if (tex) { if (alpha) { m.emissiveTexture = tex; tex.hasAlpha = true; m.opacityTexture = tex; } else m.diffuseTexture = tex; } m.backFaceCulling = false; return m; }
// (StandardMaterial ADDS an emissive texture to emissiveColor, which washed the glass and LED walls out to flat white on
// every tier. Unlit + diffuseTexture multiplies instead: final = clamp(emissiveColor) * texture, so the cue tint and the
// lead lattice / LED pixel grid both survive. The logo banner keeps the additive path on purpose.)
// backlit-glass gradient for the east window (lightmap as a multiplier): hot low centre, cooler edges and tracery head
function glassGradTex(scene) { return canvasTex(scene, 'gfxGlassGrad', 64, 128, (c, w, h) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / (w - 1) - 0.5, v = y / (h - 1); // v: 0 = top of the opening
    const vert = 0.42 + 0.58 * Math.pow(v, 0.8), hor = 1 - 0.38 * Math.pow(Math.abs(u) * 2, 1.6), hot = Math.exp(-((u * 2.4) ** 2 + ((v - 0.78) * 2.2) ** 2));
    const g = Math.min(1, vert * hor * 0.82 + hot * 0.35); const b = Math.round(255 * g); c.fillStyle = `rgb(${b},${b},${b})`; c.fillRect(x, y, 1, 1); } }); }

// DJ booth (GFX NEXT, replaces the kit booth): near-black fluted front that catches the rig as fine vertical highlights,
// a thin cue-driven LED lip under the top and a dim kick strip, then unbranded gear silhouettes that clear the top edge
// when seen from the floor (tilted media-player screen hoods, a laptop on a stand, two booth monitors). Front faces -Z
// (the crowd); the DJ stands at +Z. One mesh per material; registered as clones.booth (shadows, occluders, LITE bake).
const BOOTH_TOP = 1.11;
function buildBooth(scene, root, lib, E, clones) {
  const O = [0, PZ, 39.4]; const at = (vd, t, r = [0, 0, 0]) => xf(vd, { r, t: [t[0] + O[0], t[1] + O[1], t[2] + O[2]] });
  const W = 3.6, H = BOOTH_TOP, FZ = -0.5; const blk = [], met = [], led = [], scr = [], cab = [];
  blk.push(at(box(W, H - 0.05, 0.95), [0, (H - 0.05) / 2, 0]));                       // carcass
  met.push(at(box(W + 0.2, 0.05, 1.12), [0, H - 0.025, -0.03]));                      // top slab, overhangs the front
  blk.push(at(box(W + 0.1, 0.09, 0.07), [0, 0.045, FZ - 0.01]));                      // kick plinth
  const nF = 34; for (let i = 0; i < nF; i++) met.push(at(box(0.034, H - 0.26, 0.045), [-W / 2 + 0.09 + i * (W - 0.18) / (nF - 1), 0.1 + (H - 0.26) / 2 + 0.02, FZ - 0.02])); // flutes
  met.push(at(box(W, 0.03, 0.05), [0, H - 0.12, FZ - 0.02]), at(box(W, 0.03, 0.05), [0, 0.105, FZ - 0.02]));  // flute rails
  led.push(at(box(W - 0.06, 0.022, 0.012), [0, H - 0.072, FZ - 0.075]));               // LED lip, tucked under the overhang
  led.push(at(box(W - 0.3, 0.012, 0.012), [0, 0.098, FZ - 0.06]));                     // dim kick strip
  for (const x of [-1.05, -0.62, 0.62, 1.05]) {                                          // media-player screen hoods (lean toward the DJ)
    met.push(at(box(0.21, 0.15, 0.018), [x, H + 0.11 + 0.07, -0.15], [-0.62, 0, 0]));
    scr.push(at(box(0.18, 0.11, 0.004), [x, H + 0.11 + 0.07, -0.135], [-0.62, 0, 0])); }
  met.push(at(box(0.05, 0.16, 0.05), [1.62, H + 0.08, 0.05]), at(box(0.3, 0.012, 0.24), [1.62, H + 0.165, 0.05], [0.18, 0, 0])); // laptop stand
  met.push(at(box(0.33, 0.22, 0.01), [1.62, H + 0.28, -0.05], [-0.35, 0, 0])); scr.push(at(box(0.3, 0.19, 0.003), [1.62, H + 0.28, -0.042], [-0.35, 0, 0]));
  for (const sx of [-1, 1]) { met.push(at(box(0.04, 1.05, 0.04), [sx * 2.2, 0.525, 0.2]), at(box(0.3, 0.02, 0.3), [sx * 2.2, 0.01, 0.2]));   // monitor stands
    cab.push(at(box(0.36, 0.52, 0.34), [sx * 2.2, 1.31, 0.2], [0.12, sx * 0.35, 0])); }
  const ledM = new StandardMaterial('gfx-boothLed', scene); ledM.disableLighting = true; ledM.diffuseColor = Color3.Black(); ledM.specularColor = Color3.Black(); ledM.emissiveColor = new Color3(0.3, 0.01, 0.02);
  const out = []; const mk = (n, list, mat, mn) => { if (!list.length) return; const vd = merge(list); vd.colors = null; const m = toMesh('tk-booth-' + n, vd, scene, mat); m.parent = root; m.isPickable = false; m._mn = mn; out.push(m); };
  mk('black', blk, lib.get('black'), 'black'); mk('metal', met, lib.get('black_metal'), 'black_metal'); mk('led', led, ledM, 'booth_led'); mk('screen', scr, E.screen, 'screen'); mk('cab', cab, lib.get('cab'), 'cab');
  clones.booth = out; return ledM;
}

export function buildTempleNext(scene, { glow, low = false, makeDancer, bakeCrowd }, G) {
  const { preset, kit, base, cam } = G; const P = kit.pieces; const lite = preset.tex === 'lite';
  const root = new TransformNode('templeInt', scene); root.position.copyFrom(OFF);
  const R = rng(9); const segs = []; const fx = []; // additive / glow-excluded meshes
  const lib = createLibrary(scene, { base, tier: preset.tex, env: scene.__env, maxLights: preset.maxLights, std: lite || new URLSearchParams(location.search).has('gfxstd') });
  // ---- emissive kit materials (cue-driven) ----
  const qSide = quarryTex(scene, 'gfxQuarrySide', 3), qEast = quarryTex(scene, 'gfxQuarryEast', 4);
  for (const t of [qSide, qEast]) { t.uScale = t.vScale = 1 / 0.9; }
  const E = {
    glass_side: unlit(scene, 'gfx-glass_side', { tex: qSide, e: hex('#2a1f48') }), glass_east: unlit(scene, 'gfx-glass_east', { tex: qEast, e: hex('#ff0a1e') }),
    glass_rose: unlit(scene, 'gfx-glass_rose', { tex: qSide, e: hex('#3a0c22') }), led_edge: unlit(scene, 'gfx-led_edge'), screen: unlit(scene, 'gfx-screen', { e: hex('#6fb6ff') }),
    led_btn: unlit(scene, 'gfx-led_btn', { e: hex('#ff3040') }), lens: unlit(scene, 'gfx-lens'), strobe_panel: unlit(scene, 'gfx-strobe_panel', { e: new Color3(0.08, 0.08, 0.09) }),
    led_frame: unlit(scene, 'gfx-led_frame', { tex: ledTex(scene) }),
  };
  E.led_frame.diffuseTexture.uScale = E.led_frame.diffuseTexture.vScale = 2;
  { const g = glassGradTex(scene); g.wrapU = g.wrapV = Texture.CLAMP_ADDRESSMODE; g.uScale = 1 / 7.6; g.uOffset = 0.5; g.vScale = 1 / 6.6; g.vOffset = 12.6 / 6.6; // kit UVs (metres): u -3.8..3.8, v -12.6..-6
    E.glass_east.lightmapTexture = g; E.glass_east.useLightmapAsShadowmap = true; }
  E.screen.emissiveColor.scaleInPlace(0.5); const matFor = (n) => E[n] || lib.get(n);
  const q0 = new Quaternion();
  const clones = {}; // piece -> [meshes]
  function place(piece, xforms, { mat = null, name = piece, dynamic = false } = {}) {
    const parts = P[piece]; if (!parts) { console.warn('gfx kit: missing', piece); return []; }
    const out = parts.map(({ mesh, mat: mn }) => {
      const m = mesh.clone('tk-' + name + '-' + mn, root, true); m.material = mat && mat[mn] ? mat[mn] : matFor(mn); m.isPickable = false; m.setEnabled(true);
      if (xforms.length === 1 && !dynamic) { xforms[0].decompose(m.scaling, q0, m.position); m.rotationQuaternion = q0.clone(); }
      else { const buf = new Float32Array(16 * xforms.length); xforms.forEach((x, i) => x.copyToArray(buf, i * 16)); m.thinInstanceSetBuffer('matrix', buf, 16, !dynamic); m._tb = buf; }
      m._mn = mn; return m; });
    (clones[name] = clones[name] || []).push(...out); return out;
  }
  // ---- architecture ----
  for (const p of ['floor', 'east', 'west', 'deck']) place(p, [Matrix.Identity()]);
  const colX = [], arc = [], ais = [], roof = [], aRoof = [];
  for (const sd of [-1, 1]) for (let k = 1; k <= 6; k++) colX.push(M4(sd * NW, 0, 6 * k));
  for (let k = 0; k < 6; k++) { const z = 3 + 6 * k; arc.push(M4(NW, 0, z), M4(-NW, 0, z, Math.PI)); ais.push(M4(AW, 0, z), M4(-AW, 0, z, Math.PI)); roof.push(M4(0, 0, z)); aRoof.push(M4(0, 0, z), M4(0, 0, z, Math.PI)); }
  roof.push(M4(0, 0, 38, 0, [1, 1, 2 / 3])); aRoof.push(M4(0, 0, 38, 0, [1, 1, 2 / 3]), M4(0, 0, 38, Math.PI, [1, 1, 2 / 3]));
  place('column', colX); place('arcade', arc); place('aisle', ais); place('roof', roof); place('aisleRoof', aRoof);
  place('arcadeEnd', [M4(NW, 0, 36), M4(-NW, 0, 40, Math.PI)]); place('aisleEnd', [M4(AW, 0, 36), M4(-AW, 0, 40, Math.PI)]);
  // gameplay walls (same as temple.js)
  for (const sd of [-1, 1]) { segs.push([sd * AW, 0, sd * AW, LZ]); for (let k = 1; k <= 6; k++) { const x = sd * NW, z = 6 * k; segs.push([x - 0.6, z - 0.6, x + 0.6, z + 0.6], [x - 0.6, z + 0.6, x + 0.6, z - 0.6]); } segs.push([sd * 4.6, LZ, sd * 4.6, CH]); }
  segs.push([-AW, 0, AW, 0]);
  // ---- stage: booth, gear, truss, PA, barriers, LED frames ----
  const boothLed = buildBooth(scene, root, lib, E, clones); // dark fluted booth, thin LED lip, unbranded gear silhouettes on top
  const BT = PZ + BOOTH_TOP; place('cdj', [-1.05, -0.62, 0.62, 1.05].map(x => M4(x, BT, 39.42, Math.PI))); place('mixer', [M4(0, BT, 39.42, Math.PI)]);
  const truss = []; const seg = (c, q, len) => { const off = Vector3.TransformCoordinates(new Vector3(0, len / 2, 0), Matrix.Compose(Vector3.One(), q, Vector3.Zero())); return Matrix.Compose(new Vector3(1, len, 1), q, c.subtract(off)); };
  for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) truss.push(seg(new Vector3(sx * TX, PZ + 0.52 + k * 1.04, TZ), Quaternion.Identity(), 1.04));
  const qh = Quaternion.FromEulerAngles(0, 0, Math.PI / 2); for (let k = 0; k < 8; k++) truss.push(seg(new Vector3(-TX + 0.5125 + k * 1.025, PZ + TH + 0.15, TZ), qh, 1.025));
  place('truss', truss);
  const la = []; for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) la.push(M4(sx * 6.6, 9.4 - k * 0.36, 35.2, Math.PI + sx * 0.12, [1, 1, 1], -0.03 - k * 0.035)); place('lineArray', la);
  place('sub', [-4.4, -3.2, 3.2, 4.4].map(x => M4(x, 0, 36.6, Math.PI)));
  const bar = []; for (let k = 0; k < 9; k++) bar.push(M4(-4 + k, 0, 34.2)); for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) bar.push(M4(sx * (5.6 + k), 0, 34.6)); place('barrier', bar);
  segs.push([-NW, 34.2, NW, 34.2], [-AW, 34.6, -NW, 34.6], [NW, 34.6, AW, 34.6]);
  place('case', [M4(-4.6, PZ, 38.2, 0.3), M4(-4.5, PZ + 0.6, 38.25, 0.25), M4(4.7, PZ, 38.6, -0.2)]);
  const frames = []; for (let k = 0; k < 5; k++) { const x = -3 + k * 1.5; frames.push(M4(x, PZ + 1.75, 43.6, Math.PI)); }
  place('ledFrameBack', frames); const ledFrames = [];
  for (let k = 0; k < 5; k++) { const m = unlit(scene, 'gfx-led' + k, { tex: E.led_frame.diffuseTexture }); ledFrames.push(m); place('ledFrame', [frames[k]], { mat: { led_frame: m }, name: 'ledFrame' + k }); }
  // ---- exits, fire doors, banner, bar (gameplay props kept from temple.js) ----
  const exitM = unlit(scene, 'gfx-exitSign', { tex: signTex(scene, '⟵ EXIT', '#ffffff', '#11a84a') });
  { const s = toMesh('exitSign', xf(plane(1.4, 0.5), { t: [0, 4.6, 0.25] }), scene, exitM); s.parent = root; s.scaling.x = -1; }
  { const fdM = lib.get('door'); const cream = lib.solid('firedoor', [0.69, 0.62, 0.46], 0.55, 0);
    const g = []; for (const z of [19.2, 31.2]) { g.push(xf(box(0.08, 2.3, 1.7), { t: [AW - 0.05, 1.15, z] })); const sg = toMesh('fireExit' + z, xf(plane(0.9, 0.32), { r: [0, Math.PI / 2, 0], t: [AW - 0.1, 2.6, z] }), scene, exitM); sg.parent = root; }
    const fd = toMesh('tFireDoors', merge(g), scene, cream); fd.parent = root; void fdM; }
  { const banM = unlit(scene, 'gfx-banner', { tex: new Texture(base + 'img/logo.png', scene), alpha: true }); banM.emissiveColor = new Color3(0.9, 0.9, 0.9);
    const b = toMesh('banner', xf(plane(3.0, 2.6), { t: [0, 11.5, LZ + 0.6] }), scene, banM); b.parent = root; b.scaling.x = -1; fx.push(b); }
  { const barTop = lib.get('steel'), barBody = lib.get('timber'), shelf = lib.get('black');
    const mk = (n, vd, m) => { const me = toMesh(n, vd, scene, m); me.parent = root; me.isPickable = false; return me; };
    mk('bar', merge([xf(box(0.8, 1.1, 5), { t: [-7.2, 0.55, 6.5] })]), barBody); mk('barTop', merge([xf(box(1.0, 0.06, 5.2), { t: [-7.2, 1.13, 6.5] })]), barTop); mk('barShelf', merge([xf(box(0.4, 2.2, 5), { t: [-9.2, 1.1, 6.5] })]), shelf);
    mk('barStrip', xf(box(0.02, 0.06, 5), { t: [-6.79, 0.9, 6.5] }), unlit(scene, 'gfx-barStrip', { e: hex('#ff2a3a') }));
    const bt = []; for (let k = 0; k < 18; k++) bt.push(xf(cyl(0.28, 0.04, 0.05, 6), { t: [-8.95, 1.35 + (k % 2) * 0.55, 4.3 + Math.floor(k / 2) * 0.5] })); mk('bottles', merge(bt), unlit(scene, 'gfx-bottles', { e: hex('#d8a870') }));
    const sT = canvasTex(scene, 'gfxBarSign', 256, 128, (g) => { g.setTransform(1, 0, 0, 128 / 96, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(6, 6, 244, 84); g.fillStyle = '#fff'; g.font = '800 54px Unbounded, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BAR', 128, 50); });
    mk('barSign', xf(plane(1.6, 0.6), { r: [0, -Math.PI / 2, 0], t: [-7.2, 2.7, 6.5] }), unlit(scene, 'gfx-barSign', { tex: sT }));
    segs.push([-6.8, 4, -6.8, 9]); }

  // ---- lighting fixtures ----
  // moving heads: {pos, mount: 'up'|'down', grp}
  const MH = []; const trussN = Math.max(4, Math.min(8, preset.beams - 4));
  for (let i = 0; i < trussN; i++) MH.push({ pos: new Vector3(-3.5 + 7 * i / (trussN - 1), PZ + TH - 0.05, TZ - 0.05), down: true, grp: 0, i, n: trussN });
  for (let i = 0; i < 4; i++) MH.push({ pos: new Vector3([-4.4, -2.6, 2.6, 4.4][i], PZ, 38.0), down: false, grp: 1, i, n: 4 });
  for (let i = 0; i < preset.side; i++) { const sd = i % 2 ? 1 : -1, k = Math.floor(i / 2), nk = Math.ceil(preset.side / 2); MH.push({ pos: new Vector3(sd * 4.2, 10.4, 10 + 20 * k / Math.max(1, nk - 1)), down: true, grp: 2, i, n: preset.side, sd }); }
  const nMH = MH.length; const mhParts = {};
  for (const p of ['mhBase', 'mhYoke', 'mhHead', 'mhLens']) mhParts[p] = place(p, MH.map(() => Matrix.Identity()), { dynamic: true });
  const strobes = [...[-2.8, -0.9, 0.9, 2.8].map(x => ({ pos: new Vector3(x, PZ + TH - 0.25, TZ - 0.25) })), ...[-1.6, 1.6].map(x => ({ pos: new Vector3(x, PZ + 0.1, 37.7) }))];
  place('strobe', strobes.map(s => M4(s.pos.x, s.pos.y, s.pos.z, Math.PI))); place('strobeLens', strobes.map(s => M4(s.pos.x, s.pos.y, s.pos.z, Math.PI)));
  const lasers = [-1.2, 1.2].map(x => ({ pos: new Vector3(x, PZ + TH - 0.12, TZ - 0.3) })); // on the truss: beams scan ABOVE the crowd
  place('laser', lasers.map(l => M4(l.pos.x, l.pos.y, l.pos.z, Math.PI))); place('laserLens', lasers.map(l => M4(l.pos.x, l.pos.y, l.pos.z, Math.PI)));
  const co2N = lite || preset.co2 < 300 ? 2 : 4; const co2X = co2N === 2 ? [-2.5, 2.5] : [-4.7, -3.0, 3.0, 4.7]; // 2-jet tiers keep the inner pair: inside a portrait phone frame
  place('co2', co2X.map(x => M4(x, PZ, 37.55)));

  // ---- light-show meshes ----
  const beamM = beamMaterial(scene, 'gfxBeamM', { core: 1.6, dust: lite ? 0.5 : 0.85, gain: 1, depthTex: preset.depthFade ? 'pending' : null });
  const beams = instanced(coneMesh(scene, 'gfxBeams', lite ? 14 : 22, lite ? 4 : 8, 0.08), nMH + co2X.length); beams.material = beamM; // + one vapour column per CO2 jet (same draw)
  beams.parent = root; fx.push(beams);
  const nLas = preset.lasers; const laserM = beamMaterial(scene, 'gfxLaserM', { core: 0.9, dust: 0.6, gain: 0.55, depthTex: preset.depthFade ? 'pending' : null });
  const lasB = instanced(coneMesh(scene, 'gfxLasers', 6, 2, 0.35), nLas); lasB.material = laserM; lasB.parent = root; fx.push(lasB);
  const nHaze = preset.haze; const hazeM = hazeMaterial(scene, 'gfxHazeM', noiseTex(scene), preset.depthFade ? 'pending' : null);
  const haze = instanced(quadMesh(scene, 'gfxHaze'), nHaze); haze.material = hazeM; haze.parent = root; fx.push(haze);
  { const HZ = rng(31); for (let k = 0; k < nHaze; k++) { const s = 9 + HZ() * 7; Matrix.Compose(new Vector3(s, s, s), Quaternion.Identity(), new Vector3((HZ() - 0.5) * 12, 2.5 + HZ() * 7, 6 + HZ() * 34)).copyToArray(haze._mat, k * 16); haze._col.set([0.6 + HZ() * 0.5, 0, 0, HZ()], k * 4); }
    // the last card is a big backlit haze layer hanging in front of the east window, behind the truss (catches the rig colour)
    Matrix.Compose(new Vector3(17, 17, 17), Quaternion.Identity(), new Vector3(0, 7.2, 43.2)).copyToArray(haze._mat, (nHaze - 1) * 16); haze._col.set([lite ? 1.6 : 1.2, 0, 0, 0.37], (nHaze - 1) * 4); haze.flush(); }
  const pools = instanced(quadMesh(scene, 'gfxPools'), nMH); pools.material = spotMaterial(scene, 'gfxPoolM'); pools.parent = root; fx.push(pools);
  const nFl = nMH + strobes.length + lasers.length; const flares = instanced(quadMesh(scene, 'gfxFlares'), nFl); flares.material = flareMaterial(scene, 'gfxFlareM'); flares.parent = root; fx.push(flares);
  // CO2 jets (ParticleSystem, standard blend). Puffs stay BELOW the desktop bloom threshold (0.5 linear): grey 0.42 (alpha
  // 0.75 -> 0), so overlapping puffs converge to 0.42 and never bloom into white blobs. The analytic vapour column on
  // the beam mesh carries the brightness (same look as LITE, which has no bloom). Colour gradients are tinted per frame.
  const puff = puffTex(scene); const co2 = co2X.map((x, k) => { const ps = new ParticleSystem('gfxCO2_' + k, Math.round(preset.co2 / co2N), scene);
    ps.particleTexture = puff; ps.emitter = new Vector3(x, PZ + 0.65, 37.55).add(OFF); ps.minEmitBox = new Vector3(-0.03, 0, -0.03); ps.maxEmitBox = new Vector3(0.03, 0, 0.03);
    ps.direction1 = new Vector3(-0.05, 1, -0.08); ps.direction2 = new Vector3(0.05, 1, 0.02); ps.minEmitPower = 14; ps.maxEmitPower = 19; ps.gravity = new Vector3(0, -0.6, 0);
    ps.minLifeTime = 1.0; ps.maxLifeTime = 1.8; ps.minSize = 0.25; ps.maxSize = 0.4; ps.addSizeGradient(0, 0.22, 0.32); ps.addSizeGradient(0.3, 0.8, 1.1); ps.addSizeGradient(1, 1.8, 2.4);
    ps.addVelocityGradient(0, 1); ps.addVelocityGradient(0.4, 0.3); ps.addVelocityGradient(1, 0.08);
    ps.addColorGradient(0, new Color4(0.42, 0.42, 0.44, 0.75)); ps.addColorGradient(0.45, new Color4(0.42, 0.42, 0.44, 0.4)); ps.addColorGradient(1, new Color4(0.42, 0.42, 0.44, 0));
    ps.minAngularSpeed = -1; ps.maxAngularSpeed = 1; ps.blendMode = ParticleSystem.BLENDMODE_STANDARD; ps.emitRate = 0; ps.updateSpeed = 1 / 60; ps.isLocal = false; ps.renderingGroupId = 0; return ps; });

  // ---- lights ----
  const lights = { hemi: new HemisphericLight('gfxHemi', new Vector3(0.1, 1, -0.2), scene), sun: new DirectionalLight('gfxSun', new Vector3(0.4, -0.8, 0.35), scene),
    strobe: new PointLight('gfxStrobeL', new Vector3(0, 7.5, 37).add(OFF), scene) };
  lights.strobe.range = 46; lights.strobe.diffuse = new Color3(0.95, 0.97, 1);
  const spots = []; const nSp = preset.spots;
  const mkSpot = (n, p, d, ang, rng_) => { const s = new SpotLight(n, p.add(OFF), d.normalize(), ang, 2, scene); s.range = rng_; lights[n] = s; spots.push(s); return s; };
  const up1 = mkSpot('gfxUpL', new Vector3(-2.6, PZ + 0.3, 45.2), new Vector3(0.15, 1, 0.12), 1.3, 30);
  const key1 = mkSpot('gfxKeyL', new Vector3(-2.2, PZ + TH, TZ - 0.4), new Vector3(0.1, -0.45, -1), 0.95, 60);
  let up2 = null, key2 = null; if (nSp >= 3) up2 = mkSpot('gfxUpR', new Vector3(2.6, PZ + 0.3, 45.2), new Vector3(-0.15, 1, 0.12), 1.3, 30); if (nSp >= 4) key2 = mkSpot('gfxKeyR', new Vector3(2.2, PZ + TH, TZ - 0.4), new Vector3(-0.1, -0.45, -1), 0.95, 60);
  for (const l of Object.values(lights)) l.setEnabled(false);
  let shadow = null; if (preset.shadows) try { shadow = new ShadowGenerator(1024, key1); shadow.usePercentageCloserFiltering = true; shadow.bias = 0.0008; shadow.normalBias = 0.02; shadow.darkness = 0.15;
    for (const m of [...(clones.column || []), ...(clones.barrier || []), ...(clones.booth || []), ...(clones.sub || [])]) shadow.addShadowCaster(m, false);
    for (const m of clones.floor || []) m.receiveShadows = true; for (const m of clones.deck || []) m.receiveShadows = true; } catch (e) { console.warn('gfx shadows', e); shadow = null; }

  // ---- crowd + dancers (unchanged from temple.js) ----
  const QX = new URLSearchParams(location.search); const crowdN = QX.has('gfxcrowd') ? +QX.get('gfxcrowd') : low ? 80 : 150; const crowd = [];
  for (let i = 0; i < crowdN; i++) { let x, z; do { x = (R() - 0.5) * 2 * (AW - 0.6); z = 10.5 + Math.pow(R(), 0.6) * 23; } while (Math.abs(Math.abs(x) - NW) < 0.8 && (z % 6 < 0.8 || z % 6 > 5.2));
    crowd.push({ x, z, ph: R() * 4, sp: 0.8 + R() * 0.4, up: R(), yaw: (R() - 0.5) * 0.7, s: 0.9 + R() * 0.18, v: Math.floor(R() * 6) }); }
  crowd.unshift({ x: 0.15, y: PZ, z: 40.05, ph: 0.3, sp: 1, up: 0, yaw: Math.PI, s: 1.0, v: 0, dj: true }); // DJ behind the decks (a baked crowd instance: 0 extra draws, 0 heap)
  const CV = bakeCrowd ? bakeCrowd() : null; const cMeshes = [];
  if (CV) for (const it of CV.list) for (const m of [it.body, it.head, it.far]) { if (!m) continue; m.parent = root; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m._buf = new Float32Array(crowdN * 16); m.thinInstanceSetBuffer('matrix', m._buf, 16, false); m.thinInstanceCount = 0; cMeshes.push(m); }
  // skinned dancers: LITE 0, desktop 2 (ultra 4). Each costs ~3.3 MB (app) / ~4.5 MB (desktop) heap; desktop high Temple ~355-362 MB
  // with 2 vs 383 with 6 (the app Temple sits at the 175 MB gate). The baked crowd fills the floor and the booth.
  const dancers = []; if (makeDancer) for (let i = 0; i < (QX.has('gfxdancers') ? +QX.get('gfxdancers') : lite ? 0 : preset === GFX_ULTRA ? 4 : 2); i++) { const av = makeDancer(i); av.root.parent = root; av.root.position.set([-1.4, 1.5, -3.6, 3.4, -0.1, 2.2][i % 6], 0, 32.6 - (i % 2) * 1.2); av.root.rotation.y = (R() - 0.5) * 0.6; dancers.push(av); }
  if (shadow) for (const d of dancers) d.root.getChildMeshes().forEach(m => shadow.addShadowCaster(m, false));

  // LITE draw-call pass: bake the static small/single-transform kit pieces into one mesh per material (thin instances
  // expanded). Columns, arcades, aisles and the roof bays stay thin-instanced (their vertex data would cost heap).
  if (lite || QX.has('gfxbake')) {
    const BAKE = ['east', 'west', 'floor', 'deck', 'booth', 'cdj', 'mixer', 'truss', 'lineArray', 'sub', 'barrier', 'case', 'ledFrameBack', 'strobe', 'laser', 'co2', 'aisleRoof', 'aisleEnd', 'arcadeEnd'];
    const groups = new Map(); const dropped = new Set();
    for (const n of BAKE) for (const m of clones[n] || []) { if (!m.material) continue; const k = m.material.uniqueId + ':' + m.sideOrientation; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
    for (const list of groups.values()) { if (list.length < 2 && !(list[0]._tb && list[0]._tb.length > 16)) continue; const tmp = [];
      for (const m of list) { const xs = m._tb ? Array.from({ length: m._tb.length / 16 }, (_, i) => Matrix.FromArray(m._tb, i * 16)) : null;
        if (!xs) { m.computeWorldMatrix(true); tmp.push(m); continue; }
        for (const x of xs) { const c = new Mesh('tkb', scene); m.geometry.applyToMesh(c); if (m.sideOrientation !== undefined) c.sideOrientation = m.sideOrientation; if (m.overrideMaterialSideOrientation !== undefined) c.overrideMaterialSideOrientation = m.overrideMaterialSideOrientation; c.parent = root; x.decompose(c.scaling, q0, c.position); c.rotationQuaternion = q0.clone(); c.computeWorldMatrix(true); tmp.push(c); }
        dropped.add(m); }
      const mat = list[0].material; let mg = null; try { mg = Mesh.MergeMeshes(tmp, false, true); } catch (e) { console.warn('gfx bake', mat.name, e.message); }
      if (!mg) { for (const c of tmp) if (c.name === 'tkb') c.dispose(); for (const m of list) dropped.delete(m); continue; } for (const c of tmp) if (c.name === 'tkb') c.dispose(); mg.name = 'tk-baked-' + mat.name; mg.material = mat; mg.isPickable = false; mg.setParent(root); mg.freezeWorldMatrix();
      for (const m of list) dropped.add(m); }
    for (const m of dropped) { if (!m.isDisposed()) m.dispose(false, false); for (const n of BAKE) if (clones[n]) clones[n] = clones[n].filter(x => x !== m); }
  }
  const glassEast = (clones.east || []).find(m => m._mn === 'glass_east');
  const cues = createCues();
  const X = { boothLed, pools, beamM, laserM, hazeM, beams, lasB, haze, flares, MH, mhParts, strobes, lasers, co2, co2X, co2Until: 0, co2T0: 0, spots, up1, up2, key1, key2, shadow, ledFrames, E, lib, cues, dir: MH.map(m => new Vector3(0, m.down ? -1 : 1, -0.3).normalize()), lite, preset, G, glassEast,
    occluders: ['column', 'arcade', 'arcadeEnd', 'east', 'booth', 'truss'].flatMap(n => clones[n] || []).filter(m => m !== glassEast) };
  const T = {
    root, crowd, segs: segs.map(([a, b, c, d]) => [a + OFF.x, b + OFF.z, c + OFF.x, d + OFF.z]),
    spawn: new Vector3(0, 0, 7).add(OFF), exitPos: new Vector3(0, 0, 1.2).add(OFF), lights, mode: 'rave', dancers,
    glowSkip: () => [...fx, ...cMeshes], meshes: { crowd: cMeshes, CVL: CV ? CV.list : null },
    danceFloor: (p) => p.z - OFF.z > 4 && p.z - OFF.z < 34 && Math.abs(p.x - OFF.x) < AW, CV, gfxNext: null, _x: X,
  };
  T.gfxNext = { setMode: (m) => setModeNext(T, scene, m), update: (t, dt) => updateNext(T, scene, t, dt) };
  return T;
}

export function setModeNext(T, scene, mode) {
  T.mode = mode; const day = mode === 'day'; const X = T._x, L = T.lights;
  for (const m of [X.beams, X.lasB, X.haze, X.flares, X.pools]) m.setEnabled(!day);
  T.meshes.crowd.forEach(m => m.setEnabled(!day)); T.dancers.forEach(d => d.root.setEnabled(!day));
  L.hemi.intensity = day ? 0.7 : 0.4; L.hemi.diffuse = day ? hex('#f3e6d6') : hex('#5a5f90'); L.hemi.groundColor = day ? hex('#5a4a3a') : hex('#1a0408'); L.hemi.specular = day ? new Color3(0.3, 0.3, 0.3) : new Color3(0.05, 0.05, 0.08);
  L.sun.intensity = day ? 1.2 : 0; L.sun.diffuse = hex('#fff1d6'); L.strobe.intensity = 0;
  for (const s of X.spots) s.intensity = day ? 0 : 1;
  X.E.glass_side.emissiveColor = day ? hex('#fff3d8') : hex('#2a1f48'); X.E.glass_east.emissiveColor = day ? hex('#fff6e2') : hex('#ff0a1e'); X.E.glass_rose.emissiveColor = day ? hex('#ffe9c4') : hex('#3a0c22');
  scene.clearColor = day ? new Color4(0.75, 0.82, 0.92, 1) : new Color4(0.003, 0.002, 0.005, 1);
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = day ? 0.006 : 0.018; scene.fogColor = day ? new Color3(0.5, 0.47, 0.43) : new Color3(0.05, 0.004, 0.01);
  if (day) for (const ps of X.co2) ps.emitRate = 0;
}

const m4 = new Matrix(), q4 = new Quaternion(), v4 = new Vector3(), s4 = new Vector3();
const mA = new Matrix(), mB = new Matrix(), mC = new Matrix(), qa = new Quaternion(), qb = new Quaternion(), vt = new Vector3(), vd = new Vector3(), vp = new Vector3();
const PIV = 0.42, LENS = new Vector3(0, 0.15, 0);
const INV = Matrix.RotationZ(Math.PI);
function aimFixture(X, i, dir, out) {
  const F = X.MH[i]; // local dir in the fixture's mount frame
  if (F.down) vd.set(-dir.x, -dir.y, dir.z); else vd.copyFrom(dir);
  const t = Math.acos(Math.max(-1, Math.min(1, -vd.y))), yaw = Math.atan2(vd.x, vd.z);
  Quaternion.RotationAxisToRef(Y, yaw, qa); Matrix.FromQuaternionToRef(qa, mA); // pan
  vt.set(0, -Math.cos(t), Math.sin(t)); Quaternion.FromUnitVectorsToRef(DOWN, vt, qb); Matrix.FromQuaternionToRef(qb, mB); // tilt about X
  const mount = Matrix.Translation(F.pos.x, F.pos.y, F.pos.z); const base = F.down ? INV.multiply(mount) : mount;
  const yoke = mA.multiply(base);
  Matrix.TranslationToRef(0, -PIV, 0, mC); const head = mC.multiply(mB).multiply(Matrix.Translation(0, PIV, 0)).multiply(yoke);
  for (const m of X.mhParts.mhBase) base.copyToArray(m._tb, i * 16);
  for (const m of X.mhParts.mhYoke) yoke.copyToArray(m._tb, i * 16);
  for (const m of X.mhParts.mhHead) head.copyToArray(m._tb, i * 16); for (const m of X.mhParts.mhLens) head.copyToArray(m._tb, i * 16);
  Vector3.TransformCoordinatesToRef(LENS, head, out); return out;
}
function beamXf(arr, i, origin, dir, len, radius) {
  Quaternion.FromUnitVectorsToRef(DOWN, dir, q4); s4.set(radius, len, radius); Matrix.ComposeToRef(s4, q4, origin, m4); m4.copyToArray(arr, i * 16);
}
let HIT = 0; // which surface clipLen stopped on: 1 floor, 2 roof, 3 west wall, 4 east wall, 5 side wall
function clipLen(o, d) { let L = 42; HIT = 0; const c = (v, h) => { if (v < L) { L = v; HIT = h; } };
  if (d.y < -0.01) c(o.y / -d.y, 1); else if (d.y > 0.01) c((19.6 - o.y) / d.y, 2);
  if (d.z < -0.01) c((o.z + 0.5) / -d.z, 3); else if (d.z > 0.01) c((46.5 - o.z) / d.z, 4); if (Math.abs(d.x) > 0.01) c(((d.x > 0 ? 10.2 : -10.2) - o.x) / d.x, 5); return Math.max(0.5, L); }
const qPool = new Quaternion(), vHit = new Vector3(), sPool = new Vector3();
function poolXf(X, i, o, d, L, r, col) { // floor pools only (walls get the haze + bloom); elongated along the beam's ground direction
  if (HIT !== 1) { X.pools._col.set([0, 0, 0, 0], i * 4); Matrix.ScalingToRef(0, 0, 0, m4); m4.copyToArray(X.pools._mat, i * 16); return; }
  vHit.copyFrom(d).scaleInPlace(L).addInPlace(o); vHit.y = 0.03; const st = 1 / Math.max(0.25, -d.y); const yaw = Math.atan2(d.x, d.z);
  Quaternion.FromEulerAnglesToRef(Math.PI / 2, yaw, 0, qPool); sPool.set(r * 2.2, r * 2.2 * st, 1); Matrix.ComposeToRef(sPool, qPool, vHit, m4); m4.copyToArray(X.pools._mat, i * 16);
  const f = 0.55 / (1 + L * 0.02); X.pools._col.set([col[0] * f, col[1] * f, col[2] * f, 1], i * 4); }
const camR = new Vector3(), camU = new Vector3();

export function updateNext(T, scene, t, dt) {
  if (T.mode === 'day') return;
  const X = T._x, G = X.G; const cb = G.clock ? G.clock() : null; const beat = (typeof cb === 'number' && isFinite(cb) && cb > 0) ? cb : t * 140 / 60;
  // crowd (identical to temple.js)
  if (T.meshes.CVL) { const M = T.meshes; const ph = beat % 1; void ph;
    for (const it of M.CVL) { it.n = 0; it.fn = 0; }
    const cp = T.cam ? T.cam.position : null, rp = T.root.position, FAR2 = (T.crowdFar || 13) ** 2; const cmax = T.crowdMax || 1e9;
    T.crowd.forEach((c, ci) => { if (ci >= cmax) return; const pose = Math.floor(beat * 2 + c.ph) % T.CV.poses; const it = T.CV.list[c.v * T.CV.poses + pose];
      const b = Math.max(0, Math.sin((beat + c.ph) * Math.PI)); const sway = Math.sin(beat * 0.5 * Math.PI + c.ph) * 0.12;
      const nod = c.dj ? Math.sin(beat * Math.PI * 2 + c.ph) * 0.09 : Math.sin(beat * Math.PI * 2 + c.ph * 2.1) * 0.065;
    const roll = c.dj ? Math.sin(beat * Math.PI + c.ph) * 0.07 : sway * 0.35;
    Quaternion.FromEulerAnglesToRef(nod, c.yaw + sway * (c.dj ? 0.8 : 0.55), roll, q4);
    const sy = c.s * (1 + (b - 0.5) * (c.dj ? 0.03 : 0.045));
    s4.set(c.s, sy, c.s); v4.set(c.x, (c.y || 0) + b * (c.dj ? 0.04 : 0.075), c.z); Matrix.ComposeToRef(s4, q4, v4, m4);
      const far = it.farReady && cp && ((c.x + rp.x - cp.x) ** 2 + (c.z + rp.z - cp.z) ** 2) > FAR2;
      if (far) { m4.copyToArray(it.far._buf, it.fn * 16); it.fn++; } else { m4.copyToArray(it.body._buf, it.n * 16); it.n++; }
      if (it.head) { m4.copyToArray(it.head._buf, (it.hn2 = (it.hn2 || 0)) * 16); it.hn2++; } });
    for (const it of M.CVL) { it.body.thinInstanceCount = it.n; it.body.thinInstanceBufferUpdated('matrix'); if (it.far) { it.far.thinInstanceCount = it.fn; it.far.thinInstanceBufferUpdated('matrix'); } if (it.head) { it.head.thinInstanceCount = it.hn2 || 0; it.head.thinInstanceBufferUpdated('matrix'); it.hn2 = 0; } } }
  if (G.mixTick) G.mixTick();
  const now = performance.now() / 1000; const S = X.cues.update(beat, now); const C = S.color; let k = S.kick, I = S.intensity;
  // mix feed: detected kick onsets punch the fixtures, overall energy scales the rig (kept gentle in REDUCED FLASHING;
  // full-field flashes stay with the cue engine's rate limiter either way)
  if (G.mixFeed) { const F = G.mixFeed; k = Math.max(k * 0.6, Math.min(1, F.onset) * (S.reduced ? 0.4 : 1)); I *= 0.7 + 0.5 * Math.min(1, F.energy); }
  if (X.clay) { const r = (X.lite ? 1.1 : 0.95) * (0.8 + 0.4 * k) * (S.white ? 0.75 : 1); X.clay.m.emissiveFresnelParameters.leftColor.set(C[0] * r, C[1] * r, C[2] * r);
    if (X.clay.f) X.clay.f.emissiveFresnelParameters.leftColor.set(C[0] * r * 0.6, C[1] * r * 0.6, C[2] * r * 0.6); }
  // ---- moving heads ----
  const sw = beat * S.speed * 0.5; const kk = Math.min(1, dt * 7);
  X.MH.forEach((F, i) => {
    const u = F.n > 1 ? F.i / (F.n - 1) - 0.5 : 0; let yaw, el;
    if (F.grp === 0) { // truss: fans over the crowd
      if (S.pattern === 0) { yaw = u * 2 * S.spread + Math.sin(sw + F.i * 0.6) * 0.25; el = -1.15 + S.tilt * 0.6 + Math.sin(sw * 0.7 + F.i) * 0.12; }
      else if (S.pattern === 1) { yaw = u * 2 * S.spread * Math.sin(sw); el = -1.2 + S.tilt * 0.9; }
      else if (S.pattern === 2) { yaw = u * 2.1 * (0.55 + 0.45 * Math.sin(beat * Math.PI / 4)); el = -0.95 + 0.55 * Math.sin(beat * Math.PI / 8 + (F.i % 2) * Math.PI); }
      else { yaw = (F.i % 2 ? 1 : -1) * (0.3 + 0.5 * Math.sin(sw + u)); el = -0.7 + 0.3 * Math.sin(sw * 1.3); }
      vp.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), -Math.cos(yaw) * Math.cos(el));
    } else if (F.grp === 1) { // deck: up and over the crowd, into the roof
      yaw = u * 2 * (0.25 + S.spread * 0.6) + Math.sin(sw * 0.8 + F.i) * 0.2; el = 1.3 - S.tilt * 0.75 + Math.sin(sw + F.i * 1.7) * 0.1; if (S.pattern === 2) el = 0.85 + 0.35 * Math.sin(beat * Math.PI / 2 + F.i);
      vp.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), -Math.cos(yaw) * Math.cos(el));
    } else { // arcade: circles on the dance floor
      const a = sw * 1.2 + F.i * 1.3; vp.set(F.sd * -2.5 + Math.sin(a) * 2.5 * (0.6 + S.spread) - F.pos.x, -F.pos.y, F.pos.z + Math.cos(a) * 4 - F.pos.z); vp.normalize(); }
    const d = X.dir[i]; Vector3.LerpToRef(d, vp, kk, d); d.normalize();
    const o = aimFixture(X, i, d, new Vector3()); const L = clipLen(o, d);
    const rate = F.grp === 2 ? 0.06 : F.grp === 1 ? 0.05 : 0.055; // ~3 deg sharp beams
    beamXf(X.beams._mat, i, o, d, L, L * rate + 0.04); const hit = HIT;
    const on = F.grp === 2 ? (S.section === 'intro' ? 0 : 0.6) : 1; const lvl = on * I * (F.grp === 1 && S.section === 'intro' ? 0.4 : 1) * (S.flash && S.white ? 0.5 : 1);
    X.beams._col.set([C[0] * lvl * 0.42, C[1] * lvl * 0.42, C[2] * lvl * 0.42, 1], i * 4); HIT = hit; poolXf(X, i, o, d, L, L * rate + 0.04, [C[0] * lvl, C[1] * lvl, C[2] * lvl]);
    // lens flare at the head
    Matrix.ComposeToRef(s4.set(0.9, 0.9, 0.9), Quaternion.Identity(), o, m4); m4.copyToArray(X.flares._mat, i * 16); X.flares._col.set([C[0] * lvl * 1.4, C[1] * lvl * 1.4, C[2] * lvl * 1.4, 1], i * 4);
  });
  for (const p of Object.values(X.mhParts)) for (const m of p) m.thinInstanceBufferUpdated('matrix');
  X.beams.flush(); X.pools.flush();
  // ---- lasers: fans from two deck units, over the crowd's heads to the west wall ----
  const nL = X.lasB.thinInstanceCount, per = Math.ceil(nL / 2); const lasOn = S.lasers; const lc = S.white && S.section === 'drop' && Math.floor(beat) % 2 ? WHITE : RED;
  for (let j = 0; j < nL; j++) { const u = (j % per) / Math.max(1, per - 1) - 0.5, unit = X.lasers[Math.floor(j / per)] || X.lasers[0];
    const yaw = u * 1.0 * (0.6 + 0.4 * Math.sin(beat * Math.PI / 4)) + Math.sin(beat * 0.5) * 0.2; const el = -0.06 + 0.03 * Math.sin(beat * Math.PI / 2 + u * 3) + (S.pattern === 2 ? 0.02 : 0); // from 6 m down to ~3 m at the west wall: never at head height
    vp.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), -Math.cos(yaw) * Math.cos(el)); vt.copyFrom(unit.pos); vt.z -= 0.2; vt.y -= 0.02; const L = clipLen(vt, vp);
    beamXf(X.lasB._mat, j, vt, vp, L, 0.008 + L * 0.0004); const lv = lasOn * (0.8 + 0.4 * k) * 1.6; X.lasB._col.set([lc[0] * lv, lc[1] * lv, lc[2] * lv, 1], j * 4); }
  X.lasB.flush();
  // ---- strobes ----
  const fl = S.flash; const sp = X.E.strobe_panel.emissiveColor; const sv = 0.08 + fl * 6; sp.set(sv, sv, sv * 1.03);
  const base0 = X.MH.length; X.strobes.forEach((s, j) => { Matrix.ComposeToRef(s4.set(2.2, 1.2, 1), Quaternion.Identity(), s.pos, m4); m4.copyToArray(X.flares._mat, (base0 + j) * 16); X.flares._col.set([fl * 2.5, fl * 2.5, fl * 2.6, 1], (base0 + j) * 4); });
  X.lasers.forEach((l, j) => { Matrix.ComposeToRef(s4.set(0.35, 0.35, 0.35), Quaternion.Identity(), l.pos, m4); m4.copyToArray(X.flares._mat, (base0 + X.strobes.length + j) * 16); X.flares._col.set([lc[0] * lasOn * 2, lc[1] * lasOn * 2, lc[2] * lasOn * 2, 1], (base0 + X.strobes.length + j) * 4); });
  X.flares.flush();
  T.lights.strobe.intensity = S.reduced ? fl * 0.6 : fl * 3.2;
  // ---- emissives, glass, LED frames ----
  X.E.lens.emissiveColor.set(C[0] * I * 2, C[1] * I * 2, C[2] * I * 2);
  X.E.led_edge.emissiveColor.set(C[0] * (0.6 + 0.6 * k), C[1] * (0.6 + 0.6 * k), C[2] * (0.6 + 0.6 * k));
  { const gw = X.lite ? 0.85 : 1.0; X.E.glass_east.emissiveColor.set(S.white ? 0.82 * gw : 0.8 + 0.2 * k, S.white ? 0.87 * gw : 0.02, S.white ? gw : 0.04); } // backlit: x lattice x gradient
  X.ledFrames.forEach((m, j) => { const chase = S.section === 'drop' ? (Math.floor(beat * 2) % 5 === j ? 1.6 : 0.35) : S.section === 'build' ? 0.3 + 0.7 * ((beat * 0.5 + j * 0.2) % 1) : 0.35 + 0.25 * Math.sin(beat * 0.5 + j);
    m.emissiveColor.set(C[0] * chase * 2.4, C[1] * chase * 2.4, C[2] * chase * 2.4); });
  { const bl = S.section === 'drop' ? 0.5 + 1.1 * k : S.section === 'build' ? 0.25 + 0.5 * ((beat * 0.25) % 1) : 0.22 + 0.1 * k; const bs = X.lite ? 1.0 : 1.2; if (X.boothLed) X.boothLed.emissiveColor.set(C[0] * bl * bs, C[1] * bl * bs, C[2] * bl * bs); }
  // ---- lights ----
  const Lv = I * (1 + 0.4 * k); X.key1.diffuse.set(C[0], C[1], C[2]); X.key1.intensity = Lv * 2.2; if (X.key2) { X.key2.diffuse.set(C[0], C[1], C[2]); X.key2.intensity = Lv * 2.2; }
  X.up1.diffuse.set(1, 0.03, 0.05); X.up1.intensity = 1.6 + 0.6 * k; if (X.up2) { X.up2.diffuse.set(1, 0.03, 0.05); X.up2.intensity = 1.6 + 0.6 * k; }
  { const hs = X.lite ? 1.7 : 1; T.lights.hemi.diffuse.set((0.12 + C[0] * 0.35) * hs, (0.12 + C[1] * 0.35) * hs, (0.16 + C[2] * 0.35) * hs); } // cue-tinted spill so the stone reads
  // ---- haze + fog ----
  const cam = scene.activeCamera; if (cam) { const vm = cam.getViewMatrix(); camR.set(vm.m[0], vm.m[4], vm.m[8]); camU.set(vm.m[1], vm.m[5], vm.m[9]); }
  const hz = (X.lite ? 0.07 : 0.05) * S.haze * (0.85 + 0.3 * k);
  for (const mat of [X.hazeM, X.flares.material]) { mat.setVector3('camRight', camR); mat.setVector3('camUp', camU); if (cam) mat.setVector3('camPos', cam.globalPosition); }
  X.hazeM.setColor3('tint', new Color3(C[0] * hz, C[1] * hz, C[2] * hz)); X.hazeM.setFloat('time', t);
  for (const mat of [X.beamM, X.laserM]) { if (cam) mat.setVector3('camPos', cam.globalPosition); mat.setFloat('time', t); }
  if (X.depthOn && cam) { const e = scene.getEngine(); for (const mat of [X.beamM, X.laserM, X.hazeM]) { mat.setVector2('screen', { x: e.getRenderWidth(), y: e.getRenderHeight() }); mat.setFloat('camFar', cam.maxZ); } }
  scene.fogColor.set(C[0] * 0.05 + 0.004, C[1] * 0.05 + 0.002, C[2] * 0.05 + 0.006);
  // ---- exposure punch (full-field; rate-limited in cues, removed in REDUCED FLASHING) ----
  const ip = G.pipe ? G.pipe.imageProcessing : scene.imageProcessingConfiguration; ip.exposure = (X.lite ? 1.6 : 1.45) + S.punch * 0.5 + (S.barStart && S.section === 'drop' && !S.reduced ? 0.2 : 0);
  if (G.glow && !G.pipe) G.glow.intensity = 0.55 + S.punch * 0.5;
  // ---- CO2 ----
  // jets fire for 1.4 s; the particle plume is backed by an analytic vapour column (extra instances on the beam mesh, so
  // the burst reads on every tier, at any frame rate, in a single still frame, at no extra draw call)
  // capture aid (QA only, window.__rw.gfx.holdCO2(sec)): pins the burst at one age so a ~1 fps software-rendered capture shows
  // the plume as a 60 fps GPU would at that moment. null = live.
  if (S.co2) { X.co2Until = now + 1.4; X.co2T0 = now; } const hold = G.co2Hold; const co2On = hold != null ? hold < 1.4 : now < X.co2Until;
  { const age = hold != null ? hold : X.co2T0 ? now - X.co2T0 : 99; const grow = Math.min(1, age / 0.3), env = age < 1.4 ? 1 : Math.max(0, 1 - (age - 1.4) / 1.2);
    const wv = S.white ? [1, 1, 1] : [0.6 + C[0] * 0.4, 0.6 * 0.55 + C[1] * 0.4, 0.6 * 0.55 + C[2] * 0.4]; const cg = (X.lite ? 0.38 : 3.0) * env * (0.85 + 0.15 * k); // (brighter blew out to flat white blocks under bloom / the LITE grade)
    X.co2X.forEach((x, j) => { const ii = X.MH.length + j; vt.set(x, PZ + 0.62, 37.55); vp.set(x > 0 ? -0.05 : 0.05, 1, -0.1).normalize(); const L = 0.6 + 6.4 * grow * (1 + 0.15 * (1 - env));
      beamXf(X.beams._mat, ii, vt, vp, env > 0 ? L : 0.01, env > 0 ? 0.18 + L * 0.085 : 0.001); X.beams._col.set([wv[0] * cg, wv[1] * cg, wv[2] * cg, 1], ii * 4); });
    X.beams.flush(); }
  // puffs are grey-white: the vapour column carries the brightness, puffs add texture without blowing out under bloom
  for (const ps of X.co2) { ps.emitRate = co2On ? ps.getCapacity() / 1.1 : 0; const w = S.white ? [0.42, 0.42, 0.44] : [0.45, 0.2, 0.2]; for (const g of ps.getColorGradients() || []) { g.color1.r = w[0]; g.color1.g = w[1]; g.color1.b = w[2]; } }
}
