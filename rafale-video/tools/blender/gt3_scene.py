"""N°05 · Porsche 911 GT3 RS — studio renders with Blender (Cycles), shot by shot, frame by frame.

The car is a Sketchfab model (assets/gt3/gt3rs.glb, not in git — see gt3/CREDITS.md). Its parts are
separate, so the script rigs them on pivots: doors (with door glass, door panel and mirror), door glass
going down, front hood, engine lid (with the wing), the DRS flap, the four wheels, the ride height.
Tyre smoke is made of soft volumetric-looking cards (noise × radial fade), spawned at the contact patch.

usage: python tools/blender/gt3_scene.py <shot> [--test | --anchors] [--samples 16] [--res 720x1280] [--from N] [--to N]
       python tools/blender/gt3_scene.py list
writes out/gt3_3d/<shot>/0001.png … (resumes: frames already on disk are skipped);
--test renders 3 frames of the shot (start, middle, end) to out/gt3_3d/test_<shot>_*.png
"""
import math, os, random, sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
ASSET = ROOT / "assets" / "gt3"
OUT = ROOT / "out" / "gt3_3d"
FPS = 30

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
def opt(name, default):
    if name in argv:
        i = argv.index(name); v = argv[i + 1]; del argv[i:i + 2]; return v
    return default
SAMPLES = int(opt("--samples", "16"))
RES = [int(x) for x in opt("--res", "720x1280").split("x")]
FROM = int(opt("--from", "1")); TO = int(opt("--to", "100000"))
TEST = "--test" in argv
if TEST:
    argv.remove("--test")
ANCH = "--anchors" in argv
if ANCH:
    argv.remove("--anchors")
SHOT = argv[0] if argv else "list"

clamp = lambda x, a=0.0, b=1.0: min(b, max(a, x))
def ease(x):            # smooth in-out
    x = clamp(x); return x * x * (3 - 2 * x)
def eout(x):
    x = clamp(x); return 1 - (1 - x) ** 3
def ein(x):
    x = clamp(x); return x ** 3
def lerp(a, b, t):
    return a + (b - a) * t
def vlerp(a, b, t):
    return Vector(a).lerp(Vector(b), t)


