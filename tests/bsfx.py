#!/usr/bin/env python3
"""BSFX effects from the downloadable component, run by the program: without it, a wrong file, the right one, and
Posterize and Sepia on a test picture, pixel by pixel. Silent; needs a graphics card for the last part.
tests/bsfx.py <program> [the component's .tar.gz, default: the one Luma & Sonus Studio's bsfx/pack.sh made]"""
import place, http.client, json, os, re, shutil, subprocess, sys, tempfile
top = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
archive = sys.argv[2] if len(sys.argv) > 2 else os.path.join(top, '../VideoBlockSplicer/bsfx/build/bsfx-0.1-linux-x86_64.tar.gz')
d = tempfile.mkdtemp(prefix='dbs-bsfx-'); bad = []
def ok(what, yes, more=''):
    print('ok  ' if yes else 'FAIL', what, '' if yes else more)
    if not yes: bad.append(what)
p = subprocess.Popen([sys.argv[1], '--no-window'], stdout=subprocess.PIPE, text=True, env={**os.environ, 'DISPLAY_BOARD_STUDIO_DATA': d})
try:
    m = re.match(r'http://127.0.0.1:(\d+)(/\w+/)', p.stdout.readline()); port, base = int(m[1]), m[2]
    def ask(path, body=None):
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=120); c.request('POST' if body is not None else 'GET', base + path, body); r = c.getresponse(); b = r.read(); c.close(); return r.status, b
    W, H = 64, 32
    pic = bytes(v for y in range(H) for x in range(W) for v in (x * 4, y * 8, (x * 7 + y * 13) % 256, 255))
    def run(name, **settings):
        head = f'{W} {H}\n' + ''.join(f'{k} {v}\n' for k, v in settings.items()) + '\n'
        return ask('api/bsfx/run?' + name, head.encode() + pic)

    # Without the component: nothing changes, and the page is told what it can get
    c = json.loads(ask('api/bsfx')[1]); ok('offered, not there', c['offered'] == '0.1' and c['have'] == '' and c['effects'] == [] and c['size'] > 1e6, c)
    ok('running says it is missing', run('sepia') == (502, b'none'))
    ok('a wrong file is refused', ask('api/bsfx/file', b'\x1f\x8b not it') == (502, b'sum') and not os.path.exists(d + '/components/bsfx/current'))
    # The right one
    st, v = ask('api/bsfx/file', open(archive, 'rb').read()); ok('installs from the file', (st, v) == (200, b'0.1'), (st, v))
    ok('unpacked', all(os.path.isfile(d + '/components/bsfx/0.1/' + f) for f in ('lib/libbsfx.so', 'lib/libwgpu_native.so', 'NOTICE.txt', 'effects/sepia.bsfx/effect.json')) and open(d + '/components/bsfx/current').read() == '0.1')
    c = json.loads(ask('api/bsfx')[1]); names = [e['name'] for e in c['effects']]
    ok('lists its effects', c['have'] == '0.1' and len(names) >= 13 and {'posterize', 'sepia'} <= set(names) and all(e['e']['format'] == 'bsfx 0.1' for e in c['effects']), names)
    ok('unknown names and settings are refused', [run('../sepia')[1], run('nothing')[1], run('sepia', nothing=1)[1], run('sepia', strength='x')[1]] == [b'bad', b'missing', b'bad', b'bad'])

    def near(name, got, want, by):
        diff = max(abs(a - b) for a, b in zip(got, want)); ok(f'{name}: as expected (largest difference {diff})', len(got) == len(want) and diff <= by)
    srgb = lambda v: v / 255
    fails = [(n, r) for n in names for r in [run(n)] if r[0] != 200 or len(r[1]) != len(pic)]; ok(f'all {len(names)} run with their own settings', not fails, fails)
    st, b = run('posterize', levels=4); ok('posterize runs', st == 200, b[:200])
    if st == 200:
        near('posterize 4', b, [v if i % 4 == 3 else round(round(srgb(v) * 4) / 4 * 255) for i, v in enumerate(pic)], 1)
        ok('posterize: only 5 steps', set(v for i, v in enumerate(b) if i % 4 != 3) <= {0, 63, 64, 127, 128, 191, 192, 255}, sorted(set(b)))
    st, b = run('sepia', strength=1); ok('sepia runs', st == 200, b[:200])
    if st == 200:
        want = []
        for i in range(0, len(pic), 4):
            r, g, bl = (srgb(x) for x in pic[i:i + 3])
            want += [round(min(1, r * k[0] + g * k[1] + bl * k[2]) * 255) for k in ((.393, .769, .189), (.349, .686, .168), (.272, .534, .131))] + [255]
        near('sepia', b, want, 2); ok('sepia: warm', all(b[i] >= b[i + 1] >= b[i + 2] for i in range(0, len(b), 4)))
    st, b = run('sepia', strength=0); ok('sepia at 0 leaves it', st == 200 and max(abs(x - y) for x, y in zip(b, pic)) <= 1)
    # Gone again: the program says so and nothing else changes
    shutil.rmtree(d + '/components'); ok('removed: offered again', json.loads(ask('api/bsfx')[1])['have'] == '')
finally:
    p.terminate(); p.wait(); shutil.rmtree(d, ignore_errors=True)
print('bsfx: ' + ('ok' if not bad else 'FAILED: ' + ', '.join(bad))); sys.exit(1 if bad else 0)
