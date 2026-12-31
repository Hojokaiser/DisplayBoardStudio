#!/usr/bin/env python3
"""Writes ui/licenses.txt: the licence of everything inside the app. Everything must be open source and royalty-free:
it stops if something is not on the list of allowed licences."""
import glob, os, re, sys, tarfile
top = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(top)
FREE = {'MIT', 'Apache-2.0', 'ISC', 'BSD-3-Clause', 'BSD-2-Clause', 'Zlib', 'Unicode-3.0', '0BSD', 'CC0-1.0', 'OFL-1.1'}
# Only used while building; nothing of them is in the app. (flate2 and what it uses are: they unpack the BSFX component.)
BUILD = set('cc find-msvc-tools shlex proc-macro2 quote syn unicode-ident serde_core serde_derive serde_spanned toml toml_datetime toml_parser toml_writer winnow winresource version_check indexmap hashbrown equivalent zlib-rs'.split())
cache = glob.glob((sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/.cache/lumacast-build')) + '/cargo/registry/cache/*/')[0]
out, bad, seen = [], [], {}
for n, v in re.findall(r'name = "([^"]+)"\nversion = "([^"]+)"', open('Cargo.lock').read()):
    if n in BUILD or n == 'display-board-studio': continue
    f = f'{cache}{n}-{v}.crate'
    if not os.path.exists(f): bad.append(f'{n} {v}: not found'); continue
    with tarfile.open(f) as t:
        toml = t.extractfile(f'{n}-{v}/Cargo.toml').read().decode(); lic = (re.search(r'^license = "([^"]+)"', toml, re.M) or ['', 'unknown'])[1]
        # Every part joined by AND must offer at least one free licence.
        if not all(any(x.strip(' ()') in FREE for x in re.split(r' OR |/', p)) for p in lic.split(' AND ')): bad.append(f'{n} {v}: {lic}')
        texts = [t.extractfile(m).read().decode('utf-8', 'replace').strip() for m in sorted(t.getmembers(), key=lambda m: m.name) if re.match(r'[^/]+/(LICENSE|COPYING|NOTICE)[^/]*$', m.name) and m.isfile()]
    who = ', '.join(re.findall(r'"([^"<]+?)(?: <[^"]*>)?"', (re.search(r'^authors = \[(.*?)\]', toml, re.M | re.S) or ['', ''])[1]))
    lines = [f'{n} {v}', f'Licence: {lic}'] + ([f'By: {who}'] if who else [])
    for x in texts:
        if x in seen: lines.append(f'Text: the same as for {seen[x]}, above')
        else: seen[x] = n; lines += ['', x]
    out.append('\n'.join(lines))
if bad: sys.exit('Not open source and royalty-free, or not known:\n' + '\n'.join(bad))
bar = '\n\n' + '-' * 78 + '\n\n'
open('ui/licenses.txt', 'w').write(open('NOTICE').read().strip() + bar + open('LICENSE').read().strip() + bar + 'Display Board Studio contains the parts below. All of them are open source and may be used without paying royalties.' + bar
    + 'Rust standard library\nLicence: MIT OR Apache-2.0\nBy: The Rust Project contributors. The texts are the same as those of the libraries below.' + bar + 'Inter, the letters\n\n' + open('ui/LICENSE-Inter.txt').read().strip() + bar + 'Source Serif 4, letters\n\n' + open('ui/LICENSE-SourceSerif4.txt').read().strip() + bar + 'Source Code Pro, letters\n\n' + open('ui/LICENSE-SourceCodePro.txt').read().strip() + bar + 'Open Sans, letters. Digitized data copyright 2010-2011, Google Corporation.\nCaladea, letters. Copyright 2012 The Caladea Project Authors.\nLicence of both: Apache-2.0\n\n' + open('ui/LICENSE-Apache.txt').read().strip() + bar + bar.join(out) + '\n')
print(len(out), 'libraries, all open source and royalty-free')
