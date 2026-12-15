"""Build the procedural delta-canard fighter in Blender and save it.

usage: python tools/blender/build_rafale.py        (needs: pip install bpy pillow)
writes assets/rafale.blend (hero renders) and src/rafale.glb (three.js: depth mask + mini jets)

Coordinates: the model is written in the same frame as the three.js page (metres,
+x = nose, +y = up, +z = right wing, tail of the fuselage at x = 0) and converted to
Blender's Z-up frame with B(x, y, z) = (x, -z, y), so glTF export (+Y up) round-trips exactly.
"""
import math
import os
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import textures  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "assets"
ASSETS.mkdir(exist_ok=True)
TEX = ASSETS / "tex"


def B(x, y, z):
    return (x, -z, y)


lerp = lambda a, b, t: a + (b - a) * t
def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


def link(obj, parent=None):
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def mesh_obj(name, verts, faces, mat=None, parent=None, smooth_shade=True, auto=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    if smooth_shade:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    link(ob, parent)
    if mat:
        me.materials.append(mat)
    if auto is not None:   # sharp edges above this angle (degrees)
        mod = ob.modifiers.new("smooth", "SMOOTH_BY_ANGLE") if hasattr(bpy.types, "NodesModifier") and False else None
        me.set_sharp_from_angle(angle=math.radians(auto))
    return ob


# ------------------------------------------------------------------ materials
textures.build_all(TEX)


def img(name, non_color=False):
    im = bpy.data.images.load(str(TEX / name))
    if non_color:
        im.colorspace_settings.name = "Non-Color"
    return im


def principled(name, color, rough=0.5, metal=0.0, coat=0.0, coat_rough=0.1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = coat_rough
    return m


def xray_mix(m, color=(1.0, 0.08, 0.05), key="xray"):
    """Mix the material towards a see-through fresnel 'x-ray' glow, driven by a Value node named `key`."""
    nt = m.node_tree
    out = nt.nodes["Material Output"]
    src = out.inputs["Surface"].links[0].from_socket
    val = nt.nodes.new("ShaderNodeValue"); val.name = key; val.outputs[0].default_value = 0.0
    fres = nt.nodes.new("ShaderNodeLayerWeight"); fres.inputs["Blend"].default_value = 0.35
    pw = nt.nodes.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 1.6
    nt.links.new(fres.outputs["Facing"], pw.inputs[0])
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (*color, 1)
    mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 6.0
    nt.links.new(pw.outputs[0], mul.inputs[0]); nt.links.new(mul.outputs[0], em.inputs["Strength"])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(tr.outputs[0], add.inputs[0]); nt.links.new(em.outputs[0], add.inputs[1])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(val.outputs[0], mix.inputs["Fac"])
    nt.links.new(src, mix.inputs[1]); nt.links.new(add.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return m


def paint_material(name, base=(0.115, 0.122, 0.135)):
    """Grey-blue fighter paint: panel lines + grime from two planar projections (top and side views)."""
    m = principled(name, base, rough=0.48, coat=0.15, coat_rough=0.35)
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Object"], sep.inputs[0])
    # model frame: X in [-0.5, 16], Y in [-6.5, 6.5] (top view), Z in [-2.5, 4] (side view)
    def mapped(a_out, a0, a1, b_out, b0, b1):
        cmb = nt.nodes.new("ShaderNodeCombineXYZ")
        for src, lo, hi, dst in ((a_out, a0, a1, 0), (b_out, b0, b1, 1)):
            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.inputs["From Min"].default_value = lo; mr.inputs["From Max"].default_value = hi
            nt.links.new(src, mr.inputs["Value"]); nt.links.new(mr.outputs[0], cmb.inputs[dst])
        return cmb.outputs[0]
    top_uv = mapped(sep.outputs["X"], -0.5, 16.0, sep.outputs["Y"], -6.5, 6.5)
    side_uv = mapped(sep.outputs["X"], -0.5, 16.0, sep.outputs["Z"], -2.5, 4.0)
    t_top = nt.nodes.new("ShaderNodeTexImage"); t_top.image = img("panels_top.png", True); t_top.interpolation = "Cubic"
    t_side = nt.nodes.new("ShaderNodeTexImage"); t_side.image = img("panels_side.png", True); t_side.interpolation = "Cubic"
    nt.links.new(top_uv, t_top.inputs[0]); nt.links.new(side_uv, t_side.inputs[0])
    # blend by |normal.z| (object space)
    nsep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Normal"], nsep.inputs[0])
    ab = nt.nodes.new("ShaderNodeMath"); ab.operation = "ABSOLUTE"; nt.links.new(nsep.outputs["Z"], ab.inputs[0])
    sm = nt.nodes.new("ShaderNodeMapRange"); sm.inputs["From Min"].default_value = 0.35; sm.inputs["From Max"].default_value = 0.65
    nt.links.new(ab.outputs[0], sm.inputs["Value"])
    mixc = nt.nodes.new("ShaderNodeMix"); mixc.data_type = "RGBA"
    nt.links.new(sm.outputs[0], mixc.inputs["Factor"])
    nt.links.new(t_side.outputs["Color"], mixc.inputs[6]); nt.links.new(t_top.outputs["Color"], mixc.inputs[7])
    # channels: R = panel line (1 = line), G = grime/mottle, B = rivets
    rgb = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(mixc.outputs[2], rgb.inputs[0])
    # base colour darkened by lines and grime
    dark = nt.nodes.new("ShaderNodeMath"); dark.operation = "MULTIPLY_ADD"
    dark.inputs[1].default_value = -0.55; dark.inputs[2].default_value = 1.0
    nt.links.new(rgb.outputs[0], dark.inputs[0])
    grime = nt.nodes.new("ShaderNodeMapRange"); grime.inputs["To Min"].default_value = 0.82; grime.inputs["To Max"].default_value = 1.12
    nt.links.new(rgb.outputs[1], grime.inputs["Value"])
    f = nt.nodes.new("ShaderNodeMath"); f.operation = "MULTIPLY"
    nt.links.new(dark.outputs[0], f.inputs[0]); nt.links.new(grime.outputs[0], f.inputs[1])
    col_mul = nt.nodes.new("ShaderNodeMix"); col_mul.data_type = "RGBA"; col_mul.blend_type = "MULTIPLY"
    col_mul.inputs["Factor"].default_value = 1.0
    col_mul.inputs[6].default_value = (*base, 1)
    cmb = nt.nodes.new("ShaderNodeCombineColor")
    for i in range(3):
        nt.links.new(f.outputs[0], cmb.inputs[i])
    nt.links.new(cmb.outputs[0], col_mul.inputs[7])
    nt.links.new(col_mul.outputs[2], p.inputs["Base Color"])
    rough = nt.nodes.new("ShaderNodeMapRange"); rough.inputs["To Min"].default_value = 0.40; rough.inputs["To Max"].default_value = 0.62
    nt.links.new(rgb.outputs[1], rough.inputs["Value"]); nt.links.new(rough.outputs[0], p.inputs["Roughness"])
    # bump: lines are recessed, rivets raised
    bh = nt.nodes.new("ShaderNodeMath"); bh.operation = "SUBTRACT"
    nt.links.new(rgb.outputs[2], bh.inputs[0]); nt.links.new(rgb.outputs[0], bh.inputs[1])
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.35; bump.inputs["Distance"].default_value = 0.002
    nt.links.new(bh.outputs[0], bump.inputs["Height"]); nt.links.new(bump.outputs[0], p.inputs["Normal"])
    return m


PAINT = xray_mix(paint_material("paint"))
PAINT_W = xray_mix(paint_material("paint_wing", (0.105, 0.112, 0.125)))
RADOME = xray_mix(principled("radome", (0.085, 0.09, 0.1), rough=0.55, coat=0.2), key="xradar")
DARK = principled("dark_metal", (0.03, 0.03, 0.035), rough=0.35, metal=0.9)
BURNT = principled("burnt_metal", (0.09, 0.075, 0.07), rough=0.32, metal=1.0)  # titanium heat tint
BLACK = principled("black", (0.004, 0.004, 0.004), rough=0.85)
WHITE = principled("missile_white", (0.62, 0.62, 0.6), rough=0.45)
SEAT = principled("seat", (0.02, 0.022, 0.02), rough=0.8)
HELMET = principled("helmet", (0.55, 0.55, 0.52), rough=0.35, coat=0.5)

glass = bpy.data.materials.new("canopy")
glass.use_nodes = True
gp = glass.node_tree.nodes["Principled BSDF"]
gp.inputs["Base Color"].default_value = (0.95, 0.62, 0.22, 1)     # gold coating tint
gp.inputs["Metallic"].default_value = 0.0
gp.inputs["Roughness"].default_value = 0.03
gp.inputs["Transmission Weight"].default_value = 0.82
gp.inputs["IOR"].default_value = 1.5
gp.inputs["Coat Weight"].default_value = 1.0
gp.inputs["Coat Roughness"].default_value = 0.02
gp.inputs["Thin Film Thickness"].default_value = 380.0
gp.inputs["Thin Film IOR"].default_value = 1.6
glass.surface_render_method = "BLENDED" if hasattr(glass, "surface_render_method") else None


def emissive(name, color, strength=1.0, key=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (*color, 1); em.inputs["Strength"].default_value = strength
    if key:
        em.name = key
    nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    return m


BURNER = emissive("burner", (1.0, 0.25, 0.06), 0.0, key="burner")
NAV_W = emissive("nav_white", (1, 1, 1), 6.0)
NAV_R = emissive("nav_red", (1, 0.05, 0.03), 6.0)
NAV_G = emissive("nav_green", (0.1, 1, 0.3), 6.0)


def ghost_material(name, color, key):
    """Emissive wire-like part that only shows in x-ray mode (strength driven by node `key`)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (*color, 1)
    val = nt.nodes.new("ShaderNodeValue"); val.name = key
    fres = nt.nodes.new("ShaderNodeLayerWeight"); fres.inputs["Blend"].default_value = 0.5
    mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 5.0
    mul2 = nt.nodes.new("ShaderNodeMath"); mul2.operation = "MULTIPLY"
    nt.links.new(fres.outputs["Facing"], mul.inputs[0]); nt.links.new(mul.outputs[0], mul2.inputs[0]); nt.links.new(val.outputs[0], mul2.inputs[1])
    nt.links.new(mul2.outputs[0], em.inputs["Strength"])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(tr.outputs[0], add.inputs[0]); nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    return m


XR_ENGINE = ghost_material("xray_engine", (1.0, 0.12, 0.06), "xray")
XR_ENGINE_W = ghost_material("xray_engine_hot", (1.0, 0.85, 0.7), "xray")
XR_RADAR = ghost_material("xray_radar", (1.0, 0.1, 0.06), "xradar")
XR_RADAR_W = ghost_material("xray_radar_tiles", (1.0, 0.9, 0.85), "xradar")


def decal_material(name, image_name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = 0.5
    p.inputs["Coat Weight"].default_value = 0.15
    tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = img(image_name); tx.interpolation = "Cubic"
    nt.links.new(tx.outputs["Color"], p.inputs["Base Color"])
    nt.links.new(tx.outputs["Alpha"], p.inputs["Alpha"])
    m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
    return m


# ------------------------------------------------------------------ root
pivot = bpy.data.objects.new("rafale", None)   # rotation pivot near the centre of gravity
link(pivot)
model = bpy.data.objects.new("model", None)
link(model, pivot)
model.location = B(-7.6, 0, 0)


# ------------------------------------------------------------------ fuselage (loft)
FX = [0.0, 0.6, 1.5, 3.0, 5.0, 6.5, 8.0, 9.2, 10.0, 11.0, 12.0, 13.0, 13.8, 14.6, 15.05, 15.3]
WU = [0.96, 1.0, 1.05, 1.1, 1.08, 1.0, 0.85, 0.7, 0.62, 0.58, 0.55, 0.47, 0.37, 0.22, 0.09, 0.0]
WL = [0.96, 1.0, 1.1, 1.2, 1.26, 1.28, 1.25, 1.15, 0.85, 0.64, 0.56, 0.47, 0.37, 0.22, 0.09, 0.0]
HT = [0.44, 0.5, 0.56, 0.63, 0.72, 0.75, 0.72, 0.64, 0.57, 0.52, 0.5, 0.42, 0.33, 0.2, 0.08, 0.0]
HB = [0.44, 0.5, 0.55, 0.62, 0.7, 0.78, 0.82, 0.82, 0.72, 0.6, 0.52, 0.42, 0.31, 0.19, 0.08, 0.0]
YC = [0.06, 0.05, 0.03, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, -0.02, -0.05, -0.1, -0.14, -0.18, -0.2, -0.21]


def prof(arr, x):
    i = 0
    while i < len(FX) - 2 and FX[i + 1] < x:
        i += 1
    t = (x - FX[i]) / (FX[i + 1] - FX[i])
    p0, p1, p2, p3 = arr[max(0, i - 1)], arr[i], arr[i + 1], arr[min(len(arr) - 1, i + 2)]
    t2, t3 = t * t, t * t * t
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def section(x, th):
    wu, wl = max(0, prof(WU, x)), max(0, prof(WL, x))
    ht, hb, yc = max(0, prof(HT, x)), max(0, prof(HB, x)), prof(YC, x)
    n = lerp(2.6, 2.1, smooth(11, 15, x))
    p = 2 / n
    c, s = math.cos(th), math.sin(th)
    w = lerp(wl, wu, smooth(-0.35, 0.35, s))
    z = math.copysign(abs(c) ** p, c) * w
    y = yc + math.copysign(abs(s) ** p, s) * (ht if s >= 0 else hb)
    return x, y, z


def loft(name, x0, x1, n, m, mat, parent, dens=1.35):
    verts, faces = [], []
    xs = [lerp(x0, x1, 1 - (1 - i / n) ** dens) for i in range(n + 1)]
    for x in xs:
        for j in range(m):
            verts.append(B(*section(x, j / m * 2 * math.pi)))
    for i in range(n):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            faces.append((a, b, b + m, a + m))
    return mesh_obj(name, verts, faces, mat, parent), xs


fus, _ = loft("fuselage", 0.0, 13.2, 150, 96, PAINT, model, dens=1.0)
# nose: radome from 13.2 to the tip
rad_verts, rad_faces = [], []
xs = [lerp(13.2, 15.3, 1 - (1 - i / 40) ** 1.2) for i in range(41)]
for x in xs:
    for j in range(96):
        rad_verts.append(B(*section(min(x, 15.299), j / 96 * 2 * math.pi)))
for i in range(40):
    for j in range(96):
        a, b = i * 96 + j, i * 96 + (j + 1) % 96
        rad_faces.append((a, b, b + 96, a + 96))
radome = mesh_obj("radome", rad_verts, rad_faces, RADOME, model)

# tail cap at x = 0: dark ring between the nozzles
cap_v = [B(*section(0.0, j / 96 * 2 * math.pi)) for j in range(96)] + [B(0.0, 0.03, 0)]
cap_f = [(j, (j + 1) % 96, 96) for j in range(96)]
mesh_obj("tailcap", cap_v, cap_f, DARK, model)

# dorsal spine behind the canopy
def spine():
    verts, faces = [], []
    n, m = 60, 24
    for i in range(n + 1):
        x = lerp(3.0, 9.3, i / n)
        r = 0.23 * math.sin(math.pi * min(1, (x - 3.0) / 1.2 * 0.5 + 0.0)) if x < 4.2 else 0.23
        r *= 1 + 0.25 * smooth(7.0, 9.3, x)
        top = section(x, math.pi / 2)[1]
        for j in range(m + 1):
            a = math.pi * j / m
            verts.append(B(x, top - 0.12 + math.sin(a) * r * 0.9 + 0.08, math.cos(a) * r))
    for i in range(n):
        for j in range(m):
            a = i * (m + 1) + j
            faces.append((a, a + 1, a + m + 2, a + m + 1))
    return mesh_obj("spine", verts, faces, PAINT, model)
spine()


# ------------------------------------------------------------------ lifting surfaces
def naca(c, t=0.05):
    return 5 * t * (0.2969 * math.sqrt(max(c, 0)) - 0.1260 * c - 0.3516 * c ** 2 + 0.2843 * c ** 3 - 0.1036 * c ** 4)


def surface(name, le0, le1, te0, te1, span0, span1, y, mat, parent, tmax=0.05, c0=0.0, c1=1.0, ns=40, nc=40,
            vertical=False, dihedral=0.0, side=1, close_root=False):
    """Airfoil-section panel between two chords. le/te are x positions at span0/span1 (span coordinate is z,
    or y for a vertical fin). c0..c1 keeps a chordwise slice (for control surfaces)."""
    verts, faces = [], []
    cs = [c0 + (c1 - c0) * (0.5 - 0.5 * math.cos(math.pi * k / nc)) for k in range(nc + 1)]  # cosine spacing
    for i in range(ns + 1):
        s = i / ns
        sp = lerp(span0, span1, s)
        le, te = lerp(le0, le1, s), lerp(te0, te1, s)
        chord = le - te
        for half in (1, -1):
            for c in (cs if half == 1 else cs[::-1]):
                x = le - c * chord
                th = naca(c) * chord * (tmax / 0.05) * half
                # close the trailing edge of control-surface slices smoothly
                if vertical:
                    p = (x, sp, th * side)
                else:
                    p = (x, y + th + abs(sp) * math.tan(dihedral), sp * side)
                verts.append(B(*p))
    m = 2 * (nc + 1)
    for i in range(ns):
        for j in range(m - 1):
            a = i * m + j
            faces.append((a, a + 1, a + 1 + m, a + m) if side > 0 or vertical else (a, a + m, a + 1 + m, a + 1))
    # tip cap
    tip = [ns * m + j for j in range(m)]
    faces.append(tuple(tip) if side > 0 or vertical else tuple(reversed(tip)))
    if close_root:
        root = [j for j in range(m)]
        faces.append(tuple(reversed(root)) if side > 0 or vertical else tuple(root))
    ob = mesh_obj(name, verts, faces, mat, parent)
    ob.data.set_sharp_from_angle(angle=math.radians(50))
    return ob


def hinge_frame(name, p0, p1, parent):
    """Empty whose local X axis runs along the hinge line p0 -> p1 (three.js coords)."""
    a, b = Vector(B(*p0)), Vector(B(*p1))
    xdir = (b - a).normalized()
    up = Vector((0, 0, 1))
    ydir = up.cross(xdir).normalized()
    zdir = xdir.cross(ydir)
    mtx = Matrix((xdir, ydir, zdir)).transposed().to_4x4()
    mtx.translation = a
    e = bpy.data.objects.new(name, None)
    link(e, parent)
    e.matrix_parent_inverse = Matrix.Identity(4)
    e.matrix_basis = mtx
    e.empty_display_size = 0.3
    return e, mtx


def reparent_keep(ob, new_parent, mtx):
    """Move mesh data into the hinge frame so the object rotates around the hinge."""
    inv = mtx.inverted()
    ob.data.transform(inv)
    ob.parent = new_parent
    ob.matrix_basis = Matrix.Identity(4)


# wing planform (x at root z=0.6 and tip z=5.3)
W_LE0, W_LE1, W_TE0, W_TE1, W_S0, W_S1, W_Y = 7.75, 2.7, 0.85, 1.6, 0.55, 5.3, -0.22
EL_C = 0.80   # elevon hinge at 80 % chord
EL_SPLIT = [(0.9, 2.95), (3.0, 5.05)]   # inboard, outboard spans
controls = {}
for side, tag in ((1, "R"), (-1, "L")):
    surface(f"wing_{tag}", W_LE0, W_LE1, W_TE0, W_TE1, W_S0, W_S1, W_Y, PAINT_W, model, tmax=0.045, c0=0.0, c1=1.0, side=side, close_root=True)
    for k, (s0, s1) in enumerate(EL_SPLIT):
        f0, f1 = (s0 - W_S0) / (W_S1 - W_S0), (s1 - W_S0) / (W_S1 - W_S0)
        le0, le1 = lerp(W_LE0, W_LE1, f0), lerp(W_LE0, W_LE1, f1)
        te0, te1 = lerp(W_TE0, W_TE1, f0), lerp(W_TE0, W_TE1, f1)
        # elevon = trailing 20 %, slightly proud of the wing so its gaps read
        h0 = (le0 - EL_C * (le0 - te0), W_Y, s0 * side)
        h1 = (le1 - EL_C * (le1 - te1), W_Y, s1 * side)
        ob = surface(f"elevon_{tag}{k}", le0, le1, te0 - 0.02, te1 - 0.02, s0, s1, W_Y, PAINT_W, model, tmax=0.047,
                     c0=EL_C, c1=1.0, ns=12, nc=10, side=side, close_root=True)
        hf, mtx = hinge_frame(f"hinge_elevon_{tag}{k}", h0, h1, model)
        reparent_keep(ob, hf, mtx)
        controls[f"elevon_{tag}{k}"] = ob

# canards (all-moving, pivot at 45 % root chord)
C_LE0, C_LE1, C_TE0, C_TE1, C_S0, C_S1, C_Y = 9.55, 8.3, 7.95, 7.85, 0.62, 2.45, 0.08
for side, tag in ((1, "R"), (-1, "L")):
    ob = surface(f"canard_{tag}", C_LE0, C_LE1, C_TE0, C_TE1, C_S0, C_S1, C_Y, PAINT_W, model, tmax=0.04, side=side,
                 dihedral=math.radians(4), close_root=True, ns=20, nc=30)
    px = lerp(C_LE0, C_TE0, 0.45)
    hf, mtx = hinge_frame(f"hinge_canard_{tag}", (px, C_Y, 0.4 * side), (px - 0.05, C_Y + 0.15, 2.6 * side), model)
    reparent_keep(ob, hf, mtx)
    controls[f"canard_{tag}"] = ob

# fin + rudder (fin lies in the x/y plane)
F_LE0, F_LE1, F_TE0, F_TE1, F_S0, F_S1 = 6.3, 2.85, 0.75, 1.8, 0.45, 3.45
surface("fin", F_LE0, F_LE1, F_TE0 + 0.75, F_TE1 + 0.0, F_S0, F_S1, 0, PAINT_W, model, tmax=0.055, vertical=True, side=1, close_root=True)
rud = surface("rudder", lerp(F_LE0, F_LE1, 0.05) - 0.0, F_TE1 + 0.62, F_TE0 + 0.75, F_TE1 + 0.0, 0.55, 2.6, 0, PAINT_W, model,
              tmax=0.05, vertical=True, c0=0.0, c1=1.0, ns=10, nc=8)
bpy.data.objects.remove(rud)   # the fin already covers the rudder area: rudder drawn as an inset panel line instead
# fin-tip antenna fairing
def capsule(name, x0, x1, y, z, r, mat, parent, m=24):
    verts, faces = [], []
    n = 30
    for i in range(n + 1):
        u = i / n
        x = lerp(x0, x1, u)
        rr = r * math.sqrt(max(0.0, 1 - (2 * u - 1) ** 8))
        for j in range(m):
            a = j / m * 2 * math.pi
            verts.append(B(x, y + math.sin(a) * rr, z + math.cos(a) * rr))
    for i in range(n):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            faces.append((a, a + m, b + m, b))
    return mesh_obj(name, verts, faces, mat, parent)
capsule("fin_tip", 1.6, 3.2, 3.47, 0, 0.085, DARK, model)


# ------------------------------------------------------------------ intakes
def intake(side):
    tag = "R" if side > 0 else "L"
    verts, faces = [], []
    n, m = 40, 40
    zc, yc = 0.86, -0.5
    for i in range(n + 1):
        u = i / n
        x = lerp(9.75, 6.0, u)
        # D-shaped section: flat against the fuselage, rounded outside; shrinks into the body aft
        w = lerp(0.34, 0.06, smooth(0.15, 0.85, u))
        h = lerp(0.44, 0.26, smooth(0.3, 1.0, u))
        zoff = lerp(0.0, -0.30, smooth(0.1, 0.8, u))
        # swept mouth: top lip further forward
        for j in range(m):
            a = j / m * 2 * math.pi
            c, s = math.cos(a), math.sin(a)
            z = zc + zoff + (abs(c) ** 0.35 * math.copysign(1, c)) * w * (1.0 if c > 0 else 0.55)
            y = yc + (abs(s) ** 0.75 * math.copysign(1, s)) * h
            xx = x + 0.3 * (y - yc) / 0.44 * (1 - u)
            verts.append(B(xx, y, z * side))
    for i in range(n):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            faces.append((a, b, b + m, a + m) if side > 0 else (a, a + m, b + m, b))
    ob = mesh_obj(f"intake_{tag}", verts, faces, PAINT, model)
    sol = ob.modifiers.new("lip", "SOLIDIFY"); sol.thickness = 0.04; sol.offset = 1.0
    bev = ob.modifiers.new("bevel", "BEVEL"); bev.width = 0.012; bev.segments = 2; bev.limit_method = "ANGLE"
    # dark throat a little inside the mouth
    tv, tf = [], []
    for j in range(m):
        a = j / m * 2 * math.pi
        c, s = math.cos(a), math.sin(a)
        z = zc + (abs(c) ** 0.35 * math.copysign(1, c)) * 0.36 * (1.0 if c > 0 else 0.55)
        y = yc + (abs(s) ** 0.75 * math.copysign(1, s)) * 0.4
        tv.append(B(9.2, y, z * side))
    tv.append(B(9.2, yc, zc * side))
    for j in range(m):
        tf.append((j, (j + 1) % m, m) if side < 0 else ((j + 1) % m, j, m))
    mesh_obj(f"intake_throat_{tag}", tv, tf, BLACK, model)
    # splitter plate / boundary-layer gap strut
    sv = [B(9.6, yc + 0.35, (zc - 0.34) * side), B(9.6, yc - 0.35, (zc - 0.34) * side), B(8.2, yc - 0.3, (zc - 0.4) * side), B(8.2, yc + 0.3, (zc - 0.4) * side)]
    mesh_obj(f"intake_splitter_{tag}", sv, [(0, 1, 2, 3)], DARK, model, smooth_shade=False)
for s in (1, -1):
    intake(s)


# ------------------------------------------------------------------ canopy + cockpit
CAN_X0, CAN_X1 = 12.6, 8.9
def can_shape(u):
    """one-piece bubble: steep windscreen, peak over the seat, long taper into the dorsal spine"""
    h = 0.62 * smooth(0.0, 0.3, u) ** 0.6 * (1 - 0.6 * smooth(0.38, 1.0, u))
    w = 0.47 * smooth(-0.05, 0.25, u) ** 0.55 * (1 - 0.42 * smooth(0.45, 1.0, u))
    return h, w
def canopy():
    verts, faces = [], []
    n, m = 64, 32
    for i in range(n + 1):
        u = i / n
        x = lerp(CAN_X0, CAN_X1, u)
        hgt, wid = can_shape(u)
        base = section(x, math.pi / 2)[1] - 0.06
        for j in range(m + 1):
            a = math.pi * j / m
            verts.append(B(x, base + math.sin(a) * max(hgt, 0.001), math.cos(a) * max(wid, 0.001)))
    for i in range(n):
        for j in range(m):
            a = i * (m + 1) + j
            faces.append((a, a + m + 1, a + m + 2, a + 1))
    return mesh_obj("canopy", verts, faces, glass, model)
can = canopy()
# windscreen frame arch
for u in (0.26,):
    x = lerp(CAN_X0, CAN_X1, u)
    hgt, wid = can_shape(u)
    hgt += 0.012; wid += 0.012
    base = section(x, math.pi / 2)[1] - 0.06
    verts, faces = [], []
    m = 32
    for j in range(m + 1):
        a = math.pi * j / m
        for d in (-0.035, 0.035):
            verts.append(B(x + d, base + math.sin(a) * hgt, math.cos(a) * wid))
    for j in range(m):
        a = 2 * j
        faces.append((a, a + 1, a + 3, a + 2))
    ob = mesh_obj(f"canopy_arch_{u}", verts, faces, DARK, model)
    sol = ob.modifiers.new("t", "SOLIDIFY"); sol.thickness = 0.025
# cockpit interior: seat, pilot helmet, HUD glass
seat_x = 10.35
capsule("seat_back", seat_x - 0.25, seat_x + 0.15, section(seat_x, math.pi / 2)[1] + 0.12, 0, 0.26, SEAT, model)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.15, location=B(seat_x + 0.28, section(seat_x, math.pi / 2)[1] + 0.33, 0), segments=32, ring_count=16)
helmet = bpy.context.object; helmet.data.materials.append(HELMET); helmet.parent = model; bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.12, location=B(seat_x + 0.36, section(seat_x, math.pi / 2)[1] + 0.31, 0), segments=24, ring_count=12)
visor = bpy.context.object; visor.data.materials.append(DARK); visor.parent = model; bpy.ops.object.shade_smooth()
visor.scale = (0.9, 1.1, 0.7)
# IRST / optronics ball in front of the windscreen
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.11, location=B(12.55, section(12.55, math.pi / 2)[1] + 0.02, 0), segments=24, ring_count=12)
osf = bpy.context.object; osf.data.materials.append(DARK); osf.parent = model; bpy.ops.object.shade_smooth()

# refuelling probe (fixed, right of the windscreen) + pitot
def tube(name, p0, p1, r0, r1, mat, parent, m=16):
    a, b = Vector(p0), Vector(p1)
    d = (b - a)
    verts, faces = [], []
    ax = d.normalized()
    up = Vector((0, 1, 0)) if abs(ax.y) < 0.9 else Vector((1, 0, 0))
    e1 = ax.cross(up).normalized(); e2 = ax.cross(e1)
    for i, (p, r) in enumerate(((a, r0), (b, r1))):
        for j in range(m):
            t = j / m * 2 * math.pi
            q = p + (e1 * math.cos(t) + e2 * math.sin(t)) * r
            verts.append(B(q.x, q.y, q.z))
    for j in range(m):
        faces.append((j, (j + 1) % m, m + (j + 1) % m, m + j))
    verts.append(B(*b)); faces += [((j + 1) % m + m, j + m, 2 * m) for j in range(m)]
    return mesh_obj(name, verts, faces, mat, parent)
tube("probe", (11.6, 0.28, 0.42), (13.45, 0.42, 0.40), 0.05, 0.045, DARK, model)
tube("pitot", (15.25, -0.21, 0), (15.95, -0.21, 0), 0.025, 0.01, DARK, model)


# ------------------------------------------------------------------ engines: nozzles, burner faces, x-ray cores
def lathe(name, prof_pts, mat, parent, cx, cy, cz, m=48, cap=False):
    """prof_pts: [(x, r)] revolved around an axis parallel to x through (cy, cz)."""
    verts, faces = [], []
    for x, r in prof_pts:
        for j in range(m):
            a = j / m * 2 * math.pi
            verts.append(B(cx + x, cy + math.sin(a) * r, cz + math.cos(a) * r))
    n = len(prof_pts)
    for i in range(n - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            faces.append((a, b, b + m, a + m))
    return mesh_obj(name, verts, faces, mat, parent)


for side, tag in ((1, "R"), (-1, "L")):
    z = 0.5 * side
    # external shroud + petals (convergent nozzle)
    lathe(f"nozzle_shroud_{tag}", [(0.25, 0.47), (0.0, 0.47), (-0.55, 0.45), (-0.95, 0.41)], BURNT, model, 0, 0.02, z)
    for k in range(16):
        a = k / 16 * 2 * math.pi
        verts = []
        for (x, r) in ((-0.55, 0.455), (-0.98, 0.415), (-0.98, 0.415), (-0.55, 0.455)):
            pass
        da = 0.18
        pts = [(-0.5, 0.465, a - da), (-1.0, 0.43, a - da * 0.85), (-1.0, 0.43, a + da * 0.85), (-0.5, 0.465, a + da)]
        v = [B(x, 0.02 + math.sin(aa) * r, z + math.cos(aa) * r) for x, r, aa in pts]
        ob = mesh_obj(f"petal_{tag}{k}", v, [(0, 1, 2, 3)], BURNT, model, smooth_shade=False)
        sol = ob.modifiers.new("t", "SOLIDIFY"); sol.thickness = 0.018
    # inner liner (dark), flame holder rings and glowing burner face
    lathe(f"nozzle_liner_{tag}", [(-0.98, 0.40), (-0.3, 0.42), (0.6, 0.40)], BLACK, model, 0, 0.02, z)
    for xx in (0.25, 0.45):
        lathe(f"flameholder_{tag}{xx}", [(xx, 0.36), (xx - 0.03, 0.36), (xx - 0.03, 0.30), (xx, 0.30)], DARK, model, 0, 0.02, z)
    bv = [B(0.55, 0.02, z)] + [B(0.55, 0.02 + math.sin(j / 48 * 2 * math.pi) * 0.4, z + math.cos(j / 48 * 2 * math.pi) * 0.4) for j in range(48)]
    bf = [(0, 1 + (j + 1) % 48, 1 + j) if side > 0 else (0, 1 + j, 1 + (j + 1) % 48) for j in range(48)]
    burner_face = mesh_obj(f"burner_{tag}", bv, bf, BURNER, model, smooth_shade=False)
    # x-ray engine: casing, compressor stages, turbine, spinning fan blades
    core = bpy.data.objects.new(f"xray_engine_{tag}", None); link(core, model)
    lathe(f"xr_case_{tag}", [(6.4, 0.30), (5.8, 0.38), (4.2, 0.40), (2.6, 0.36), (1.0, 0.38), (0.4, 0.40)], XR_ENGINE, core, 0, 0.02, z)
    for k in range(10):
        xx = lerp(5.7, 3.2, k / 9)
        lathe(f"xr_stage_{tag}{k}", [(xx, 0.36), (xx - 0.05, 0.36), (xx - 0.05, 0.1), (xx, 0.1)], XR_ENGINE_W if k % 3 == 0 else XR_ENGINE, core, 0, 0.02, z, m=32)
    lathe(f"xr_shaft_{tag}", [(6.2, 0.08), (0.8, 0.08)], XR_ENGINE_W, core, 0, 0.02, z, m=16)
    lathe(f"xr_combustor_{tag}", [(3.0, 0.34), (2.2, 0.36), (1.6, 0.30)], XR_ENGINE_W, core, 0, 0.02, z, m=32)
    fan = bpy.data.objects.new(f"xr_fan_{tag}", None); link(fan, core)
    fan.location = B(6.1, 0.02, z)
    for k in range(18):
        a = k / 18 * 2 * math.pi
        v = []
        for (r, dx) in ((0.1, 0.06), (0.36, 0.12), (0.36, -0.12), (0.1, -0.06)):
            aa = a + dx * 1.5
            v.append(B(dx, math.sin(aa) * r, math.cos(aa) * r))
        mesh_obj(f"xr_blade_{tag}{k}", v, [(0, 1, 2, 3)], XR_ENGINE_W, fan, smooth_shade=False)


# ------------------------------------------------------------------ radar (AESA antenna, visible in x-ray mode)
radar = bpy.data.objects.new("xray_radar", None); link(radar, model)
radar.location = B(13.75, -0.12, 0)
ant_v, ant_f = [], []
m = 48
ant_v.append(B(0, 0, 0))
for j in range(m):
    a = j / m * 2 * math.pi
    ant_v.append(B(0, math.sin(a) * 0.43, math.cos(a) * 0.43))
ant_f = [(0, 1 + j, 1 + (j + 1) % m) for j in range(m)]
mesh_obj("xr_antenna", ant_v, ant_f, XR_RADAR, radar, smooth_shade=False)
for iy in range(-6, 7):
    for iz in range(-6, 7):
        y, zz = iy * 0.062, iz * 0.062
        if y * y + zz * zz > 0.39 ** 2:
            continue
        s = 0.022
        v = [B(0.01, y - s, zz - s), B(0.01, y - s, zz + s), B(0.01, y + s, zz + s), B(0.01, y + s, zz - s)]
        mesh_obj(f"xr_tile_{iy}_{iz}", v, [(0, 1, 2, 3)], XR_RADAR_W, radar, smooth_shade=False)
lathe("xr_radar_bay", [(13.75 - 0.0, 0.45), (13.2, 0.5), (12.9, 0.48)], XR_RADAR, model, 0, -0.12, 0)


# ------------------------------------------------------------------ stores: missiles, pylons, tanks
def missile(name, x_nose, y, z, length, r, parent, fins=True, white=True):
    body = WHITE if white else PAINT
    tube(f"{name}_body", (x_nose - length, y, z), (x_nose - r * 3.0, y, z), r, r, body, parent, m=20)
    # ogive nose
    verts, faces = [], []
    n, m = 12, 20
    for i in range(n + 1):
        u = i / n
        rr = r * math.sqrt(max(0.0, 1 - u * u))
        x = x_nose - r * 3.0 + u * r * 3.0
        for j in range(m):
            a = j / m * 2 * math.pi
            verts.append(B(x, y + math.sin(a) * rr, z + math.cos(a) * rr))
    for i in range(n):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            faces.append((a, b, b + m, a + m))
    mesh_obj(f"{name}_nose", verts, faces, DARK if not white else principled(f"{name}_seeker", (0.08, 0.08, 0.08), 0.2, coat=1.0), parent)
    if fins:
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            for (x0, x1, span) in ((x_nose - length + 0.05, x_nose - length + 0.55, r * 2.6), (x_nose - length * 0.45, x_nose - length * 0.45 + 0.3, r * 1.6)):
                v = [B(x0, y + math.sin(a) * r, z + math.cos(a) * r), B(x1, y + math.sin(a) * r, z + math.cos(a) * r),
                     B(x0 + (x1 - x0) * 0.35, y + math.sin(a) * (r + span), z + math.cos(a) * (r + span)),
                     B(x0, y + math.sin(a) * (r + span), z + math.cos(a) * (r + span))]
                ob = mesh_obj(f"{name}_fin{k}_{x0:.1f}", v, [(0, 1, 2, 3)], DARK, parent, smooth_shade=False)
                ob.modifiers.new("t", "SOLIDIFY").thickness = 0.012


for side, tag in ((1, "R"), (-1, "L")):
    # wingtip MICA IR on its launch rail
    capsule(f"rail_{tag}", 2.2, 4.2, W_Y + 0.0, 5.36 * side, 0.05, DARK, model)
    missile(f"mica_tip_{tag}", 4.6, W_Y, 5.36 * side, 3.1, 0.085, model)
    # under-wing: MICA EM + large long-range missile
    for k, (zz, ln, rr, xn) in enumerate(((2.75, 3.65, 0.09, 5.4), (4.0, 3.1, 0.085, 4.6))):
        py = [B(5.0 - k * 0.6, W_Y - 0.05, zz * side), B(2.9 - k * 0.6, W_Y - 0.05, zz * side), B(3.1 - k * 0.6, W_Y - 0.32, zz * side), B(4.9 - k * 0.6, W_Y - 0.32, zz * side)]
        ob = mesh_obj(f"pylon_{tag}{k}", py, [(0, 1, 2, 3)], PAINT, model, smooth_shade=False)
        ob.modifiers.new("t", "SOLIDIFY").thickness = 0.08
        missile(f"store_{tag}{k}", xn, W_Y - 0.42 - rr, zz * side, ln, rr, model)
# centreline drop tank
verts, faces = [], []
n, m = 40, 28
for i in range(n + 1):
    u = i / n
    x = lerp(4.2, 8.6, u)
    r = 0.36 * (math.sin(math.pi * u) ** 0.35)
    for j in range(m):
        a = j / m * 2 * math.pi
        verts.append(B(x, -1.22 + math.sin(a) * r, math.cos(a) * r))
for i in range(n):
    for j in range(m):
        a, b = i * m + j, i * m + (j + 1) % m
        faces.append((a, b, b + m, a + m))
mesh_obj("tank", verts, faces, PAINT, model)
py = [B(7.4, -0.75, 0), B(5.2, -0.75, 0), B(5.4, -0.9, 0), B(7.2, -0.9, 0)]
ob = mesh_obj("tank_pylon", py, [(0, 1, 2, 3)], PAINT, model, smooth_shade=False); ob.modifiers.new("t", "SOLIDIFY").thickness = 0.1

# navigation lights
for name, p, matl in (("nav_R", (2.0, W_Y, 5.32), NAV_G), ("nav_L", (2.0, W_Y, -5.32), NAV_R), ("nav_fin", (1.55, 3.47, 0), NAV_W)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05, location=B(*p), segments=12, ring_count=8)
    o = bpy.context.object; o.name = name; o.data.materials.append(matl); o.parent = model


# ------------------------------------------------------------------ markings (decals shrink-wrapped onto the skin)
def decal(name, image_name, center, size, normal, up, target, offset=0.004, rot=0.0):
    """Plane centred at `center` (three coords) facing `normal`, projected onto `target`."""
    m = decal_material(f"decal_{name}", image_name)
    c, nrm, upv = Vector(B(*center)), Vector(B(*normal)).normalized(), Vector(B(*up)).normalized()
    right = upv.cross(nrm).normalized()
    upv = nrm.cross(right).normalized()
    if rot:
        q = Matrix.Rotation(rot, 3, nrm)
        right, upv = q @ right, q @ upv
    w, h = size
    nx, ny = 12, 12
    verts, faces, uvs = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny
            p = c + right * (u - 0.5) * w + upv * (v - 0.5) * h + nrm * 0.25
            verts.append(tuple(p)); uvs.append((u, v))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    uvl = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            uvl.data[li].uv = uvs[me.loops[li].vertex_index]
    me.materials.append(m); me.shade_smooth()
    ob = bpy.data.objects.new(name, me); link(ob, model)
    sw = ob.modifiers.new("wrap", "SHRINKWRAP"); sw.target = target; sw.wrap_method = "PROJECT"
    sw.use_negative_direction = True; sw.use_positive_direction = True; sw.offset = offset
    sw.use_project_x = sw.use_project_y = sw.use_project_z = False
    # project along -normal (in object space of the decal == model space)
    nb = nrm
    ax = max(range(3), key=lambda i: abs(nb[i]))
    setattr(sw, ("use_project_x", "use_project_y", "use_project_z")[ax], True)
    return ob


wing_R, wing_L = bpy.data.objects["wing_R"], bpy.data.objects["wing_L"]
fin = bpy.data.objects["fin"]
intake_R, intake_L = bpy.data.objects["intake_R"], bpy.data.objects["intake_L"]
# roundels: upper right wing / lower left wing, and on both intake sides
decal("roundel_wing_R", "roundel.png", (3.6, 0.0, 3.7), (1.05, 1.05), (0, 1, 0), (1, 0, 0), wing_R)
decal("roundel_wing_Lb", "roundel.png", (3.6, -0.5, -3.7), (1.05, 1.05), (0, -1, 0), (1, 0, 0), wing_L)
decal("roundel_wing_Rb", "roundel.png", (3.6, -0.5, 3.7), (1.05, 1.05), (0, -1, 0), (1, 0, 0), wing_R)
decal("roundel_wing_L", "roundel.png", (3.6, 0.0, -3.7), (1.05, 1.05), (0, 1, 0), (1, 0, 0), wing_L)
decal("roundel_side_R", "roundel.png", (7.6, -0.35, 1.3), (0.72, 0.72), (0, 0, 1), (0, 1, 0), intake_R)
decal("roundel_side_L", "roundel.png", (7.6, -0.35, -1.3), (0.72, 0.72), (0, 0, -1), (0, 1, 0), intake_L)
# fin: code + small tricolour flash
decal("fincode_R", "fincode.png", (2.6, 1.9, 0.3), (1.5, 0.55), (0, 0, 1), (0, 1, 0), fin)
decal("fincode_L", "fincode_l.png", (2.6, 1.9, -0.3), (1.5, 0.55), (0, 0, -1), (0, 1, 0), fin)
decal("finflash_R", "finflash.png", (1.5, 2.85, 0.3), (0.55, 0.32), (0, 0, 1), (0, 1, 0), fin)
decal("finflash_L", "finflash.png", (1.5, 2.85, -0.3), (0.55, 0.32), (0, 0, -1), (0, 1, 0), fin)
# stencils: intake danger chevrons, rescue arrow by the canopy, walkway lines on the wing roots
decal("danger_R", "danger.png", (9.0, -0.15, 1.28), (0.6, 0.32), (0, 0, 1), (0, 1, 0), intake_R)
decal("danger_L", "danger.png", (9.0, -0.15, -1.28), (0.6, 0.32), (0, 0, -1), (0, 1, 0), intake_L)
decal("walk_R", "walkway.png", (5.6, 0.0, 1.45), (1.6, 0.7), (0, 1, 0), (1, 0, 0), wing_R)
decal("walk_L", "walkway.png", (5.6, 0.0, -1.45), (1.6, 0.7), (0, 1, 0), (1, 0, 0), wing_L)
decal("serial_R", "serial.png", (4.3, 0.35, 1.0), (1.1, 0.16), (0, 0, 1), (0, 1, 0), fus)
decal("serial_L", "serial_l.png", (4.3, 0.35, -1.0), (1.1, 0.16), (0, 0, -1), (0, 1, 0), fus)


# ------------------------------------------------------------------ save
for ob in bpy.data.objects:
    ob.select_set(False)
bpy.context.view_layer.update()
blend = ASSETS / "rafale.blend"
bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
print("saved", blend)

# glTF for three.js: the hidden x-ray helpers and decals stay out (the page draws its own mini jets plainly)
for ob in bpy.data.objects:
    ob.select_set(ob.type == "MESH" and not ob.name.startswith(("xr_", "decal")) and not any(p.name.startswith("xray") for p in ob.users_collection and [] or []))
glb = ROOT / "src" / "rafale.glb"
keep = [o for o in bpy.data.objects if o.type == "MESH"]
def in_xray(o):
    p = o
    while p:
        if p.name.startswith("xray"):
            return True
        p = p.parent
    return False
for o in bpy.data.objects:
    o.select_set(o.type in ("MESH", "EMPTY") and not in_xray(o) and not o.name.startswith("xr_"))
bpy.ops.export_scene.gltf(filepath=str(glb), use_selection=True, export_apply=True, export_yup=True,
                          export_materials="EXPORT", export_image_format="WEBP" if False else "AUTO",
                          export_draco_mesh_compression_enable=False)
print("saved", glb, os.path.getsize(glb) // 1024, "KB")
