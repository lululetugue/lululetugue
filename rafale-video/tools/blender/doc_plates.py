"""'Documentary' plates for the doc-style cut (src/doc.html): photographic stills of the jet, rendered in Cycles.

usage: python tools/blender/doc_plates.py [name ...] [--samples N=64] [--scale S=1.15] [--force]
writes out/doc/<name>.jpg (plates) and out/doc/<name>.png (transparent cut-outs for the red name cards).
Without names, renders every shot that is not on disk yet.

The page pushes slowly into each still (Ken Burns), so the stills are rendered a bit larger than 1080x1920.
Blender coordinates here (not the three.js ones): the jet's pivot 'rafale' is at the origin, nose towards +X,
left wing towards +Y, fin towards +Z; nozzle exits at x = -8.6.
"""
import math
import sys
import time
from pathlib import Path

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rig import setup_render  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
TEX = ROOT / "assets/tex"
args = sys.argv[1:]


def opt(name, default):
    if name in args:
        k = args.index(name); v = args[k + 1]; del args[k:k + 2]; return type(default)(v)
    return default


SAMPLES = opt("--samples", 64)
OUT = Path(opt("--out", str(ROOT / "out/doc")))
OUT.mkdir(parents=True, exist_ok=True)
SCALE = opt("--scale", 1.15)
FORCE = "--force" in args
args = [a for a in args if a != "--force"]
W, H = int(1080 * SCALE) // 2 * 2, int(1920 * SCALE) // 2 * 2

bpy.ops.wm.open_mainfile(filepath=str(ROOT / "assets/rafale.blend"))
sc = setup_render(W, H, SAMPLES)
sc.cycles.adaptive_threshold = 0.02
sc.cycles.diffuse_bounces = 3
sc.cycles.volume_bounces = 1
sc.view_settings.look = "AgX - Medium High Contrast"
world = sc.world
wnt = world.node_tree

jet = bpy.data.objects["rafale"]
jet.rotation_mode = "XYZ"
ALL = {o.name for o in bpy.data.objects}
XRAY = [o for o in bpy.data.objects if o.name.startswith(("xr_", "xray_"))]
for o in XRAY:
    o.hide_render = True
burner_nodes = [n for m in bpy.data.materials if m.node_tree for n in m.node_tree.nodes if n.name == "burner"]
xray_vals = {k: [n for m in bpy.data.materials if m.node_tree for n in m.node_tree.nodes
                 if n.name == k and n.type == "VALUE"] for k in ("xray", "xradar")}


def descendants(o):
    out = []
    for c in o.children:
        out += [c] + descendants(c)
    return out


JET_OBJS = [jet] + descendants(jet)


# ------------------------------------------------------------------ helpers
def mat(name, color, rough=0.5, metal=0.0, emit=None, estr=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = estr
    return m


def nodes(m):
    return m.node_tree.nodes, m.node_tree.links


ENV = bpy.data.collections.new("env")
sc.collection.children.link(ENV)


def put(ob, coll=None):
    (coll or ENV).objects.link(ob)
    return ob


def clear_env():
    for o in list(ENV.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for l in [o for o in bpy.data.objects if o.type == "LIGHT" and o.name not in ALL]:
        bpy.data.objects.remove(l, do_unlink=True)


def plane(name, size, loc=(0, 0, 0), m=None, cuts=0):
    me = bpy.data.meshes.new(name)
    s = size / 2
    me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    ob = put(bpy.data.objects.new(name, me))
    ob.location = loc
    if m:
        me.materials.append(m)
    if cuts:
        mod = ob.modifiers.new("sub", "SUBSURF"); mod.subdivision_type = "SIMPLE"; mod.levels = mod.render_levels = cuts
    return ob


def box(name, loc, dims, m=None):
    me = bpy.data.meshes.new(name)
    x, y, z = (d / 2 for d in dims)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me.from_pydata(v, [], f)
    ob = put(bpy.data.objects.new(name, me)); ob.location = loc
    if m:
        me.materials.append(m)
    return ob


def light(kind, name, loc, energy, color=(1, 1, 1), size=1.0, rot=None, target=None, spot=None):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy; ld.color = color
    if kind == "AREA":
        ld.size = size
    elif kind in ("POINT", "SPOT"):
        ld.shadow_soft_size = size
    elif kind == "SUN":
        ld.angle = math.radians(size)
    if spot:
        ld.spot_size = math.radians(spot[0]); ld.spot_blend = spot[1]
    ob = put(bpy.data.objects.new(name, ld)); ob.location = loc
    if target is not None:
        d = Vector(target) - Vector(loc)
        ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    elif rot:
        ob.rotation_euler = [math.radians(a) for a in rot]
    return ob


def sun_dir(el, az):
    """unit vector pointing at the sun (elevation, azimuth in degrees)"""
    e, a = math.radians(el), math.radians(az)
    return Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))


def sun(el, az, energy, color=(1, 1, 1), angle=1.0):
    d = sun_dir(el, az)
    ob = light("SUN", "sun", (0, 0, 50), energy, color, angle)
    ob.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    return ob


CAM = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(CAM)
sc.camera = CAM


def camera(pos, target, lens=50, roll=0.0, dof=None, shift=(0, 0)):
    CAM.location = pos
    d = Vector(target) - Vector(pos)
    q = d.to_track_quat("-Z", "Y")
    CAM.rotation_euler = q.to_euler()
    if roll:
        from mathutils import Quaternion
        CAM.rotation_euler = (q @ Quaternion((0, 0, 1), math.radians(roll))).to_euler()
    c = CAM.data
    c.lens = lens; c.sensor_fit = "AUTO"; c.sensor_width = 36
    c.clip_start = 0.1; c.clip_end = 60000
    c.shift_x, c.shift_y = shift
    c.dof.use_dof = dof is not None
    if dof:
        c.dof.focus_distance = (Vector(dof[0]) - Vector(pos)).length if not isinstance(dof[0], (int, float)) else dof[0]
        c.dof.aperture_fstop = dof[1]


