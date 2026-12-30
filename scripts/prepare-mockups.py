"""Turn the raw Figma exports into the homepage mockups.
   python scripts/prepare-mockups.py <folder with cura3.png, ledgr3.png (3x) and ember2.png (2x)>"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

src, out = Path(sys.argv[1]), Path(__file__).parents[1] / 'src/assets/work'

def load(name):
    im = Image.open(src / name).convert('RGBA')
    flat = Image.new('RGBA', im.size, '#FAFAFD'); flat.alpha_composite(im)
    return flat.convert('RGB')

# Cura (Figma 79:21582). The export is one tall page with the tab bar parked in the middle.
cura, k = load('cura3.png'), 3
row = lambda im, a, b: im.crop((0, round(a * k), im.width, round(b * k)))
cura.crop((0, 0, cura.width, 844 * k)).save(out / 'cura-home.png')
# Scrolled down. The doctor cards repeat every 172 px, so the strip hidden by the tab bar is taken from the next card.
tall = cura.copy(); tall.paste(row(cura, 752 + 172, 845 + 172), (0, 752 * k))
scrolled, by = Image.new('RGB', (cura.width, 844 * k)), 575
scrolled.paste(row(tall, by, by + 755), (0, 0))
scrolled.paste(row(cura, 0, 53), (0, 0))
scrolled.paste(row(cura, 754, 844), (0, 754 * k))
scrolled.save(out / 'cura-scrolled.png')

load('ledgr3.png').save(out / 'ledgr-home.png')

# Ember (Figma 83:6446). The account row shows a Gmail address: remove it.
ember = load('ember2.png')
box = tuple(v * 2 for v in (50, 1063, 230, 1083))
ImageDraw.Draw(ember).rectangle(box, fill=ember.getpixel((240 * 2, 1070 * 2)))
ember.save(out / 'ember-chat.png')
