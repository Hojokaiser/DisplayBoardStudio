#!/usr/bin/env python3
"""The program against a pretend Loyverse and Zoho: keys stay inside, redirects are not followed with a key. tests/till.py <program command...>, with the address of its page as its first line."""
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))
import part, http.client, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading, urllib.parse
seen, bad = [], []
class Till(http.server.BaseHTTPRequestHandler):
    def log_message(s, *a): pass
    def out(s, code, o, extra={}):
        b = json.dumps(o).encode(); s.send_response(code); [s.send_header(k, v) for k, v in extra.items()]; s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        k = s.headers.get('Authorization'); seen.append((s.path, k))
        if s.path == '/v1.0/away': return s.out(302, {}, {'Location': f'http://127.0.0.1:{port}/thief'})
        if s.path.startswith('/shop/'): return s.out(200 if s.headers.get('X-Key') == 'abc' else 401, {'ok': 1})
        if s.path.startswith('/v1.0/'): return s.out(200 if k == 'Bearer LoyKey1' else 401, {'items': [{'item_name': 'Café'}]})
        n = sum(p == '/oauth/v2/token' for p, _ in seen)
        s.out(200 if k == f'Zoho-oauthtoken pass{n}' and (n > 1 or 'stale' not in s.path) else 401, {'items': [], 'n': n})
    def do_POST(s):
        f = urllib.parse.parse_qs(s.rfile.read(int(s.headers['Content-Length'])).decode()); seen.append((s.path, None)); n = sum(p == '/oauth/v2/token' for p, _ in seen)
        if f['client_secret'] != ['sec'] or f.get('code', ['good']) != ['good']: return s.out(200, {'error': 'invalid_code'})
        s.out(200, {'access_token': f'pass{n}', 'api_domain': 'https:\\/\\/www.zohoapis.com'.replace('\\', ''), 'expires_in': 3600, **({'refresh_token': '1000.re'} if f['grant_type'] == ['authorization_code'] else {})})
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Till); port = srv.server_port; threading.Thread(target=srv.serve_forever, daemon=True).start()
dir = tempfile.mkdtemp(prefix='dbs-till-', dir=os.path.expanduser('~/.cache/display-board-studio-build')); os.makedirs(dir + '/data')
cmd = [a.replace('{data}', dir + '/data').replace('{till}', f'http://127.0.0.1:{port}') for a in sys.argv[1:]]
p = subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True, start_new_session=True, env={**os.environ, 'DISPLAY_BOARD_STUDIO_DATA': dir + '/data', 'DBS_TILL_TEST': f'http://127.0.0.1:{port}'})
def ok(what, yes, more=''):
    if not yes: bad.append(what); print('FAIL', what, more)
