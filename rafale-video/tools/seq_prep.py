"""Prepare the Blender shots (tools/blender/gt3_scene.py) for the page.

- out/gt3_3d/<shot>/NNNN.png -> NNNN.jpg (quality 92, what the page loads)
- out/gt3_3d/<shot>/anchors.json (all shots) -> <proj>/anchors3d.js (window.ANCH3D, for the callouts)
- optional stills for the finale strobe: --still shot:frame:name ... -> <proj>/img/<name>.jpg at 1080x1920

usage: PROJ=gt3 python tools/seq_prep.py [--still hook:48:r3d_hook ...]
"""
import json, os, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PROJ = os.environ.get("PROJ", "gt3")
SRC = ROOT / "out" / f"{PROJ}_3d"

anch = {}
for d in sorted(p for p in SRC.iterdir() if p.is_dir()):
    a = d / "anchors.json"
    npng = len(list(d.glob("*.png")))
    anch[d.name] = json.loads(a.read_text()) if a.exists() else {"fps": 30, "n": npng, "anchors": {}}
    if not npng:
        del anch[d.name]
    n = 0
    for png in sorted(d.glob("*.png")):
        jpg = png.with_suffix(".jpg")
        if not jpg.exists() or jpg.stat().st_mtime < png.stat().st_mtime:
            Image.open(png).convert("RGB").save(jpg, quality=92)
            n += 1
    print(f"{d.name}: {len(list(d.glob('*.png')))} frames ({n} converted)")
(ROOT / PROJ / "anchors3d.js").write_text("window.ANCH3D = " + json.dumps(anch, separators=(",", ":")) + ";\n")

args = sys.argv[1:]
if "--still" in args:
    for spec in args[args.index("--still") + 1:]:
        shot, fr, name = spec.split(":")
        im = Image.open(SRC / shot / f"{int(fr):04d}.png").convert("RGB").resize((1080, 1920), Image.LANCZOS)
        im.save(ROOT / PROJ / "img" / f"{name}.jpg", quality=90)
        print("still", name)