def set_jet(loc=(0, 0, 0), rot=(0, 0, 0), burner=0.0, gear=False, xray=0.0, xradar=0.0, stores=True, visible=True, shadow=True):
    jet.location = loc if visible else (0, 0, -1e5)
    for o in JET_OBJS + GEAR:
        o.visible_shadow = shadow
    jet.rotation_euler = [math.radians(a) for a in rot]
    for n in burner_nodes:
        n.inputs["Strength"].default_value = 2 + 40 * burner
    for o in FLAMES:
        o.hide_render = burner < 0.3
        o.scale = (0.4 + 0.6 * burner, 1, 1)
    FLAME.node_tree.nodes["flame_str"].inputs[1].default_value = 9.0 * burner
    for o in GEAR:
        o.hide_render = not gear
    for k, v in (("xray", xray), ("xradar", xradar)):
        for n in xray_vals[k]:
            n.outputs[0].default_value = v
    for o in XRAY:
        o.hide_render = True
    if xray:
        for o in XRAY:
            if o.name.startswith(("xr_case", "xr_stage", "xr_shaft", "xr_combustor", "xr_blade", "xray_engine", "xr_fan")):
                o.hide_render = False
    if xradar:
        for o in XRAY:
            if "radar" in o.name or o.name.startswith(("xr_tile", "xr_ant")):
                o.hide_render = False
    for o in JET_OBJS:
        if o.name.startswith(("decal_",)) or (o.type == "MESH" and o.data.materials and o.data.materials[0] and o.data.materials[0].name.startswith("decal_")):
            o.hide_render = xray > 0.3
    for o in JET_OBJS:
        if o.name.startswith(("missile", "pylon", "tank")):
            o.hide_render = not stores


# ------------------------------------------------------------------ landing gear (only for ground shots)
def tube(name, p0, p1, r, m, parent):
    p0, p1 = Vector(p0), Vector(p1)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=r, depth=(p1 - p0).length)
    ob = bpy.context.object
    ob.name = name
    ob.location = (p0 + p1) / 2
    ob.rotation_euler = (p1 - p0).to_track_quat("Z", "Y").to_euler()
    ob.data.materials.append(m)
    for c in ob.users_collection:
        c.objects.unlink(ob)
    sc.collection.objects.link(ob)
    ob.parent = parent
    bpy.ops.object.shade_smooth() if False else None
    return ob


def wheel(name, c, r, w, m_tyre, m_hub, parent):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=w)
    t = bpy.context.object; t.name = name
    t.location = c; t.rotation_euler = (math.pi / 2, 0, 0)
    t.data.materials.append(m_tyre)
    bv = t.modifiers.new("b", "BEVEL"); bv.width = r * 0.35; bv.segments = 6
    for p in t.data.polygons:
        p.use_smooth = True
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r * 0.55, depth=w * 1.04)
    h = bpy.context.object; h.name = name + "_hub"; h.location = c; h.rotation_euler = (math.pi / 2, 0, 0)
    h.data.materials.append(m_hub)
    out = []
    for ob in (t, h):
        for col in ob.users_collection:
            col.objects.unlink(ob)
        sc.collection.objects.link(ob)
        ob.parent = parent
        out.append(ob)
    return out


GROUND_Z = -2.45
M_STRUT = mat("gear_strut", (0.55, 0.57, 0.6), 0.25, 1.0)
M_TYRE = mat("gear_tyre", (0.02, 0.02, 0.022), 0.75)
M_HUB = mat("gear_hub", (0.3, 0.31, 0.33), 0.35, 0.6)
M_DOOR = bpy.data.materials.get("paint") or M_HUB
GEAR = []
# nose gear: twin wheels under the cockpit
GEAR.append(tube("gear_nose", (4.9, 0, -0.75), (5.05, 0, GROUND_Z + 0.38), 0.07, M_STRUT, jet))
for y in (0.17, -0.17):
    GEAR += wheel(f"gear_nose_w{y}", (5.08, y, GROUND_Z + 0.33), 0.33, 0.18, M_TYRE, M_HUB, jet)
# main gear: under the fuselage sides, angled struts
for s in (1, -1):
    GEAR.append(tube(f"gear_main{s}", (-1.6, 1.05 * s, -0.8), (-1.75, 1.55 * s, GROUND_Z + 0.48), 0.1, M_STRUT, jet))
    GEAR.append(tube(f"gear_brace{s}", (-0.7, 0.9 * s, -0.75), (-1.7, 1.5 * s, GROUND_Z + 0.75), 0.05, M_STRUT, jet))
    GEAR += wheel(f"gear_main_w{s}", (-1.8, 1.62 * s, GROUND_Z + 0.45), 0.45, 0.28, M_TYRE, M_HUB, jet)
    GEAR.append(box(f"gear_door{s}", (-1.2, 1.05 * s, -1.25), (1.6, 0.03, 0.75), M_DOOR))
    GEAR[-1].rotation_euler = (math.radians(8 * s), 0, 0)
for o in GEAR:
    if o.name.startswith("gear_door"):
        ENV.objects.unlink(o); sc.collection.objects.link(o); o.parent = jet
    o.hide_render = True


