set -e
python3 build.py male female >/dev/null 2>&1
python3 hooddown.py male female
python3 band.py male female
python3 skin.py male female >/tmp/skin.log
python3 finalize.py | tail -1
python3 qa_pairs.py /workspace/reckless-world/selector-refmatch/repo/selector/refmatch NEW /workspace/reckless-world/selector-refmatch/qa_pairs.json | grep pairs
