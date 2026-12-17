"""Vertical 1080x1920 recut of a landscape photo: blurred, darkened cover background + the whole photo, sharp,
feathered top and bottom (so a car is seen whole in 9:16).

usage: python tools/vcut.py <in.jpg> <out_v.jpg> [photo width=1440] [centre y=760] [subject x=0.5]
"""
import sys
from PIL import Image, ImageFilter, ImageDraw, ImageEnhance
src, dst = sys.argv[1], sys.argv[2]
fw = int(sys.argv[3]) if len(sys.argv) > 3 else 1440      # width of the sharp photo (sides cropped a little)
cy = int(sys.argv[4]) if len(sys.argv) > 4 else 760       # its vertical centre
cx = float(sys.argv[5]) if len(sys.argv) > 5 else 0.5     # horizontal centre of the subject in the photo
im = Image.open(src).convert('RGB')
W, H = 1080, 1920
s = max(W / im.width, H / im.height)
bg = im.resize((int(im.width * s) + 1, int(im.height * s) + 1), Image.LANCZOS)
bg = bg.crop(((bg.width - W) // 2, (bg.height - H) // 2, (bg.width - W) // 2 + W, (bg.height - H) // 2 + H))
bg = ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(40))).enhance(0.55)
fh = int(im.height * fw / im.width)
fg = im.resize((fw, fh), Image.LANCZOS)
x0 = int(min(max(cx * fw - W / 2, 0), fw - W))
fg = fg.crop((x0, 0, x0 + W, fh))
m = Image.new('L', fg.size, 255); d = ImageDraw.Draw(m); f = 70
for i in range(f):
    a = int(255 * i / f); d.line([(0, i), (W, i)], fill=a); d.line([(0, fh - 1 - i), (W, fh - 1 - i)], fill=a)
bg.paste(fg, (0, cy - fh // 2), m)
bg.save(dst, quality=92)
