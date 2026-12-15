"""Render the Blender plates of the hero shots: one RGBA PNG per frame, from the states the page exports.

usage: python tools/blender/render_hero.py [first_frame last_frame] [--samples N] [--scale S]
reads out/hero_states.json (node tools/blender/states.mjs), writes out/hero/f_<frame>.png, skips frames
already rendered (so it can be stopped and resumed).

Conventions (see build_rafale.py): three.js coords (x fwd, y up, z right) -> Blender B(x,y,z) = (x,-z,y).
The jet's Euler angles use three.js order 'YZX' (matrix Ry Rz Rx); the camera looks at its target with
up = (sin roll, cos roll, 0); fov is vertical; cam.shift = three.js setViewOffset(-sx, -sy) in pixels.
"""
import json
import math
import sys
import time
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rig import Rig, setup_render  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
args = [a for a in sys.argv[1:]]
def opt(name, default):
    if name in args:
        k = args.index(name); v = args[k + 1]; del args[k:k + 2]; return type(default)(v)
    return default
SAMPLES = opt("--samples", 20)
SCALE = opt("--scale", 1.0)
data = json.loads((ROOT / "out/hero_states.json").read_text())
frames = data["frames"]
W, H, FPS = data["w"], data["h"], data["fps"]
lo, hi = (int(args[0]), int(args[1])) if len(args) >= 2 else (0, 10 ** 9)
OUT = ROOT / "out/hero"
OUT.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=str(ROOT / "assets/rafale.blend"))
sc = setup_render(int(W * SCALE), int(H * SCALE), SAMPLES)
sc.render.use_motion_blur = True
sc.render.motion_blur_shutter = 0.45
if hasattr(sc.render, "motion_blur_position"):
    sc.render.motion_blur_position = "CENTER"
rig = Rig(sc)
cam = rig.cam
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 24.0

C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))     # three -> blender
CT = C.transposed()
Bv = lambda a: Vector((a[0], -a[2], a[1]))

pivot = bpy.data.objects["rafale"]
model = bpy.data.objects["model"]
pivot.rotation_mode = "QUATERNION"
hinges = {o.name: o.matrix_basis.copy() for o in bpy.data.objects if o.name.startswith("hinge_")}
fans = [o for o in bpy.data.objects if o.name.startswith("xr_fan_")]
xr_roots = {"engine": [o for o in bpy.data.objects if o.name.startswith("xray_engine_")], "radar": [bpy.data.objects["xray_radar"]]}

def descendants(o):
    out = []
    for c in o.children:
        out.append(c); out += descendants(c)
    return out
xr_objs = {k: sum((descendants(r) for r in v), []) for k, v in xr_roots.items()}
xr_objs["radar"].append(bpy.data.objects["xr_radar_bay"])

decals = [o for o in bpy.data.objects if o.name.startswith("decal_") or any(m and m.name.startswith("decal_") for m in getattr(o.data, "materials", []) or [])]
value_nodes = {"xray": [], "xradar": []}
burner_nodes = []
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    for n in m.node_tree.nodes:
        if n.name in value_nodes and n.type == "VALUE":
            value_nodes[n.name].append(n)
        if n.name == "burner":
            burner_nodes.append(n)


def jet_matrix(st):
    rx, ry, rz = st["jet"]["rot"]
    R3 = Matrix.Rotation(ry, 3, "Y") @ Matrix.Rotation(rz, 3, "Z") @ Matrix.Rotation(rx, 3, "X")
    return (C @ R3 @ CT), Bv(st["jet"]["pos"])


def cam_matrix(c):
    pos, tg, roll = Vector(c["pos"]), Vector(c["target"]), c.get("roll") or 0.0
    z = (pos - tg).normalized()
    up = Vector((math.sin(roll), math.cos(roll), 0.0))
    x = up.cross(z)
    if x.length < 1e-6:
        x = Vector((1, 0, 0)).cross(z)
    x.normalize()
    y = z.cross(x)
    R3 = Matrix((x, y, z)).transposed()
    return C @ R3, Bv(c["pos"])


def pose(st, frame):
    R, p = jet_matrix(st)
    pivot.location = p
    pivot.rotation_quaternion = R.to_quaternion()
    pivot.keyframe_insert("location", frame=frame); pivot.keyframe_insert("rotation_quaternion", frame=frame)
    Rc, pc = cam_matrix(st["cam"])
    cam.location = pc
    cam.rotation_mode = "QUATERNION"
    cam.rotation_quaternion = Rc.to_quaternion()
    cam.keyframe_insert("location", frame=frame); cam.keyframe_insert("rotation_quaternion", frame=frame)


