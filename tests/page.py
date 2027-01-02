#!/usr/bin/env python3
"""What the program sends and keeps: the page's files in one packed script, saving, pictures, news for the pages, and answers to those who still talk.
tests/page.py <program> [folder with shortened scripts]"""
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))
import place, gzip, http.client, os, re, shutil, socket, subprocess, tempfile, threading, time, zlib
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/ui/'; short = sys.argv[2] + '/' if len(sys.argv) > 2 else here
d = tempfile.mkdtemp(prefix='dbs-page-'); bad = []
p = subprocess.Popen([sys.argv[1], '--no-window'], stdout=subprocess.PIPE, text=True, env={**os.environ, 'DISPLAY_BOARD_STUDIO_DATA': d})
def ok(what, yes, more=''):
    if not yes: bad.append(what); print('FAIL', what, more)
def read(f): return open((short if f.endswith('.js') and f != 'credit.js' and os.path.exists(short + f) else here) + f, 'rb').read()
try:
    m = re.match(r'http://127.0.0.1:(\d+)(/\w+/)', p.stdout.readline()); port, base = int(m[1]), m[2]
    def ask(path, body=None, headers={}):
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=20); c.request('POST' if body is not None else 'GET', base + path, body, headers); r = c.getresponse(); b = r.read(); c.close(); return r.status, dict(r.getheaders()), b
    def raw(text):
        s = socket.create_connection(('127.0.0.1', port), 5); s.settimeout(5); s.sendall(text); b = b''
        while x := s.recv(65536): b += x
        s.close(); return b
    # The page
    def page(html):
        st, h, b = ask(''); t = b.decode(); want = re.findall(r'<script src="([^"]+)"></script>', open(here + html).read())
        ok(html + ': two scripts', re.findall(r'<script src="([^"]+)"></script>', t) == ['boot.js', 'all.js'], t[:300]); ok(html + ': the rest is the same', re.sub(r'<script.*?</script>\n', '', t) == re.sub(r'<script.*?</script>\n', '', open(here + html).read()))
        ok(html + ': only own scripts', "script-src 'self'" in h['Content-Security-Policy'] and h['Cache-Control'] == 'no-store')
        st, h, b = ask('all.js'); ok(html + ': packed', h['Content-Encoding'] == 'gzip' and h['Content-Type'].startswith('text/javascript'))
        joined = b''.join(read(f) for f in want if f != 'boot.js'); ok(html + ': every script once and whole', gzip.decompress(b) == joined, (len(gzip.decompress(b)), len(joined))); return len(b)
    n = page('designer.html')
    for f in sorted(os.listdir(here)):
        st, h, b = ask(f); kind = f.split('.')[-1]
        if kind in ('js', 'css', 'svg') or f == 'licenses.txt': ok(f, st == 200 and h.get('Content-Encoding') == 'gzip' and gzip.decompress(b) == read(f), st)
        elif kind == 'woff2': ok(f, st == 200 and h['Content-Type'] == 'font/woff2' and b == read(f), st)
        else: ok(f + ' is not for the page', st == 404, st)
    ok('no other names', all(ask(x)[0] == 404 for x in ('../shows.json', 'x.js', 'api/x', 'media/../mode', 'media/x.exe')))
    # Who may ask
    host = f'Host: 127.0.0.1:{port}\r\n'.encode(); line = f'GET {base}api/load HTTP/1.1\r\n'.encode()
    ok('no secret', b' 403 ' in raw(b'GET /api/load HTTP/1.1\r\n' + host + b'\r\n')); ok('other name', b' 403 ' in raw(line + b'Host: evil.example\r\n\r\n')); ok('right', b' 200 ' in raw(line + host + b'\r\n'))
    ok('another site', ask('api/save', b'{}', {'Origin': 'http://evil.example'})[0] == 403)
    # Saving: many at once leave one whole file and nothing beside it
    ok('nothing yet', ask('api/load')[::2] == (200, b'')); texts = [b'{"v":1,"shows":[],"n":"%d%s"}' % (i, b'x' * 200000) for i in range(12)]
    t = [threading.Thread(target=ask, args=('api/save', x)) for x in texts]; [x.start() for x in t]; [x.join() for x in t]
    ok('one whole file', ask('api/load')[2] in texts); ok('no leftovers', not [f for f in os.listdir(d) if f.endswith('.new')], os.listdir(d))
    ok('cut off while saving keeps the old one', (lambda was: (raw_cut(line), ask('api/load')[2] == was)[1])(ask('api/load')[2]) if (raw_cut := lambda l: (lambda s: (s.sendall(f'POST {base}api/save HTTP/1.1\r\n'.encode() + host + b'Content-Length: 1000\r\n\r\n{"v":1'), s.close(), time.sleep(.3)))(socket.create_connection(('127.0.0.1', port)))) else False)
    # A picture, whole and in part
    pic = bytes(range(256)) * 3000; st, h, b = ask('api/media?png', pic); name = b.decode()
    if st != 200: st, h, b = ask('api/media?photo.png', pic); name = b.decode()
    ok('picture kept', st == 200 and name.endswith('.png'), (st, b[:80])); ok('picture', ask('media/' + name)[2] == pic); st, h, b = ask('media/' + name, None, {'Range': 'bytes=100-199'}); ok('a part of it', st == 206 and b == pic[100:200] and h['Content-Range'] == f'bytes 100-199/{len(pic)}')
    ok('its end', ask('media/' + name, None, {'Range': 'bytes=-10'})[2] == pic[-10:]); ok('too far', ask('media/' + name, None, {'Range': f'bytes={len(pic)}-'})[0] == 416)
    # Whoever sends too much still gets the answer
    s = socket.create_connection(('127.0.0.1', port), 5); s.settimeout(8); s.sendall(f'POST {base}api/save HTTP/1.1\r\n'.encode() + host + b'Origin: http://evil.example\r\nContent-Length: 3000000\r\n\r\n')
    def push():
        try: [s.sendall(b'x' * 100000) for _ in range(30)]
        except OSError: pass
    w = threading.Thread(target=push); w.start(); got = b''
    try:
        while x := s.recv(65536): got += x
    except OSError as e: got += repr(e).encode()
    w.join(); s.close(); ok('the answer comes although more was being sent', got.startswith(b'HTTP/1.1 403') and b'Error' not in got, got[-200:])
    # News: at once, and only that
    c = http.client.HTTPConnection('127.0.0.1', port, timeout=20); c.request('GET', base + 'api/events'); r = c.getresponse(); ok('news', r.getheader('Content-Type') == 'text/event-stream')
    t = time.time(); seen = b''
    while time.time() - t < 3 and seen.count(b':\n\n') < 1: seen += r.read1(100)
    ok('a sign of life within 3 seconds', b':\n\n' in seen and b'event' not in seen, seen); 
    # As a screen
    ok('becomes a screen', ask('api/mode', b'screen')[0] == 200); time.sleep(.3); k = page('viewer.html')
    info = __import__('json').loads(ask('api/info')[2]); there = info['address'].split(':'); sport = int(there[1]) if len(there) > 1 else 47811
    def net(path, body=b'', key=''):
        c = http.client.HTTPConnection('127.0.0.1', sport, timeout=20); c.request('POST', path, body, {'X-Key': key} if key else {}); r = c.getresponse(); b = r.read(); c.close(); return b
    key = net('/pair', info['code'].encode()).decode(); ok('connects', len(key) == 64, key); ok('wrong key', net('/notice', b'a\n{"t":1}', 'f' * 64) == b'key')
    got = []; ready = threading.Event()
    def hear():
        c2 = http.client.HTTPConnection('127.0.0.1', port, timeout=20); c2.request('GET', base + 'api/events'); q = c2.getresponse(); ready.set(); b = b''
        while b'event' not in b: b += q.read1(200)
        got.append((time.time(), b)); c2.close()
    h = threading.Thread(target=hear); h.start(); ready.wait(); time.sleep(.6); t = time.time(); ok('notice', net('/notice', b'a1\n{"t":1}', key) == b'ok'); h.join(5)
    ok('the page hears it at once', got and b'event: notice' in got[0][1] and got[0][0] - t < .15, got and round(got[0][0] - t, 3)); c.close()
    print(f'designer {n // 1024} KB, screen {k // 1024} KB, {len(bad)} failed' if bad else f'page ok: scripts {n // 1024} KB for the designer, {k // 1024} KB for a screen')
finally:
    p.kill(); p.wait(); shutil.rmtree(d)
sys.exit(bool(bad))
