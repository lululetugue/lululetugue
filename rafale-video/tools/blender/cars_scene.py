"""N°05 · the other cars and the track, in the same black studio as the GT3 RS (tools/blender/gt3_scene.py).

Models (assets/gt3/, not in git — see gt3/CREDITS.md): corvette.glb, mustang.glb, f1.glb, engine.glb.
Each model is normalised: real length, long axis on Y with the front towards -Y, wheels on the floor.
The Nordschleife comes from OpenStreetMap (gt3/nordschleife.json, relation 38566, © OpenStreetMap contributors, ODbL).

usage: python tools/blender/cars_scene.py -- <shot> [--test] [--samples 16] [--res 720x1280] [--anchors]
       python tools/blender/cars_scene.py -- list
writes out/gt3_3d/<shot>/NNNN.png like gt3_scene.py
"""
import json, math, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gt3_scene as G          # parses the same command line (shot, --test, --samples, --res, --anchors…)
import bpy
from mathutils import Euler, Vector

ease, lerp, clamp, eout = G.ease, G.lerp, G.clamp, G.eout
ROOT, ASSET, OUT, FPS = G.ROOT, G.ASSET, G.OUT, G.FPS

# per model: file, real length (m), extra yaw (deg) so that the front ends up at -Y, paint materials, paint colour
# mats: material-name fragment -> overrides (color drops the texture; rough, metal, coat)
PAINT = dict(rough=0.3, coat=1.0)
MODELS = {
    "corvette": dict(file="corvette.glb", length=4.685, yaw=180, mats={"Paint_Material": dict(PAINT, color=(0.19, 0.003, 0.006))}),
    "mustang": dict(file="mustang.glb", length=4.90, yaw=0, mats={"Material.008": dict(PAINT, color=(0.07, 0.072, 0.08), metal=0.55),
                                                                  "Material.003": dict(PAINT, color=(0.07, 0.072, 0.08), metal=0.55)}),
    "f1": dict(file="f1.glb", length=5.60, yaw=180, mats={
        "Livery1Mtl": dict(PAINT, color=(0.85, 0.85, 0.86)), "Meshpart1Mtl": dict(PAINT, color=(0.85, 0.85, 0.86)),
        "Wheeldecal1Mtl": dict(color=(0.025, 0.025, 0.027), rough=0.6, spec=0.12), "Wheeldecal2Mtl": dict(color=(0.03, 0.03, 0.032), rough=0.6, metal=0.0, spec=0.12),
        "Cover1Mtl": dict(color=(0.03, 0.03, 0.032), rough=0.5, spec=0.2), "Aero2Mtl": dict(color=(0.012, 0.012, 0.014), rough=0.32, coat=0.6),
        "Meshesmesh101Mtl": dict(color=(0.015, 0.015, 0.017), rough=0.4), "Aero1Mtl": dict(rough=0.4),
        "Meshesmcledgears": dict(color=(0.6, 0.01, 0.015), rough=0.35), "Part1Mtl": dict(color=(0.6, 0.01, 0.015), rough=0.35),
        "Led1Mtl": dict(rough=0.3), "Righthand1Mtl": dict(rough=0.6), "Rightupperarm1Mtl": dict(rough=0.6)}),
    "engine": dict(file="engine.glb", length=0.95, yaw=0, mats={}),
}


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def bbox(objs):
    mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
    for o in objs:
        for c in o.bound_box:
            p = o.matrix_world @ Vector(c); mn = Vector(map(min, mn, p)); mx = Vector(map(max, mx, p))
    return mn, mx


def load_model(key, yaw=None):
    """import, put everything under CAR, scale to the real length, front to -Y, wheels on the floor"""
    m = MODELS[key]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(ASSET / m["file"]))
    bpy.context.view_layer.update()
    car = bpy.data.objects.new("CAR", None); sc.collection.objects.link(car)
    tops = [o for o in sc.objects if o.parent is None and o is not car]
    for o in tops:
        mw = o.matrix_world.copy(); o.parent = car; o.matrix_world = mw
    bpy.context.view_layer.update()
    mn, mx = bbox(meshes())
    ext = mx - mn
    # long axis to Y
    if ext.x > ext.y:
        car.rotation_euler.z = math.radians(90)
    car.rotation_euler.z += math.radians(m["yaw"] if yaw is None else yaw)
    bpy.context.view_layer.update()
    mn, mx = bbox(meshes()); s = m["length"] / (mx.y - mn.y)
    car.scale = (s, s, s)
    bpy.context.view_layer.update()
    mn, mx = bbox(meshes())
    c = (mn + mx) / 2
    car.location -= Vector((c.x, c.y, mn.z + 0.075))
    bpy.context.view_layer.update()
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        b = mat.node_tree.nodes.get("Principled BSDF")
        if not b:
            continue
        for frag, ov in m["mats"].items():
            if frag not in mat.name:
                continue
            if "color" in ov:          # the texture (if any) is dropped for a flat colour
                for l in list(b.inputs["Base Color"].links):
                    mat.node_tree.links.remove(l)
                b.inputs["Base Color"].default_value = (*ov["color"], 1)
            if "rough" in ov:
                for l in list(b.inputs["Roughness"].links):
                    mat.node_tree.links.remove(l)
                b.inputs["Roughness"].default_value = ov["rough"]
            if "metal" in ov:
                for l in list(b.inputs["Metallic"].links):
                    mat.node_tree.links.remove(l)
                b.inputs["Metallic"].default_value = ov["metal"]
            if "spec" in ov:
                b.inputs["Specular IOR Level"].default_value = ov["spec"]
            if "coat" in ov:
                b.inputs["Coat Weight"].default_value = ov["coat"]; b.inputs["Coat Roughness"].default_value = 0.03
    return sc, car


