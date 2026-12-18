#!/usr/bin/env bash
# GFX NEXT texture pipeline: Poly Haven CC0 PBR sets (diff / nor_gl / arm) -> KTX2 per tier.
#   lite 512 (iPhone app), med 1024, high 2048.  albedo + ORM: ETC1S (BasisLZ); normal: ETC1S on lite/med, UASTC+zstd 1k on high.
# usage: tools/gfx/tex.sh <src_dir> <out_dir> id [id...]
set -euo pipefail
K=${KTX_HOME:-/workspace/tools/ktx/KTX-Software-4.3.2-Linux-x86_64}; T="$K/bin/toktx"; export LD_LIBRARY_PATH="$K/lib:${LD_LIBRARY_PATH:-}"
SRC=$1; OUT=$2; shift 2; mkdir -p "$OUT"
for id in "$@"; do
  for tier in lite:512 med:1024 high:2048; do
    n=${tier%%:*}; s=${tier##*:}; src=2k
    [ "$s" -le 1024 ] && [ -f "$SRC/${id}_diff_1k.jpg" ] && src=1k
    "$T" --t2 --encode etc1s --clevel 2 --qlevel 160 --genmipmap --assign_oetf srgb --resize ${s}x${s} "$OUT/${id}_${n}_albedo.ktx2" "$SRC/${id}_diff_${src}.jpg"
    "$T" --t2 --encode etc1s --clevel 2 --qlevel 160 --genmipmap --assign_oetf linear --resize ${s}x${s} "$OUT/${id}_${n}_orm.ktx2" "$SRC/${id}_arm_${src}.jpg"
    if [ "$n" = high ]; then # UASTC + zstd at 1024 (2k UASTC normals are ~5 MB each: not worth the download)
      "$T" --t2 --encode uastc --uastc_quality 1 --zcmp 19 --genmipmap --assign_oetf linear --resize 1024x1024 "$OUT/${id}_${n}_normal.ktx2" "$SRC/${id}_nor_1k.jpg"
    else
      "$T" --t2 --encode etc1s --clevel 2 --qlevel 220 --genmipmap --assign_oetf linear --resize ${s}x${s} "$OUT/${id}_${n}_normal.ktx2" "$SRC/${id}_nor_${src}.jpg"
    fi
  done
  echo "ok $id"
done
