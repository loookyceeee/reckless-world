// Re-skin G_tee / G_teeD from Body weights (they shipped on neutral_bone = rigid shell). Run from a folder with @gltf-transform/core+extensions, meshoptimizer, gl-matrix installed:
//   node fix_tee_skin.mjs public/models/avatar.glb.json out.glb
// Re-skin G_tee / G_teeD from Body (k=4 nearest body verts, inverse-distance blend) — they shipped on neutral_bone only (rigid shell -> "wing" sleeves).
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { mat4 } from 'gl-matrix';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [src, dst] = process.argv.slice(2); const doc = await io.read(src); const root = doc.getRoot();
const xf = (m, p) => [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12], m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13], m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
const nodes = root.listNodes();
const ibms = (skin) => { const A = skin.getInverseBindMatrices(); const out = []; const e = new Array(16); for (let i=0;i<A.getCount();i++){ A.getElement(i,e); out.push(Float32Array.from(e)); } return out; };
const jw = (skin) => skin.listJoints().map(j => Float32Array.from(j.getWorldMatrix()));
const skinM = (skin) => { const I = ibms(skin), W = jw(skin); return W.map((w,i) => { const o = mat4.create(); mat4.multiply(o, w, I[i]); return o; }); }; // per-joint pos_q -> rest world
const skinPos = (Ms, p, j, w) => { const o=[0,0,0]; for (let k=0;k<4;k++){ if (!w[k]) continue; const q = xf(Ms[j[k]], p); o[0]+=q[0]*w[k]; o[1]+=q[1]*w[k]; o[2]+=q[2]*w[k]; } return o; }; const body = nodes.find(n => n.getName() === 'Body');
const bSkin = body.getSkin(); const bJ = bSkin.listJoints();
const bp = body.getMesh().listPrimitives()[0]; const BP = bp.getAttribute('POSITION'), BJ = bp.getAttribute('JOINTS_0'), BW = bp.getAttribute('WEIGHTS_0');
const bMs = skinM(bSkin); const bn = BP.getCount(); const bpos = new Float32Array(bn*3); const bjs = [], bws = []; const t=[0,0,0], j=[0,0,0,0], w=[0,0,0,0];
const skipJ = new Set(['Head','neck_01'].map(n => bJ.findIndex(x => x.getName() === n)));
const keep = [];
for (let i=0;i<bn;i++){ BP.getElement(i,t); BJ.getElement(i,j); BW.getElement(i,w); const q = skinPos(bMs, t, j, w); bpos.set(q,i*3); bjs.push([...j]); bws.push([...w]); let bi=0; for(let k=1;k<4;k++) if(w[k]>w[bi]) bi=k; if (!skipJ.has(j[bi]) ) keep.push(i); }
// uniform grid for nearest search
const C = 0.04, grid = new Map(); const key = (x,y,z) => `${Math.floor(x/C)},${Math.floor(y/C)},${Math.floor(z/C)}`;
for (const i of keep) { const k = key(bpos[i*3],bpos[i*3+1],bpos[i*3+2]); (grid.get(k)||grid.set(k,[]).get(k)).push(i); }
const near = (p, K=4) => { for (let r=1;r<12;r++){ const cand=[]; const cx=Math.floor(p[0]/C), cy=Math.floor(p[1]/C), cz=Math.floor(p[2]/C);
  for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)for(let c=-r;c<=r;c++){ const L=grid.get(`${cx+a},${cy+b},${cz+c}`); if(L) for(const i of L){ const dx=bpos[i*3]-p[0],dy=bpos[i*3+1]-p[1],dz=bpos[i*3+2]-p[2]; cand.push([dx*dx+dy*dy+dz*dz,i]); } }
  if (cand.length>=K){ cand.sort((x,y)=>x[0]-y[0]); return cand.slice(0,K); } } return []; };
for (const n of nodes.filter(n => /^G_tee(D)?$/.test(n.getName()))) {
  const skin0 = n.getSkin(); const tJ = skin0.listJoints(); const map = bJ.map(bj => tJ.indexOf(bj)); if (map.some(x => x < 0)) throw new Error('joint lists differ');
  const tMs = skinM(skin0); const nb0 = tJ.findIndex(x => x.getName() === 'neutral_bone'); const Mq = tMs[nb0]; // the tee's quantized pos -> rest world (all verts on neutral_bone)
  // new skin for this tee: same joints, IBM_j = inv(JointWorld_j) * Mq, so any joint maps pos_q to the same rest-world point
  const skin = doc.createSkin(n.getName() + '-skin'); tJ.forEach(x => skin.addJoint(x)); if (skin0.getSkeleton()) skin.setSkeleton(skin0.getSkeleton());
  const ib = new Float32Array(tJ.length*16); tJ.forEach((x,i) => { const inv = mat4.create(); mat4.invert(inv, Float32Array.from(x.getWorldMatrix())); const o = mat4.create(); mat4.multiply(o, inv, Mq); ib.set(o, i*16); });
  skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ib).setBuffer(root.listBuffers()[0])); n.setSkin(skin);
  const m = Mq;
  for (const prim of n.getMesh().listPrimitives()) { const P = prim.getAttribute('POSITION'); const cnt = P.getCount();
    const J = doc.createAccessor().setType('VEC4').setArray(tJ.length < 256 ? new Uint8Array(cnt*4) : new Uint16Array(cnt*4)).setBuffer(root.listBuffers()[0]);
    const W = doc.createAccessor().setType('VEC4').setArray(new Uint8Array(cnt*4)).setNormalized(true).setBuffer(root.listBuffers()[0]);
    for (let i=0;i<cnt;i++){ P.getElement(i,t); const q = xf(m,t); const nb = near(q); const acc = new Map();
      let tot = 0; for (const [d2,bi] of nb){ const iw = 1/(Math.sqrt(d2)+1e-3); for (let k=0;k<4;k++){ const ww = bws[bi][k]*iw; if (ww<=0) continue; const jj = map[bjs[bi][k]]; acc.set(jj,(acc.get(jj)||0)+ww); tot+=ww; } }
      const top = [...acc.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4); const s = top.reduce((a,x)=>a+x[1],0)||1;
      J.setElement(i, [0,1,2,3].map(k => top[k] ? top[k][0] : 0)); { const q = [0,1,2,3].map(k => top[k] ? Math.round(top[k][1]/s*255) : 0); q[0] += 255 - q.reduce((a,b)=>a+b,0); W.setElement(i, q.map(v => v/255)); } }
    const oldJ = prim.getAttribute('JOINTS_0'), oldW = prim.getAttribute('WEIGHTS_0'); prim.setAttribute('JOINTS_0', J); prim.setAttribute('WEIGHTS_0', W);
    if (oldJ && oldJ.listParents().length <= 1) oldJ.dispose(); if (oldW && oldW.listParents().length <= 1) oldW.dispose();
    console.log('reskinned', n.getName(), cnt); } }
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc); console.log('wrote', dst);
