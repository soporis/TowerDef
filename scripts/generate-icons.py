"""Génère les icônes PWA TowerDef (public/icons/icon-192.png et icon-512.png).
Requiert Pillow : pip install pillow, puis python3 scripts/generate-icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

def icon(size, path):
    img = Image.new('RGB', (size, size), (16, 24, 32))
    d = ImageDraw.Draw(img)
    s = size / 512
    d.line([(0, 150*s), (512*s, 150*s), (512*s, 300*s), (0, 300*s), (0, 420*s), (512*s, 420*s)],
           fill=(201, 168, 106), width=int(46*s))
    cx, cy = 256*s, 256*s
    d.ellipse([cx-105*s, cy-105*s, cx+105*s, cy+105*s], fill=(58, 110, 165),
              outline=(255, 209, 102), width=int(10*s))
    d.ellipse([cx-45*s, cy-45*s, cx+45*s, cy+45*s], fill=(219, 234, 254))
    for dx in (-80, -28, 28, 80):
        d.rectangle([cx+dx*s-16*s, cy-150*s, cx+dx*s+16*s, cy-105*s], fill=(58, 110, 165))
    img.save(path)

if __name__ == '__main__':
    out = Path(__file__).parent.parent / 'public' / 'icons'
    out.mkdir(parents=True, exist_ok=True)
    icon(192, out / 'icon-192.png')
    icon(512, out / 'icon-512.png')
    print('Icônes générées dans', out)
