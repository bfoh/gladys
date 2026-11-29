#!/usr/bin/env python3
"""Regenerate the derived stills and resized logos. Requires Pillow.

Run from the project root:  python3 scripts/derive-assets.py

Every output is a crop or resize of a supplied file. Nothing is retouched,
recoloured or generated, and logo proportions are never changed.
"""
import os
import shutil
from PIL import Image

MEDIA = 'public/media'
BRAND = 'public/brand'
os.makedirs(f'{MEDIA}/optimized', exist_ok=True)
os.makedirs(f'{BRAND}/optimized', exist_ok=True)

# 1. Original photograph and crops (pixel boxes in the 2016x1512 original).
shutil.copyfile('reference/property-original.jpeg', f'{MEDIA}/property-original.jpg')
original = Image.open('reference/property-original.jpeg')
for name, box in {
    'lodge-roof-sky': (720, 180, 1500, 1220),
    'beat-architecture': (500, 640, 1640, 1100),
    'beat-details': (760, 900, 1300, 1512),
}.items():
    original.crop(box).save(f'{MEDIA}/{name}.jpg', quality=86, progressive=True, optimize=True)

# 2. WebP variants for srcset.
def webp(src, name, widths, quality=78):
    image = Image.open(src).convert('RGB')
    for width in widths:
        out = image if width >= image.width else image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
        out.save(f'{MEDIA}/optimized/{name}-{out.width}.webp', quality=quality, method=6)

webp(f'{MEDIA}/hero-desktop.jpg', 'hero-desktop', [1280, 1920], 80)
webp(f'{MEDIA}/hero-mobile.jpg', 'hero-mobile', [480, 720], 80)
webp(f'{MEDIA}/lodge-roof-sky.jpg', 'lodge-roof-sky', [480, 780])
webp(f'{MEDIA}/arrival-scroll.jpg', 'arrival-scroll', [720, 1280])
webp(f'{MEDIA}/beat-architecture.jpg', 'beat-architecture', [720, 1140])
webp(f'{MEDIA}/beat-details.jpg', 'beat-details', [540])
webp(f'{MEDIA}/veranda-detail.jpg', 'veranda-detail', [720, 1280])

# 3. Logos: proportional resize only.
def logo(name, widths):
    image = Image.open(f'{BRAND}/{name}.png').convert('RGBA')
    for width in widths:
        out = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
        out.save(f'{BRAND}/optimized/{name}-{width}.webp', quality=92, alpha_quality=100, method=6)

logo('logo-horizontal', [246, 492, 738])
logo('logo-stacked', [360, 720])
logo('logo-symbol', [160, 320, 640])

# 4. Browser icons: the approved G on ivory.
symbol = Image.open(f'{BRAND}/logo-symbol.png').convert('RGBA')
for size, path in [(256, 'src/app/icon.png'), (180, 'src/app/apple-icon.png')]:
    canvas = Image.new('RGBA', (size, size), (245, 239, 230, 255))
    mark = symbol.resize((int(size * 0.78), int(size * 0.78)), Image.LANCZOS)
    canvas.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    canvas.convert('RGB').save(path)

print('Derived assets written.')
