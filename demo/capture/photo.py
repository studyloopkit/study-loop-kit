"""A phone photo of the marked check sheet, for the demo film's photo beat (synthetic: no child, no real page).
    python3 demo/capture/photo.py sheet-marked.png photo.jpg
The A4 page lies a little askew on a warm table, with soft light from one side and a faint shadow. Needs Pillow.
"""
import random
import sys

from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1], sys.argv[2]
W, H = 1200, 1600
rnd = random.Random(7)

# the table: a warm wood-like gradient with fine grain
bg = Image.new("RGB", (W, H), (176, 138, 98))
px = bg.load()
for y in range(H):
    for x in range(0, W):
        g = int(10 * ((x * 0.013 + (y * 0.002)) % 1.0))
        n = rnd.randint(-5, 5)
        px[x, y] = (176 + g + n, 138 + g + n, 98 + g // 2 + n)
bg = bg.filter(ImageFilter.GaussianBlur(1.2))

page = Image.open(src).convert("RGB")
pw, ph = page.size
# the page's corners in the photo (slightly askew, a little perspective)
dst = [(150, 120), (1075, 150), (1110, 1480), (110, 1450)]


def coeffs(pa, pb):
    import numpy as np
    m = []
    for p1, p2 in zip(pa, pb):
        m.append([p1[0], p1[1], 1, 0, 0, 0, -p2[0] * p1[0], -p2[0] * p1[1]])
        m.append([0, 0, 0, p1[0], p1[1], 1, -p2[1] * p1[0], -p2[1] * p1[1]])
    A = np.array(m, dtype=float)
    B = np.array(pb, dtype=float).reshape(8)
    return list(np.linalg.solve(A, B))


src_pts = [(0, 0), (pw, 0), (pw, ph), (0, ph)]
c = coeffs(dst, src_pts)
warped = page.transform((W, H), Image.PERSPECTIVE, c, Image.BICUBIC)
mask = Image.new("L", (W, H), 0)
ImageDraw.Draw(mask).polygon(dst, fill=255)
# soft shadow under the page
sh = Image.new("L", (W, H), 0)
ImageDraw.Draw(sh).polygon([(x + 14, y + 22) for x, y in dst], fill=120)
sh = sh.filter(ImageFilter.GaussianBlur(18))
bg.paste((70, 50, 30), (0, 0), sh)
bg.paste(warped, (0, 0), mask)
# light from the top left, a little falloff
light = Image.new("L", (W, H))
lp = light.load()
for y in range(H):
    for x in range(W):
        d = ((x / W) * 0.6 + (y / H) * 0.4)
        lp[x, y] = int(255 * (1.0 - 0.22 * d))
bg = Image.composite(bg, Image.new("RGB", (W, H), (0, 0, 0)), light)
bg.save(out, quality=88)
print(out)
