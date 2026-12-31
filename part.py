#!/usr/bin/env python3
"""Releases one part of Display Board Studio, without a new app.

  ./part.py                                     which parts changed since they were last released
  ./part.py release video "Fixed the sound"     tests, raises its version, signs it: docs/parts/video-2.flowpart and list.txt
      --needs data:3                            it only works with this version of another part, or a newer one
  ./part.py till ui/till-loyverse.json          signs one till system, for every copy that looks for more: docs/parts/till-<id>-<version>.till
                                                (new systems: keep their .json in tills/; raise "version" when it changes)
  ./part.py app                                 tells every copy that this version of the whole app is out (package.sh does this)
  ./part.py stamp                               before a new app: raises the version of every part that changed (build.sh --stamp does this)

docs/parts is what the address in ui/updates.txt serves, once it is pushed. Keep keys/parts.pem private and backed up:
whoever has it can change every copy of the app.
"""
import hashlib, json, os, re, subprocess, sys
top = os.path.dirname(os.path.abspath(__file__)); os.chdir(top)
API = int(re.search(r'const API: u32 = (\d+)', open('src/parts.rs').read())[1]); SEEN = 'packaging/parts-released.json'
def parts(): return [l.split(';') for l in open('ui/parts.txt').read().splitlines() if l]
def write(l): open('ui/parts.txt', 'w').write('\n'.join(';'.join(p) for p in l) + '\n')
def digest(p):
    h = hashlib.sha256()
    for f in p[4].split(): h.update(f.encode() + b'\0' + open('ui/' + f, 'rb').read())
    return h.hexdigest()
def seen(): return json.load(open(SEEN)) if os.path.exists(SEEN) else {}
def changed(): s = seen(); return [p for p in parts() if s.get(p[0]) != digest(p)]
def raw(sig): # DER to two numbers of 32 bytes
    r = sig[4:4 + sig[3]]; s = sig[6 + sig[3]:]; return b''.join(int.from_bytes(x, 'big').to_bytes(32, 'big') for x in (r, s))
def pack(id, version, note, files, needs=(), api=API, key='keys/parts.pem'):
    head = '\n'.join([id, str(version), ' '.join([str(api), *needs]), note] + [f'{n} {len(b)}' for n, b in files])
    body = head.encode() + b'\n\n' + b''.join(b for _, b in files)
    sig = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', key], input=body, capture_output=True, check=True).stdout
    return b'VFLOWPART\n' + raw(sig).hex().encode() + b'\n' + body
def test():
    for f in sorted(os.listdir('ui')):
        if f.endswith('.js'): subprocess.run(['node', '--check', 'ui/' + f], check=True)
    for t in sorted(t for t in os.listdir('tests') if t.endswith('.test.js')): subprocess.run(['node', 'tests/' + t], check=True, stdout=subprocess.DEVNULL)
def put(key, line):
    os.makedirs('docs/parts', exist_ok=True); f = 'docs/parts/list.txt'; order = [x[0] for x in parts()]
    old = [l for l in (open(f).read().splitlines() if os.path.exists(f) else []) if l.split('\t')[0] != key]
    at = lambda l: (lambda k: (-1, '') if k == 'app' else (order.index(k), '') if k in order else (99, k))(l.split('\t')[0])
    open(f, 'w').write('\n'.join(sorted(old + ['\t'.join(line)], key=at)) + '\n')
def sealed(text, key='keys/parts.pem'):
    sig = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', key], input=text, capture_output=True, check=True).stdout
    return b'VFLOWTILL\n' + raw(sig).hex().encode() + b'\n' + text
def till(file):
    text = open(file, 'rb').read(); c = json.loads(text); id = c['id']
    if not re.fullmatch(r'[a-z0-9-]+', id) or id == 'file' or c['api'] != 1 or not isinstance(c['version'], int) or not c['host'].startswith('https://'): sys.exit('That is not a till system: see ui/till-loyverse.json')
    subprocess.run(['node', 'tests/till.test.js', file], check=True); os.makedirs('docs/parts', exist_ok=True)
    name = f'till-{id}-{c["version"]}.till'; open('docs/parts/' + name, 'wb').write(sealed(text)); put('till:' + id, ['till:' + id, str(c['version']), str(c['api']), name, c['name']]); print('Made docs/parts/' + name)
def release(id, note, needs):
    p = next((p for p in parts() if p[0] == id), None)
    if not p: sys.exit('There is no part "%s". Parts: %s' % (id, ' '.join(x[0] for x in parts())))
    if not re.fullmatch(r'[^\t\n]{1,200}', note): sys.exit('Say in one line what is new.')
    others = [x[0] for x in changed() if x[0] != id]
    if others: print('Also changed, and not in this release:', ', '.join(others), '\nIf the new version needs those changes, release them first and add --needs.')
    test(); s = seen()
    v = int(p[1]) + 1; write([[x[0], str(v), *x[2:]] if x[0] == id else x for x in parts()])
    os.makedirs('docs/parts', exist_ok=True); name = f'{id}-{v}.flowpart'
    open('docs/parts/' + name, 'wb').write(pack(id, v, note, [(f, open('ui/' + f, 'rb').read()) for f in p[4].split()], needs))
    put(id, [id, str(v), str(API), name, note])
    s[id] = digest(p); json.dump(s, open(SEEN, 'w'), indent=1); print('Made docs/parts/' + name, os.path.getsize('docs/parts/' + name) // 1024 + 1, 'KB')
def stamp():
    s = seen(); c = {p[0] for p in changed()}
    write([[p[0], str(int(p[1]) + 1), *p[2:]] if p[0] in c and p[0] in s else p for p in parts()])
    json.dump({p[0]: digest(p) for p in parts()}, open(SEEN, 'w'), indent=1); print('Parts with a new version:', ', '.join(sorted(c & set(s))) or 'none')
if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: print('\n'.join(f'{p[0]:10} version {p[1]:>3}  {"changed" if p in changed() else ""}' for p in parts()))
    elif a[0] == 'stamp': stamp()
    elif a[0] == 'app': v = open('VERSION').read().strip(); put('app', ['app', v])
    elif a[0] == 'till' and len(a) == 2: till(a[1])
    elif a[0] == 'release' and len(a) >= 3: release(a[1], a[2], a[4:] if a[3:4] == ['--needs'] else [])
    else: sys.exit(__doc__)
