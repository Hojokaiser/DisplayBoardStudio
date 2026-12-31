#!/usr/bin/env python3
"""Draws every form of the app's icon: a card that plays, and its line going back to the start. Run it after changing the shape."""
import io, os, gi
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import GdkPixbuf
from PIL import Image, ImageDraw, ImageFont
top = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(top)
YELLOW, DARK = '#ffc21a', '#1b212b'
SHAPE = (f'<path d="M97 47h1q14 0 14 14v24q0 14-14 14H42M53 84L37 99l16 15" fill="none" stroke="{DARK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'
         f'<rect x="17" y="20" width="80" height="56" rx="10" fill="{DARK}"/><path d="M47 35v26a2.500 2.500 0 0 0 3.800 2.100l21-13a2.500 2.500 0 0 0 0-4.200l-21-13A2.500 2.500 0 0 0 47 35z" fill="#fff"/>')
def svg(k, tile=True):  # the shape's middle is at 66.5, 69
    back = f'<rect x="4" y="4" width="120" height="120" rx="28" fill="{YELLOW}"/>' if tile else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">{back}<g transform="translate({64 - 66.5 * k:.2f} {64 - 69 * k:.2f}) scale({k})">{SHAPE}</g></svg>\n'
def png(s, n):
    l = GdkPixbuf.PixbufLoader.new_with_type('svg'); l.set_size(n * 4, n * 4); l.write(s.encode()); l.close()
    return Image.open(io.BytesIO(l.get_pixbuf().save_to_bufferv('png', [], [])[1])).convert('RGBA').resize((n, n), Image.LANCZOS)
at = lambda n: png(svg(1 if n <= 32 else .88), n)  # small ones use all the room
open('ui/icon.svg', 'w').write(svg(.88))
at(256).save('packaging/display-board-studio.png')
sizes = [16, 24, 32, 48, 64, 128, 256]
at(256).save('packaging/display-board-studio.ico', sizes=[(n, n) for n in sizes], append_images=[at(n) for n in sizes[:-1]])
at(192).save('android/res/mipmap-xxxhdpi/icon.png')
png(svg(.6, False), 432).save('android/res/drawable-nodpi/icon_front.png')  # Android cuts the edge off in its own shape
for n, w, h in [('StoreLogo', 50, 50), ('Square44x44Logo', 44, 44), ('Square150x150Logo', 150, 150), ('Wide310x150Logo', 310, 150)]:
    k = min(w, h) if h < 100 else 100; p = Image.new('RGBA', (w, h)); p.paste(at(k), ((w - k) // 2, (h - k) // 2)); p.save(f'packaging/store/assets/{n}.png')
b = Image.new('RGB', (640, 360), '#14181f'); i = png(svg(.88), 200); b.paste(i, (36, 80), i)
f = ImageFont.truetype('ui/Inter-ExtraBold.woff2', 66); d = ImageDraw.Draw(b)
for n, t in enumerate(['Display', 'Board', 'Studio']): d.text((272, 66 + n * 72), t, '#f6f2ea', f)
b.save('android/res/drawable-nodpi/banner.png')
