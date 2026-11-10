# Paints the blanket cloth (RGB = colour, A = embroidery height) at 2048x2048.
# u (x) runs along his body, v (y) runs round him from one flank, over the back, to the other flank.
import math
from PIL import Image, ImageDraw, ImageFilter

S = 2048
RED = (196, 22, 14); DEEP = (150, 12, 10); GOLD = (232, 168, 52); WHITE = (250, 238, 220); ORANGE = (248, 118, 24)
img = Image.new('RGB', (S, S), RED)
h = Image.new('L', (S, S), 90)
d = ImageDraw.Draw(img); dh = ImageDraw.Draw(h)

# subtle weave colour noise
import random
random.seed(3)
for i in range(9000):
    x, y = random.randrange(S), random.randrange(S)
    c = random.choice([DEEP, (210, 30, 18)])
    d.point((x, y), fill=c)

def ring(cx, cy, r, w, col, hv=200):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=col, width=w)
    dh.ellipse((cx - r, cy - r, cx + r, cy + r), outline=hv, width=w)

def petals(cx, cy, r0, r1, n, col, width, rot=0, hv=220, fill=True):
    for k in range(n):
        a = rot + 2 * math.pi * k / n
        pts = []
        for t in range(0, 21):
            s = t / 20
            rr = r0 + (r1 - r0) * s
            off = math.sin(math.pi * s) * width
            pts.append((cx + rr * math.cos(a) - off * math.sin(a), cy + rr * math.sin(a) + off * math.cos(a)))
        for t in range(20, -1, -1):
            s = t / 20
            rr = r0 + (r1 - r0) * s
            off = -math.sin(math.pi * s) * width
            pts.append((cx + rr * math.cos(a) - off * math.sin(a), cy + rr * math.sin(a) + off * math.cos(a)))
        if fill:
            d.polygon(pts, fill=col); dh.polygon(pts, fill=hv)
        else:
            d.line(pts + [pts[0]], fill=col, width=6); dh.line(pts + [pts[0]], fill=hv, width=6)

def medallion(cx, cy, R):
    petals(cx, cy, R * 0.55, R * 1.0, 12, WHITE, R * 0.16, hv=235)
    petals(cx, cy, R * 0.6, R * 0.92, 12, ORANGE, R * 0.07, hv=210)
    ring(cx, cy, int(R * 0.55), 10, WHITE)
    petals(cx, cy, R * 0.18, R * 0.5, 8, WHITE, R * 0.11, rot=math.pi / 8, hv=235)
    petals(cx, cy, R * 0.22, R * 0.46, 8, RED, R * 0.04, rot=math.pi / 8, hv=120)
    d.ellipse((cx - R * .14, cy - R * .14, cx + R * .14, cy + R * .14), fill=ORANGE); dh.ellipse((cx - R * .14, cy - R * .14, cx + R * .14, cy + R * .14), fill=230)
    d.ellipse((cx - R * .06, cy - R * .06, cx + R * .06, cy + R * .06), fill=WHITE)
    for k in range(24):
        a = 2 * math.pi * (k + .5) / 24
        x, y = cx + R * 1.1 * math.cos(a), cy + R * 1.1 * math.sin(a)
        d.ellipse((x - 9, y - 9, x + 9, y + 9), fill=WHITE); dh.ellipse((x - 9, y - 9, x + 9, y + 9), fill=225)

# a medallion on each flank, a lotus band along the spine
medallion(S * 0.5, S * 0.24, S * 0.17)
medallion(S * 0.5, S * 0.76, S * 0.17)
for k in range(7):
    cx = S * (0.14 + 0.72 * k / 6)
    petals(cx, S * 0.5, 0, S * 0.045, 4, WHITE, S * 0.012, rot=math.pi / 4, hv=230)
d.line((S * 0.08, S * 0.46, S * 0.92, S * 0.46), fill=WHITE, width=8); dh.line((S * 0.08, S * 0.46, S * 0.92, S * 0.46), fill=220, width=8)
d.line((S * 0.08, S * 0.54, S * 0.92, S * 0.54), fill=WHITE, width=8); dh.line((S * 0.08, S * 0.54, S * 0.92, S * 0.54), fill=220, width=8)

# gold border with a zigzag, all round
B = int(S * 0.045)
for (x0, y0, x1, y1) in ((0, 0, S, B), (0, S - B, S, S), (0, 0, B, S), (S - B, 0, S, S)):
    d.rectangle((x0, y0, x1, y1), fill=GOLD); dh.rectangle((x0, y0, x1, y1), fill=200)
d.rectangle((B, B, S - B, S - B), outline=WHITE, width=10); dh.rectangle((B, B, S - B, S - B), outline=215, width=10)
step = 46
for i in range(0, S, step):
    for (a, b) in (((i, B * .25), (i + step / 2, B * .75)), ((i + step / 2, B * .75), (i + step, B * .25))):
        for (fx, fy) in ((lambda p: p, None),):
            pass
    pts_top = [(i, B * .3), (i + step / 2, B * .7), (i + step, B * .3)]
    for tr in (lambda p: p, lambda p: (p[0], S - p[1]), lambda p: (p[1], p[0]), lambda p: (S - p[1], p[0])):
        P = [tr(p) for p in pts_top]
        d.line(P, fill=DEEP, width=7); dh.line(P, fill=150, width=7)

h = h.filter(ImageFilter.GaussianBlur(2))
img = img.filter(ImageFilter.GaussianBlur(0.8))
out = img.convert('RGBA'); out.putalpha(h)
out.save('blanket.png')
img.resize((512, 512)).save('blanket-preview.png')
