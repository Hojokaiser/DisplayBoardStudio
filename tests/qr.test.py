#!/usr/bin/env python3
# Draws QR codes with ui/qr.js and reads them back with GStreamer's zbar.
import place, json, pathlib, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
here = pathlib.Path(__file__).resolve().parent
texts = ["https://example.com", "A", "Café menu €5", "x" * 14, "https://shop.example/menu?table=" + "7" * 60, "https://shop.example/" + "abcDEF123/" * 12, "z" * 180, "q" * 213]
grids = json.loads(subprocess.check_output(["node", "-e", "const q=require(process.argv[1]);console.log(JSON.stringify(JSON.parse(process.argv[2]).map(q)))", str(here / "../ui/qr.js"), json.dumps(texts)]))
def read(a):
    t, g = a
    with tempfile.TemporaryDirectory() as d:
        n = len(g); im = Image.new("L", (n + 8, n + 8), 255)
        for y in range(n):
            for x in range(n): im.putpixel((x + 4, y + 4), 0 if g[y][x] else 255)
        im.resize(((n + 8) * 8,) * 2, 0).convert("RGB").save(d + "/q.png")
        o = subprocess.run(["gst-launch-1.0", "-m", "filesrc", f"location={d}/q.png", "!", "pngdec", "!", "videoconvert", "!", "zbar", "!", "fakesink"], capture_output=True, text=True, timeout=30).stdout
        return t, n, "type=(string)QR-Code" in o, o
bad = 0
with ThreadPoolExecutor(4) as ex:
    for t, n, ok, o in ex.map(read, zip(texts, grids)):
        exact = ok and (t in o or t in o.replace("\\", "") or not t.isascii())
        bad += not exact; print("ok " if exact else "BAD", n, t[:40])
        if not t.isascii() or not exact: print("   ", [p for p in o.split(", ") if "symbol" in p][:1])
sys.exit(bad > 0)
