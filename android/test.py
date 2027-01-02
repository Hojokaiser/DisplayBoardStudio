#!/usr/bin/env python3
"""Runs the Android app's service on this PC against the real PC program: storage, links, checks, and boards sent both ways."""
import gzip, http.client, http.server, json, os, re, signal, subprocess, sys, tempfile, threading, time
top = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, top + '/tests'); import place; cache = place.work
tmp = tempfile.mkdtemp(prefix='vfs-', dir=tempfile.tempdir); running = []; good = 0
def ok(what, yes, more=''):
    global good
    print(('ok   ' if yes else 'FAIL ') + what, '' if yes else more); good += bool(yes)
    if not yes: ok.bad = True
ok.bad = False
def java(data, what):
    return ['flatpak', 'run', '--user', '--no-documents-portal', '--share=network', '--die-with-parent', f'--filesystem={cache}', f'--filesystem={top}:ro', '--env=FLATPAK_ENABLE_SDK_EXT=openjdk17', '--command=/usr/lib/sdk/openjdk17/bin/java',
            'org.freedesktop.Sdk//25.08', '-XX:-UsePerfData', '-Xmx128m', '-cp', cache + '/android/classes', 'io.github.hojokaiser.displayboardstudio.Pc', data, what]
def start(kind, mode, also=''):
    d = f'{tmp}/{kind}-{mode}{also}'; data = d if kind == 'java' else d + '/DisplayBoardStudio'; os.makedirs(data)
    open(data + '/mode', 'w').write(mode)
    if kind == 'java':
        c = java(data, top + '/ui')
    else: c = [cache + '/release/display-board-studio', '--no-window']
    p = subprocess.Popen(c, stdout=subprocess.PIPE, text=True, env={**os.environ, **({} if kind == 'java' else {'XDG_DATA_HOME': d})}, start_new_session=True); running.append(p)
    l1 = p.stdout.readline(); m = re.match(r'http://127.0.0.1:(\d+)(/\w+/)', l1) or sys.exit(f'{kind}: {l1!r}'); x = App(p, int(m[1]), m[2], data); x.kind = kind; return x
class App:
    kind = 'java'
    def __init__(s, p, port, path, data): s.p, s.port, s.path, s.data = p, port, path, data
    def __call__(s, path, body=None, headers={}, raw=False, full=None):
        c = http.client.HTTPConnection('127.0.0.1', s.port, timeout=30); c.putrequest('GET' if body is None else 'POST', full or s.path + path, skip_host='Host' in headers)
        b = body.encode() if isinstance(body, str) else body
        if b is not None: c.putheader('Content-Length', str(len(b)))
        for k, v in headers.items(): c.putheader(k, v)
        c.endheaders(b); r = c.getresponse(); t = r.read(); t = gzip.decompress(t) if r.getheader('Content-Encoding') == 'gzip' else t; return (r.status, dict(r.getheaders()), t) if raw else t.decode()
    def stop(s): os.killpg(s.p.pid, signal.SIGTERM); s.p.wait()
def pack(f, data, show):
    part = f'{f} {len(data)}\n\n{show}'.encode(); return b'VFLOWBOARD\n%012d' % len(part) + part + data
class Web(http.server.BaseHTTPRequestHandler):
    def log_message(s, *a): pass
    def do_GET(s):
        if s.path == '/board': # the internet link
            tag = Web.tag
            if tag and s.headers.get('If-None-Match') == tag: Web.same += 1; s.send_response(304); s.end_headers(); return
            s.send_response(200); Web.full += 1
            if tag: s.send_header('ETag', tag)
            s.send_header('Content-Length', str(len(Web.board))); s.end_headers(); s.wfile.write(Web.board); return
        if s.path == '/go': s.send_response(302); s.send_header('Location', '/menu'); s.end_headers(); return
        s.send_response({'/menu': 200, '/big': 200, '/broken': 500}.get(s.path, 404)); s.end_headers()
        try: s.wfile.write(b'x' * (6 << 20) if s.path == '/big' else 'Pie,40 é'.encode())
        except OSError: pass
