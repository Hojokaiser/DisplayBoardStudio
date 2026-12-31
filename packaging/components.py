#!/usr/bin/env python3
"""Takes the BSFX component's entry (version, archive, SHA-256, size) from Luma & Sonus Studio's component list, which
bsfx/pack.sh writes, into src/components.json. build.sh runs it; the program reads src/components.json.
  packaging/components.py          update, if VideoBlockSplicer is beside this project
  packaging/components.py check    only say whether they are the same (exit 1 if not)"""
import json, os, sys
top = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); own = os.path.join(top, 'src/components.json')
theirs = os.path.join(top, '../VideoBlockSplicer/components/components.json')
if not os.path.exists(theirs): print('components: VideoBlockSplicer is not beside this project, src/components.json stays'); sys.exit(0)
src = next(c for c in json.load(open(theirs))['components'] if c['id'] == 'bsfx'); d = json.load(open(own)); c = next(c for c in d['components'] if c['id'] == 'bsfx')
new = {'version': src['version'], 'files': {k: v for k, v in src['files'].items() if v.get('url') and v.get('sha256')}}
if all(c[k] == v for k, v in new.items()): print('components: bsfx', c['version'], 'as in VideoBlockSplicer'); sys.exit(0)
if sys.argv[1:] == ['check']: print('components: bsfx differs from VideoBlockSplicer: run packaging/components.py'); sys.exit(1)
c.update(new); open(own, 'w').write(json.dumps(d, indent='\t', ensure_ascii=False) + '\n'); print('components: bsfx', c['version'], 'taken from VideoBlockSplicer')
