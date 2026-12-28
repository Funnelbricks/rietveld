"""Contact sheet of the renders on a light background: python src/sheet.py <dir> <out.png> [cols] [cell]"""
import glob, os, sys
from PIL import Image, ImageOps
d, out = sys.argv[1:3]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 3; c = int(sys.argv[4]) if len(sys.argv) > 4 else 600
fs = sorted(glob.glob(d + '/*.png')); S = Image.new('RGB', (cols * c, -(-len(fs) // cols) * c), '#e6e9ec')
for i, f in enumerate(fs):
    im = ImageOps.contain(Image.open(f).convert('RGBA'), (c, c)); S.paste(im, (i % cols * c, i // cols * c), im)
S.save(out)
