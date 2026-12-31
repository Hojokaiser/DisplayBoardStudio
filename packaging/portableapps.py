#!/usr/bin/env python3
"""Makes the folder DisplayBoardStudioPortable in PortableApps.com Format. portableapps.py <folder> <program.exe> <starter.exe>
Layout and keys: PortableApps' own manual, github.com/PortableApps/Launcher, Other/Source/Manual/ref/paf."""
import io, os, shutil, struct, sys
from PIL import Image
top = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out, exe, starter = sys.argv[1:4]
v = open(f'{top}/VERSION').read().strip(); y, mo, d, h, mi = v.split('.')
info, prog, src = f'{out}/App/AppInfo', f'{out}/App/DisplayBoardStudio', f'{out}/Other/Source'
for p in (info, prog, src, f'{out}/Data'): os.makedirs(p)
shutil.copy(exe, f'{prog}/DisplayBoardStudio.exe'); shutil.copy(starter, f'{out}/DisplayBoardStudioPortable.exe')
for f in ('LICENSE', 'NOTICE', 'ui/licenses.txt', 'ui/LICENSE-Inter.txt'): shutil.copy(f'{top}/{f}', prog)
shutil.copy(f'{top}/src/portable.rs', src)
open(f'{src}/EULA.txt', 'w', newline='\r\n').write(open(f'{top}/NOTICE').read() + '\n' + '-' * 78 + '\n\n' + open(f'{top}/LICENSE').read())  # the PortableApps.com Installer shows it
open(f'{src}/Readme.txt', 'w', newline='\r\n').write('DisplayBoardStudioPortable.exe starts App\\DisplayBoardStudio\\DisplayBoardStudio.exe and tells it to keep everything in Data.\nIts source is portable.rs. The complete source code is offered beside this download.\n')
open(f'{info}/appinfo.ini', 'w', newline='\r\n').write(f"""[Format]
Type=PortableApps.comFormat
Version=3.9

[Details]
Name=Display Board Studio Portable
AppID=DisplayBoardStudioPortable
Publisher=Hojokaiser
Homepage=https://hojokaiser.github.io/DisplayBoardStudio/
Category=Graphics & Pictures
Description=Make menus, adverts and live numbers, and show them in a loop on any screen
Language=English

[License]
Shareable=true
OpenSource=true
Freeware=true
CommercialUse=true
EULAVersion=1

[Version]
PackageVersion={int(y)}.{int(mo) * 100 + int(d)}.{int(h) * 100 + int(mi)}.0
DisplayVersion={v}

[Dependencies]
Requires64bitOS=yes
RequiresAdmin=no

[Control]
Icons=1
Start=DisplayBoardStudioPortable.exe
BaseAppID=%BASELAUNCHERPATH%\\App\\DisplayBoardStudio\\DisplayBoardStudio.exe
""")
ico = Image.open(f'{top}/packaging/display-board-studio.ico'); big = Image.open(f'{top}/packaging/display-board-studio.png').convert('RGBA')
def at(n):
    if (n, n) in ico.info['sizes']: ico.size = (n, n); return ico.copy().convert('RGBA')
    return big.resize((n, n), Image.LANCZOS)
for n in (16, 32, 75, 128, 256): at(n).save(f'{info}/appicon_{n}.png')
def mask(im):  # 1 bit for each dot that is not there, from the bottom up
    n = im.width; a = im.getchannel('A').load(); row = (n + 31) // 32 * 4; o = b''
    for y in reversed(range(n)): o += sum((a[x, y] < 128) << (row * 8 - 1 - x) for x in range(n)).to_bytes(row, 'big')
    return o
def dib(im, bits):
    n = im.width; head = struct.pack('<IiiHHIIiiII', 40, n, n * 2, 1, bits, 0, 0, 0, 0, 256 if bits == 8 else 0, 0)
    if bits == 32: r, g, b, a = im.split(); return head + Image.merge('RGBA', (b, g, r, a)).transpose(Image.FLIP_TOP_BOTTOM).tobytes() + mask(im)
    p = im.convert('RGB').quantize(255); pal = (p.getpalette() + [0] * 768)[:765] + [0, 0, 0]; px, a = p.load(), im.getchannel('A').load()  # 255: black where nothing is
    rows = b''.join(bytes(px[x, y] if a[x, y] >= 128 else 255 for x in range(n)) for y in reversed(range(n)))
    return head + b''.join(bytes((pal[i * 3 + 2], pal[i * 3 + 1], pal[i * 3], 0)) for i in range(256)) + rows + mask(im)
f = io.BytesIO(); at(256).save(f, 'PNG'); parts = [(n, 8, dib(at(n), 8)) for n in (16, 32, 48)] + [(n, 32, dib(at(n), 32)) for n in (16, 32, 48)] + [(256, 32, f.getvalue())]
pos = 6 + 16 * len(parts); head = struct.pack('<HHH', 0, 1, len(parts))
for n, bits, data in parts: head += struct.pack('<BBBBHHII', n % 256, n % 256, 0, 0, 1, bits, len(data), pos); pos += len(data)
open(f'{info}/appicon.ico', 'wb').write(head + b''.join(p[2] for p in parts))
open(f'{out}/help.html', 'w', encoding='utf-8').write(f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Display Board Studio Portable</title>
<style>body{{max-width:680px;margin:40px auto;padding:0 20px;font:17px/1.6 "Segoe UI",sans-serif;color:#171b24}}img{{width:64px;vertical-align:middle;margin-right:14px}}h1{{font-size:28px}}h2{{font-size:20px;margin-top:30px}}</style></head><body>
<h1><img src="App/AppInfo/appicon_128.png" alt="">Display Board Studio Portable</h1>
<p>Make menus, adverts and live numbers, and show them in a loop on any screen.</p>
<h2>Start</h2><p>Start it from the PortableApps.com menu, or open <b>DisplayBoardStudioPortable.exe</b>. The PC needs Microsoft Edge or Google Chrome.</p>
<h2>Your boards</h2><p>Boards, pictures and settings are in the folder <b>Data</b>. Copy that folder to make a backup.</p>
<h2>Update</h2><p>Close the app and put the new version over the old one. Keep the folder <b>Data</b>.</p>
<h2>Licence</h2><p>Free and open source for everyone (GPL-3). There is no paid version. The terms are in <b>NOTICE</b> and <b>LICENSE</b> in the folder App\\DisplayBoardStudio.</p>
<p>Version {v}</p></body></html>
""")