# ------------------------------------------------------------------ afterburner flames (emissive, see-through cones)
def flame_mat():
    m = bpy.data.materials.new("flame")
    m.use_nodes = True
    nt, lk = nodes(m)
    for n in list(nt):
        if n.type != "OUTPUT_MATERIAL":
            nt.remove(n)
    out = [n for n in nt if n.type == "OUTPUT_MATERIAL"][0]
    tc = nt.new("ShaderNodeTexCoord")
    sep = nt.new("ShaderNodeSeparateXYZ"); lk.new(tc.outputs["Generated"], sep.inputs[0])
    # along the cone: generated X goes 0 (tip) -> 1 (exit) because the cone points to -X
    ramp = nt.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = (1.0, 0.75, 0.55, 1)
    ramp.color_ramp.elements[1].position = 1.0; ramp.color_ramp.elements[1].color = (1.0, 0.18, 0.03, 1)
    inv = nt.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1.0
    lk.new(sep.outputs["X"], inv.inputs[1])
    lk.new(inv.outputs[0], ramp.inputs[0])
    # shock diamonds: periodic brightening along the plume
    sinx = nt.new("ShaderNodeMath"); sinx.operation = "MULTIPLY"; sinx.inputs[1].default_value = 34.0
    lk.new(sep.outputs["X"], sinx.inputs[0])
    sn = nt.new("ShaderNodeMath"); sn.operation = "COSINE"; lk.new(sinx.outputs[0], sn.inputs[0])
    sn2 = nt.new("ShaderNodeMath"); sn2.operation = "MULTIPLY_ADD"; sn2.inputs[1].default_value = 0.35; sn2.inputs[2].default_value = 1.0
    lk.new(sn.outputs[0], sn2.inputs[0])
    fade = nt.new("ShaderNodeMath"); fade.operation = "POWER"; fade.inputs[1].default_value = 1.6
    lk.new(sep.outputs["X"], fade.inputs[0])
    fres = nt.new("ShaderNodeLayerWeight"); fres.inputs["Blend"].default_value = 0.6
    face = nt.new("ShaderNodeMath"); face.operation = "SUBTRACT"; face.inputs[0].default_value = 1.0
    lk.new(fres.outputs["Facing"], face.inputs[1])
    m1 = nt.new("ShaderNodeMath"); m1.operation = "MULTIPLY"; lk.new(fade.outputs[0], m1.inputs[0]); lk.new(face.outputs[0], m1.inputs[1])
    m2 = nt.new("ShaderNodeMath"); m2.operation = "MULTIPLY"; lk.new(m1.outputs[0], m2.inputs[0]); lk.new(sn2.outputs[0], m2.inputs[1])
    stren = nt.new("ShaderNodeMath"); stren.operation = "MULTIPLY"; stren.inputs[1].default_value = 9.0; stren.name = "flame_str"
    lk.new(m2.outputs[0], stren.inputs[0])
    em = nt.new("ShaderNodeEmission"); lk.new(ramp.outputs[0], em.inputs["Color"]); lk.new(stren.outputs[0], em.inputs["Strength"])
    tr = nt.new("ShaderNodeBsdfTransparent")
    add = nt.new("ShaderNodeAddShader"); lk.new(tr.outputs[0], add.inputs[0]); lk.new(em.outputs[0], add.inputs[1])
    lk.new(add.outputs[0], out.inputs["Surface"])
    return m


FLAME = flame_mat()
FLAMES = []
for y in (0.5, -0.5):
    for (ln, r, nm) in ((5.5, 0.36, "outer"), (3.2, 0.24, "core")):
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=r, radius2=0.03, depth=ln)
        f = bpy.context.object; f.name = f"flame_{nm}{y}"
        me = f.data
        for v in me.vertices:   # cone along +Z -> along -X, exit at the nozzle
            z = v.co.z
            v.co = Vector((-(z + ln / 2), v.co.x, v.co.y))
        me.materials.append(FLAME)
        for p in me.polygons:
            p.use_smooth = True
        for col in f.users_collection:
            col.objects.unlink(f)
        sc.collection.objects.link(f)
        f.parent = jet
        f.location = (-8.62, y, 0.02)
        f.hide_render = True
        FLAMES.append(f)


# ------------------------------------------------------------------ environments
def world_color(c, strength=1.0):
    wnt.nodes.clear()
    bg = wnt.nodes.new("ShaderNodeBackground"); bg.inputs["Color"].default_value = (*c, 1); bg.inputs["Strength"].default_value = strength
    out = wnt.nodes.new("ShaderNodeOutputWorld")
    wnt.links.new(bg.outputs[0], out.inputs["Surface"])


def world_gradient(top, horizon, glow=(0, 0, 0), strength=1.0):
    """night/dusk sky: colour by view elevation"""
    wnt.nodes.clear()
    tc = wnt.nodes.new("ShaderNodeTexCoord")
    sep = wnt.nodes.new("ShaderNodeSeparateXYZ"); wnt.links.new(tc.outputs["Generated"], sep.inputs[0])
    ramp = wnt.nodes.new("ShaderNodeValToRGB")
    e = ramp.color_ramp.elements
    e[0].position = 0.0; e[0].color = (*glow, 1)
    e[1].position = 0.12; e[1].color = (*top, 1)
    mid = e.new(0.03); mid.color = (*horizon, 1)
    wnt.links.new(sep.outputs["Z"], ramp.inputs[0])
    bg = wnt.nodes.new("ShaderNodeBackground"); bg.inputs["Strength"].default_value = strength
    wnt.links.new(ramp.outputs[0], bg.inputs["Color"])
    out = wnt.nodes.new("ShaderNodeOutputWorld")
    wnt.links.new(bg.outputs[0], out.inputs["Surface"])


def world_sky(el, az, strength=1.0, air=1.0, dust=1.0):
    wnt.nodes.clear()
    sky = wnt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_elevation = math.radians(el); sky.sun_rotation = math.radians(az + 90)
    sky.altitude = 3000; sky.air_density = air; sky.aerosol_density = dust
    sky.sun_disc = True
    bg = wnt.nodes.new("ShaderNodeBackground"); bg.inputs["Strength"].default_value = strength
    wnt.links.new(sky.outputs[0], bg.inputs["Color"])
    out = wnt.nodes.new("ShaderNodeOutputWorld")
    wnt.links.new(bg.outputs[0], out.inputs["Surface"])
    return sky


def fogged(m, fog_color, dist0, dist1):
    """mix a material towards a flat fog colour with the distance to the camera (cheap aerial perspective)"""
    nt, lk = nodes(m)
    out = nt["Material Output"]
    src = out.inputs["Surface"].links[0].from_socket
    cd = nt.new("ShaderNodeCameraData")
    mr = nt.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = dist0; mr.inputs["From Max"].default_value = dist1
    lk.new(cd.outputs["View Distance"], mr.inputs["Value"])
    sq = nt.new("ShaderNodeMath"); sq.operation = "POWER"; sq.inputs[1].default_value = 0.7
    lk.new(mr.outputs[0], sq.inputs[0])
    em = nt.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (*fog_color, 1); em.inputs["Strength"].default_value = 1.0
    mix = nt.new("ShaderNodeMixShader")
    lk.new(sq.outputs[0], mix.inputs["Fac"]); lk.new(src, mix.inputs[1]); lk.new(em.outputs[0], mix.inputs[2])
    lk.new(mix.outputs[0], out.inputs["Surface"])
    return m


