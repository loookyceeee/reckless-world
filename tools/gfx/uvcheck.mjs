import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.readBinary(new Uint8Array(fs.readFileSync('public/gfx/models/temple_kit.glb.json')));
for (const n of doc.getRoot().listNodes()) { if (!/ledFrame__|glass_east|floor__|column__stone_pale/.test(n.getName())) continue; const p = n.getMesh().listPrimitives()[0]; const uv = p.getAttribute('TEXCOORD_0');
  if (!uv) { console.log(n.getName(), 'NO UV'); continue; } let mn = [1e9, 1e9], mx = [-1e9, -1e9]; const e = []; for (let i = 0; i < uv.getCount(); i++) { uv.getElement(i, e); for (let k = 0; k < 2; k++) { mn[k] = Math.min(mn[k], e[k]); mx[k] = Math.max(mx[k], e[k]); } }
  console.log(n.getName(), uv.getNormalized(), uv.getComponentType(), mn.map(v => v.toFixed(2)), mx.map(v => v.toFixed(2))); }
