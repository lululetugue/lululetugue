"""Textures for the Blender jet, drawn with Pillow: panel lines, grime, markings, stencils.

Panel maps (R = recessed panel line, G = grime / mottling, B = raised rivets) are planar projections
of the model frame: top view = x in [-0.5, 16], span z in [-6.5, 6.5]; side view = x in [-0.5, 16], y in [-2.5, 4].
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

FONTS = Path(__file__).resolve().parents[2] / "src" / "fonts"
X0, X1 = -0.5, 16.0
TOP = (4096, 3226)      # px for (x span 16.5 m, z span 13 m)
SIDE = (4096, 1614)     # (x 16.5 m, y 6.5 m)


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


def _top_px(x, z):
    return ((x - X0) / (X1 - X0) * TOP[0], (z + 6.5) / 13 * TOP[1])


def _side_px(x, y):
    return ((x - X0) / (X1 - X0) * SIDE[0], (1 - (y + 2.5) / 6.5) * SIDE[1])


def grime(size, seed):
    rnd = random.Random(seed)
    g = Image.new("L", size, 128)
    d = ImageDraw.Draw(g)
    for _ in range(2600):
        x, y = rnd.uniform(0, size[0]), rnd.uniform(0, size[1])
        r = rnd.uniform(8, 90)
        v = 128 + rnd.choice((-1, 1)) * rnd.randint(4, 22)
        d.ellipse((x - r, y - r, x + r, y + r), fill=v)
    g = g.filter(ImageFilter.GaussianBlur(14))
    # streaks running aft (oil / exhaust)
    s = Image.new("L", size, 0)
    ds = ImageDraw.Draw(s)
    for _ in range(500):
        x, y = rnd.uniform(0, size[0]), rnd.uniform(0, size[1])
        ln = rnd.uniform(40, 260)
        ds.line((x, y, x - ln, y + rnd.uniform(-4, 4)), fill=rnd.randint(10, 40), width=rnd.randint(2, 7))
    s = s.filter(ImageFilter.GaussianBlur(3))
    return Image.eval(Image.composite(Image.new("L", size, 0), g, s), lambda v: v)


def panel_map(size, to_px, lines, rects, rivet_rows, seed):
    W = size[0] / (X1 - X0) / 120  # px per mm-ish scale factor
    line = Image.new("L", size, 0)
    dl = ImageDraw.Draw(line)
    lw = max(2, int(size[0] / 1400))
    for pts in lines:
        dl.line([to_px(*p) for p in pts], fill=255, width=lw)
    for (x0, a0, x1, a1) in rects:
        p0, p1 = to_px(x0, a0), to_px(x1, a1)
        dl.rounded_rectangle((min(p0[0], p1[0]), min(p0[1], p1[1]), max(p0[0], p1[0]), max(p0[1], p1[1])), radius=6, outline=255, width=lw)
    line = line.filter(ImageFilter.GaussianBlur(0.8))
    riv = Image.new("L", size, 0)
    dr = ImageDraw.Draw(riv)
    for pts, step in rivet_rows:
        for (pa, pb) in zip(pts, pts[1:]):
            a, b = to_px(*pa), to_px(*pb)
            n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / step))
            for k in range(n + 1):
                x = a[0] + (b[0] - a[0]) * k / n
                y = a[1] + (b[1] - a[1]) * k / n
                dr.ellipse((x - 1.6, y - 1.6, x + 1.6, y + 1.6), fill=200)
    riv = riv.filter(ImageFilter.GaussianBlur(0.7))
    return Image.merge("RGB", (line, grime(size, seed), riv))


def build_panels(out):
    # ---- top view (wings, canards, fuselage spine)
    lines, rects, rivets = [], [], []
    for x in (1.2, 2.4, 3.6, 4.8, 6.0, 7.2, 8.4, 9.4, 12.3, 13.2):       # fuselage frames
        lines.append([(x, -1.15), (x, 1.15)])
    for z in (-0.55, 0.55):                                               # stringers along the spine
        lines.append([(0.3, z), (9.3, z)])
    for s in (1, -1):
        # wing: spanwise spar lines parallel to the leading edge, ribs, elevon hinge gap, slat line
        for f in (0.12, 0.45, 0.8):
            lines.append([(7.75 - f * (7.75 - 0.85), 0.6 * s), (2.7 - f * (2.7 - 1.6), 5.3 * s)])
        for zz in (1.6, 2.6, 3.6, 4.5):
            u = (zz - 0.6) / 4.7
            le, te = 7.75 + (2.7 - 7.75) * u, 0.85 + (1.6 - 0.85) * u
            lines.append([(le - 0.12 * (le - te), zz * s), (te + 0.2 * (le - te), zz * s)])
        lines.append([(1.0, 2.95 * s), (1.35, 2.95 * s)])                 # elevon split
        rects += [(5.6, 1.2 * s, 4.6, 1.9 * s), (3.9, 2.2 * s, 3.1, 2.9 * s), (2.6, 3.3 * s, 2.0, 3.9 * s)]
        rivets.append(([(7.75 - 0.12 * 6.9, 0.6 * s), (2.7 - 0.12 * 1.1, 5.3 * s)], 14))
        rivets.append(([(7.75 - 0.8 * 6.9, 0.6 * s), (2.7 - 0.8 * 1.1, 5.3 * s)], 14))
        # canard hinge + panel
        lines.append([(8.65, 0.62 * s), (8.1, 2.45 * s)])
        rects.append((8.8, 0.25 * s, 8.2, 0.5 * s))
    for x in (1.2, 2.4, 3.6, 4.8, 6.0, 7.2, 8.4):
        rivets.append(([(x, -1.1), (x, 1.1)], 12))
    panel_map(TOP, _top_px, lines, rects, rivets, 1).save(out / "panels_top.png")

    # ---- side view (fuselage sides, fin)
    lines, rects, rivets = [], [], []
    for x in (1.2, 2.4, 3.6, 4.8, 6.0, 7.2, 8.4, 9.4, 12.3, 13.2):
        lines.append([(x, -0.9), (x, 0.75)])
        rivets.append(([(x, -0.85), (x, 0.7)], 12))
    for y in (0.35, -0.35):
        lines.append([(0.3, y), (13.1, y)])
    rects += [(12.9, -0.25, 12.4, 0.2), (8.2, 0.05, 7.2, 0.45), (5.4, -0.6, 4.4, -0.1), (3.2, 0.05, 2.4, 0.45), (11.4, -0.55, 10.6, -0.15)]
    # fin: spar lines, rudder outline
    lines.append([(6.3, 0.45), (2.85, 3.45)])
    lines.append([(4.6, 0.6), (2.3, 3.3)])
    lines += [[(2.05, 0.55), (2.05, 2.6)], [(2.05, 2.6), (0.85, 2.6)]]    # rudder hinge + top
    rects.append((3.9, 1.3, 3.2, 1.9))
    rivets.append(([(6.0, 0.6), (2.75, 3.4)], 12))
    panel_map(SIDE, _side_px, lines, rects, rivets, 2).save(out / "panels_side.png")


def roundel(out):
    S = 1024
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = S / 2
    for r, col in ((0.48, (38, 52, 92, 255)), (0.33, (226, 226, 222, 255)), (0.17, (206, 22, 28, 255))):
        d.ellipse((c - r * S, c - r * S, c + r * S, c + r * S), fill=col)
    # slight wear
    im = _wear(im, 5)
    im.save(out / "roundel.png")


def _wear(im, seed):
    rnd = random.Random(seed)
    a = im.split()[3]
    mask = Image.new("L", im.size, 255)
    dm = ImageDraw.Draw(mask)
    for _ in range(260):
        x, y = rnd.uniform(0, im.size[0]), rnd.uniform(0, im.size[1])
        r = rnd.uniform(1, 6)
        dm.ellipse((x - r, y - r, x + r, y + r), fill=rnd.randint(90, 200))
    im.putalpha(Image.composite(a, Image.new("L", im.size, 0), mask.filter(ImageFilter.GaussianBlur(1))))
    return im


def text_decal(out, name, text, size, fnt, fsize, fill=(20, 22, 26, 235), mirror=False, box=None):
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f = font(fnt, fsize)
    bb = d.textbbox((0, 0), text, font=f)
    x = (size[0] - (bb[2] - bb[0])) / 2 - bb[0]
    y = (size[1] - (bb[3] - bb[1])) / 2 - bb[1]
    if box:
        d.rectangle((0, 0, size[0], size[1]), outline=box, width=10)
    d.text((x, y), text, font=f, fill=fill)
    im = _wear(im, hash(name) % 100)
    im.save(out / f"{name}.png")
    if mirror:
        im.save(out / f"{name}_l.png")


def build_markings(out):
    roundel(out)
    # fin code (invented): reads correctly on both sides
    text_decal(out, "fincode", "LD-01", (1500, 550), "anton-latin-400-normal.woff2", 430, fill=(18, 20, 24, 235), mirror=True)
    # fin flash: blue / white / red bars
    im = Image.new("RGBA", (550, 320), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, col in enumerate(((38, 52, 92, 255), (226, 226, 222, 255), (206, 22, 28, 255))):
        d.rectangle((i * 550 / 3, 0, (i + 1) * 550 / 3, 320), fill=col)
    _wear(im, 9).save(out / "finflash.png")
    # intake danger triangle + text
    im = Image.new("RGBA", (600, 320), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([(30, 290), (140, 40), (250, 290)], outline=(200, 24, 24, 240), width=18)
    d.text((126, 110), "!", font=font("anton-latin-400-normal.woff2", 140), fill=(200, 24, 24, 240))
    d.text((280, 110), "DANGER", font=font("jetbrains-mono-latin-700-normal.woff2", 64), fill=(200, 24, 24, 240))
    _wear(im, 3).save(out / "danger.png")
    # rescue arrow (canopy release)
    for name, flip in (("rescue", False), ("rescue_l", True)):
        im = Image.new("RGBA", (900, 300), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rectangle((40, 120, 640, 180), fill=(210, 140, 30, 235))
        d.polygon([(640, 70), (860, 150), (640, 230)], fill=(210, 140, 30, 235))
        d.text((60, 196), "RESCUE", font=font("jetbrains-mono-latin-700-normal.woff2", 72), fill=(210, 140, 30, 235))
        if flip:
            im = ImageOps.mirror(im)
            # keep the text readable: redraw it unmirrored
            d = ImageDraw.Draw(im)
            d.rectangle((0, 190, 900, 300), fill=(0, 0, 0, 0))
            d.text((420, 196), "RESCUE", font=font("jetbrains-mono-latin-700-normal.woff2", 72), fill=(210, 140, 30, 235))
        _wear(im, 4).save(out / f"{name}.png")
    # walkway boundary on the wing roots
    im = Image.new("RGBA", (1600, 700), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle((20, 20, 1580, 680), outline=(30, 32, 36, 200), width=14)
    d.text((70, 560), "NO STEP", font=font("jetbrains-mono-latin-700-normal.woff2", 70), fill=(30, 32, 36, 210))
    _wear(im, 6).save(out / "walkway.png")
    text_decal(out, "serial", "LE DOSSIER  N°01", (1100, 160), "jetbrains-mono-latin-700-normal.woff2", 92, fill=(24, 26, 30, 220), mirror=True)


def build_all(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    build_panels(out)
    build_markings(out)
