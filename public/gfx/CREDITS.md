# GFX NEXT asset credits (only loaded with ?gfx=next)

All third-party assets below are free for commercial use. No brand logos, operator marks or sectarian imagery are used.

## Textures (CC0 1.0, Poly Haven, https://polyhaven.com)
Downloaded as 2K/1K JPG (diffuse, normal GL, ARM), repacked to KTX2 (UASTC/ETC1S) per tier by tools/gfx/tex.sh.
- red_sandstone_wall: https://polyhaven.com/a/red_sandstone_wall
- old_sandstone_02: https://polyhaven.com/a/old_sandstone_02
- slab_tiles: https://polyhaven.com/a/slab_tiles
- dark_wooden_planks: https://polyhaven.com/a/dark_wooden_planks
- rough_wood: https://polyhaven.com/a/rough_wood

## Models
- temple_kit.glb.json: original work, modelled procedurally for RECKLESS WORLD (tools/blender/temple_kit.py), meshopt-packed by tools/gfx/pack.mjs. Columns, arcade, roof, lancet and Catherine-wheel windows, stage, booth, unbranded DJ decks/mixer, truss, moving heads, strobes, lasers, CO2 jets, PA. All fixture and DJ gear likenesses are generic and unbranded.

## Code / runtime
- Babylon.js 9 (Apache-2.0), including the KTX2 decoder and Basis/UASTC transcoders self-hosted in public/gfx/ktx2 (Apache-2.0, Binomial / Khronos).
- meshoptimizer decoder (MIT, Arseny Kapoulkine), already shipped in public/models.

## Characters / crowd
Unchanged from the live game (RECKLESS WORLD avatars; Quaternius Universal Animation Library, CC0). No Mixamo.

## Audio (GFX NEXT mix-driven lights)
- audio/rw_test_loop_128.mp3: original work made for RECKLESS WORLD, synthesised from scratch by tools/gfx/make_test_loop.py (no samples), released CC0 1.0. A 60 s, 128 BPM test loop (intro, groove, build, drop, groove) used only to test the light-show analyser with ?gfx=next&gfxmix=test.
- mix/: placeholder for Reckless Raves' own mix (mix.json, disabled by default). No copyrighted audio is hosted in this repo. The SoundCloud radio is embedded as before and is never analysed.
