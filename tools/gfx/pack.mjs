// GFX NEXT model pipeline: glTF/GLB -> dedup, prune, weld, (optional simplify LODs), quantize, meshopt -> .glb.json
// (served as .json so Render brotli-compresses it, like the avatars). Textures are NOT embedded: the runtime applies the
// KTX2 PBR library by material name. Usage: node tools/gfx/pack.mjs in.glb public/gfx/models/out.glb.json
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
const [inp, out] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
// keepAttributes: the kit's materials carry no textures, so a default prune would drop TEXCOORD_0 (metre box-map UVs the
// runtime PBR library needs). UVs stay float: quantizing metre-range UVs needs a texture transform the kit has no textures for.
await doc.transform(dedup(), weld(), prune({ keepAttributes: true }), quantize({ quantizePosition: 14, quantizeNormal: 10, pattern: /^(POSITION|NORMAL)$/ }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const bin = await io.writeBinary(doc); fs.writeFileSync(out, bin);
const tris = doc.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices() ? p.getIndices().getCount() / 3 : 0), 0), 0);
console.log('packed', out, (bin.length / 1024).toFixed(0) + ' KB', doc.getRoot().listMeshes().length, 'meshes', Math.round(tris), 'tris');