try:
    m = re.match(r'http://127.0.0.1:(\d+)(/\w+/)', p.stdout.readline())
    def ask(*l):
        c = http.client.HTTPConnection('127.0.0.1', int(m[1]), timeout=30); c.request('POST', m[2] + 'api/till', '\n'.join(l).encode()); r = c.getresponse(); return r.getheader('X-Status') or r.status, r.read().decode()
    java = 'java' in ' '.join(cmd)
    ok('nothing saved', ask('get', 'loyverse', '/v1.0/items') == (502, 'none'))
    ok('loyverse key', ask('set', 'loyverse', 'key=LoyKey1')[0] == '200'); r = ask('get', 'loyverse', '/v1.0/items'); ok('loyverse items', r[0] == '200' and json.loads(r[1])['items'][0]['item_name'] == 'Café', r)
    ok('no redirect with a key', ask('get', 'loyverse', '/v1.0/away')[0] == '302' and not [x for x in seen if x[0] == '/thief'])
    ok('no other line in a key', ask('set', 'loyverse', 'key=a b')[1] == 'bad')
    ok('wrong zoho code', ask('set', 'zoho-inventory', 'region=us', 'client=id', 'secret=sec', 'code=old')[1] == 'key'); ok('unknown region', ask('set', 'zoho-inventory', 'region=xx', 'client=id', 'secret=sec', 'code=good')[1] == 'bad')
    ok('zoho connects', ask('set', 'zoho-inventory', 'region=us', 'client=id', 'secret=sec', 'code=good')[0] == '200'); r = ask('get', 'zoho-inventory', '/inventory/v1/items?page=1'); ok('zoho items', r[0] == '200', r)
    n = json.loads(r[1])['n']; r = ask('get', 'zoho-inventory', '/inventory/v1/items?page=2'); ok('one pass for many questions', json.loads(r[1])['n'] == n)
    seen.append(('/oauth/v2/token', None)); r = ask('get', 'zoho-inventory', '/inventory/v1/items'); ok('a pass that ended is renewed', r[0] == '200', r)
    ok('only prices', ask('get', 'zoho-inventory', '/crm/v2/x')[1] == 'bad')
    # Systems that come later as a signed file
    new = lambda id, v=1, **k: json.dumps({'id': id, 'api': 1, 'version': v, 'name': 'New', 'host': 'https://{shop}.example.com', 'paths': '/shop/', 'header': 'X-Key', 'auth': '{key}', 'fields': [], 'items': {'path': '/shop/x', 'list': 'l'}, 'item': {'id': 'i', 'name': ['n'], 'price': ['p']}, **k}).encode()
    add = lambda t, sign=True: ask('add', part.sealed(t).decode() if sign else 'VFLOWTILL\n' + '0' * 128 + '\n' + t.decode())
    ids = lambda: {x['id']: x['version'] for x in json.loads(ask('list')[1])}
    ok('own systems', set(ids()) == {'loyverse', 'zoho-inventory', 'zoho-books'}, ids()); ok('unsigned', add(new('shop'), False)[1] == 'sign'); ok('too new', add(new('shop', api=2))[1] == 'app'); ok('bad name', add(new('../x'))[1] == 'file')
    ok('unknown yet', ask('set', 'shop', 'key=abc')[1] == 'bad'); r = add(new('shop')); ok('added', r[0] == '200' and ids().get('shop') == 1, r); ok('twice', add(new('shop'))[1] == 'old'); ok('newer', add(new('shop', 2))[0] == '200' and ids()['shop'] == 2)
    ok('own one newer', add(new('loyverse', 9))[0] == '200' and ids()['loyverse'] == 9 and len(ids()) == 4)
    ok('connects', ask('set', 'shop', 'shop=mine', 'key=abc')[0] == '200' and ask('get', 'shop', '/shop/x')[0] == '200' and ask('get', 'shop', '/other')[1] == 'bad'); ok('needs its shop', ask('set', 'shop', 'key=abc')[1] == 'bad')
    if not java:
        f = dir + '/Price list é.CSV'; open(f, 'wb').write('Name;Price\nCrème;9'.encode('latin-1'))
        ok('file', ask('set', 'file', f'"{f}"')[0] == '200'); ok('old letters', ask('get', 'file')[1] == 'Name;Price\nCrème;9'); ok('file link', ask('set', 'file', 'file://' + urllib.parse.quote(f))[0] == '200')
        open(f, 'w').write('Name;Price\nTea;10'); ok('changed file', 'Tea;10' in ask('get', 'file')[1]); os.remove(f); ok('missing file', ask('get', 'file')[1] == 'file')
        ok('other files stay closed', ask('set', 'file', '/etc/passwd')[1] == 'ending'); ok('no folder', ask('set', 'file', 'prices.csv')[1] == 'path')
    ok('forgets', ask('drop', 'loyverse')[0] == '200' and ask('get', 'loyverse', '/v1.0/items')[1] == 'none' and ask('get', 'zoho-inventory', '/inventory/v1/items')[0] == '200')
finally:
    os.killpg(p.pid, 15); p.wait(); shutil.rmtree(dir)
print(f'{len(bad)} failed' if bad else 'till program ok'); sys.exit(bool(bad))
