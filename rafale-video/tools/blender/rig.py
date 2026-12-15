"""Lighting / render setup shared by the hero renderer and the preview stills.

The page's three.js director describes each frame with a key light (red), a rim light (white) and a
burner glow; here they become Cycles sun lights plus long strip lights that only show in reflections
(the 'car commercial' look), on a transparent background that the page composites.
"""
import math

import bpy
from mathutils import Vector


def B(x, y, z):
    return Vector((x, -z, y))


def setup_render(w, h, samples=24, scene=None):
    sc = scene or bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.03
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    sc.cycles.max_bounces = 6
    sc.cycles.transparent_max_bounces = 12
    sc.cycles.transmission_bounces = 4
    sc.cycles.glossy_bounces = 3
    sc.cycles.diffuse_bounces = 2
    sc.cycles.sample_clamp_indirect = 4.0   # no fireflies through the x-ray layers
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 1.0
    sc.render.use_persistent_data = True
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.color_depth = "8"
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.0
    sc.render.use_motion_blur = False
    # world: near-black, faint warm tint so shadows are not dead flat
    world = bpy.data.worlds.new("world") if not sc.world else sc.world
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.006, 0.003, 0.003, 1)
    bg.inputs["Strength"].default_value = 1.0
    return sc


class Rig:
    def __init__(self, scene=None):
        self.sc = scene or bpy.context.scene
        self.cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        self.sc.collection.objects.link(self.cam)
        self.sc.camera = self.cam
        self.cam.data.sensor_fit = "VERTICAL"
        self.cam.data.clip_start = 0.1
        self.cam.data.clip_end = 3000
        self.key = self._sun("key", (1.0, 0.13, 0.08), 6.0, 2.0)
        self.rim = self._sun("rim", (1.0, 0.97, 0.94), 3.0, 1.0)
        self.fill = self._sun("fill", (0.55, 0.58, 0.66), 0.25, 8.0)
        self.burn = self._point("burn", (1.0, 0.32, 0.08))
        self.sweep = self._point("sweep", (1.0, 0.18, 0.12))
        # reflection strips: big emitters invisible to the camera, visible in glossy rays only
        self.strips = []
        for name, col, power in (("strip_red", (1.0, 0.08, 0.04), 1.0), ("strip_white", (1.0, 1.0, 1.0), 1.0), ("strip_red2", (1.0, 0.1, 0.05), 1.0)):
            lt = bpy.data.lights.new(name, "AREA")
            lt.shape = "RECTANGLE"; lt.size = 60; lt.size_y = 3.0
            lt.color = col; lt.energy = 0
            ob = bpy.data.objects.new(name, lt)
            ob.visible_camera = False
            ob.visible_diffuse = False
            self.sc.collection.objects.link(ob)
            self.strips.append(ob)

    def _sun(self, name, col, energy, angle_deg):
        lt = bpy.data.lights.new(name, "SUN")
        lt.color = col; lt.energy = energy; lt.angle = math.radians(angle_deg)
        ob = bpy.data.objects.new(name, lt)
        self.sc.collection.objects.link(ob)
        return ob

    def _point(self, name, col):
        lt = bpy.data.lights.new(name, "POINT")
        lt.color = col; lt.energy = 0; lt.shadow_soft_size = 0.6
        ob = bpy.data.objects.new(name, lt)
        self.sc.collection.objects.link(ob)
        return ob

    @staticmethod
    def aim(ob, direction3):
        """Point a light along -direction (direction given in three.js coords, from target to light)."""
        d = B(*direction3).normalized()
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = (-d).to_track_quat("-Z", "Y")

    def set_camera(self, pos, target, fov_deg, roll=0.0, shift=(0, 0), w=1080, h=1920):
        p, t = B(*pos), B(*target)
        self.cam.location = p
        fwd = (t - p).normalized()
        q = fwd.to_track_quat("-Z", "Z")
        self.cam.rotation_mode = "QUATERNION"
        from mathutils import Quaternion
        # roll: three.js uses up = (sin r, cos r, 0) in world space; approximate with a roll about the view axis
        self.cam.rotation_quaternion = q @ Quaternion((0, 0, 1), -roll) if roll else q
        self.cam.data.angle = math.radians(fov_deg)          # vertical (sensor_fit VERTICAL)
        m = max(w, h)
        # three.js setViewOffset(-sx, -sy) moves the picture right/down by (sx, sy) px
        self.cam.data.shift_x = -shift[0] / m
        self.cam.data.shift_y = shift[1] / m

    def set_lights(self, key_dir, rim_dir, key_i, rim_i, target, burner=0.0, burner_pos=None, sweep=None, cam_pos=None):
        self.aim(self.key, key_dir); self.key.data.energy = key_i * 0.32
        self.aim(self.rim, rim_dir); self.rim.data.energy = rim_i * 3.0
        # fill comes from the camera side (raised), so the visible flank never goes fully black
        if cam_pos is not None:
            v = [cam_pos[k] - target[k] for k in range(3)]
            n = max(1e-6, sum(c * c for c in v) ** 0.5)
            fd = (v[0] / n, v[1] / n + 0.55, v[2] / n)
            self.aim(self.fill, fd); self.fill.data.energy = 2.2
        else:
            self.aim(self.fill, (-0.4, 0.6, 0.75)); self.fill.data.energy = 0.55
        self.burn.data.energy = burner * 9000
        if burner_pos is not None:
            self.burn.location = B(*burner_pos)
        if sweep:
            self.sweep.location = B(*sweep["pos"]); self.sweep.data.energy = sweep["intensity"] * 900
        else:
            self.sweep.data.energy = 0
        # reflection strips on a ring around the target, facing it
        tg = B(*target)
        cp = B(*cam_pos) if cam_pos else tg + Vector((20, 0, 5))
        side = (tg - cp); side.z = 0; side = side.normalized()
        perp = Vector((-side.y, side.x, 0))
        spots = ((perp * 26 + Vector((0, 0, 14)), 260 * key_i / 5.5),        # red overhead-side strip
                 (-perp * 24 + Vector((0, 0, 9)) + side * 10, 600 * rim_i),   # white strip behind-side
                 (Vector((0, 0, -16)) - side * 18, 120 * key_i / 5.5))        # red low strip (belly reflections)
        for ob, (off, e) in zip(self.strips, spots):
            ob.location = tg + off
            d = (tg - ob.location).normalized()
            ob.rotation_mode = "QUATERNION"
            ob.rotation_quaternion = d.to_track_quat("-Z", "Y")
            ob.data.energy = e