def textured(m, scale=1.0, c0=(0.05, 0.05, 0.05), c1=(0.15, 0.15, 0.15), rough=(0.35, 0.8), bump=0.25, detail=8.0, kind="noise"):
    nt, lk = nodes(m)
    p = nt["Principled BSDF"]
    tc = nt.new("ShaderNodeTexCoord")
    if kind == "wave":
        tx = nt.new("ShaderNodeTexWave"); tx.inputs["Scale"].default_value = scale; tx.inputs["Distortion"].default_value = 6
        tx.inputs["Detail"].default_value = 4
    else:
        tx = nt.new("ShaderNodeTexNoise"); tx.inputs["Scale"].default_value = scale; tx.inputs["Detail"].default_value = detail
        tx.inputs["Roughness"].default_value = 0.62
    lk.new(tc.outputs["Object"], tx.inputs["Vector"])
    ramp = nt.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*c0, 1); ramp.color_ramp.elements[1].color = (*c1, 1)
    ramp.color_ramp.elements[0].position = 0.3; ramp.color_ramp.elements[1].position = 0.7
    lk.new(tx.outputs["Fac"], ramp.inputs[0]); lk.new(ramp.outputs[0], p.inputs["Base Color"])
    rr = nt.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = rough[0]; rr.inputs["To Max"].default_value = rough[1]
    tx2 = nt.new("ShaderNodeTexNoise"); tx2.inputs["Scale"].default_value = scale * 0.23; tx2.inputs["Detail"].default_value = 3
    lk.new(tc.outputs["Object"], tx2.inputs["Vector"])
    lk.new(tx2.outputs["Fac"], rr.inputs["Value"]); lk.new(rr.outputs[0], p.inputs["Roughness"])
    bp = nt.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump
    lk.new(tx.outputs["Fac"], bp.inputs["Height"]); lk.new(bp.outputs[0], p.inputs["Normal"])
    return m


def env_floor(kind="concrete", size=3000, fog=None):
    if kind == "concrete":
        m = textured(mat("floor_concrete", (0.1, 0.1, 0.1)), 0.9, (0.045, 0.046, 0.05), (0.14, 0.14, 0.145), (0.18, 0.75), 0.15)
    else:  # asphalt, wet
        m = textured(mat("floor_asphalt", (0.04, 0.04, 0.04)), 2.5, (0.018, 0.018, 0.02), (0.06, 0.06, 0.065), (0.08, 0.6), 0.2)
    if fog:
        fogged(m, *fog)
    return plane("floor", size, (0, 0, GROUND_Z), m)


def haze(density=0.012, size=(120, 120, 40), loc=(0, 0, 10), color=(1, 1, 1)):
    m = bpy.data.materials.new("haze"); m.use_nodes = True
    nt, lk = nodes(m)
    nt.remove(nt["Principled BSDF"])
    v = nt.new("ShaderNodeVolumePrincipled"); v.inputs["Density"].default_value = density
    v.inputs["Color"].default_value = (*color, 1); v.inputs["Anisotropy"].default_value = 0.55
    lk.new(v.outputs[0], nt["Material Output"].inputs["Volume"])
    b = box("haze", loc, size, m)
    return b


def hangar(red=0.0):
    world_color((0.0015, 0.0015, 0.002))
    env_floor("concrete")
    # back wall with vertical ribs and a few cold practical lights
    wall = mat("hangar_wall", (0.05, 0.052, 0.058), 0.65, 0.3)
    box("wall_back", (-34, 0, 12), (1, 120, 30), wall)
    for i in range(-12, 13):
        box(f"rib{i}", (-33.2, i * 4.6, 12), (0.6, 0.35, 30), wall)
    for y in (-30, -12, 12, 30):
        lp = box(f"lamp{y}", (-33, y, 16), (0.3, 3.0, 0.4), mat("lamp", (1, 1, 1), emit=(0.85, 0.9, 1.0), estr=40))
    box("wall_side", (0, 45, 12), (120, 1, 30), wall)
    box("roof", (0, 0, 25), (120, 120, 1), wall)
    # yellow taxi line on the floor
    plane("taxi_line", 1, (0, 0, GROUND_Z + 0.01), mat("taxi", (0.6, 0.42, 0.04), 0.5)).scale = (80, 0.22, 1)
    for x, y in ((6, 6), (-6, -7), (2, -9)):
        light("SPOT", f"spot{x}", (x, y, 22), 45000, (1.0, 0.93, 0.85), 0.4, target=(x * 0.3, y * 0.2, GROUND_Z), spot=(38, 0.35))
    light("AREA", "fill", (18, -14, 6), 2500, (0.6, 0.7, 1.0), 12, target=(0, 0, 0))
    if red:
        light("AREA", "red", (-6, 22, 2), 9000 * red, (1.0, 0.06, 0.04), 8, target=(0, 0, 0))
    haze(0.0035, (90, 90, 26), (0, 0, 10.5))


def runway_night():
    world_gradient((0.0012, 0.0015, 0.003), (0.03, 0.018, 0.014), (0.012, 0.008, 0.006))
    env_floor("asphalt", 6000, ((0.006, 0.006, 0.008), 300, 2500))
    em_w = mat("rwy_w", (1, 1, 1), emit=(1.0, 0.86, 0.62), estr=60)
    em_c = mat("rwy_c", (1, 1, 1), emit=(0.95, 0.95, 1.0), estr=40)
    # edge lights both sides, centreline: small glowing domes every 30 m, up to 2.5 km ahead (+X)
    for y, m in ((24, em_w), (-24, em_w), (0.0, em_c)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.35 if y else 0.2)
        s = bpy.context.object
        for c in s.users_collection:
            c.objects.unlink(s)
        ENV.objects.link(s)
        s.location = (-60, y, GROUND_Z + 0.1); s.data.materials.append(m)
        a = s.modifiers.new("arr", "ARRAY"); a.count = 90; a.use_relative_offset = False
        a.use_constant_offset = True; a.constant_offset_displace = (30, 0, 0)
    # runway markings near the jet
    paint = mat("rwy_paint", (0.55, 0.55, 0.55), 0.6)
    for i in range(12):
        plane(f"mark{i}", 1, (-40 + i * 32, 0, GROUND_Z + 0.01), paint).scale = (14, 0.5, 1)
    # distant base lights on the horizon
    for i in range(40):
        x = 1800 + (i * 137) % 900; y = -1400 + (i * 431) % 2800
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=2.0)
        s = bpy.context.object
        for c in s.users_collection:
            c.objects.unlink(s)
        ENV.objects.link(s); s.location = (x, y, GROUND_Z + 3)
        s.data.materials.append(em_w)