# ------------------------------------------------------------------------------------------- scene
def studio(sc):
    """black studio shared by every car: HDRI light, dark backdrop, glossy floor fading out, red rims, smoke cards,
    camera, Cycles settings"""
    # --- studio: HDRI light, dark backdrop for the camera, glossy black floor, red rim lights
    w = bpy.data.worlds.new("studio"); sc.world = w; w.use_nodes = True; nt = w.node_tree
    env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(str(ASSET / "studio.hdr"))
    mp = nt.nodes.new("ShaderNodeMapping"); tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Generated"], mp.inputs[0]); nt.links.new(mp.outputs[0], env.inputs[0])
    mp.inputs["Rotation"].default_value[2] = math.radians(120)
    lit = nt.nodes.new("ShaderNodeBackground"); lit.inputs[1].default_value = 0.55
    nt.links.new(env.outputs[0], lit.inputs[0])
    dark = nt.nodes.new("ShaderNodeBackground"); dark.inputs[0].default_value = (0.004, 0.004, 0.005, 1)
    lp = nt.nodes.new("ShaderNodeLightPath"); mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(lit.outputs[0], mix.inputs[1]); nt.links.new(dark.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes["World Output"].inputs[0])
    for n in list(nt.nodes):
        if n.name == "Background":
            nt.nodes.remove(n)

    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -0.075)); fl = bpy.context.object; fl.name = "FLOOR"
    fm = bpy.data.materials.new("floor"); fm.use_nodes = True; fb = fm.node_tree.nodes["Principled BSDF"]
    fb.inputs["Base Color"].default_value = (0.012, 0.012, 0.014, 1); fb.inputs["Roughness"].default_value = 0.22
    # fade the floor into the black backdrop far from the car
    fnt = fm.node_tree; gr = fnt.nodes.new("ShaderNodeTexGradient"); gr.gradient_type = "SPHERICAL"
    tco = fnt.nodes.new("ShaderNodeTexCoord"); mpp = fnt.nodes.new("ShaderNodeMapping")
    mpp.inputs["Scale"].default_value = (1 / 14, 1 / 14, 1)
    fnt.links.new(tco.outputs["Object"], mpp.inputs[0]); fnt.links.new(mpp.outputs[0], gr.inputs[0])
    blk = fnt.nodes.new("ShaderNodeBsdfDiffuse"); blk.inputs[0].default_value = (0, 0, 0, 1)
    mx = fnt.nodes.new("ShaderNodeMixShader"); out = fnt.nodes["Material Output"]
    fnt.links.new(gr.outputs[0], mx.inputs[0]); fnt.links.new(blk.outputs[0], mx.inputs[1]); fnt.links.new(fb.outputs[0], mx.inputs[2])
    fnt.links.new(mx.outputs[0], out.inputs[0])
    fl.data.materials.append(fm)

    def area(name, loc, rot, size, color, energy, shape="RECTANGLE", sy=None):
        L = bpy.data.lights.new(name, "AREA"); L.shape = shape; L.size = size; L.size_y = sy or size
        L.color = color; L.energy = energy
        o = bpy.data.objects.new(name, L); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
        return o
    area("TOP", (0, 0, 4.2), (0, 0, 0), 5.0, (1, 1, 1), 900, sy=2.2)
    area("RIM_L", (3.6, 2.6, 1.1), (math.radians(80), 0, math.radians(125)), 3.0, (1, 0.05, 0.04), 1600, sy=0.35)
    area("RIM_R", (-3.6, -2.4, 1.1), (math.radians(80), 0, math.radians(-55)), 3.0, (1, 0.05, 0.04), 1400, sy=0.35)
    area("KEY", (-3.2, 3.0, 2.2), (math.radians(60), 0, math.radians(-135)), 2.0, (1, 0.97, 0.94), 500)
    bay = bpy.data.lights.new("BAY", "POINT"); bay.shadow_soft_size = 0.15; bay.color = (1, 0.93, 0.85); bay.energy = 0
    bayo = bpy.data.objects.new("BAY", bay); sc.collection.objects.link(bayo); bayo.location = (0, 1.95, 1.05)

    # --- tyre smoke cards (hidden until used)
    sm = bpy.data.materials.new("smoke"); sm.use_nodes = True; snt = sm.node_tree
    for n in list(snt.nodes):
        snt.nodes.remove(n)
    o_ = snt.nodes.new("ShaderNodeOutputMaterial"); mixs = snt.nodes.new("ShaderNodeMixShader")
    tr = snt.nodes.new("ShaderNodeBsdfTransparent"); em = snt.nodes.new("ShaderNodeBsdfDiffuse")
    em.inputs[0].default_value = (0.62, 0.62, 0.64, 1)
    emi = snt.nodes.new("ShaderNodeEmission"); emi.inputs[0].default_value = (0.55, 0.55, 0.58, 1)
    emi.inputs[1].default_value = 0.35
    adds = snt.nodes.new("ShaderNodeAddShader")
    snt.links.new(em.outputs[0], adds.inputs[0]); snt.links.new(emi.outputs[0], adds.inputs[1])
    tc2 = snt.nodes.new("ShaderNodeTexCoord"); oi = snt.nodes.new("ShaderNodeObjectInfo")
    nz = snt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 3.2; nz.inputs["Detail"].default_value = 6
    add = snt.nodes.new("ShaderNodeVectorMath"); add.operation = "ADD"
    snt.links.new(tc2.outputs["Generated"], add.inputs[0]); snt.links.new(oi.outputs["Random"], add.inputs[1])
    snt.links.new(add.outputs[0], nz.inputs["Vector"])
    rad = snt.nodes.new("ShaderNodeTexGradient"); rad.gradient_type = "SPHERICAL"
    mpr = snt.nodes.new("ShaderNodeMapping"); mpr.inputs["Location"].default_value = (-1, -1, -1)
    mpr.inputs["Scale"].default_value = (2, 2, 2)
    snt.links.new(tc2.outputs["Generated"], mpr.inputs[0]); snt.links.new(mpr.outputs[0], rad.inputs[0])
    m1 = snt.nodes.new("ShaderNodeMath"); m1.operation = "MULTIPLY"
    snt.links.new(rad.outputs[0], m1.inputs[0]); snt.links.new(nz.outputs[0], m1.inputs[1])
    cr = snt.nodes.new("ShaderNodeMapRange"); cr.inputs[1].default_value = 0.12; cr.inputs[2].default_value = 0.55
    snt.links.new(m1.outputs[0], cr.inputs[0])
    m2 = snt.nodes.new("ShaderNodeMath"); m2.operation = "MULTIPLY"      # × per-card opacity (object color alpha)
    snt.links.new(cr.outputs[0], m2.inputs[0]); snt.links.new(oi.outputs["Alpha"], m2.inputs[1])
    snt.links.new(m2.outputs[0], mixs.inputs[0]); snt.links.new(tr.outputs[0], mixs.inputs[1]); snt.links.new(adds.outputs[0], mixs.inputs[2])
    snt.links.new(mixs.outputs[0], o_.inputs[0])
    cards = []
    for i in range(70):
        bpy.ops.mesh.primitive_plane_add(size=1); c = bpy.context.object; c.name = f"SMOKE_{i:02d}"
        c.data.materials.append(sm); c.hide_render = True; c.visible_shadow = False
        cards.append(c)

    cam = bpy.data.cameras.new("cam"); cam.lens = 40; cam.sensor_fit = "VERTICAL"; cam.sensor_height = 36
    co = bpy.data.objects.new("CAM", cam); sc.collection.objects.link(co); sc.camera = co
    cam.dof.use_dof = True; cam.dof.aperture_fstop = 4.0

    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES
    sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.03
    sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
    sc.cycles.max_bounces = 6; sc.cycles.glossy_bounces = 3; sc.cycles.transmission_bounces = 4
    sc.cycles.transparent_max_bounces = 128; sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
    sc.render.use_persistent_data = True
    sc.render.resolution_x, sc.render.resolution_y = RES
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
    sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGB"
    return dict(cam=co, cards=cards, bay=bay)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(ASSET / "gt3rs.glb"))
    top = bpy.data.objects["RootNode_2"]
    groups = {o.name.replace("TwiXeR_992_", "").rsplit("_", 1)[0]: o for o in top.children}

    def grp(*keys):
        return [o for k, o in groups.items() if any(k.startswith(x) for x in keys)]

    def pivot(name, loc, parent=None):
        e = bpy.data.objects.new(name, None); sc.collection.objects.link(e)
        e.location = loc
        if parent:
            e.parent = parent; e.matrix_parent_inverse = parent.matrix_world.inverted()
        return e

    def attach(objs, piv):
        bpy.context.view_layer.update()
        for o in objs:
            mw = o.matrix_world.copy(); o.parent = piv; o.matrix_world = mw

    car = pivot("CAR", (0, 0, 0))                  # whole car: moves on the floor
    body = pivot("BODY", (0, 0, 0.3), car)          # everything but the wheels: ride height, roll, pitch
    bpy.context.view_layer.update()
    wheels = {}
    for tag, (x, y) in {"FL": (0.77, -1.165), "FR": (-0.77, -1.165), "RL": (0.77, 1.29), "RR": (-0.77, 1.29)}.items():
        wheels[tag] = pivot("WHEEL_" + tag, (x, y, 0.3), car)
    spin = [o for o in top.children if o.name.startswith("Object_4.") or "chrome_wheels" in o.name]
    for o in spin:
        c = o.matrix_world.translation
        tag = ("F" if c.y < 0 else "R") + ("L" if c.x > 0 else "R")
        attach([o], wheels[tag])
    rest = [o for o in top.children if o not in spin]
    attach(rest, body)

    door = {}
    for s, sx in (("L", 1), ("R", -1)):
        d = pivot("DOOR_" + s, (sx * 0.86, -0.62, 0.55), body)
        attach(grp(f"gt3rs_door_{s}", f"door_{s}_", f"doorpanel_{s}_", f"mirror_{s}"), d)
        g = pivot("GLASS_" + s, (sx * 0.66, 0.1, 1.0), d)
        attach(grp(f"doorglass_{s}_"), g)
        door[s] = (d, g)
    hood = pivot("HOOD", (0, -0.68, 0.88), body)
    attach(grp("gt3rs_carbon_hood"), hood)
    lid = pivot("LID", (0, 1.63, 0.99), body)
    attach(grp("gt3rs_tailgate", "gt3rs_carbon_Wing", "gt3rs_left_leg", "gt3rs_right_leg"), lid)
    # DRS: the upper element of the wing (carbon trailing plane), hinged at its leading edge
    wing = groups.get("gt3rs_carbon_Wing")
    flap = pivot("FLAP", (0, 2.14, 1.25), lid)
    attach([c for c in wing.children if any(m.name.startswith("TwiXeR_992_carbon_roof") for c2 in c.children_recursive
                                             if c2.type == "MESH" for m in c2.data.materials)], flap)

    # --- anchors for the on-screen annotations (rest positions, they follow their part)
    anchors = {}
    for name, par, loc in (("engine", body, (0, 1.92, 0.86)), ("door", door["L"][0], (0.92, -0.15, 0.62)),
                           ("wing", lid, (-0.55, 2.2, 1.3)), ("flap", flap, (0.3, 2.22, 1.29)),
                           ("louvres", body, (-0.78, -1.15, 0.78)), ("hood", hood, (0, -1.4, 0.86)),
                           ("tyre", wheels["RL"], (0.95, 1.29, 0.3))):
        anchors[name] = pivot("ANCHOR_" + name, loc, par)

    # --- materials: clear coat on the paint, slightly darker tyres
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        b = m.node_tree.nodes.get("Principled BSDF")
        if not b:
            continue
        if "carPaint" in m.name:
            b.inputs["Coat Weight"].default_value = 1.0
            b.inputs["Coat Roughness"].default_value = 0.03
            b.inputs["Roughness"].default_value = 0.32
        if "Scene_-_Root" in m.name:
            b.inputs["Roughness"].default_value = 0.85

    st = studio(sc)
    # lane markings (run shot): thin glowing dashes on the floor, hidden until used
    dm = bpy.data.materials.new("dash"); dm.use_nodes = True; dnt = dm.node_tree
    for nd in list(dnt.nodes):
        dnt.nodes.remove(nd)
    de = dnt.nodes.new("ShaderNodeEmission"); de.inputs[1].default_value = 2.2
    do = dnt.nodes.new("ShaderNodeOutputMaterial"); dnt.links.new(de.outputs[0], do.inputs[0])
    dashes = []
    for i in range(80):
        bpy.ops.mesh.primitive_plane_add(size=1); dsh = bpy.context.object; dsh.name = f"DASH_{i:02d}"
        dsh.scale = (0.1, 3.0, 1); dsh.data.materials.append(dm); dsh.hide_render = True; dsh.visible_shadow = False
        dashes.append((dsh, (-5.25, -1.75, 1.75, 5.25)[i % 4], (i // 4) * 6.0 + (i % 4) * 1.5))
    return dict(dashes=dashes, car=car, body=body, wheels=wheels, door=door, hood=hood, lid=lid, flap=flap, cam=st["cam"], cards=st["cards"], bay=st["bay"], anchors=anchors)


# ------------------------------------------------------------------------------------------- rig state
def pose(R, t, s):
    """s: dict of the state at time t (see SHOTS): car position/heading, doors, glass, hood, lid, flap,
    wheel spin angle, ride height drop, camera position/target/lens"""
    R["car"].location = Vector(s.get("car", (0, 0, 0)))
    R["car"].rotation_euler = Euler((0, 0, math.radians(s.get("yaw", 0))))
    R["body"].location = Vector((0, 0, 0.3 - s.get("drop", 0.0)))
    R["body"].rotation_euler = Euler((math.radians(s.get("pitch", 0)), math.radians(s.get("roll", 0)), 0))
    for side, sx in (("L", -1), ("R", 1)):
        d, g = R["door"][side]
        d.rotation_euler = Euler((0, 0, sx * math.radians(s.get("door", 0) * 62)))
        g.location = Vector(((-1 if side == "R" else 1) * 0.66, 0.1, 1.0 - 0.33 * s.get("glass", 0)))
    R["hood"].rotation_euler = Euler((-math.radians(s.get("hood", 0) * 48), 0, 0))
    R["lid"].rotation_euler = Euler((math.radians(s.get("lid", 0) * 55), 0, 0))
    R["bay"].energy = 120 * s.get("lid", 0)
    R["flap"].rotation_euler = Euler((math.radians(s.get("flap", 0) * 38), 0, 0))
    for tag, wpiv in R["wheels"].items():
        wpiv.rotation_euler = Euler((-s.get("spin", 0), 0, 0))
        if tag[0] == "F":
            wpiv.rotation_euler.z = math.radians(s.get("steer", 0))
    cam = R["cam"]; cam.location = Vector(s["cam"])
    q = (Vector(s["look"]) - cam.location).to_track_quat("-Z", "Y")
    q = q @ Euler((0, 0, math.radians(s.get("croll", 0)))).to_quaternion()
    cam.rotation_euler = q.to_euler()
    cam.data.lens = s.get("lens", 40)
    cam.data.dof.focus_distance = (Vector(s.get("focus", s["look"])) - cam.location).length
    # lane markings streaming past (the car stands still, the road moves)
    for dsh, x0, y0 in R["dashes"]:
        dsh.hide_render = "dash" not in s
        if "dash" in s:
            dsh.location = Vector((x0, (y0 + s["dash"]) % 120.0 - 60.0, -0.072))
    # smoke cards
    for c in R["cards"]:
        c.hide_render = True
    for i, (pos, size, alpha) in enumerate(s.get("smoke", [])[:len(R["cards"])]):
        c = R["cards"][i]; c.hide_render = False
        c.location = Vector(pos); c.scale = (size, size, size); c.color = (1, 1, 1, alpha)
        c.rotation_euler = (cam.location - c.location).to_track_quat("Z", "Y").to_euler()


def smoke(t, t0, rate, origins, car_dy, rnd_seed=1, life=1.6):
    """cards emitted at the rear contact patches since t0; they drift up/back, grow and fade"""
    out = []
    rnd = random.Random(rnd_seed)
    n = int(max(0, t - t0) * rate)
    for k in range(n):
        te = t0 + k / rate; age = t - te
        if age > life:
            continue
        ox, oy = origins[k % len(origins)]
        jx, jy, jz = rnd.uniform(-0.15, 0.15), rnd.uniform(-0.1, 0.2), rnd.uniform(0, 0.1)
        y0 = oy + car_dy(te)                      # where the tyre was when the card was emitted
        p = (ox + jx + (0.55 if ox > 0 else -0.55) * age, y0 + jy + 0.35 * age, 0.2 + jz + 0.45 * age)
        size = 0.5 + 1.25 * age
        a = 0.32 * clamp(age / 0.12) * (1 - age / life) ** 1.4
        p = (p[0], p[1], max(p[2], 0.47 * size))      # never cut by the floor
        out.append((p, size, a))
    return out[-70:]


# ------------------------------------------------------------------------------------------- shots
# each shot: (duration in s, function t -> state). The car faces -Y. Lengths follow gt3/audio/timeline.json.
REAR = [(0.77, 1.29), (-0.77, 1.29)]

def s_hook(t, d):          # reveal: low front 3/4, slow push-in and orbit, light on the paint
    u = t / d
    a = math.radians(lerp(28, 44, ease(u)))
    r = lerp(6.4, 5.3, ease(u))
    return dict(cam=(r * math.sin(a), -r * math.cos(a), lerp(0.55, 0.75, u)), look=(0, 0.15, 0.55), lens=38,
                focus=(0.5, -1.4, 0.6))

def s_gagne(t, d):         # launch with wheelspin: rear 3/4, the car pulls away, smoke from the rear tyres
    ta = 0.35
    dy = lambda tt: -0.5 * 9.0 * max(0, tt - ta) ** 2
    st = dict(car=(0, dy(t), 0), spin=t * 38 + max(0, t - ta) * 12, pitch=-1.2 * eout((t - ta) / 0.4),
              cam=(4.6, 4.4, 0.6), look=(0, max(-6.0, 0.8 + 0.5 * dy(t)), 0.55), lens=30,
              focus=(0, 0.6 + dy(t), 0.55))
    st["smoke"] = smoke(t, 0.0, 34, REAR, dy, life=1.7)
    return st

def s_nom(t, d):           # side profile, tracking; the left door opens and its glass goes down
    u = t / d
    x = lerp(5.4, 4.9, u)
    return dict(cam=(x, lerp(1.6, -1.2, ease(u)), 0.95), look=(0, lerp(0.9, -0.5, ease(u)), 0.62), lens=30,
                door=ease((t - 0.5) / 1.2), glass=ease((t - 1.4) / 0.9), focus=(0.9, 0, 0.7))

def s_moteur(t, d):        # rear, engine lid (with the wing) lifts, push-in on the flat-six
    u = t / d
    return dict(cam=(lerp(1.9, 0.9, ease(u)), lerp(5.6, 4.0, ease(u)), lerp(1.9, 2.3, u)),
                look=(0, 1.6, lerp(0.8, 0.55, ease(u))), lens=34, lid=ease((t - 0.25) / 1.1), focus=(0, 1.7, 0.5))

def s_air(t, d):           # orbit from front 3/4 to rear 3/4, high, then the car squats (downforce)
    u = t / d
    a = math.radians(lerp(-35, -150, ease(u)))
    r = 6.0
    return dict(cam=(r * math.sin(a), -r * math.cos(a), lerp(2.4, 1.4, u)),
                look=(0, lerp(-0.3, 0.8, u), 0.55), lens=36, drop=0.035 * ease((t - (d - 1.5)) / 0.5))

def s_drs(t, d):           # the wing, close: the flap opens
    u = t / d
    return dict(cam=(lerp(2.1, 1.4, u), lerp(3.6, 3.3, u), lerp(1.05, 1.15, u)), look=(0.1, 2.0, 1.16), lens=44, croll=lerp(7, 4, u),
                flap=ease((t - 1.75) / 0.35), focus=(0.4, 2.1, 1.28))

def s_run(t, d):           # "kit Manthey": flat out, low front 3/4 tracking shot, wheels spinning, the road streams past
    u = t / d
    a = math.radians(lerp(-28, -48, ease(u)))
    r = lerp(5.6, 5.0, u)
    return dict(cam=(r * math.sin(a), -r * math.cos(a), 0.5 + 0.02 * math.sin(t * 31)), look=(0, 0.2, 0.5), lens=30,
                spin=t * 95, dash=t * 40.0, pitch=0.25 * math.sin(t * 9), roll=0.3 * math.sin(t * 7), drop=0.012,
                focus=(0.5, -1.2, 0.5))

def s_serie(t, d):         # rear 3/4, wing, slow orbit
    u = t / d
    a = math.radians(lerp(140, 160, u))
    return dict(cam=(5.2 * math.sin(a), -5.2 * math.cos(a), 1.05), look=(0, 0.6, 0.6), lens=36)

def s_fin(t, d):           # finale: both doors open, front hood up, turntable
    u = t / d
    a = math.radians(lerp(35, 95, ease(u)))
    return dict(cam=(6.0 * math.sin(a), -6.0 * math.cos(a), lerp(1.2, 0.8, u)), look=(0, -0.1, 0.6), lens=34,
                door=ease((t - 0.3) / 1.2), glass=ease((t - 0.3) / 1.2), hood=ease((t - 1.0) / 1.2))

SHOTS = {"hook": (1.6, s_hook), "gagne": (2.2, s_gagne), "nom": (3.2, s_nom), "moteur": (3.8, s_moteur),
         "air": (7.0, s_air), "drs": (2.8, s_drs), "serie": (2.1, s_serie), "run": (1.8, s_run), "fin": (3.0, s_fin)}


if __name__ == "__main__":
    if SHOT == "list":
        for k, (d, _) in SHOTS.items():
            print(f"{k:8s} {d:4.1f} s  {round(d * FPS)} frames")
        sys.exit()
    d, fn = SHOTS[SHOT]
    R = build()
    sc = bpy.context.scene
    n = round(d * FPS)
    if ANCH:     # screen positions of the anchors, every frame: out/gt3_3d/<shot>/anchors.json (x, y from top-left, 0..1)
        import json
        from bpy_extras.object_utils import world_to_camera_view
        res = {k: [] for k in R["anchors"]}
        for f in range(1, n + 1):
            t = (f - 1) / FPS
            pose(R, t, fn(t, d)); bpy.context.view_layer.update()
            for k, e in R["anchors"].items():
                v = world_to_camera_view(sc, R["cam"], e.matrix_world.translation)
                res[k].append([round(v.x, 4), round(1 - v.y, 4), int(v.z > 0 and 0 <= v.x <= 1 and 0 <= v.y <= 1)])
        (OUT / SHOT).mkdir(parents=True, exist_ok=True)
        (OUT / SHOT / "anchors.json").write_text(json.dumps({"fps": FPS, "n": n, "anchors": res}))
        print("anchors", SHOT, n); sys.exit()
    frames = [1, n // 2, n] if TEST else range(max(1, FROM), min(n, TO) + 1)
    (OUT / SHOT).mkdir(parents=True, exist_ok=True)
    import time
    for f in frames:
        path = OUT / (f"test_{SHOT}_{f:04d}.png" if TEST else f"{SHOT}/{f:04d}.png")
        if path.exists() and not TEST:
            continue
        t = (f - 1) / FPS
        pose(R, t, fn(t, d))
        bpy.context.view_layer.update()
        sc.render.filepath = str(path)
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"{SHOT} {f}/{n} {time.time() - t0:.1f}s", flush=True)
