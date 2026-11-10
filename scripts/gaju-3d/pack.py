# Packs the 36 turntable renders into sprite sheets for the site (big for desktop, small for phones)
# and prints the numbers city.js needs: frame size, the grip point (where the rope runs through his trunk).
import json, sys, glob
from PIL import Image

src = sys.argv[1]; out = sys.argv[2]
info = json.load(open(f'{src}/info.json'))
fs = sorted(glob.glob(f'{src}/f*.png'))
ims = [Image.open(f).convert('RGBA') for f in fs]
# one crop box for every frame, so the grip stays put
box = None
for im in ims:
    b = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
pad = 6
box = (max(0, box[0] - pad), max(0, box[1] - pad), box[2] + pad, box[3] + pad)
gx, gy = info['grip'][0] - box[0], info['grip'][1] - box[1]
W, H = box[2] - box[0], box[3] - box[1]
cols = 6; rows = (len(ims) + cols - 1) // cols
res = {'frames': len(ims), 'cols': cols, 'rows': rows, 'renderW': W, 'renderH': H, 'gripX': round(gx / W, 4), 'gripY': round(gy / H, 4),
       'behind': [1 if f['behind'] else 0 for f in info['frames']]}
for name, fw in (('gaju-3d.webp', int(sys.argv[3])), ('gaju-3d-sm.webp', int(sys.argv[4]))):
    fh = round(fw * H / W)
    sheet = Image.new('RGBA', (fw * cols, fh * rows), (0, 0, 0, 0))
    for i, im in enumerate(ims):
        fr = im.crop(box).resize((fw, fh), Image.LANCZOS)
        sheet.paste(fr, ((i % cols) * fw, (i // cols) * fh))
    sheet.save(f'{out}/{name}', 'WEBP', quality=int(sys.argv[5]) if len(sys.argv) > 5 else 82, method=6, alpha_quality=90)
    res[name] = [fw, fh]
print(json.dumps(res))