def rig_wheels(car):
    """find the wheel parts (tyre + rim + disc) by shape and position, put them on 4 spinning pivots"""
    bpy.context.view_layer.update()
    mn, mx = bbox(meshes())
    cands = []
    for o in meshes():
        a, b = bbox([o]); d = b - a; c = (a + b) / 2
        if d.x < 0.5 and 0.35 < d.z < 0.9 and abs(d.y - d.z) < 0.2 and abs(c.x) > 0.45 and c.z < 0.55:
            cands.append((o, c))
    piv = {}
    for o, c in cands:
        tag = ("F" if c.y < 0 else "R") + ("L" if c.x > 0 else "R")
        piv.setdefault(tag, []).append((o, c))
    out = {}
    for tag, lst in piv.items():
        cx = sum(c.x for _, c in lst) / len(lst); cy = sum(c.y for _, c in lst) / len(lst)
        cz = sum(c.z for _, c in lst) / len(lst)
        e = bpy.data.objects.new("WHEEL_" + tag, None); bpy.context.scene.collection.objects.link(e)
        e.location = (cx, cy, cz); e.parent = car; e.matrix_parent_inverse = car.matrix_world.inverted()
        bpy.context.view_layer.update()
        for o, _ in lst:
            mw = o.matrix_world.copy(); o.parent = e; o.matrix_world = mw
        out[tag] = e
    print("wheels", {k: len(v) for k, v in piv.items()})
    return out


def rubber_tyres(fragment):
    """some models carry the tyres inside the body mesh: split that mesh in loose parts, paint the
    wheel-shaped ones (round, ~0.5-0.8 m, outboard) as rubber"""
    rub = bpy.data.materials.new("rubber"); rub.use_nodes = True
    b = rub.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (0.02, 0.02, 0.022, 1)
    b.inputs["Roughness"].default_value = 0.88
    objs = [o for o in meshes() if any(m and fragment in m.name for m in o.data.materials)]
    n = 0
    for o in objs:
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.separate(type="LOOSE"); bpy.ops.object.mode_set(mode="OBJECT")
        for part in list(bpy.context.selected_objects):
            a, c = bbox([part]); d = c - a; m = (a + c) / 2
            if d.x < 0.55 and 0.4 < d.z < 0.85 and abs(d.y - d.z) < 0.15 and abs(m.x) > 0.4:
                part.data.materials.clear(); part.data.materials.append(rub); n += 1
    print("rubber parts", n)


# ------------------------------------------------------------------------------------------- track
def build_track():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    d = json.loads((ROOT / "gt3" / "nordschleife.json").read_text())
    xy = d["xy"]
    xs = [p[0] for p in xy]; ys = [p[1] for p in xy]
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    k = 11.0 / max(max(xs) - min(xs), max(ys) - min(ys))      # the whole loop ~11 m across
    pts = [((x - cx) * k, (y - cy) * k) for x, y in xy]
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + math.dist(pts[i - 1], pts[i]))

    def curve(name, w, mat):
        cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
        sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
        for i, (x, y) in enumerate(pts):
            sp.points[i].co = (x, y, 0.0, 1)
        cu.bevel_mode = "PROFILE"; cu.bevel_depth = w; cu.bevel_resolution = 2
        cu.use_fill_caps = True
        o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o)
        o.data.materials.append(mat); return o

    def emis(name, col, strength):
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = strength
        o = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(e.outputs[0], o.inputs[0]); return m

    ghost = curve("GHOST", 0.018, emis("ghost", (0.35, 0.35, 0.37), 0.35))
    ghost.location.z = 0.02
    line = curve("LINE", 0.034, emis("line", (1.0, 0.05, 0.04), 9.0))
    line.location.z = 0.04
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.15, location=(0, 0, 0.1)); dot = bpy.context.object; dot.name = "DOT"
    dot.data.materials.append(emis("dot", (1, 1, 1), 30.0))
    dl = bpy.data.lights.new("DOTL", "POINT"); dl.energy = 90; dl.color = (1, 0.85, 0.8); dl.shadow_soft_size = 0.05
    dlo = bpy.data.objects.new("DOTL", dl); sc.collection.objects.link(dlo)
    st = G.studio(sc)
    # the map: no studio lights (their reflections), a matte floor that only catches the glow of the line
    for n in ("TOP", "RIM_L", "RIM_R", "KEY", "BAY"):
        bpy.data.objects[n].data.energy = 0
    fb = bpy.data.materials["floor"].node_tree.nodes["Principled BSDF"]; fb.inputs["Roughness"].default_value = 0.55
    return dict(cam=st["cam"], cards=st["cards"], line=line, dot=dot, dotl=dlo, pts=pts, cum=cum, anchors={})