def clouds_layer(z, size=40000, strength=500, scale=900, color=(0.9, 0.9, 0.92), fog=None, cuts=7):
    m = mat("cloudtop", color, 0.95)
    nt, lk = nodes(m)
    p = nt["Principled BSDF"]
    p.inputs["Subsurface Weight"].default_value = 0.25
    p.inputs["Subsurface Radius"].default_value = (30, 30, 30)
    tc = nt.new("ShaderNodeTexCoord")
    nz = nt.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 0.004; nz.inputs["Detail"].default_value = 12
    nz.inputs["Roughness"].default_value = 0.6
    lk.new(tc.outputs["Object"], nz.inputs["Vector"])
    bp = nt.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.6; bp.inputs["Distance"].default_value = 40
    lk.new(nz.outputs["Fac"], bp.inputs["Height"]); lk.new(bp.outputs[0], p.inputs["Normal"])
    if fog:
        fogged(m, *fog)
    ob = plane("clouds", size, (0, 0, z), m, cuts=cuts)
    t = bpy.data.textures.new("cl", "CLOUDS"); t.noise_scale = scale; t.noise_depth = 4
    d = ob.modifiers.new("disp", "DISPLACE"); d.texture = t; d.strength = strength; d.mid_level = 0.55
    d.texture_coords = "GLOBAL"
    for p_ in ob.data.polygons:
        p_.use_smooth = True
    return ob


def terrain(kind, z=-1500, size=60000, fog=None):
    pal = {"mountain": ((0.11, 0.095, 0.08), (0.28, 0.25, 0.21), 2600, 3200),
           "desert": ((0.32, 0.22, 0.13), (0.55, 0.4, 0.25), 250, 2200),
           "dunes": ((0.26, 0.16, 0.08), (0.42, 0.28, 0.16), 120, 900),
           "dusk": ((0.2, 0.14, 0.1), (0.36, 0.27, 0.19), 300, 1800)}[kind]
    m = textured(mat(f"ground_{kind}", pal[0], 0.9), 0.0015, pal[0], pal[1], (0.75, 0.95), 0.4, 10,
                 "wave" if kind == "dunes" else "noise")
    if fog:
        fogged(m, *fog)
    ob = plane("ground", size, (0, 0, z), m, cuts=8)
    t = bpy.data.textures.new("gr", "CLOUDS"); t.noise_scale = pal[3]; t.noise_depth = 6; t.noise_basis = "BLENDER_ORIGINAL"
    d = ob.modifiers.new("disp", "DISPLACE"); d.texture = t; d.strength = pal[2]; d.texture_coords = "GLOBAL"
    for p_ in ob.data.polygons:
        p_.use_smooth = True
    return ob


def sea(z=-1200, fog=None):
    m = mat("sea", (0.006, 0.014, 0.022), 0.08)
    nt, lk = nodes(m)
    p = nt["Principled BSDF"]
    tc = nt.new("ShaderNodeTexCoord")
    nz = nt.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 0.08; nz.inputs["Detail"].default_value = 10
    lk.new(tc.outputs["Object"], nz.inputs["Vector"])
    bp = nt.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.25
    lk.new(nz.outputs["Fac"], bp.inputs["Height"]); lk.new(bp.outputs[0], p.inputs["Normal"])
    if fog:
        fogged(m, *fog)
    return plane("sea", 80000, (0, 0, z), m)


# ------------------------------------------------------------------ flags (waving cloth, generated textures)
def flag_texture(kind):
    from PIL import Image, ImageDraw
    path = TEX / f"flag_{kind}.png"
    if path.exists():
        return path
    w, h = 1500, 1000
    im = Image.new("RGB", (w, h), "white"); d = ImageDraw.Draw(im)

    def star(cx, cy, r, fill):
        pts = []
        for k in range(10):
            a = -math.pi / 2 + k * math.pi / 5
            rr = r if k % 2 == 0 else r * 0.382
            pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
        d.polygon(pts, fill=fill)
    if kind == "fr":
        d.rectangle((0, 0, w / 3, h), fill=(0, 35, 149)); d.rectangle((2 * w / 3, 0, w, h), fill=(237, 41, 57))
    elif kind == "se":
        d.rectangle((0, 0, w, h), fill=(0, 106, 167))
        d.rectangle((w * 5 / 16, 0, w * 7 / 16, h), fill=(254, 204, 0)); d.rectangle((0, h * 4 / 10, w, h * 6 / 10), fill=(254, 204, 0))
    elif kind == "eu":
        d.rectangle((0, 0, w, h), fill=(0, 51, 153))
        for k in range(12):
            a = k / 12 * 2 * math.pi
            star(w / 2 + math.cos(a) * h / 3, h / 2 + math.sin(a) * h / 3, h / 18, (255, 204, 0))
    elif kind == "us":
        for k in range(13):
            d.rectangle((0, k * h / 13, w, (k + 1) * h / 13), fill=(178, 34, 52) if k % 2 == 0 else (255, 255, 255))
        cw, ch = w * 0.4, h * 7 / 13
        d.rectangle((0, 0, cw, ch), fill=(60, 59, 110))
        for r in range(9):
            n = 6 if r % 2 == 0 else 5
            for c in range(n):
                x = cw / 12 * (2 * c + 1 + (r % 2)); y = ch / 10 * (r + 1)
                star(x, y, ch * 0.035, (255, 255, 255))
    im.save(path)
    return path