Web.tag = '"1"'; Web.board = b''; Web.same = Web.full = 0
def until(f, secs=8):
    end = time.time() + secs
    while time.time() < end:
        if f(): return True
        time.sleep(.2)
    return False
web = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Web); threading.Thread(target=web.serve_forever, daemon=True).start(); W = f'http://127.0.0.1:{web.server_port}'
sys.path.insert(0, top); sys.dont_write_bytecode = True; import part
try:
    subprocess.run([top + '/android/build.sh', 'classes'], check=True)
    a = start('java', 'board'); pc = start('pc', 'screen')
    # Single parts: the same on both, and every wrong one is refused.
    from concurrent.futures import ThreadPoolExecutor
    subprocess.run(['openssl', 'ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', tmp + '/other.pem'], check=True)
    own = {p[0]: int(p[1]) for p in part.parts()}; V = own['video']; good_v = lambda n, t=b'// new video', **k: part.pack('video', n, 'Better', [('video.js', t)], **k)
    def partcheck(kind):
        x = start(kind, 'board', '-parts'); r = []; add = lambda b: x('api/part', b)
        def ck(w, yes, more=''): r.append((f'{kind}: {w}', yes, more))
        line = lambda i='video': next(l.split('\t') for l in x('api/parts').split('\n') if l.startswith(i + '\t')); b = good_v(V + 2)
        ck('lists its parts', len(x('api/parts').strip().split('\n')) == len(own) + 1 and line()[2] == str(V), x('api/parts'))
        flip = bytearray(b); flip[-1] ^= 1
        ck('refuses a changed part', add(bytes(flip)) == 'sign'); ck('refuses another signer', add(good_v(V + 2, key=tmp + '/other.pem')) == 'sign')
        ck('refuses rubbish', add(b'hello') == 'file' and add(b[:-5]) in ('sign', 'file') and add(b'') == 'file')
        ck('refuses an old part', add(good_v(V)) == 'old'); ck('refuses a part for another app', add(good_v(V + 2, api=99)) == 'app')
        ck('refuses files of other parts', add(part.pack('video', V + 2, 'x', [('designer.js', b'x')])) == 'app' and add(part.pack('core', 9, 'x', [('host.js', b'x')])) == 'app')
        ck('refuses a part that needs newer ones', add(good_v(V + 2, needs=['data:99'])) == 'needs'); ck('nothing of that was used', b'videoPart' in x('video.js', raw=True)[2])
        ck('takes a good part', add(b) == 'video' and x('video.js') == '// new video' and line()[2:] == [str(V + 2), str(V), 'Better'], str(line()))
        ck('the rest stays', 'cutParts' in x('mp4.js')); ck('not the same twice', add(b) == 'old')
        x(''); ck('is on trial', x('api/trial') == '1'); x('api/works', ''); ck('stays once the page works', x('api/trial') == '' and x('video.js') == '// new video')
        add(good_v(V + 3, b'// broken')); x(''); ck('the broken one is there', x('video.js') == '// broken'); x('')
        ck('goes back by itself', x('video.js') == '// new video' and x('api/parts').split('\n')[0].split('\t')[3] == 'video', x('api/parts').split('\n')[0])
        x('api/partback', 'video'); ck('goes back to the app\'s own', 'videoPart' in x('video.js') and line()[2] == str(V))
        add(part.pack('viewer', own['viewer'] + 1, 'x', [('viewer.js', b'// v')])); x(''); x('api/works', ''); x(''); ck('a screen part waits for the screen page', x('viewer.js') == '// v')
        add(good_v(V + 4)); f = x.data + '/parts/video.flowpart'; d = bytearray(open(f, 'rb').read()); d[-1] ^= 1; x.stop(); open(f, 'wb').write(d)
        y = subprocess.Popen(java(x.data, top + '/ui') if kind == 'java' else [cache + '/release/display-board-studio', '--no-window'], stdout=subprocess.PIPE, text=True, env={**os.environ, **({} if kind == 'java' else {'XDG_DATA_HOME': os.path.dirname(x.data)})}, start_new_session=True); running.append(y)
        m = re.match(r'http://127.0.0.1:(\d+)(/\w+/)', y.stdout.readline()); z = App(y, int(m[1]), m[2], x.data); ck('checks again when it starts', 'videoPart' in z('video.js')); z.stop(); return r
    with ThreadPoolExecutor(2) as pool:
        for l in pool.map(partcheck, ('java', 'pc')):
            for c in l: ok(*c)
    s, h, t = a('', raw=True); ok('page is served with its protection', s == 200 and b'designer.js' in t and "default-src 'none'" in h['Content-Security-Policy'])
    ok('font and icon', a('Inter-Regular.woff2', raw=True)[1]['Content-Type'] == 'font/woff2' and a('icon.svg', raw=True)[0] == 200)
    ok('wrong host, token, origin are refused', [a('', headers={'Host': 'evil.example'}, raw=True)[0], a('', full='/x/', raw=True)[0], a('api/save', 'x', {'Origin': 'http://evil.example'}, raw=True)[0]] == [403] * 3)
    ok('no way out of the folders', all(a(p, raw=True)[0] == 404 for p in ['media/../shows.json', '../mode', 'media/%2e%2e/mode', 'LICENSE']))
    ok('nothing saved yet', a('api/load') == ''); a('api/save', '{"é":1}'); ok('saves and loads', a('api/load') == '{"é":1}' and a('api/load?screen') == '')
    big = os.urandom(9_000_000); f = a('api/media?mp4', big); ok('stores a video', re.fullmatch('[0-9a-f]{16}.mp4', f), f)
    s, h, t = a('media/' + f, headers={'Range': 'bytes=100-199'}, raw=True); ok('gives a part of it', s == 206 and t == big[100:200] and h['Content-Range'] == 'bytes 100-199/9000000')
    ok('open, last and wrong parts', a('media/' + f, headers={'Range': 'bytes=8999990-'}, raw=True)[2] == big[-10:] and a('media/' + f, headers={'Range': 'bytes=-5'}, raw=True)[2] == big[-5:] and a('media/' + f, headers={'Range': 'bytes=9000000-'}, raw=True)[0] == 416)
    ok('refuses other files', a('api/media?exe', b'x', raw=True)[0] == 502)
    s, h, t = a('api/fetch', W + '/go', raw=True); ok('reads a link through a redirect', h.get('X-Status') == '200' and t.decode() == 'Pie,40 é', t)
    ok('reports 404, too big, bad and unknown links', a('api/fetch', W + '/x', raw=True)[1]['X-Status'] == '404' and [a('api/fetch', u) for u in [W + '/big', 'file:///etc/passwd', 'http://nobody.invalid/']] == ['big', 'bad', 'dns'])
    c = {n: json.loads(a('api/check', x)) for n, x in {'up': W + '/menu', 'broken': W + '/broken', 'gone': W + '/x', 'port': '127.0.0.1:%d' % web.server_port, 'shut': '127.0.0.1:1', 'machine': '127.0.0.1', 'v6': '::1', 'name': 'nobody.invalid'}.items()}
    ok('checks servers', [c[n]['state'] for n in c] == ['up', 'down', 'warn', 'up', 'down', 'up', 'up', 'down'], c); ok('stats', json.loads(a('api/stats'))['mem'] > 0)
    show = json.dumps({'name': 'Lunch é', 'media': f}, ensure_ascii=False)
    def travel(me, screen, who):
        l = json.loads(me('api/screens', '')); info = json.loads(screen('api/info')); mine = [x for x in l if x['name'] == info['name']]
        ok(who + ': finds the screen', mine, l); addr = mine[0]['addr']
        ok(who + ': finds it by address', json.loads(me('api/screens', addr))[0]['name'] == info['name'])
        r = [me('api/pair', addr + '\n' + ('000000' if info['code'] != '000000' else '1')), me('api/send', f'{addr}\n{"0" * 64}\n{f}\n\n{show}')]; ok(who + ': wrong code and wrong key are refused', r == ['wrong', 'key'], r)
        key = me('api/pair', addr + '\n' + info['code']); ok(who + ': right code', len(key) == 64, key)
        ok(who + ': sends', me('api/send', f'{addr}\n{key}\n{f}\n\n{show}') == 'ok'); ok(who + ': board and video arrive whole', screen('api/load?screen') == show and screen('media/' + f, raw=True)[2] == big)
        n = 'free' if who.startswith('Android') else 'photos'; pf = {'free': 'free.js', 'photos': 'photo.js'}[n]; me('api/part', part.pack(n, own[n] + 1, 'x', [(pf, who.encode())]))
        ok(who + ': a new part reaches the screen', me('api/partsend', f'{addr}\n{"0" * 64}') == 'key' and pf and me('api/partsend', f'{addr}\n{key}') == 'ok' and screen(pf) == who and me('api/partsend', f'{addr}\n{key}') == 'ok', screen('api/parts'))
        ok(who + ': a board without pictures', me('api/send', f'{addr}\n{key}\n\n\n{{"a":1}}') == 'ok' and screen('api/load?screen') == '{"a":1}')
        ask = lambda what, text='', k=key: me('api/' + what, f'{addr}\n{k}\n{text}')
        ok(who + ': status, notice and link need the key', [ask(x, k='0' * 64) for x in ('status', 'notice', 'link')] == ['key'] * 3)
        ok(who + ': nobody there', me('api/status', f'127.0.0.1:1\n{key}\n') == 'none')
        t = ask('status').split('\n'); ok(who + ': status before the page spoke', t[0] == 'VFLOWBOARD' and t[2] == info['name'] and t[3] == '-1' and t[4] == '', t)
        screen('api/report', 'playing\nLunch\nMenu\nWebsite is not working.'); t = ask('status').split('\n'); ok(who + ': status', t[3] in '01' and t[5:] == ['playing', 'Lunch', 'Menu', 'Website is not working.'], t)
        ok(who + ': notices are put, replaced, listed and taken off', [ask('notice', 'a1\n{"id":"a1","text":"é"}'), ask('notice', 'b2\n{"id":"b2"}'), ask('notice', 'a1\n{"id":"a1","text":"new"}')] == ['ok'] * 3
            and ask('notice') == 'list\nb2\t{"id":"b2"}\na1\t{"id":"a1","text":"new"}' == 'list\n' + screen('api/load?notices') and ask('notice', 'b2\n') == 'ok' and ask('notice') == 'list\na1\t{"id":"a1","text":"new"}', ask('notice'))
        ok(who + ': odd notices are refused', [ask('notice', '../x\n{}'), ask('notice', 'c\n{"a":\n1}')] == ['failed'] * 2)
        # the internet link: a board with its video, then a change, then trouble
        me('api/prepare', f + '\n\n' + show); Web.board = me('api/export/x.displayboard', raw=True)[2] if me.kind == 'pc' else pack(f, big, show); Web.tag = '"%s"' % who; Web.same = 0
        screen('api/report', 'playing\nLunch\nMenu\t1920x1080\tright\t3/6')
        ok(who + ': size, direction and slide number are reported', ask('status').split('\n')[7] == 'Menu\t1920x1080\tright\t3/6', ask('status'))
        ok(who + ': the screen can be turned', ask('turn', 'left') == 'ok' and '"turn":"left"' in screen('api/info') and ask('turn', '') == 'ok' and '"turn":""' in screen('api/info'), screen('api/info'))
        ok(who + ': feeds a billboard', ask('turn', 'dots:1400x400+0+20') == 'ok' and '"turn":"dots:1400x400+0+20"' in screen('api/info') and ask('turn', 'fill:400x144') == 'ok' and ask('turn', '') == 'ok')
        ok(who + ': odd directions are refused', ask('turn', '../x') == 'failed' and all(ask('turn', x) == 'failed' for x in ('dots:1x400', 'dots:1400x400+1', 'fill:axb', 'dots:14000x400', 'dots:1400x400+0+0+0')))
        ok(who + ': link is taken', ask('link', W + '/board') == 'ok' and ask('link', 'file:///etc/passwd') == 'failed')
        ok(who + ': board comes from the link', until(lambda: screen('api/load?screen') == show) and until(lambda: ask('status').split('\n')[4] == W + '/board\tok'), ask('status'))
        ok(who + ': asking again costs nothing', ask('link', '') == 'ok' and ask('status').split('\n')[4] == '')
        Web.board = b'<html>no board</html>' * 3; Web.tag = ''; ask('link', W + '/board?'); ask('link', W + '/x'); ok(who + ': missing file is reported', until(lambda: ask('status').split('\n')[4].endswith('\tgone')), ask('status'))
        ask('link', W + '/board'); ok(who + ': a page instead of a board is reported, the old board stays', until(lambda: ask('status').split('\n')[4].endswith('\tbad')) and screen('api/load?screen') == show, ask('status')); ask('link', '')
        for _ in range(5): me('api/pair', addr + '\nx')
        ok(who + ': five wrong codes change the code', json.loads(screen('api/info'))['code'] != info['code']); return key
    key = travel(a, pc, 'Android to PC')
    # the phone's watcher
    info = json.loads(pc('api/info')); one = json.loads(a('api/screens', ''))[0]; w = tmp + '/watch'; os.makedirs(w); line = '\t'.join([one['id'], '127.0.0.1:9', key, 'Bar']) # an old address
    open(w + '/watch', 'w').write(line)
    p = subprocess.Popen(java(w, 'watch'), stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, start_new_session=True); running.append(p)
    for l in p.stdout:
        if l.strip() == 'ready': break
        print('(before ready: %r)' % l)
    def go(): p.stdin.write('\n'); p.stdin.flush(); return p.stdout.readline().strip()
    pc('api/report', 'playing\nLunch\nMenu'); r = go(); ok('watcher finds a screen at its new address', r == 'Your screen is playing.', r)
    pc('api/report', 'playing\nLunch\nMenu\nTill is not working.'); r = [go(), go()]; ok('watcher tells about a server once', r[0].endswith('[Bar: Till is not working.]') and '[' not in r[1], r)
    pc('api/report', 'playing\nLunch\nMenu'); r = go(); ok('watcher says when it is over', r.endswith('[Bar: null]'), r)
    open(w + '/watch', 'w').write(line + '\to'); pc('api/report', 'playing\nLunch\nMenu\nTill is not working.'); r = [go(), go()]; ok('watcher keeps quiet about servers when that is switched off', '[' not in r[0] + r[1], r)
    open(w + '/watch', 'w').write(line + '\tt'); pc('api/report', 'open\nLunch\n'); r = [go(), go(), go()]; ok('watcher keeps quiet about "not playing" when that is switched off', '[' not in ''.join(r), r)
    pc('api/report', 'playing\nLunch\nMenu\nTill is not working.'); r = go(); ok('watcher still tells what is switched on', '[Bar: Till is not working.]' in r, r)
    pc('api/report', 'playing\nLunch\nMenu'); go(); open(w + '/watch', 'w').write(line + '\tv'); pc('api/report', 'playing\nLunch\nMenu\nTill is not working.\nBuns: 8, below 10\tv'); r = go(); ok('watcher tells only about stock to who wants only that', r.endswith('[Bar: Buns: 8, below 10]'), r)
    open(w + '/watch', 'w').write(line + '\toptv'); r = go(); ok('watcher tells both to who wants both', 'Till is not working.' in r and 'Buns: 8, below 10' in r and '\t' not in r, r)
    pc('api/report', 'playing\nLunch\nMenu'); go(); open(w + '/watch', 'w').write(line + '\topt'); go()
    pc('api/report', 'open\nLunch\n'); r = [go(), go()]; ok('watcher waits a round before "not playing"', '[' not in r[0] and 'isn’t playing' in r[1], r)
    pc('api/report', 'playing\nLunch\nMenu'); go(); a.stop(); pc.stop(); r = [go(), go(), go()]; ok('watcher tells once that a screen is offline', '[' not in r[0] and '[Bar: This screen is offline.]' in r[1] and '[' not in r[2], r); time.sleep(.5)
    b = start('java', 'screen'); m = start('pc', 'board'); f = m('api/media?mp4', big); show = show.replace(re.search('[0-9a-f]{16}.mp4', show)[0], f)
    e = http.client.HTTPConnection('127.0.0.1', b.port, timeout=10); e.request('GET', b.path + 'api/events'); r = e.getresponse(); r.readline(); r.readline()
    ok('shows the screen page', 'viewer.js' in b('')); travel(m, b, 'PC to Android')
    ok('the page hears about it', any(b'event: show' in r.readline() for _ in range(20)))
    m('api/prepare', f + '\n\n' + show); p = m('api/export/x.displayboard', raw=True)[2]; b('api/clean', ''); ok('opens a .displayboard file', b('api/import', p) == show)
    ok('refuses a damaged one', b('api/import', p[:-5], raw=True)[0] == 502 and b('api/import', b'nonsense and more nonsense', raw=True)[0] == 502)
    ok('keeps pictures and videos to share, nothing else', b('api/video?1Friday%201%20of%202.jpg', b'one', raw=True)[0] == 200 and b('api/video?0Friday%202%20of%202.jpg', b'two', raw=True)[0] == 200 and b('api/video?0x.html', b'no', raw=True)[0] != 200 and sorted(os.listdir(b.data + '/share')) == ['Friday 1 of 2.jpg', 'Friday 2 of 2.jpg'])
    from urllib.parse import quote
    ok('names with times, other letters and pictures of billboards', all(b('api/video?1' + quote(n), b'one', raw=True)[0] == 200 and os.listdir(b.data + '/share') == [n] for n in ('Menu - Breakfast 06.00 to 11.00.mp4', 'Frühstück é.jpg', 'Menu 1920x1080.png', 'x' * 120 + '.mp4')) and all(b('api/video?1' + quote(n, safe=''), b'no', raw=True)[0] == 502 for n in ('../x.mp4', 'a/b.mp4', '.x.mp4', 'a\nb.mp4')))
    web2 = b'<p>' + b'x' * 45_000_000; ok('a big phone version', b('api/webfile', web2, raw=True)[0] == 200 and b('api/web', raw=True)[2] == web2)
    b('api/remind', '123\tc1\tFriday'); ok('keeps the times to remind', open(b.data + '/remind').read() == '123\tc1\tFriday')
    b('api/rename', 'Bar\x07 TV '); ok('renames', json.loads(b('api/info'))['name'] == 'Bar TV' and 'Bar TV' in open(b.data + '/screen').read())
    b('api/mode', 'board'); ok('changes sides', 'designer.js' in b(''))
    # A copy whose credit was changed does not work: one letter in the finished PC program, and in the Android app's file.
    real, other = b"coffee: 'https://paypal.me/hojokaiser'", b"coffee: 'https://paypal.me/hojokaisex'"; exe = open(cache + '/release/display-board-studio', 'rb').read()
    ok('the credit is in the program once', exe.count(real) == 1); open(tmp + '/changed', 'wb').write(exe.replace(real, other)); os.chmod(tmp + '/changed', 0o755)
    subprocess.run(['cp', '-r', top + '/ui', tmp + '/ui'], check=True); f = open(tmp + '/ui/credit.js', 'rb').read(); open(tmp + '/ui/credit.js', 'wb').write(f.replace(real, other)); open(tmp + '/VERSION', 'w').write('1')
    for kind, c in ('PC', [tmp + '/changed', '--no-window']), ('Android', java(tmp + '/changed-data', tmp + '/ui')):
        p = subprocess.Popen(c, stdout=subprocess.PIPE, text=True, env={**os.environ, 'XDG_DATA_HOME': tmp + '/changed-pc'} if kind == 'PC' else None, start_new_session=True); running.append(p)
        m = re.match(r'http://127.0.0.1:(\d+)(/\w+/)', p.stdout.readline()); x = App(p, int(m[1]), m[2], '')
        ok(kind + ': a changed credit stops the app', 'This copy was changed' in x('') and 'madeLine' not in x('slides.js') and 'changed' in x('api/save', '{}'))
finally:
    for p in running:
        if p.poll() is None: os.killpg(p.pid, signal.SIGTERM)
    subprocess.run(['rm', '-r', tmp])
print(good, 'passed'); sys.exit(ok.bad)