def track_at(R, p):
    """point at fraction p (0..1) of the lap"""
    pts, cum = R["pts"], R["cum"]; L = cum[-1] * (p % 1.0)
    i = max(1, min(len(cum) - 1, next((j for j, c in enumerate(cum) if c >= L), len(cum) - 1)))
    f = (L - cum[i - 1]) / max(1e-9, cum[i] - cum[i - 1])
    return Vector((lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f), 0.1))


# ------------------------------------------------------------------------------------------- poses
def cam_pose(R, s):
    cam = R["cam"]; cam.location = Vector(s["cam"])
    q = (Vector(s["look"]) - cam.location).to_track_quat("-Z", "Y")
    q = q @ Euler((0, 0, math.radians(s.get("croll", 0)))).to_quaternion()
    cam.rotation_euler = q.to_euler()
    cam.data.lens = s.get("lens", 40)
    cam.data.dof.focus_distance = (Vector(s.get("focus", s["look"])) - cam.location).length
    if "fstop" in s:
        cam.data.dof.aperture_fstop = s["fstop"]
    for c in R["cards"]:
        c.hide_render = True


def pose(R, t, s):
    cam_pose(R, s)
    for k, n, e in (("top", "TOP", 900), ("key", "KEY", 500), ("rim", "RIM_L", 1600), ("rim", "RIM_R", 1400)):
        if k in s and n in bpy.data.objects:
            bpy.data.objects[n].data.energy = e * s[k]
    if "env" in s:      # the HDRI that lights (and reflects in the floor); the camera still sees black
        for n in bpy.context.scene.world.node_tree.nodes:
            if n.type == "BACKGROUND" and n.inputs[0].links:
                n.inputs[1].default_value = 0.55 * s["env"]
    if "car" in R:
        R["car"].rotation_euler.z = R["yaw0"] + math.radians(s.get("yaw", 0))
    for tag, w in R.get("wheels", {}).items():
        w.rotation_euler.x = -s.get("spin", 0)
    if "line" in R:
        R["line"].data.bevel_factor_end = clamp(s.get("draw", 1.0), 0.0005, 1.0)
        p = s.get("dot")
        R["dot"].hide_render = p is None; R["dotl"].hide_render = p is None
        if p is not None:
            R["dot"].location = track_at(R, p); R["dotl"].location = R["dot"].location + Vector((0, 0, 0.25))


# ------------------------------------------------------------------------------------------- shots
def s_probe(t, d):
    return dict(cam=(4.2, -5.2, 1.6), look=(0, 0, 0.5), lens=32)

def s_cv_reveal(t, d):     # Corvette, low front 3/4, fast push-in (the 1,250 hp rival)
    u = t / d
    a = math.radians(lerp(-32, -18, ease(u)))
    r = lerp(6.6, 5.0, eout(u))
    return dict(cam=(r * math.sin(a), -r * math.cos(a), lerp(0.42, 0.6, u)), look=(0, -0.2, 0.5), lens=34,
                focus=(-0.6, -1.6, 0.5))

def s_cv_side(t, d):       # Corvette, rear 3/4 to side, slow orbit
    u = t / d
    a = math.radians(lerp(125, 95, ease(u)))
    return dict(cam=(5.6 * math.sin(a), -5.6 * math.cos(a), lerp(1.3, 0.9, u)), look=(0, 0.2, 0.55), lens=36)

def s_mu_reveal(t, d):     # Mustang GTD: front 3/4 orbit to the side, the wing
    u = t / d
    a = math.radians(lerp(-40, -100, ease(u)))
    return dict(cam=(6.0 * math.sin(a), -6.0 * math.cos(a), lerp(0.55, 1.1, u)), look=(0, lerp(-0.3, 0.4, u), 0.55),
                lens=34)

