"""src/shots/*.png (from render.mjs) -> img/*.webp + a half-size version. Run: uv run --with pillow python src/posters.py"""
import glob, os
from PIL import Image
for f in glob.glob('src/shots/*.png'):
    n = os.path.basename(f)[:-4]; im = Image.open(f); im.save(f'img/{n}.webp', quality=84, method=6)
    im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(f'img/{n}-{im.width // 2}.webp', quality=82, method=6)