def surfaces(prev, st, nxt, frame):
    """elevons / canards deflect with the roll and pitch rates (finite differences between frames)"""
    dt = 2.0 / FPS
    p = (nxt["jet"]["rot"][0] - prev["jet"]["rot"][0]) / dt     # roll rate
    q = (nxt["jet"]["rot"][2] - prev["jet"]["rot"][2]) / dt     # pitch rate
    t = st["t"]
    idle = 0.03 * math.sin(t * 2.7)
    clampv = lambda v: max(-0.42, min(0.42, v))
    for name, base in hinges.items():
        if "elevon" in name:
            side = 1 if "_R" in name else -1
            a = clampv(side * 0.11 * p - 0.25 * q + idle)
        else:  # canards
            a = clampv(-0.35 * q + 0.6 * idle)
        ob = bpy.data.objects[name]
        ob.matrix_basis = base @ Matrix.Rotation(a, 4, "X")
        ob.keyframe_insert("rotation_euler", frame=frame); ob.keyframe_insert("location", frame=frame)


def same_shot(a, b):
    return a["shot"] == b["shot"] and abs(a["i"] - b["i"]) == 1


by_i = {f["i"]: f for f in frames}
todo = [f for f in frames if lo <= f["i"] <= hi and not (OUT / f"f_{f['i']:05d}.png").exists()]
print(f"{len(todo)} frames to render at {sc.render.resolution_x}x{sc.render.resolution_y}, {SAMPLES} spp", flush=True)
t_start = time.time()
for n, st in enumerate(todo):
    i = st["i"]
    prev = by_i.get(i - 1, st); prev = prev if same_shot(prev, st) else st
    nxt = by_i.get(i + 1, st); nxt = nxt if same_shot(nxt, st) else st
    for ob in [pivot, cam] + [bpy.data.objects[n_] for n_ in hinges]:
        ob.animation_data_clear()
    # three keys (previous, current, next frame) give Cycles real motion blur
    for f, s in ((i - 1, prev), (i, st), (i + 1, nxt)):
        pose(s, f)
        surfaces(by_i.get(s["i"] - 1, s) if same_shot(by_i.get(s["i"] - 1, s), s) else s, s,
                 by_i.get(s["i"] + 1, s) if same_shot(by_i.get(s["i"] + 1, s), s) else s, f)
    sc.frame_set(i)
    c = st["cam"]
    cam.data.angle_y = math.radians(c["fov"])
    sh = c.get("shift") or [0, 0]
    m = max(W, H)
    cam.data.shift_x = -sh[0] / m
    cam.data.shift_y = sh[1] / m
    # lights (three.js directions, scaled to Cycles units in rig.set_lights)
    Rj, pj = jet_matrix(st)
    burner_pos = (pj + Rj @ Bv((-2.5 - 7.6 + 7.6, 0, 0)))
    tg = st["jet"]["pos"]
    rig.set_lights(st["keyDir"], st["rimDir"], st.get("keyI", 5.5), st.get("rimI", 1.3), tg,
                   burner=st["burner"], sweep=st.get("sweep"), cam_pos=c["pos"])
    rig.burn.location = pj + Rj @ Vector((-3.0, 0, 0))
    for node in burner_nodes:
        node.inputs["Strength"].default_value = 3 + 30 * st["burner"]
    xe, xr = st["xrayEngine"], st["xrayRadar"]
    for node in value_nodes["xray"]:
        node.outputs[0].default_value = xe
    for node in value_nodes["xradar"]:
        node.outputs[0].default_value = xr
    for o in xr_objs["engine"]:
        o.hide_render = xe < 0.01
    for o in xr_objs["radar"]:
        o.hide_render = xr < 0.01
    for o in decals:   # markings would float in mid-air over the see-through skin
        o.hide_render = xe > 0.3
    sc.cycles.samples = SAMPLES * 2 if (xe > 0.01 or xr > 0.01) else SAMPLES
    for fan in fans:
        fan.rotation_euler[0] = st["t"] * 40
    sc.render.filepath = str(OUT / f"f_{i:05d}.png")
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    el = time.time() - t_start
    print(f"frame {i} ({st['shot']}) {time.time() - t0:.1f}s  [{n + 1}/{len(todo)}, eta {el / (n + 1) * (len(todo) - n - 1) / 60:.0f} min]", flush=True)
