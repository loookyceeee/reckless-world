// GFX NEXT kit loader: one meshopt GLB (tools/blender/temple_kit.py -> tools/gfx/pack.mjs), objects named <piece>__<material>.
// Loaded once into an AssetContainer (not in the scene). Transforms are baked so every source mesh sits in GAME space
// (the Blender script authors in game coords; glTF root + 180deg Y turn undone here). build() clones what a venue needs,
// synchronously, so main.js's owned()/disposeOwned() tracks and frees it (LITE disposes interiors on exit).
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
// glTF loader + EXT_meshopt_compression + KHR_mesh_quantization are already registered by avatar3d.js (main bundle);
// importing '@babylonjs/loaders/glTF/2.0' here would pull every extension (OpenPBR, flow graph ...) into memory.

const cache = new Map();
export async function loadKit(scene, base, file) {
  if (cache.has(file)) return cache.get(file);
  const p = (async () => {
    MeshoptCompression.Configuration.decoder.url = base + 'models/meshopt_decoder.js';
    const c = await LoadAssetContainerAsync(base + 'gfx/models/' + file, scene, { pluginExtension: '.glb' });
    const pieces = {}; const ROT = Matrix.RotationY(Math.PI);
    for (const m of c.meshes) {
      if (!m.getTotalVertices || !m.getTotalVertices()) continue;
      const nm = (m.name || '').replace(/_primitive\d+$/, ''); const [piece, mat] = nm.split('__'); if (!mat) continue;
      m.computeWorldMatrix(true); const W = m.getWorldMatrix().clone(); m.parent = null; m.rotationQuaternion = null;
      m.position.setAll(0); m.rotation.setAll(0); m.scaling.setAll(1);
      m.bakeTransformIntoVertices(W.multiply(ROT)); m.refreshBoundingInfo();
      (pieces[piece] = pieces[piece] || []).push({ mesh: m, mat });
    }
    return { container: c, pieces };
  })();
  cache.set(file, p); return p;
}
