"""Preview stills of the jet: python tools/blender/still.py out_dir [w h samples]"""
import math, sys
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parent))
from rig import Rig, setup_render

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[1:]
out = Path(args[0]); out.mkdir(parents=True, exist_ok=True)
w, h, spp = (int(args[1]), int(args[2]), int(args[3])) if len(args) > 3 else (960, 540, 32)
bpy.ops.wm.open_mainfile(filepath=str(ROOT / "assets/rafale.blend"))
sc = setup_render(w, h, spp)
rig = Rig(sc)
def orbit(r, az, el, tg=(0, 0, 0)):
    a, e = math.radians(az), math.radians(el)
    return (tg[0] + r * math.cos(e) * math.cos(a), tg[1] + r * math.sin(e), tg[2] + r * math.cos(e) * math.sin(a))
views = {
    "front34": (orbit(24, 35, 12), (1, 0, 0), 32),
    "side": (orbit(26, 90, 4), (0, 0, 0), 32),
    "rear34": (orbit(22, 205, 10, (-5, 0, 0)), (-5, 0.3, 0), 32),
    "top": (orbit(30, 60, 58), (0, 0, 0), 32),
    "cockpit": (orbit(9.5, 40, 8, (4.4, 0.3, 0)), (4.4, 0.3, 0), 32),
    "below": (orbit(26, 120, -35), (0, 0, 0), 32),
}
only = set(args[4].split(",")) if len(args) > 4 else None
import time
for name, (pos, tg, fov) in views.items():
    if only and name not in only: continue
    rig.set_camera(pos, tg, fov, w=w, h=h)
    d = [pos[i] - tg[i] for i in range(3)]
    rig.set_lights((0.5, 0.8, 0.6), (-d[0], 0.4 * abs(d[1]) + 0.3, -d[2]), 5.5, 1.3, tg, burner=0.0, burner_pos=(-9.5, 0, 0), cam_pos=pos)
    import os
    if os.environ.get("NEUTRAL"):
        rig.key.data.color = (1, 1, 1); rig.key.data.energy = 3.5
        for s in rig.strips: s.data.color = (1, 1, 1)
    sc.render.filepath = str(out / f"{name}.png")
    t = time.time(); bpy.ops.render.render(write_still=True); print(name, f"{time.time()-t:.1f}s", flush=True)