def flag(kind, loc=(0, 0, 0), rot=(0, 0, 0), size=(9, 6), waves=1.0):
    m = bpy.data.materials.new(f"flag_{kind}"); m.use_nodes = True
    nt, lk = nodes(m)
    p = nt["Principled BSDF"]
    ti = nt.new("ShaderNodeTexImage"); ti.image = bpy.data.images.load(str(flag_texture(kind)))
    ti.extension = "EXTEND"
    uv = nt.new("ShaderNodeTexCoord"); lk.new(uv.outputs["UV"], ti.inputs["Vector"])
    lk.new(ti.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.55
    p.inputs["Sheen Weight"].default_value = 0.6; p.inputs["Sheen Roughness"].default_value = 0.35
    # fabric weave
    wv = nt.new("ShaderNodeTexWave"); wv.inputs["Scale"].default_value = 900; wv.wave_type = "BANDS"
    lk.new(uv.outputs["UV"], wv.inputs["Vector"])
    bp = nt.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.08
    lk.new(wv.outputs["Fac"], bp.inputs["Height"]); lk.new(bp.outputs[0], p.inputs["Normal"])
    me = bpy.data.meshes.new("flag")
    nx, ny = 150, 100
    sx, sy = size
    verts = [((i / nx - 0.5) * sx, (j / ny - 0.5) * sy, 0) for j in range(ny + 1) for i in range(nx + 1)]
    faces = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i)
             for j in range(ny) for i in range(nx)]
    me.from_pydata(verts, [], faces)
    uvl = me.uv_layers.new()
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            uvl.data[li].uv = (v.x / sx + 0.5, v.y / sy + 0.5)
    # cloth-like folds: sum of travelling sines, growing away from the hoist (left edge)
    for v in me.vertices:
        u = v.co.x / sx + 0.5; t = v.co.y / sy + 0.5
        amp = (0.15 + 0.85 * u) * waves
        v.co.z = amp * (0.55 * math.sin(u * 9.0 - t * 1.6) + 0.25 * math.sin(u * 17.0 + t * 3.1 + 1.3)
                        + 0.12 * math.sin(u * 31.0 - t * 6.0)) * 0.6
        v.co.y += amp * 0.25 * math.sin(u * 7.0 + 0.4)
    for poly in me.polygons:
        poly.use_smooth = True
    me.materials.append(m)
    ob = put(bpy.data.objects.new(f"flag_{kind}", me))
    ob.location = loc; ob.rotation_euler = [math.radians(a) for a in rot]
    return ob


# ------------------------------------------------------------------ the shots
def s_hangar_front():   # hook / "LE RAFALE": low front three-quarter in a dark hangar
    hangar(red=0.6)
    set_jet(gear=True, burner=0.0)
    camera((12.5, -6.5, -1.7), (-0.5, 0.5, 0.0), 20, dof=((4, -1, 0), 5.6), shift=(0, -0.11))


def s_hangar_side():    # "PENSÉ": cockpit close-up, shallow focus
    hangar(red=0.4)
    set_jet(gear=True)
    camera((8.0, -4.2, 1.1), (4.3, 0, 0.75), 85, dof=((4.4, -0.3, 0.9), 2.0))


def s_nozzles():        # "MOTORISÉ": the two nozzles from behind, burner faintly lit
    hangar(red=0.9)
    set_jet(gear=True, burner=0.1)
    camera((-14.5, -3.8, -0.4), (-8.3, 0, 0.05), 70, dof=((-8.6, -0.5, 0), 2.8))


def s_wing_stores():    # "ÉQUIPÉ": missiles under the wing, low angle
    hangar(red=0.5)
    set_jet(gear=True)
    camera((3.2, -9.0, -1.9), (-2.5, -4.3, -0.9), 40, dof=((-2.0, -4.6, -0.9), 2.8))


def s_head_on():        # "PAR UN SEUL PAYS": head-on, low, symmetrical
    hangar(red=0.8)
    set_jet(gear=True)
    camera((19, 0, -1.1), (0, 0, 0.3), 50, dof=((8, 0, 0), 4.0), shift=(0, -0.11))


def s_rear_burner():    # "LE MOTEUR ?": rear view in flight, full afterburner at night
    world_gradient((0.001, 0.0012, 0.0025), (0.02, 0.01, 0.01), (0.01, 0.005, 0.004))
    clouds_layer(-900, color=(0.05, 0.05, 0.06), strength=300, fog=((0.012, 0.008, 0.008), 1500, 14000))
    set_jet(rot=(-8, 4, 0), burner=1.0)
    light("AREA", "moon", (40, 60, 80), 25000, (0.55, 0.65, 1.0), 30, target=(0, 0, 0))
    light("POINT", "afterglow", (-11, 0, 0), 6000, (1.0, 0.35, 0.1), 1.0)
    camera((-26, -9, 4.5), (-4, 0, 0), 55, shift=(0, -0.11))


def s_radome():         # "LE RADAR ?": the nose cone, very close
    hangar(red=0.7)
    set_jet(gear=True)
    camera((11.5, -2.6, 0.2), (7.1, 0, -0.05), 85, dof=((7.6, -0.3, 0), 2.0))


def s_night_sky():      # "LE BROUILLAGE ?": jet alone above a night cloud deck, red glow
    world_gradient((0.0015, 0.0012, 0.003), (0.035, 0.006, 0.006), (0.02, 0.004, 0.004))
    clouds_layer(-600, color=(0.07, 0.06, 0.07), strength=260, fog=((0.02, 0.004, 0.004), 1200, 12000))
    set_jet(rot=(18, -3, 0), burner=0.6)
    light("AREA", "moon", (-20, 80, 60), 30000, (0.6, 0.7, 1.0), 30, target=(0, 0, 0))
    light("AREA", "red", (20, -40, -20), 30000, (1.0, 0.08, 0.04), 30, target=(0, 0, 0))
    camera((22, -30, 9), (0, 0, 0), 45, shift=(0, -0.11))


