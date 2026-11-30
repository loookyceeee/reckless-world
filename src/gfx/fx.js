// GFX NEXT light-show shaders: volumetric-look beam cones (moving heads, lasers), haze cards and lens flares.
// All additive, thin-instanced (one draw call per kind), per-instance colour in the `bcol` attribute (rgb * intensity, a = width/softness).
// The "volume" is faked (AUDIT_AND_PLAN §3a): view-angle falloff (bright core, soft edge), falloff along the beam,
// scrolling dust noise, a floor fade (y) on every tier and a scene-depth soft fade on high/ultra.
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Constants } from '@babylonjs/core/Engines/constants';
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration';
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex';

const BEAM_VS = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 bcol;
#include<instancesDeclaration>
uniform mat4 viewProjection; varying vec3 vP; varying vec4 vC; varying float vZ; varying vec3 vA; varying vec3 vAx; varying float vR;
void main(void){
#include<instancesVertex>
  vec4 w = finalWorld * vec4(position, 1.0); vP = w.xyz; vC = bcol;
  vA = (finalWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vAx = (finalWorld * vec4(0.0, -1.0, 0.0, 0.0)).xyz; vR = length(finalWorld[0].xyz);
  gl_Position = viewProjection * w; vZ = gl_Position.w; }`;
// Analytic beam: per pixel, the closest approach of the view ray to the beam axis gives a radial gaussian profile
// (round, soft, no faceting or flat "paper" look, correct when the camera stands inside a beam), scaled by the chord
// length through the cone and by 1/radius (a tight beam in haze is brighter than a wide wash). One face per pixel.
const BEAM_FS = `precision highp float;
varying vec3 vP; varying vec4 vC; varying float vZ; varying vec3 vA; varying vec3 vAx; varying float vR;
uniform vec3 camPos; uniform float time; uniform float core; uniform float dust; uniform float gain;
#ifdef DEPTHFADE
uniform sampler2D depthTex; uniform vec2 screen; uniform float camFar;
#endif
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main(void){
  if (gl_FrontFacing) discard;                                       // shade the far wall of the cone only (inside view works too)
  float L = length(vAx); vec3 ax = vAx / max(L, 1e-4); vec3 rd = normalize(vP - camPos); vec3 w0 = camPos - vA;
  float b = dot(rd, ax), dd = dot(rd, w0), e = dot(ax, w0), den = max(1.0 - b * b, 1e-4);
  float s = max((b * e - dd) / den, 0.0); float u = clamp(e + b * s, 0.0, L);
  vec3 pr = camPos + rd * s, pa = vA + ax * u; float dist = length(pr - pa); float t = u / max(L, 1e-4);
  float r = vR * (0.06 + 0.94 * t) + 0.015; float x = dist / r;
  float prof = exp(-x * x * core * 1.6) * sqrt(max(1.0 - x * x, 0.0));
  float along = pow(1.0 - t, 0.9) * smoothstep(0.0, 0.03, t);
  float dens = mix(1.0, 0.5 + 1.0 * n3(pa * 0.9 + vec3(0.0, -time * 0.35, time * 0.2)), dust);
  float floorFade = smoothstep(0.0, 1.4, pa.y) * smoothstep(0.3, 1.5, s);
  float a = prof * along * dens * floorFade * clamp(0.32 / r, 0.35, 2.6);
#ifdef DEPTHFADE
  float sd = texture2D(depthTex, gl_FragCoord.xy / screen).r * camFar; a *= clamp((sd - vZ) / 0.8, 0.0, 1.0);
#endif
  gl_FragColor = vec4(vC.rgb * a * gain, 1.0); }`;
Effect.ShadersStore.gfxBeamVertexShader = BEAM_VS; Effect.ShadersStore.gfxBeamFragmentShader = BEAM_FS;

const HAZE_VS = `precision highp float;
attribute vec3 position; attribute vec2 uv; attribute vec4 bcol;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 camRight; uniform vec3 camUp; varying vec2 vUV; varying vec4 vC; varying vec3 vP; varying float vZ;
void main(void){
#include<instancesVertex>
  vec3 c = (finalWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float s = length(finalWorld[0].xyz);
  vec3 w = c + (camRight * position.x + camUp * position.y) * s; vUV = uv; vC = bcol; vP = w;
  gl_Position = viewProjection * vec4(w, 1.0); vZ = gl_Position.w; }`;
const HAZE_FS = `precision highp float;
varying vec2 vUV; varying vec4 vC; varying vec3 vP; varying float vZ; uniform sampler2D noiseTex; uniform float time; uniform vec3 tint; uniform vec3 camPos;
#ifdef DEPTHFADE
uniform sampler2D depthTex; uniform vec2 screen; uniform float camFar;
#endif
void main(void){
  vec2 q = vUV - 0.5; float r = 1.0 - smoothstep(0.15, 0.5, length(q));
  float n = texture2D(noiseTex, vUV * 0.9 + vec2(time * 0.006 + vC.a, time * 0.004)).r * texture2D(noiseTex, vUV * 1.7 - vec2(time * 0.01, vC.a)).r;
  float near = smoothstep(0.6, 3.5, distance(camPos, vP));          // walking through a card never pops
  float a = r * n * near * vC.r;
#ifdef DEPTHFADE
  float sd = texture2D(depthTex, gl_FragCoord.xy / screen).r * camFar; a *= clamp((sd - vZ) / 2.0, 0.0, 1.0);
#endif
  gl_FragColor = vec4(tint * a, 1.0); }`;
Effect.ShadersStore.gfxHazeVertexShader = HAZE_VS; Effect.ShadersStore.gfxHazeFragmentShader = HAZE_FS;

const FLARE_FS = `precision highp float;
varying vec2 vUV; varying vec4 vC; varying vec3 vP; varying float vZ; uniform vec3 camPos;
void main(void){ vec2 q = vUV - 0.5; float d = length(q) * 2.0; float g = exp(-d * d * 9.0) + 0.25 * exp(-d * 3.0);
  float star = (exp(-abs(q.y) * 60.0) + exp(-abs(q.x) * 60.0)) * (1.0 - d) * 0.35; float a = (g + max(star, 0.0)) * smoothstep(1.0, 0.85, d);
  gl_FragColor = vec4(vC.rgb * a, 1.0); }`;
Effect.ShadersStore.gfxFlareVertexShader = HAZE_VS; Effect.ShadersStore.gfxFlareFragmentShader = FLARE_FS;

// beam hit pools: flat quads where a beam lands on the flags / walls (soft elliptical pool + hot centre)
const SPOT_VS = `precision highp float;
attribute vec3 position; attribute vec2 uv; attribute vec4 bcol;
#include<instancesDeclaration>
uniform mat4 viewProjection; varying vec2 vUV; varying vec4 vC;
void main(void){
#include<instancesVertex>
  vUV = uv; vC = bcol; gl_Position = viewProjection * finalWorld * vec4(position, 1.0); }`;
const SPOT_FS = `precision highp float; varying vec2 vUV; varying vec4 vC;
void main(void){ vec2 q = (vUV - 0.5) * 2.0; float d = dot(q, q); float a = exp(-d * 3.2) * 0.75 + exp(-d * 14.0) * 0.6; a *= smoothstep(1.0, 0.7, d);
  gl_FragColor = vec4(vC.rgb * a, 1.0); }`;
Effect.ShadersStore.gfxSpotVertexShader = SPOT_VS; Effect.ShadersStore.gfxSpotFragmentShader = SPOT_FS;
export function spotMaterial(scene, name) {
  const m = additive(new ShaderMaterial(name, scene, { vertex: 'gfxSpot', fragment: 'gfxSpot' }, { attributes: ['position', 'uv', 'bcol'], uniforms: ['viewProjection', 'world'], needAlphaBlending: true }));
  m.zOffset = -2; return m;
}

function additive(m) { m.alphaMode = Constants.ALPHA_ADD; m.needAlphaBlending = () => true; m.disableDepthWrite = true; m.backFaceCulling = false; return m; }

export function beamMaterial(scene, name, { core = 2.2, dust = 0.8, gain = 1, depthTex = null } = {}) {
  const defines = depthTex ? ['#define DEPTHFADE'] : [];
  const m = additive(new ShaderMaterial(name, scene, { vertex: 'gfxBeam', fragment: 'gfxBeam' }, {
    attributes: ['position', 'normal', 'uv', 'bcol'], uniforms: ['viewProjection', 'world', 'camPos', 'time', 'core', 'dust', 'gain', 'screen', 'camFar'],
    samplers: depthTex ? ['depthTex'] : [], defines, needAlphaBlending: true }));
  m.setFloat('core', core); m.setFloat('dust', dust); m.setFloat('gain', gain); if (depthTex && depthTex.getClassName) m.setTexture('depthTex', depthTex);
  return m;
}
export function hazeMaterial(scene, name, noiseTex, depthTex = null) {
  const m = additive(new ShaderMaterial(name, scene, { vertex: 'gfxHaze', fragment: 'gfxHaze' }, {
    attributes: ['position', 'uv', 'bcol'], uniforms: ['viewProjection', 'world', 'camRight', 'camUp', 'time', 'tint', 'camPos', 'screen', 'camFar'],
    samplers: depthTex ? ['noiseTex', 'depthTex'] : ['noiseTex'], defines: depthTex ? ['#define DEPTHFADE'] : [], needAlphaBlending: true }));
  m.setTexture('noiseTex', noiseTex); if (depthTex && depthTex.getClassName) m.setTexture('depthTex', depthTex); return m;
}
export function flareMaterial(scene, name) {
  return additive(new ShaderMaterial(name, scene, { vertex: 'gfxFlare', fragment: 'gfxFlare' }, {
    attributes: ['position', 'uv', 'bcol'], uniforms: ['viewProjection', 'world', 'camRight', 'camUp', 'camPos'], needAlphaBlending: true }));
}

// unit open cone: apex at origin, axis -Y, length 1, end radius 1. uv.y = 0 at the lens -> 1 at the far end.
export function coneMesh(scene, name, seg = 20, rings = 8, lensR = 0.06) {
  const P = [], N = [], U = [], I = [];
  for (let r = 0; r <= rings; r++) { const t = r / rings; const rad = lensR + (1 - lensR) * t;
    for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2; const x = Math.cos(a), z = Math.sin(a);
      P.push(x * rad, -t, z * rad); const n = [x, (1 - lensR) * 1.0, z]; const l = Math.hypot(...n); N.push(n[0] / l, n[1] / l, n[2] / l); U.push(s / seg, t); } }
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + seg + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const vd = new VertexData(); vd.positions = P; vd.normals = N; vd.uvs = U; vd.indices = I;
  const m = new Mesh(name, scene); vd.applyToMesh(m, false); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; return m;
}
export function quadMesh(scene, name) {
  const vd = new VertexData(); vd.positions = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]; vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; vd.indices = [0, 1, 2, 0, 2, 3]; vd.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
  const m = new Mesh(name, scene); vd.applyToMesh(m, false); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; return m;
}
// thin-instance helper: matrix + bcol buffers, n instances
export function instanced(mesh, n) {
  mesh._mat = new Float32Array(n * 16); mesh._col = new Float32Array(n * 4);
  mesh.thinInstanceSetBuffer('matrix', mesh._mat, 16, false); mesh.thinInstanceSetBuffer('bcol', mesh._col, 4, false);
  mesh.thinInstanceCount = n; mesh.flush = () => { mesh.thinInstanceBufferUpdated('matrix'); mesh.thinInstanceBufferUpdated('bcol'); };
  return mesh;
}
