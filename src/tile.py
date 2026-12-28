"""python src/tile.py <glob> <out.png> <cols> <cellwidth> : contact sheet of QA screenshots"""
import glob, sys
from PIL import Image
fs = sorted(glob.glob(sys.argv[1])); c, w = int(sys.argv[3]), int(sys.argv[4]); ims = [Image.open(f).convert('RGB') for f in fs]; h = max(round(i.height * w / i.width) for i in ims) + 6
S = Image.new('RGB', (c * (w + 6), -(-len(ims) // c) * h), '#f0f')
for i, im in enumerate(ims): S.paste(im.resize((w, round(im.height * w / im.width))), (i % c * (w + 6), i // c * h))
S.save(sys.argv[2])