def s_flag_fr():
    world_color((0.0, 0.0, 0.0))
    set_jet(visible=False)
    flag("fr", (0, 0, 0), (90, -8, 90), (12, 8), 2.2)
    light("SPOT", "key", (3, -12, 7), 9000, (1.0, 0.95, 0.9), 0.5, target=(0, 0, 0), spot=(40, 0.6))
    light("AREA", "rim", (-6, 10, 4), 600, (1.0, 0.85, 0.8), 6, target=(0, 0, 0))
    camera((15, -5.0, 1.5), (0, 0, 0), 45, roll=-12, dof=((0, 0, 0), 4.0))


def s_flag_eu():
    world_color((0.0, 0.0, 0.0))
    set_jet(visible=False)
    flag("eu", (0, 0, 0), (90, 6, 90), (12, 8), 2.0)
    light("SPOT", "key", (3, 10, 7), 9000, (0.9, 0.95, 1.0), 0.5, target=(0, 0, 0), spot=(40, 0.6))
    light("AREA", "rim", (-6, -10, 4), 600, (1, 1, 1), 6, target=(0, 0, 0))
    camera((15, 4.0, 1.0), (0, 0, 0), 45, roll=10, dof=((0, 0, 0), 4.0))


def s_flag_se():
    world_color((0.0, 0.0, 0.0))
    set_jet(visible=False)
    flag("se", (0, 0, 0), (90, -5, 90), (12, 8), 2.0)
    light("SPOT", "key", (3, -9, 7), 9000, (1.0, 0.97, 0.92), 0.5, target=(0, 0, 0), spot=(40, 0.6))
    light("AREA", "rim", (-6, 10, 4), 600, (1, 1, 1), 6, target=(0, 0, 0))
    camera((15, -3.5, 1.2), (0, 0, 0), 45, roll=-8, dof=((0, 0, 0), 4.0))


def s_flag_us():
    world_color((0.0, 0.0, 0.0))
    set_jet(visible=False)
    flag("us", (0, 0, 0), (90, 7, 90), (12, 8), 2.0)
    light("SPOT", "key", (3, 9, 7), 9000, (1.0, 0.95, 0.9), 0.5, target=(0, 0, 0), spot=(40, 0.6))
    light("AREA", "rim", (-6, -10, 4), 600, (1, 1, 1), 6, target=(0, 0, 0))
    camera((15, 4.5, 0.6), (0, 0, 0), 45, roll=12, dof=((0, 0, 0), 4.0))


def s_dusk_solo():      # "LA FRANCE EN SOLO": one jet above the clouds at dusk, small in frame
    sky = world_sky(2.5, 200, 0.35, 1.0, 1.4)
    sun(2.5, 200, 2.2, (1.0, 0.55, 0.3), 1.0)
    clouds_layer(-700, color=(0.75, 0.72, 0.72), strength=420, fog=((0.55, 0.3, 0.22), 2000, 18000))
    set_jet(rot=(-10, 3, 8), burner=0.2, shadow=False)
    sc.view_settings.exposure = -0.6
    camera((10, -72, 8), (0, 0, -3), 50, shift=(0, -0.08))


def s_bank_fast():      # "LE RAFALE S'EXPORTE": banking hard over clouds, sun behind
    world_sky(6, 30, 0.35, 1.0, 1.2)
    sun(6, 30, 2.6, (1.0, 0.75, 0.55), 1.0)
    clouds_layer(-500, color=(0.8, 0.78, 0.76), strength=380, fog=((0.5, 0.42, 0.38), 1500, 16000))
    set_jet(rot=(-62, 6, -30), burner=0.5, shadow=False)
    sc.view_settings.exposure = -0.5
    camera((12, -26, -5), (0, 0, 0), 55, shift=(0, -0.11))


def s_fleet():          # "8 PAYS / 300 AVIONS": a line of jets on the apron at night
    hangar(red=0.0)
    for o in list(ENV.objects):
        if o.name in ("wall_side",):
            bpy.data.objects.remove(o, do_unlink=True)
    set_jet(gear=True, stores=False)
    coll = bpy.data.collections.new("jetinst")
    for o in JET_OBJS + GEAR:
        if o.name not in [x.name for x in coll.objects]:
            coll.objects.link(o)
    for k in range(1, 6):
        e = put(bpy.data.objects.new(f"inst{k}", None))
        e.instance_type = "COLLECTION"; e.instance_collection = coll
        e.location = (-k * 3.0, k * 14.0, 0)
    for x, y in ((6, 20), (6, 40), (6, 60)):
        light("SPOT", f"spotf{y}", (x, y, 22), 90000, (1.0, 0.93, 0.85), 0.4, target=(0, y, GROUND_Z), spot=(40, 0.35))
    camera((24, -10, 3.0), (-4, 22, -0.5), 35, shift=(0, -0.11))


def s_takeoff():        # "ET PARIS L'ENVOIE OÙ IL VEUT": take-off at night, full burner, low rear 3/4
    runway_night()
    set_jet(loc=(0, 0, 2.6), rot=(0, -9, 0), burner=1.0, gear=True)
    light("POINT", "afterglow", (-11, 0, 0.5), 30000, (1.0, 0.38, 0.12), 1.5)
    light("AREA", "fill", (10, -30, 10), 6000, (0.5, 0.6, 1.0), 20, target=(0, 0, 0))
    camera((-30, -12, -1.6), (-2, 0, 1.6), 45, shift=(0, -0.11))


def s_afghanistan():    # mountains, cold light
    world_sky(18, 120, 0.3, 1.0, 1.0)
    sun(18, 120, 3.0, (1.0, 0.9, 0.8), 1.0)
    terrain("mountain", -2200, fog=((0.22, 0.24, 0.28), 5000, 45000))
    set_jet(rot=(-30, 4, 15), burner=0.3, shadow=False)
    sc.view_settings.exposure = -0.7
    camera((30, -50, 11), (0, 0, -2), 50, shift=(0, -0.11))


def s_libya():          # over the sea
    world_sky(10, 250, 0.3, 1.0, 1.3)
    sun(10, 250, 2.6, (1.0, 0.8, 0.6), 1.0)
    sea(-900, fog=((0.45, 0.42, 0.42), 3000, 25000))
    set_jet(rot=(10, 2, 210), burner=0.3, shadow=False)
    sc.view_settings.exposure = -0.5
    camera((-14, -30, 6), (0, 0, -1), 50, shift=(0, -0.11))


