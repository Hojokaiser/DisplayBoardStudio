#!/usr/bin/env python3
"""Packs a font (.otf, .ttf) as .woff2, which is smaller. The font itself stays as it is, down to the last dot.
    packaging/woff2.py font.otf...      writes font.woff2 beside it
Needs only the brotli library that every Linux desktop has."""
import ctypes, ctypes.util, struct, sys

TAGS = ('cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH '
        'CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill').replace('_', ' ').split(' ')
TAGS = [t for t in [x.ljust(4) for x in TAGS] if t.strip()]


def brotli(data):
    lib = ctypes.CDLL(ctypes.util.find_library('brotlienc') or 'libbrotlienc.so.1')
    size = ctypes.c_size_t(len(data) + 1024 + len(data) // 8); out = ctypes.create_string_buffer(size.value)
    if not lib.BrotliEncoderCompress(11, 24, 2, ctypes.c_size_t(len(data)), data, ctypes.byref(size), out):  # 2: made for fonts
        raise SystemExit('brotli failed')
    return out.raw[:size.value]


def number(n):  # as WOFF2 writes lengths: seven bits a byte
    out = bytes([n & 127]); n >>= 7
    while n: out = bytes([n & 127 | 128]) + out; n >>= 7
    return out


def pack(font):
    count = struct.unpack('>H', font[4:6])[0]; tables = []
    for i in range(count):
        tag, _, at, size = struct.unpack('>4sIII', font[12 + 16 * i:28 + 16 * i])
        if tag != b'DSIG': tables.append([tag.decode(), font[at:at + size]])  # a signature of the old form can't be true any more
    names = [t[0] for t in tables]; tables.sort(key=lambda t: (names.index('glyf'), t[0]) if t[0] in ('glyf', 'loca') else (names.index(t[0]), ''))  # loca right after glyf
    for t in tables:
        if t[0] == 'head': t[1] = t[1][:16] + struct.pack('>H', struct.unpack('>H', t[1][16:18])[0] | 1 << 11) + t[1][18:]  # "was packed without loss"
    names = b''
    for tag, data in tables:
        known = TAGS.index(tag) if tag in TAGS else 63
        names += bytes([known | (0xC0 if tag in ('glyf', 'loca') else 0)]) + (tag.encode() if known == 63 else b'') + number(len(data))
    body = brotli(b''.join(t[1] for t in tables)); full = 12 + 16 * len(tables) + sum(len(t[1]) + 3 & ~3 for t in tables)
    size = 48 + len(names) + len(body); end = size + 3 & ~3
    return struct.pack('>4s4sIHHIIHHIIIII', b'wOF2', font[:4], end, len(tables), 0, full, len(body), 1, 0, 0, 0, 0, 0, 0) + names + body + bytes(end - size)


if __name__ == '__main__':
    assert TAGS[10] == 'glyf' and TAGS[13] == 'CFF ' and TAGS[62] == 'Sill' and len(TAGS) == 63
    for f in sys.argv[1:]:
        data = open(f, 'rb').read(); small = pack(data); name = f.rsplit('.', 1)[0] + '.woff2'
        open(name, 'wb').write(small); print(f'{name}: {len(data)} -> {len(small)}')
