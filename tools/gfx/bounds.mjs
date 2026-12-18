import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { getBounds } from '@gltf-transform/core';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const fs = await import('fs');
const doc = await io.readBinary(new Uint8Array(fs.readFileSync('public/gfx/models/temple_kit.glb.json')));
const B = {};
for (const n of doc.getRoot().listNodes()) { if (!n.getMesh()) continue; const [p] = n.getName().split('__'); const b = getBounds(n);
  const o = B[p] || (B[p] = { min: [1e9,1e9,1e9], max: [-1e9,-1e9,-1e9], mats: [] }); for (let i=0;i<3;i++){o.min[i]=Math.min(o.min[i],b.min[i]);o.max[i]=Math.max(o.max[i],b.max[i]);} o.mats.push(n.getName().split('__')[1]); }
// raw glTF coords (Y up). Game coords: X = -gx?  see kit.js: after the runtime bake, game = (gx, gy, gz) mirrored as documented
for (const [k,o] of Object.entries(B)) console.log(k.padEnd(13), 'x', o.min[0].toFixed(2), o.max[0].toFixed(2), ' y', o.min[1].toFixed(2), o.max[1].toFixed(2), ' z', o.min[2].toFixed(2), o.max[2].toFixed(2), o.mats.join(','));