def s_mali():           # low over the dunes, hot haze
    world_sky(35, 60, 0.3, 1.2, 2.5)
    sun(35, 60, 3.5, (1.0, 0.85, 0.65), 1.5)
    terrain("dunes", -400, fog=((0.62, 0.5, 0.38), 1200, 14000))
    set_jet(rot=(-15, -2, 20), burner=0.3, shadow=False)
    sc.view_settings.exposure = -1.5
    camera((34, -12, 7), (0, 0, -3), 55, shift=(0, -0.11))


def s_iraq():           # dusk desert, from above
    world_sky(3, 300, 0.4, 1.0, 1.6)
    sun(3, 300, 2.0, (1.0, 0.5, 0.25), 1.0)
    terrain("dusk", -1600, fog=((0.4, 0.22, 0.14), 2500, 22000))
    set_jet(rot=(30, -6, 120), burner=0.5, shadow=False)
    sc.view_settings.exposure = -0.4
    camera((-20, 18, 22), (0, 0, 0), 45, shift=(0, -0.11))


def s_syria():          # night, city lights far below
    world_gradient((0.001, 0.0012, 0.002), (0.012, 0.008, 0.01), (0.008, 0.004, 0.004))
    g = terrain("dusk", -2500, fog=((0.004, 0.004, 0.006), 4000, 30000))
    em = mat("city", (1, 1, 1), emit=(1.0, 0.6, 0.3), estr=120)
    import random
    rnd = random.Random(7)
    for k in range(260):
        cx, cy = rnd.uniform(2000, 26000), rnd.uniform(-14000, 14000)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4, radius=rnd.uniform(2, 6))
        s = bpy.context.object
        for c in s.users_collection:
            c.objects.unlink(s)
        ENV.objects.link(s); s.location = (cx, cy, -2400); s.data.materials.append(em)
    set_jet(rot=(-20, 5, 20), burner=0.8, shadow=False)
    sc.view_settings.exposure = -1.0
    light("AREA", "moon", (-20, 60, 80), 25000, (0.55, 0.65, 1.0), 30, target=(0, 0, 0))
    camera((-22, -20, 6), (0, 0, -1), 50, shift=(0, -0.11))


def s_climb():          # "40 ANS PLUS TARD": vertical climb seen from below, burner on
    world_sky(12, 0, 0.3, 1.0, 1.0)
    sun(12, 0, 2.4, (1.0, 0.8, 0.6), 1.0)
    set_jet(rot=(0, -80, 0), burner=1.0, shadow=False)
    sc.view_settings.exposure = -0.5
    camera((-16, -14, -22), (0, 0, 2), 40, shift=(0, -0.11))


def s_studio_red():     # finale: dark studio, red key, the jet three-quarter front
    world_color((0.002, 0.0005, 0.0005))
    plane("floor", 400, (0, 0, -6), mat("studio_floor", (0.02, 0.02, 0.02), 0.25))
    set_jet(loc=(0, 0, 0), rot=(4, -4, 0))
    light("AREA", "key", (8, -16, 10), 9000, (1.0, 0.12, 0.06), 10, target=(0, 0, 0))
    light("AREA", "rim", (-14, 10, 9), 8000, (1, 1, 1), 6, target=(0, 0, 0))
    light("AREA", "top", (0, 0, 18), 1500, (1, 1, 1), 18, target=(0, 0, 0))
    camera((19, -15, 3.5), (0, 0, 0.3), 40, shift=(0, -0.11))


# transparent cut-outs for the red name cards
def c_engine():         # rear three-quarter, burners lit
    world_color((0.0, 0.0, 0.0), 0.0)
    set_jet(rot=(4, -3, 0), burner=0.7)
    light("AREA", "key", (-10, -14, 10), 5000, (1, 1, 1), 8, target=(-4, 0, 0))
    light("AREA", "rim", (6, 12, 8), 3000, (1, 1, 1), 6, target=(-4, 0, 0))
    camera((-24, -13, 5.5), (-3.5, 0, 0), 42)


def c_radar():          # the nose, front three-quarter
    world_color((0.0, 0.0, 0.0), 0.0)
    set_jet(rot=(0, 0, 0))
    light("AREA", "key", (16, -12, 9), 5000, (1, 1, 1), 8, target=(5, 0, 0))
    light("AREA", "rim", (2, 12, 7), 2500, (1, 1, 1), 6, target=(5, 0, 0))
    camera((17, -9, 2.4), (4.5, 0, 0.2), 45)


def c_jet():
    world_color((0.0, 0.0, 0.0), 0.0)
    set_jet(rot=(10, -6, 0))
    light("AREA", "key", (8, -14, 12), 6000, (1, 1, 1), 10, target=(0, 0, 0))
    light("AREA", "rim", (-14, 10, 9), 5000, (1, 1, 1), 6, target=(0, 0, 0))
    camera((20, -17, 7), (0, 0, 0), 38)


SHOTS = {k[2:]: v for k, v in globals().items() if k.startswith("s_") and callable(v)}
CUTS = {k: v for k, v in globals().items() if k.startswith("c_") and callable(v)}

todo = args or list(SHOTS) + list(CUTS)
for name in todo:
    cut = name in CUTS
    path = OUT / (name + (".png" if cut else ".jpg"))
    if path.exists() and not FORCE:
        continue
    clear_env()
    set_jet()
    sc.view_settings.exposure = 0.0
    (CUTS if cut else SHOTS)[name]()
    sc.render.film_transparent = cut
    if cut:
        sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
        sc.render.resolution_x, sc.render.resolution_y = 1400, 1400
    else:
        sc.render.image_settings.file_format = "JPEG"; sc.render.image_settings.color_mode = "RGB"
        sc.render.image_settings.quality = 93
        sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.filepath = str(path)
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"{name}: {time.time() - t0:.1f}s", flush=True)
    # the fleet shot links the jet into a helper collection: undo
    c = bpy.data.collections.get("jetinst")
    if c:
        bpy.data.collections.remove(c)