def s_f1(t, d):            # F1, low rear 3/4, the rear wing
    u = t / d
    a = math.radians(lerp(152, 138, u))
    return dict(cam=(9.5 * math.sin(a), -9.5 * math.cos(a), lerp(2.4, 2.1, u)), look=(0, 0.4, 0.4), lens=30, rim=0.35)

def s_engine(t, d):        # the flat-six alone, turning, push-in
    u = t / d
    return dict(cam=(lerp(1.5, 1.15, u), lerp(-1.95, -1.45, ease(u)), lerp(0.55, 0.48, u)), look=(0, 0, 0.3), lens=40,
                yaw=lerp(-25, 25, u), fstop=5.6, top=0.5, env=0.25, key=0.12)

def s_ring(t, d):          # the Nordschleife draws itself, the camera comes down from above
    u = t / d
    return dict(cam=(lerp(0.0, 5.5, ease(u)), lerp(-0.6, -12.5, ease(u)), lerp(21, 8.5, ease(u))), look=(0, lerp(0, 0.6, u), 0),
                lens=lerp(30, 32, u), draw=ease(clamp(t / (d * 0.62))), fstop=16)

def s_lap(t, d):           # the lap: a dot runs the 20.8 km while the timer counts (starts 0.97 s in, 1.3 s long)
    u = t / d
    p = ease(clamp((t - 1.03) / 1.3)) if t > 1.03 else 0.0
    return dict(cam=(lerp(-6.5, -3.5, u), lerp(-10.5, -11.5, u), lerp(9.5, 8.5, u)), look=(0, 0.3, 0), lens=31, draw=1.0,
                dot=p, fstop=16)

SHOTS = {"probe": (0.04, s_probe, None), "cv_reveal": (1.95, s_cv_reveal, "corvette"), "cv_side": (3.4, s_cv_side, "corvette"),
         "mu_reveal": (4.25, s_mu_reveal, "mustang"), "f1": (1.15, s_f1, "f1"), "engine": (2.6, s_engine, "engine"),
         "ring": (4.65, s_ring, "track"), "lap": (2.5, s_lap, "track")}


def build(model):
    if model == "track":
        return build_track()
    sc, car = load_model(model)
    wheels = rig_wheels(car) if model in ("corvette", "mustang") else {}
    st = G.studio(sc)
    return dict(car=car, yaw0=car.rotation_euler.z, wheels=wheels, cam=st["cam"], cards=st["cards"], anchors={})


if __name__ == "__main__":
    shot = G.SHOT
    if shot == "list":
        for k, (d, _, m) in SHOTS.items():
            print(f"{k:10s} {d:4.2f} s  {round(d * FPS)} frames  {m}")
        sys.exit()
    if shot.startswith("probe:"):          # probe:<model> renders one 3/4 view to out/gt3_3d/probe_<model>.png
        model = shot.split(":")[1]
        R = build(model); pose(R, 0, s_probe(0, 1))
        sc = bpy.context.scene; sc.render.filepath = str(OUT / f"probe_{model}.png")
        bpy.ops.render.render(write_still=True); sys.exit()
    d, fn, model = SHOTS[shot]
    R = build(model)
    sc = bpy.context.scene
    n = round(d * FPS)
    if G.ANCH:
        from bpy_extras.object_utils import world_to_camera_view
        res = {k: [] for k in R["anchors"]}
        for f in range(1, n + 1):
            t = (f - 1) / FPS; pose(R, t, fn(t, d)); bpy.context.view_layer.update()
            for k, e in R["anchors"].items():
                v = world_to_camera_view(sc, R["cam"], e.matrix_world.translation)
                res[k].append([round(v.x, 4), round(1 - v.y, 4), int(v.z > 0 and 0 <= v.x <= 1 and 0 <= v.y <= 1)])
        (OUT / shot).mkdir(parents=True, exist_ok=True)
        (OUT / shot / "anchors.json").write_text(json.dumps({"fps": FPS, "n": n, "anchors": res}))
        print("anchors", shot, n); sys.exit()
    frames = [1, max(1, n // 2), n] if G.TEST else range(max(1, G.FROM), min(n, G.TO) + 1)
    (OUT / shot).mkdir(parents=True, exist_ok=True)
    import time
    for f in frames:
        path = OUT / (f"test_{shot}_{f:04d}.png" if G.TEST else f"{shot}/{f:04d}.png")
        if path.exists() and not G.TEST:
            continue
        t = (f - 1) / FPS
        pose(R, t, fn(t, d)); bpy.context.view_layer.update()
        sc.render.filepath = str(path)
        t0 = time.time(); bpy.ops.render.render(write_still=True)
        print(f"{shot} {f}/{n} {time.time() - t0:.1f}s", flush=True)
