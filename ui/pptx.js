'use strict';
// Opens a PowerPoint file (.pptx) as a board: each slide becomes a page with its words, pictures and shapes, and what moves keeps moving.
// Read straight from the file, here on this device. d: {uid, newShow, name}. Gives {show, notes: [[text, [slide numbers]]]}.
// PowerPoint waits for clicks; a board doesn't, so everything follows by itself (GAP seconds after the one before).
var pptx = (function () {
  var EMU = 12700, GAP = 2, XML = 4e7, FILE = 3e8;
  // ---- The file is a zip
  function unzip(blob) {
    function part(a, b) { return blob.slice(a, b).arrayBuffer().then(function (x) { return new DataView(x); }); }
    return part(0, 8).then(function (v) {
      if (v.byteLength > 7 && v.getUint32(0) === 0xd0cf11e0) throw new Error('old'); if (v.byteLength < 8 || v.getUint32(0) !== 0x504b0304) throw new Error('other');
      return part(Math.max(0, blob.size - 66000), blob.size);
    }).then(function (v) {
      for (var i = v.byteLength - 22; i >= 0 && v.getUint32(i, true) !== 0x06054b50; i--); if (i < 0) throw new Error('broken');
      var size = v.getUint32(i + 12, true), at = v.getUint32(i + 16, true); if (at + size > blob.size) throw new Error('broken'); return part(at, at + size);
    }).then(function (v) {
      var all = {}, p = 0, T = new TextDecoder();
      while (p + 46 <= v.byteLength && v.getUint32(p, true) === 0x02014b50) {
        var n = v.getUint16(p + 28, true); all[T.decode(new Uint8Array(v.buffer, p + 46, n))] = { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) };
        p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      }
      return { has: function (f) { return !!all[f]; }, read: function (f, most) {
        var e = all[f]; if (!e) return Promise.reject(new Error('gone')); if (e.full > most || e.how !== 0 && e.how !== 8) return Promise.reject(new Error('big'));
        return part(e.at, e.at + 30).then(function (h1) {
          var a = e.at + 30 + h1.getUint16(26, true) + h1.getUint16(28, true), raw = blob.slice(a, a + e.size); if (!e.how) return raw;
          var r = raw.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = [], n = 0; // never more than the file says: a small file can hide a huge one
          return (function next() { return r.read().then(function (x) { if (x.done) return new Blob(out); n += x.value.length; if (n > e.full) { r.cancel(); throw new Error('broken'); } out.push(x.value); return next(); }); })();
        });
      } };
    });
  }
  // ---- XML, by name without the prefix
  function kids(n, name) { return n ? [].filter.call(n.children, function (c) { return !name || c.localName === name; }) : []; }
  function kid(n, path) { return path.split('/').reduce(function (x, p) { return x && kids(x, p)[0]; }, n) || null; }
  function deep(n, name) { return n ? [].slice.call(n.getElementsByTagNameNS('*', name)) : []; }
  function at(n, a) { return n ? n.getAttribute(a) : null; }
  function num(n, a, or) { var v = parseFloat(at(n, a)); return isNaN(v) ? or || 0 : v; }
  function on(v) { return v === '1' || v === 'true' || v === 'on'; }
  function ref(n, a) { return n ? n.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', a) || n.getAttribute('r:' + a) : null; }

  function open(blob, d) {
    var zip, docs = {}, notes = [], nr = 0, size, K, OX, OY, show, photos = {}, hasMorph = false;
    function note(t) { var n = notes.filter(function (x) { return x[0] === t; })[0]; if (!n) notes.push(n = [t, []]); if (nr && n[1].indexOf(nr) < 0) n[1].push(nr); }
    // A part of the file with its links: {root, rel(id), path}
    function doc(path) {
      return docs[path] = docs[path] || zip.read(path, XML).then(function (b) { return b.text(); }).then(function (t) {
        var x = new DOMParser().parseFromString(t, 'application/xml'); if (x.getElementsByTagName('parsererror').length) throw new Error('broken');
        var i = path.lastIndexOf('/'), dir = path.slice(0, i + 1), rels = dir + '_rels/' + path.slice(i + 1) + '.rels', o = { root: x.documentElement, path: path, rels: {} };
        function full(t) { if (t[0] === '/') return t.slice(1); var l = (dir + t).split('/'), r = []; l.forEach(function (p) { if (p === '..') r.pop(); else if (p !== '.') r.push(p); }); return r.join('/'); }
        o.rel = function (id) { return o.rels[id] || null; }; o.of = function (type) { return Object.keys(o.rels).map(function (k) { return o.rels[k]; }).filter(function (r) { return r.type === type; })[0]; };
        if (!zip.has(rels)) return o;
        return zip.read(rels, XML).then(function (b) { return b.text(); }).then(function (t) {
          deep(new DOMParser().parseFromString(t, 'application/xml'), 'Relationship').forEach(function (r) { var far = at(r, 'TargetMode') === 'External', g = at(r, 'Target') || ''; o.rels[at(r, 'Id')] = { type: (at(r, 'Type') || '').split('/').pop(), far: far, path: far ? g : full(decodeURIComponent(g)) }; });
          return o;
        });
      });
    }

    // ---- Colours
    var HUES = { black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', yellow: 'ffff00', orange: 'ffa500', gray: '808080', grey: '808080' };
    function colour(n, C, ph) { // n holds a colour; gives {hex, a} or null
      var c = n && kids(n).filter(function (x) { return /Clr$/.test(x.localName); })[0]; if (!c) return null;
      var v = at(c, 'val'), hex = null, a = 1;
      if (c.localName === 'srgbClr') hex = v; else if (c.localName === 'sysClr') hex = at(c, 'lastClr') || (v === 'window' ? 'ffffff' : '000000'); else if (c.localName === 'prstClr') hex = HUES[v] || '808080';
      else if (c.localName === 'schemeClr') { if (v === 'phClr') { if (!ph) return null; hex = ph.hex.slice(1); a = ph.a; } else hex = C.theme[C.map[v] || v]; }
      if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return null;
      var p = [0, 2, 4].map(function (i) { return parseInt(hex.slice(i, i + 2), 16) / 255; });
      kids(c).forEach(function (m) {
        var k = num(m, 'val') / 100000, n1 = m.localName;
        if (n1 === 'alpha') a = k; else if (n1 === 'tint') p = p.map(function (x) { return x * k + 1 - k; }); else if (n1 === 'shade') p = p.map(function (x) { return x * k; });
        else if (/^(lum|sat)(Mod|Off)$/.test(n1)) { var h1 = hsl(p), i = n1[0] === 'l' ? 2 : 1; h1[i] = Math.max(0, Math.min(1, n1.slice(3) === 'Mod' ? h1[i] * k : h1[i] + k)); p = rgb(h1); }
      });
      return { hex: '#' + p.map(function (x) { return ('0' + Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16)).slice(-2); }).join(''), a: a };
    }
    function hsl(p) { var M = Math.max.apply(null, p), m = Math.min.apply(null, p), l = (M + m) / 2, D = M - m, s = D ? D / (1 - Math.abs(2 * l - 1)) : 0, h1 = !D ? 0 : M === p[0] ? ((p[1] - p[2]) / D + 6) % 6 : M === p[1] ? (p[2] - p[0]) / D + 2 : (p[0] - p[1]) / D + 4; return [h1, s, l]; }
    function rgb(q) { var C = (1 - Math.abs(2 * q[2] - 1)) * q[1], x = C * (1 - Math.abs(q[0] % 2 - 1)), m = q[2] - C / 2, i = Math.floor(q[0]) % 6; return [[C, x, 0], [x, C, 0], [0, C, x], [0, x, C], [x, 0, C], [C, 0, x]][i].map(function (v) { return v + m; }); }
    // What a shape is filled with: null (nothing), {c} one colour, {stops, angle}, {pic: node}
    function fillOf(n, C, ph) {
      if (!n) return undefined;
      for (var i = 0, l = kids(n); i < l.length; i++) {
        var f = l[i], k = f.localName;
        if (k === 'noFill') return null; if (k === 'solidFill') { var c = colour(f, C, ph); return c && c.a > .01 ? { c: c } : null; }
        if (k === 'gradFill') return { round: !!kid(f, 'path'), angle: num(kid(f, 'lin'), 'ang') / 60000, stops: kids(kid(f, 'gsLst')).map(function (g) { return [num(g, 'pos') / 100000, colour(g, C, ph) || { hex: '#808080', a: 1 }]; }).sort(function (a, b) { return a[0] - b[0]; }) };
        if (k === 'blipFill') return { pic: f }; if (k === 'pattFill') { var b = colour(kid(f, 'fgClr'), C, ph); return b ? { c: b } : null; }
        if (k === 'grpFill') return undefined;
      }
      return undefined;
    }
    // The look a theme gives: <p:style>
    function styled1(sp, name, C) { var r = kid(sp, 'style/' + name); return r && num(r, 'idx') ? { idx: num(r, 'idx'), c: colour(r, C) } : null; }

    // ---- Places. Groups move, stretch and turn what is in them.
    function frame(x) { var o = kid(x, 'off'), e = kid(x, 'ext'); return o && e ? { x: num(o, 'x'), y: num(o, 'y'), w: num(e, 'cx'), h: num(e, 'cy'), turn: num(x, 'rot') / 60000, fh: on(at(x, 'flipH')), fv: on(at(x, 'flipV')) } : null; }
    function placed(f, groups) {
      var c = { x: f.x + f.w / 2, y: f.y + f.h / 2, w: f.w, h: f.h, turn: f.turn, fh: f.fh, fv: f.fv };
      groups.slice().reverse().forEach(function (g) {
        var kx = g.cw ? g.w / g.cw : 1, ky = g.ch ? g.h / g.ch : 1; c.x = g.x + (c.x - g.cx) * kx; c.y = g.y + (c.y - g.cy) * ky; c.w *= kx; c.h *= ky;
        var mx = g.x + g.w / 2, my = g.y + g.h / 2; if (g.fh) { c.x = 2 * mx - c.x; c.fh = !c.fh; c.turn = -c.turn; } if (g.fv) { c.y = 2 * my - c.y; c.fv = !c.fv; c.turn = -c.turn; }
        if (g.turn) { var a = g.turn * Math.PI / 180, dx = c.x - mx, dy = c.y - my; c.x = mx + dx * Math.cos(a) - dy * Math.sin(a); c.y = my + dx * Math.sin(a) + dy * Math.cos(a); c.turn += g.turn; }
      });
      c.turn = ((c.turn % 360) + 540) % 360 - 180; return { x: OX + (c.x - c.w / 2) * K, y: OY + (c.y - c.h / 2) * K, w: c.w * K, h: c.h * K, turn: c.turn, fh: c.fh, fv: c.fv }; // in the board's pixels
    }
    function pct(v, of) { return Math.round(v / of * 1e4) / 100; }
    function element(type, b, more) { var px = size; return Object.assign({ id: d.uid(), type: type, x: pct(b.x, px[0]), y: pct(b.y, px[1]), w: Math.max(.1, pct(b.w, px[0])), h: Math.max(.1, pct(b.h, px[1])) }, b.turn ? { turned: Math.round(b.turn * 10) / 10 } : null, more); }

    // ---- Shapes: simple ones become a box, all others a picture with nothing around it
    var POLY = {
      triangle: [[.5, 0], [1, 1], [0, 1]], rtTriangle: [[0, 0], [1, 1], [0, 1]], diamond: [[.5, 0], [1, .5], [.5, 1], [0, .5]], parallelogram: [[.25, 0], [1, 0], [.75, 1], [0, 1]], trapezoid: [[.25, 0], [.75, 0], [1, 1], [0, 1]],
      hexagon: [[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]], octagon: [[.29, 0], [.71, 0], [1, .29], [1, .71], [.71, 1], [.29, 1], [0, .71], [0, .29]], pentagon: [[.5, 0], [1, .38], [.81, 1], [.19, 1], [0, .38]],
      plus: [[.25, 0], [.75, 0], [.75, .25], [1, .25], [1, .75], [.75, .75], [.75, 1], [.25, 1], [.25, .75], [0, .75], [0, .25], [.25, .25]], flowChartDecision: [[.5, 0], [1, .5], [.5, 1], [0, .5]]
    };
    function star(n, r) { var l = []; for (var i = 0; i < n * 2; i++) { var a = Math.PI * i / n - Math.PI / 2, q = i % 2 ? r : 1; l.push([.5 + Math.cos(a) * q / 2, .5 + Math.sin(a) * q / 2]); } return l; }
    function outline(g, geo, w, h1) { // draws the edge of the shape on g; false when it is not one this knows
      var name = at(geo, 'prst') || 'rect', adj = {}; deep(geo, 'gd').forEach(function (x) { var m = /^val (-?\d+)/.exec(at(x, 'fmla') || ''); if (m) adj[at(x, 'name')] = m[1] / 100000; });
      var s = Math.min(w, h1), A = function (k, or) { return adj[k] === undefined ? or : adj[k]; }; g.beginPath();
      function poly(l, abs) { l.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](abs ? p[0] : p[0] * w, abs ? p[1] : p[1] * h1); }); g.closePath(); return true; }
      if (geo && geo.localName === 'custGeom') {
        deep(geo, 'path').forEach(function (p) {
          var W = num(p, 'w') || w, H = num(p, 'h') || h1, x = 0, y = 0; function P(n) { return [num(n, 'x') / W * w, num(n, 'y') / H * h1]; }
          kids(p).forEach(function (c) {
            var q = kids(c, 'pt').map(P), k = c.localName;
            if (k === 'moveTo' && q[0]) g.moveTo.apply(g, q[0]); else if (k === 'lnTo' && q[0]) g.lineTo.apply(g, q[0]); else if (k === 'cubicBezTo' && q[2]) g.bezierCurveTo(q[0][0], q[0][1], q[1][0], q[1][1], q[2][0], q[2][1]); else if (k === 'quadBezTo' && q[1]) g.quadraticCurveTo(q[0][0], q[0][1], q[1][0], q[1][1]);
            else if (k === 'arcTo') { var rx = num(c, 'wR') / W * w, ry = num(c, 'hR') / H * h1, a = num(c, 'stAng') / 60000 * Math.PI / 180, z = num(c, 'swAng') / 60000 * Math.PI / 180; g.ellipse(x - rx * Math.cos(a), y - ry * Math.sin(a), rx, ry, 0, a, a + z, z < 0); x += rx * (Math.cos(a + z) - Math.cos(a)); y += ry * (Math.sin(a + z) - Math.sin(a)); return; }
            else if (k === 'close') g.closePath(); if (q.length) { x = q[q.length - 1][0]; y = q[q.length - 1][1]; }
          });
        }); return true;
      }
      if (/^(rect|flowChartProcess|snip|actionButton)/.test(name)) { g.rect(0, 0, w, h1); return true; }
      if (/^(round|flowChartAlternate|flowChartTerminator|wedgeRoundRect)/.test(name)) { var r = s * (name === 'flowChartTerminator' ? .5 : Math.min(.5, A('adj', A('adj1', .16667)))); g.roundRect(0, 0, w, h1, name === 'round2SameRect' ? [r, r, 0, 0] : name === 'round1Rect' ? [0, r, 0, 0] : r); return true; }
      if (/^(ellipse|flowChartConnector|wedgeEllipse)/.test(name)) { g.ellipse(w / 2, h1 / 2, w / 2, h1 / 2, 0, 0, Math.PI * 2); return true; }
      if (name === 'donut') { var t = s * A('adj', .25); g.ellipse(w / 2, h1 / 2, w / 2, h1 / 2, 0, 0, Math.PI * 2); g.moveTo(w - t, h1 / 2); g.ellipse(w / 2, h1 / 2, w / 2 - t, h1 / 2 - t, 0, 0, Math.PI * 2, true); return true; }
      if (/^(right|left|up|down|leftRight)Arrow$/.test(name)) {
        var up = /^(up|down)/.test(name), L = up ? h1 : w, B = up ? w : h1, b = A('adj1', .5) * B / 2, t1 = Math.min(L, A('adj2', .5) * s), m = B / 2, q = [[0, m - b], [L - t1, m - b], [L - t1, 0], [L, m], [L - t1, B], [L - t1, m + b], [0, m + b]];
        if (name === 'leftRightArrow') q = [[0, m], [t1, 0], [t1, m - b], [L - t1, m - b], [L - t1, 0], [L, m], [L - t1, B], [L - t1, m + b], [t1, m + b], [t1, B]];
        return poly(q.map(function (p) { var x = /^(left|up)Arrow$/.test(name) ? L - p[0] : p[0]; return up ? [p[1], x] : [x, p[1]]; }), true);
      }
      if (name === 'homePlate' || name === 'chevron') { var c1 = Math.min(w, s * A('adj', .5)); return poly([[0, 0], [w - c1, 0], [w, h1 / 2], [w - c1, h1], [0, h1]].concat(name === 'chevron' ? [[c1, h1 / 2]] : []), true); }
      if (name === 'heart') { g.moveTo(w / 2, h1 / 4); g.bezierCurveTo(w * .7, -h1 * .33, w * 1.52, h1 / 4, w / 2, h1); g.bezierCurveTo(-w * .52, h1 / 4, w * .3, -h1 * .33, w / 2, h1 / 4); return true; }
      var sm = /^star(\d+)$/.exec(name); if (sm) return poly(star(+sm[1], +sm[1] === 5 ? .382 : +sm[1] === 4 ? .38 : A('adj', .375) * 2));
      if (POLY[name]) return poly(POLY[name]);
      g.rect(0, 0, w, h1); return false;
    }
    function paint(g, f, w, h1) {
      if (!f.stops) return f.c.a < 1 ? f.c.hex + ('0' + Math.round(f.c.a * 255).toString(16)).slice(-2) : f.c.hex;
      var a = f.angle * Math.PI / 180, r = Math.abs(w * Math.cos(a)) / 2 + Math.abs(h1 * Math.sin(a)) / 2, x = f.round ? g.createRadialGradient(w / 2, h1 / 2, 0, w / 2, h1 / 2, Math.hypot(w, h1) / 2) : g.createLinearGradient(w / 2 - Math.cos(a) * r, h1 / 2 - Math.sin(a) * r, w / 2 + Math.cos(a) * r, h1 / 2 + Math.sin(a) * r);
      f.stops.forEach(function (s) { x.addColorStop(Math.max(0, Math.min(1, s[0])), paint(g, { c: s[1] })); }); return x;
    }
    function put(c, ext) { return photo.save(c).then(function (r) { c.width = c.height = 0; return host.put(r.blob, r.ext); }); }
    function sheet(w, h1) { var c = document.createElement('canvas'), k = Math.min(2, 3000 / Math.max(w, h1, 1)); k = Math.max(w, h1) < 1000 ? Math.min(k, 1.5) : Math.min(k, 1); c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h1 * k)); var g = c.getContext('2d'); g.scale(k, k); return { c: c, g: g }; }
    function lineOf(sp, pr, C) {
      var ln = kid(pr, 'ln'), st = styled1(sp, 'lnRef', C), f = ln ? fillOf(ln, C) : undefined; if (f === undefined) f = st && st.c ? { c: st.c } : null; if (!f || f.pic) return null;
      var dash = at(kid(ln, 'prstDash'), 'val'), w = Math.max(1, (num(ln, 'w') || (st ? [0, 6350, 12700, 19050][st.idx] || 9525 : 9525)) * K); return { f: f, w: w, dash: !dash || dash === 'solid' ? null : /dot/i.test(dash) && !/dash/i.test(dash) ? [w, w * 2] : [w * 4, w * 3], head: at(kid(ln, 'headEnd'), 'type'), tail: at(kid(ln, 'tailEnd'), 'type') };
    }
    // Gives the element for the shape itself, or null when there is nothing to see
    function shape(sp, pr, b, C) {
      var geo = kid(pr, 'custGeom') || kid(pr, 'prstGeom'), name = at(geo, 'prst') || (geo ? '' : 'rect'), f = fillOf(pr, C), st = styled1(sp, 'fillRef', C), line = lineOf(sp, pr, C), open1 = sp.localName === 'cxnSp' || /^(line|straightConnector1|bentConnector|curvedConnector)/.test(name);
      if (f === undefined) f = st && st.c ? { c: st.c } : null; if (open1) f = null; if (!f && !line) return Promise.resolve(null);
      if (f && f.pic) return picture(f.pic, b, C, pr);
      var even = Math.abs(b.w - b.h) < 2, more = kid(pr, 'effectLst/outerShdw') ? { shadow: true } : {};
      if (f && f.c && f.c.a > .98 && !line && (name === 'rect' || name === 'ellipse' && even || name === 'roundRect' && Math.min(b.w, b.h) * (.16667) > 20 && Math.min(b.w, b.h) < 420)) { more.back = f.c.hex; if (name === 'ellipse') more.circle = true; if (name === 'roundRect') more.round = true; return Promise.resolve(element('box', b, more)); }
      var pad = line ? Math.ceil(line.w * (line.head || line.tail ? 3 : .6)) + 1 : 0, s = sheet(b.w + pad * 2, b.h + pad * 2), g = s.g; g.translate(pad, pad);
      if (b.fh || b.fv) { g.translate(b.fh ? b.w : 0, b.fv ? b.h : 0); g.scale(b.fh ? -1 : 1, b.fv ? -1 : 1); }
      if (open1) {
        var mid = b.w / 2; g.beginPath(); g.moveTo(0, 0); if (/^bent/.test(name)) { g.lineTo(mid, 0); g.lineTo(mid, b.h); g.lineTo(b.w, b.h); } else if (/^curved/.test(name)) g.bezierCurveTo(mid, 0, mid, b.h, b.w, b.h); else g.lineTo(b.w, b.h);
        var way = /^(bent|curved)/.test(name) ? 0 : Math.atan2(b.h, b.w);
      } else { if (!outline(g, geo, b.w, b.h)) note('A special shape became a plain box'); if (f) { g.fillStyle = paint(g, f, b.w, b.h); g.fill('evenodd'); } }
      if (line) {
        g.strokeStyle = g.fillStyle = paint(g, line.f, b.w, b.h); g.lineWidth = line.w; if (line.dash) g.setLineDash(line.dash); g.stroke(); g.setLineDash([]);
        if (open1) [[line.head, 0, 0, way + Math.PI], [line.tail, b.w, b.h, way]].forEach(function (e) { if (!e[0] || e[0] === 'none') return; var z = Math.max(8, line.w * 3); g.save(); g.translate(e[1], e[2]); g.rotate(e[3]); g.beginPath(); if (e[0] === 'oval') g.arc(0, 0, z / 2, 0, 7); else { g.moveTo(line.w / 2, 0); g.lineTo(-z, -z * .5); g.lineTo(-z, z * .5); } g.fill(); g.restore(); });
      }
      return put(s.c).then(function (file) { return element('media', { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2, turn: b.turn }, Object.assign({ media: { file: file, name: 'Shape', r: 1 }, fit: 'fill' }, more)); });
    }
    // ---- Pictures and videos
    function stored(C, r) { // a picture of the file, kept once: {file, ext, w, h}
      return photos[r.path] = photos[r.path] || zip.read(r.path, FILE).then(function (b) {
        var name = r.path.split('/').pop(); if (/\.(emf|wmf)$/i.test(name)) throw new Error('type'); return photo.ready(new File([b], name, { type: { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm' }[name.split('.').pop().toLowerCase()] || '' }));
      }).then(function (q) { return host.put(q.blob, q.ext).then(function (file) { return { file: file, ext: q.ext, blob: q.blob }; }); });
    }
    function lost(e) { note(e && e.message === 'big' ? 'A picture or video is too big and was left out' : 'A picture in a format that only Office knows was left out'); return null; }
    function picture(fill, b, C, pr, video, name) {
      var id = ref(kid(fill, 'blip'), 'embed') || ref(deep(fill, 'svgBlip')[0], 'embed'), r = C.doc.rel(id), geo = at(kid(pr, 'prstGeom'), 'prst'), cut = kid(fill, 'srcRect'), q = ['l', 't', 'r', 'b'].map(function (k) { return num(cut, k) / 100000; }), more = { fit: 'fill' };
      if (kid(pr, 'effectLst/outerShdw')) more.shadow = true; if (geo === 'ellipse' && Math.abs(b.w - b.h) < 2) more.circle = true; else if (geo && /^round/.test(geo)) more.round = true;
      if (video) return stored(C, video).then(function (p) { more.fit = 'contain'; return element('media', b, Object.assign(more, { media: { file: p.file, name: name || 'Video', r: Math.round(b.w / b.h * 1000) / 1000 || 1 } })); }, function (e) { note('A video could not be taken along'); return null; });
      if (!r || r.far) { if (fill) note('A picture that is not in the file was left out'); return Promise.resolve(null); }
      return stored(C, r).then(function (p) {
        var any = q.some(function (v) { return Math.abs(v) > .001; }) || b.fh || b.fv || geo === 'ellipse' && !more.circle || geo && !/^(rect|ellipse|round)/.test(geo); if (!any || p.ext === 'gif') return p.file;
        var u = URL.createObjectURL(p.blob), i = new Image(); i.src = u;
        return i.decode().then(function () {
          var W = i.naturalWidth, H = i.naturalHeight, sw = W * (1 - q[0] - q[2]), sh = H * (1 - q[1] - q[3]), k = Math.min(1, 2400 / Math.max(sw, sh)), c = document.createElement('canvas'), g = c.getContext('2d'); if (!(sw > 1 && sh > 1)) return p.file;
          c.width = Math.round(sw * k); c.height = Math.round(sh * k); if (geo && !/^(rect|round)/.test(geo) && !more.circle) { outline(g, kid(pr, 'prstGeom'), c.width, c.height); g.clip(); }
          if (b.fh || b.fv) { g.translate(b.fh ? c.width : 0, b.fv ? c.height : 0); g.scale(b.fh ? -1 : 1, b.fv ? -1 : 1); }
          g.imageSmoothingQuality = 'high'; g.drawImage(i, -q[0] * W * k, -q[1] * H * k, W * k, H * k); return put(c);
        }).then(function (f) { URL.revokeObjectURL(u); return f; }, function (e) { URL.revokeObjectURL(u); throw e; });
      }).then(function (file) { return element('media', b, Object.assign(more, { media: { file: file, name: name || 'Picture', r: Math.round(b.w / b.h * 1000) / 1000 || 1 } })); }).catch(lost);
    }

    // ---- Words
    function family(n) { n = (n || '').toLowerCase(); return /cambria/.test(n) ? 'caladea' : /courier|consol|mono|code/.test(n) ? 'code' : /times|georgia|garamond|serif|book|palatino|baskerville|didot|bodoni/.test(n) && !/sans/.test(n) ? 'serif' : ''; }
    // Where a text property may come from, nearest first: levels (pPr like nodes) of the shape, its layout, its master
    function chainOf(tx, ph, C, lvl) {
      var k = 'lvl' + (lvl + 1) + 'pPr', l = [kid(tx, 'bodyPr') && kid(tx, 'lstStyle/' + k)]; (ph ? ph.like : []).forEach(function (s) { l.push(kid(s, 'txBody/lstStyle/' + k)); });
      var kind = ph && /^(title|ctrTitle)$/.test(ph.type) ? 'titleStyle' : ph ? 'bodyStyle' : 'otherStyle'; l.push(kid(C.master.root, 'txStyles/' + kind + '/' + k), kid(C.pres.root, 'defaultTextStyle/' + k)); return l.filter(Boolean);
    }
    function paragraphs(sp, tx, ph, C) {
      var body = kid(tx, 'bodyPr'), small = num(kid(body, 'normAutofit'), 'fontScale', 100000) / 100000, counts = {}, fontRef = kid(sp, 'style/fontRef'), base = fontRef && colour(fontRef, C);
      return kids(tx, 'p').map(function (p) {
        var pr = kid(p, 'pPr'), lvl = num(pr, 'lvl'), chain = (pr ? [pr] : []).concat(chainOf(tx, ph, C, lvl)), runs = [], defs = chain.map(function (c) { return kid(c, 'defRPr'); }).filter(Boolean);
        function first(fn) { for (var i = 0; i < chain.length; i++) { var v = fn(chain[i]); if (v !== null && v !== undefined) return v; } return null; }
        function look(rp) {
          var l = (rp ? [rp] : []).concat(defs); function a(k) { for (var i = 0; i < l.length; i++) { var v = at(l[i], k); if (v !== null) return v; } return null; }
          var c = null; for (var i = 0; i < l.length && !c; i++) { if (i === (rp ? 1 : 0) && base && !ph) { c = base; break; } var f = fillOf(l[i], C); c = f && (f.c || f.stops && f.stops[0] && f.stops[0][1]); } if (!c) c = base || colour1('tx1', C);
          var fn = null; l.some(function (x) { return fn = at(kid(x, 'latin'), 'typeface'); }); if (/^\+m([jn])/.test(fn || '')) fn = C.fonts[fn[2]]; if (!fn) fn = C.fonts.n;
          return { size: (+a('sz') || 1800) / 100 * small, bold: on(a('b')), italic: on(a('i')), under: !!a('u') && a('u') !== 'none', caps: a('cap') === 'all', color: c ? c.hex : '#000000', font: family(fn) };
        }
        kids(p).forEach(function (r) { var k = r.localName, t = k === 'br' ? '\n' : k === 'r' || k === 'fld' ? (kid(r, 't') || {}).textContent || '' : k === 'AlternateContent' || k === 'm' ? (note('A formula was left out or written as plain words'), deep(r, 't').map(function (x) { return x.textContent; }).join('')) : null; if (t === null || t === '') return; var o = look(kid(r, 'rPr')); o.t = o.caps ? t.toUpperCase() : t; runs.push(o); });
        var end = look(kid(p, 'endParaRPr')), words = runs.map(function (r) { return r.t; }).join('').replace(/\t/g, '\u2003').replace(/\u000b/g, '\n'), mark1 = '';
        var bu = first(function (c) { return kids(c).filter(function (x) { return /^bu(None|Char|AutoNum|Blip)$/.test(x.localName); })[0]; }), bk = bu && bu.localName;
        if (words.trim()) { if (bk === 'buChar' || bk === 'buBlip') mark1 = '•\u2002'; if (bk === 'buAutoNum') { counts[lvl] = (counts[lvl] || num(bu, 'startAt', 1) - 1) + 1; mark1 = counts[lvl] + '.\u2002'; } } if (bk !== 'buAutoNum') counts[lvl] = 0;
        var main = runs.slice().sort(function (a, b) { return b.t.trim().length - a.t.trim().length; })[0] || end; if (runs.some(function (r) { return r.t.trim() && (r.color !== main.color || Math.abs(r.size - main.size) > 2); })) note('Words in different colours or sizes on one line got one look');
        return { t: words.trim() ? (mark1 && lvl ? new Array(lvl + 1).join('\u2003') : '') + mark1 + words : '', look: main, align: { ctr: 'center', r: 'right' }[first(function (c) { return at(c, 'algn'); })] || 'left', before: num(first(function (c) { return kid(c, 'spcBef/spcPts'); }), 'val') / 100 + num(first(function (c) { return kid(c, 'spcBef/spcPct'); }), 'val') / 100000 * main.size };
      });
    }
    function colour1(k, C) { var x = C.theme[C.map[k] || k]; return x ? { hex: '#' + x.toLowerCase(), a: 1 } : null; }
    var ruler; function tall(t, o, w, px) { // how high these words are, and how wide their longest line
      if (!ruler) { ruler = h('div.slide', { style: 'position:fixed;left:-9000px;top:0;visibility:hidden;width:auto;height:auto' }, h('div.e-text', { style: 'height:auto' }, h('span', { style: 'display:inline-block' }))); document.body.appendChild(ruler); }
      var e = ruler.firstChild; e.style.width = w + 'px'; e.style.fontSize = px + 'px'; e.style.fontWeight = o.bold ? 800 : 400; e.style.fontStyle = o.italic ? 'italic' : ''; e.style.fontFamily = fontOf(o.font); e.firstChild.textContent = t || ' '; return { h: e.firstChild.offsetHeight, w: e.firstChild.offsetWidth };
    }
    // each: every paragraph is an element of its own, because they come one by one. Gives [{el, p: [first, last]}]
    function texts(sp, tx, b, ph, C, each) {
      var ps = tx ? paragraphs(sp, tx, ph, C) : []; while (ps.length && !ps[ps.length - 1].t) ps.pop(); if (!ps.some(function (p) { return p.t; })) return [];
      var bodies = [kid(tx, 'bodyPr')].concat((ph ? ph.like : []).map(function (s) { return kid(s, 'txBody/bodyPr'); })).filter(Boolean); function own(k, or) { for (var i = 0; i < bodies.length; i++) if (at(bodies[i], k) !== null) return at(bodies[i], k); return or; }
      var vert = own('vert', 'horz'), side = /^(vert|vert270|eaVert)$/.test(vert), box = Object.assign({}, b); if (side) { box = { x: b.x + (b.w - b.h) / 2, y: b.y + (b.h - b.w) / 2, w: b.h, h: b.w, turn: b.turn + (vert === 'vert270' ? -90 : 90) }; } if (b.fv) box.turn = (box.turn || 0) + 180;
      var L = own('lIns', 91440) * K, R = own('rIns', 91440) * K, T = own('tIns', 45720) * K, B = own('bIns', 45720) * K, W = Math.max(10, box.w - L - R), H = Math.max(4, box.h - T - B), free1 = own('wrap', 'square') === 'none', anchor = own('anchor', 't'), groups = [];
      ps.forEach(function (p, i) {
        var l = groups[groups.length - 1], k = JSON.stringify([Math.round(p.look.size * 2), p.look.bold, p.look.italic, p.look.under, p.look.color, p.look.font, p.align]); if (!each && l && (l.k === k || !p.t)) { l.t += '\n' + p.t; l.p[1] = i; return; } if (!l && !p.t) { groups.push({ t: '', k: k, p: [i, i], o: p }); return; }
        groups.push({ t: p.t, k: k, p: [i, i], o: p });
      });
      function sizes(f) { var all = 0; groups.forEach(function (g, i) { g.px = g.o.look.size * EMU * K * f; var m = tall(g.t, g.o.look, free1 ? 20000 : W, g.px); g.gap = i ? g.o.before * EMU * K * f : 0; g.h = m.h + 2; g.w = m.w + 4; all += g.h + g.gap; }); return all; }
      var f = 1, sum = sizes(1); while (sum > Math.max(H * 1.06, 0) && f > .55 && sum > groups.length * 20 && !free1) { f -= .05; sum = sizes(f); }
      var y = box.y + T + (anchor === 'ctr' ? (H - sum) / 2 : anchor === 'b' ? H - sum : 0), mx = box.x + box.w / 2, my = box.y + box.h / 2;
      return groups.map(function (g) {
        y += g.gap; var a = g.o.align, w = free1 ? Math.max(W, g.w) : W, q = { x: box.x + L + (a === 'center' ? (W - w) / 2 : a === 'right' ? W - w : 0), y: y, w: w, h: g.h, turn: box.turn }; y += g.h; if (!g.t.trim()) return null;
        if (q.turn) { var r = q.turn * Math.PI / 180, dx = q.x + q.w / 2 - mx, dy = q.y + q.h / 2 - my; q.x = mx + dx * Math.cos(r) - dy * Math.sin(r) - q.w / 2; q.y = my + dx * Math.sin(r) + dy * Math.cos(r) - q.h / 2; }
        var o = g.o.look, e = element('text', q, { text: g.t, size: Math.max(8, Math.round(g.px)), align: a, color: o.color }); if (!o.bold) e.bold = false; if (o.italic) e.italic = true; if (o.under) e.under = true; if (o.font) e.font = o.font; return { el: e, p: g.p };
      }).filter(Boolean);
    }

    // ---- Tables and charts
    function table(tbl, b, C) {
      var PRICE = /^\s*[^\d\s]{0,4}\s*\d[\d\s.,]*\s*[^\d\s]{0,4}\s*$/, pr = kid(tbl, 'tblPr'), cols = kids(kid(tbl, 'tblGrid'), 'gridCol').map(function (c) { return num(c, 'w'); }), rows = kids(tbl, 'tr').map(function (r) { return { h: num(r, 'h'), c: kids(r, 'tc') }; });
      function words(c) { return kids(kid(c, 'txBody'), 'p').map(function (p) { return deep(p, 't').map(function (t) { return t.textContent; }).join(''); }).join('\n').trim(); }
      var plain = rows.map(function (r) { return r.c.map(words); }), n = cols.length, head = plain[0] && !PRICE.test(plain[0][n - 1]), list = plain.slice(head ? 1 : 0);
      if ((n === 2 || n === 3) && list.length && list.filter(function (r) { return PRICE.test(r[n - 1]); }).length >= list.length * .6) {
        note('A price list became a menu: change the prices in its list');
        return [element('menu', b, { color: ink(C), rows: list.filter(function (r) { return r[0]; }).map(function (r) { return r[n - 1] ? { name: r[0], desc: n === 3 ? r[1] : '', price: r[n - 1] } : { name: r[0], head: true }; }) })];
      }
      var sw = cols.reduce(function (a, c) { return a + c; }, 0) || 1, sh = rows.reduce(function (a, r) { return a + r.h; }, 0) || 1, style = deep(pr, 'tableStyleId').length, y = b.y, out = [], acc = colour1('accent1', C) || { hex: '#4472c4' };
      function pale(k) { return '#' + [1, 3, 5].map(function (i) { return ('0' + Math.round(parseInt(acc.hex.slice(i, i + 2), 16) * k + 255 * (1 - k)).toString(16)).slice(-2); }).join(''); }
      rows.forEach(function (r, ri) {
        var x = b.x, H = r.h / sh * b.h, top = ri === 0 && on(at(pr, 'firstRow'));
        r.c.forEach(function (c, ci) {
          var w = cols[ci] / sw * b.w, f = fillOf(kid(c, 'tcPr'), C), W = w, hh = H, i; for (i = 1; i < num(c, 'gridSpan', 1); i++) W += (cols[ci + i] || 0) / sw * b.w; for (i = 1; i < num(c, 'rowSpan', 1); i++) hh += (rows[ri + i] || { h: 0 }).h / sh * b.h;
          if (!on(at(c, 'hMerge')) && !on(at(c, 'vMerge'))) {
            var back = f ? f.c && f.c.hex : f === undefined && style ? top ? acc.hex : pale(on(at(pr, 'bandRow')) && (ri - (on(at(pr, 'firstRow')) ? 1 : 0)) % 2 === 0 ? .4 : .2) : ''; if (back) out.push(element('box', { x: x + 1, y: y + 1, w: W - 2, h: hh - 2, turn: 0 }, { back: back }));
            var tb = kid(c, 'txBody'), tc = kid(c, 'tcPr'); if (tb && at(tc, 'anchor')) kid(tb, 'bodyPr').setAttribute('anchor', at(tc, 'anchor'));
            texts(c, tb, { x: x, y: y, w: W, h: hh, turn: 0 }, null, C).forEach(function (t) { if (top && style && f === undefined) { t.el.color = '#ffffff'; delete t.el.bold; } out.push(t.el); });
          } x += w;
        }); y += H;
      }); return out;
    }
    function ink(C) { return (colour1('tx1', C) || { hex: '#000000' }).hex; }
    function chart(root, b, C) {
      var ser = deep(root, 'ser'), s = ser[0]; if (!s) return []; function values(n) { var l = []; deep(n, 'pt').forEach(function (p) { l[num(p, 'idx')] = (kid(p, 'v') || {}).textContent || ''; }); return l; }
      var names = values(kid(s, 'cat') || kid(s, 'xVal')), v = values(kid(s, 'val') || kid(s, 'yVal')), t = deep(kid(root, 'chart/title'), 't').map(function (x) { return x.textContent; }).join(''), H = b.h * .14, out = []; if (ser.length > 1) note('Of a chart with several rows of numbers only the first was taken');
      var rows = []; for (var i = 0; i < Math.min(12, v.length); i++) rows.push({ name: names[i] || String(i + 1), value: String(Math.round(parseFloat(v[i] || 0) * 100) / 100) }); if (!rows.length) return [];
      note('A chart became bars: change the numbers in its list, or connect them to a link'); if (t) out.push(element('text', { x: b.x, y: b.y, w: b.w, h: H, turn: 0 }, { text: t, align: 'center', color: ink(C) })); out.push(element('workload', { x: b.x, y: b.y + (t ? H : 0), w: b.w, h: b.h - (t ? H : 0), turn: 0 }, { color: ink(C), rows: rows })); return out;
    }

    // ---- Everything on a slide. Gives [{el, sp: id of the shape, p: its paragraphs}]
    function content(tree, C, groups, split, ids, only) {
      return kids(tree).reduce(function (q, n) { return q.then(function (out) { return one(n).then(function (l) { return out.concat(l); }); }); }, Promise.resolve([]));
      function one(n) {
        var k = n.localName; if (k === 'AlternateContent') { var ch = kid(n, 'Fallback'); if (!ch || !kids(ch).length || deep(ch, 'sp').length && deep(kid(n, 'Choice'), 'graphicFrame').length) ch = kid(n, 'Choice'); return content(ch, C, groups, split, ids, only); }
        if (!/^(sp|pic|grpSp|graphicFrame|cxnSp)$/.test(k)) return Promise.resolve([]);
        var nv = kids(n).filter(function (c) { return /^nv/.test(c.localName); })[0], c1 = kid(nv, 'cNvPr'), id = at(c1, 'id'), name = at(c1, 'name') || '', phn = kid(nv, 'nvPr/ph'), pr = kid(n, 'spPr') || kid(n, 'grpSpPr'), xf = kid(pr, 'xfrm') || kid(n, 'xfrm'), b;
        if (on(at(c1, 'hidden'))) return Promise.resolve([]); if (only && phn) return Promise.resolve([]); // places for words in a layout are not words
        var mine = ids.concat(id), made = at(deep(c1, 'creationId')[0], 'id'), key = /^!!/.test(name) ? name : made || name;
        function out(l) { return l.filter(Boolean).map(function (x, i) { var o = x.el ? x : { el: x }; o.sp = mine; if (hasMorph) o.el.morph = key + (i ? '/' + i : ''); return o; }); }
        if (k === 'grpSp') { var f = frame(xf), co = kid(xf, 'chOff'), ce = kid(xf, 'chExt'); return content(n, C, groups.concat(f ? Object.assign(f, { cx: num(co, 'x'), cy: num(co, 'y'), cw: num(ce, 'cx'), ch: num(ce, 'cy') }) : []), split, mine, only); }
        var ph = phn ? { type: at(phn, 'type') || 'body', idx: at(phn, 'idx') } : null; if (ph) { if (/^(sldNum|dt|ftr)$/.test(ph.type)) return Promise.resolve([]); ph.like = C.holders(ph); }
        var fr = frame(xf); if (!fr && ph) ph.like.some(function (s) { return fr = frame(kid(s, 'spPr/xfrm')); }); if (!fr) return Promise.resolve([]); b = placed(fr, groups);
        if (k === 'pic') {
          var vf = deep(nv, 'videoFile')[0], me = deep(nv, 'media')[0], v = vf && (C.doc.rel(ref(me, 'embed')) || C.doc.rel(ref(vf, 'link'))); if (deep(nv, 'audioFile').length) { note('Sound was left out'); return Promise.resolve([]); }
          if (v && v.far) { note('A video from the internet was left out; its picture is there'); v = null; } return picture(kid(n, 'blipFill'), b, C, pr, v, name).then(function (e) { return out([e]); });
        }
        if (k === 'graphicFrame') {
          var t = deep(n, 'tbl')[0], ch1 = deep(n, 'chart')[0], dg = deep(n, 'relIds')[0]; if (t) return Promise.resolve(out(table(t, b, C)));
          if (ch1 && C.doc.rel(ref(ch1, 'id'))) return doc(C.doc.rel(ref(ch1, 'id')).path).then(function (x) { return out(chart(x.root, b, C)); }, function () { note('A chart could not be read'); return []; });
          if (dg) { var rs = C.doc.rels, dr = Object.keys(rs).map(function (x) { return rs[x]; }).filter(function (r) { return r.type === 'diagramDrawing'; }), dm = C.doc.rel(ref(dg, 'dm')), no = dm && (dm.path.match(/(\d+)\.xml$/) || [])[1], r1 = dr.filter(function (r) { return (r.path.match(/(\d+)\.xml$/) || [])[1] === no; })[0] || dr[0];
            if (r1) return doc(r1.path).then(function (x) { return content(kid(x.root, 'spTree'), Object.assign({}, C, { doc: x }), groups.concat(Object.assign({}, fr, { cx: 0, cy: 0, cw: fr.w, ch: fr.h })), {}, mine); }, function () { note('A SmartArt drawing could not be read'); return []; }); }
          var old = deep(n, 'pic')[0]; if (old) return picture(kid(old, 'blipFill'), b, C, kid(old, 'spPr'), null, name).then(function (e) { return out([e]); }); note('An object from another program was left out'); return Promise.resolve([]);
        }
        return shape(n, pr, b, C).then(function (e) { var tx = kid(n, 'txBody'), tb = kid(n, 'txXfrm'), q = tb && frame(tb) ? placed(frame(tb), groups) : b; if (b.fv && !q.fv) q.fv = b.fv; return out([e].concat(texts(n, tx, q, ph, C, split[id]))); });
      }
    }
    // ---- What moves. Gives [{sp, p, kind, name, sub, from, secs, node}] and when everything is over
    var IN = { 1: '', 2: 'fly', 3: 'wipe', 4: 'wipe', 5: 'fade', 6: 'pop', 7: 'fly', 9: 'fade', 10: 'fade', 12: 'fly', 15: 'turn', 16: 'wipe', 17: 'pop', 18: 'wipe', 19: 'turn', 21: 'wipe', 22: 'wipe', 23: 'pop', 26: 'down', 30: 'fly', 31: 'turn', 37: 'up', 42: 'up', 45: 'turn', 47: 'down', 49: 'turn', 53: 'pop' }, SIDE = { 1: 'down', 2: 'right', 3: 'right', 4: 'up', 6: 'right', 8: 'left', 9: 'left', 12: 'left' };
    function timeline(root) {
      var main = deep(root, 'cTn').filter(function (c) { return at(c, 'nodeType') === 'mainSeq'; })[0], all = [], t = 0;
      if (deep(root, 'cTn').some(function (c) { return at(c, 'nodeType') === 'interactiveSeq'; })) note('Something that only moved when clicked stands still');
      function delay(c) { var v = at(kid(c, 'stCondLst/cond'), 'delay'); return v && v !== 'indefinite' ? v / 1000 : 0; }
      kids(kid(main, 'childTnLst'), 'par').forEach(function (click, i) {
        var c = kid(click, 'cTn'), effects = [], end = 0, self = false; kids(kid(c, 'childTnLst'), 'par').forEach(function (g) { var gc = kid(g, 'cTn'); kids(kid(gc, 'childTnLst'), 'par').forEach(function (e) { var ec = kid(e, 'cTn'); if (at(ec, 'presetClass')) effects.push([ec, delay(gc) + delay(ec)]); }); });
        self = effects[0] && at(effects[0][0], 'nodeType') !== 'clickEffect'; if (!self) t += i ? GAP : 1;
        effects.forEach(function (x) {
          var e = x[0], secs = 0; deep(e, 'cTn').forEach(function (k) { var v = at(k, 'dur'); if (v && v !== 'indefinite') secs = Math.max(secs, v / 1000 + delay(k)); }); var seen = {};
          deep(e, 'spTgt').forEach(function (s) { var r = kid(s, 'txEl/pRg'), k = at(s, 'spid') + '|' + at(r, 'st'); if (seen[k]) return; seen[k] = 1; all.push({ sp: at(s, 'spid'), p: r ? [num(r, 'st'), num(r, 'end')] : null, kind: at(e, 'presetClass'), name: num(e, 'presetID'), sub: num(e, 'presetSubtype'), from: t + x[1], secs: Math.max(.05, secs), node: e, back: on(at(e, 'autoRev')), times: at(e, 'repeatCount') }); });
          end = Math.max(end, x[1] + secs);
        }); t += end;
      });
      return { all: all, end: t };
    }
    function pathPoints(t) { // "M 0 0 L .25 .1 C ... E", in parts of the slide: [[x, y, how far along 0..1]]
      var n = (t || '').match(/[a-zA-Z]|-?[\d.]+(?:e-?\d+)?/gi) || [], out = [], i = 0, x = 0, y = 0, sx = 0, sy = 0, c = ''; function g() { return parseFloat(n[i++]) || 0; }
      while (i < n.length && out.length < 200) {
        if (/[a-z]/i.test(n[i]) && !/^-?[\d.]/.test(n[i])) c = n[i++]; var r = c !== c.toUpperCase(), C = c.toUpperCase(), ox = r ? x : 0, oy = r ? y : 0;
        if (C === 'M' || C === 'L') { if (i >= n.length) break; x = ox + g(); y = oy + g(); out.push([x, y]); if (C === 'M') { sx = x; sy = y; c = r ? 'l' : 'L'; } }
        else if (C === 'C') { var p = [g() + ox, g() + oy, g() + ox, g() + oy, g() + ox, g() + oy]; for (var k = 1; k <= 5; k++) { var u = k / 5, v = 1 - u; out.push([v * v * v * x + 3 * v * v * u * p[0] + 3 * v * u * u * p[2] + u * u * u * p[4], v * v * v * y + 3 * v * v * u * p[1] + 3 * v * u * u * p[3] + u * u * u * p[5]]); } x = p[4]; y = p[5]; }
        else if (C === 'Z') { x = sx; y = sy; out.push([x, y]); } else if (C === 'E') break; else i++;
      }
      var len = 0; out.forEach(function (p, j) { if (j) len += Math.hypot(p[0] - out[j - 1][0], p[1] - out[j - 1][1]); p[2] = len; }); out.forEach(function (p) { p[2] = len ? p[2] / len : 1; }); return out;
    }
    function moveAll(list, line) {
      list.forEach(function (o) {
        var e = o.el, l = line.all.filter(function (a) { return o.sp.indexOf(a.sp) >= 0 && (!a.p || !o.p || o.p[0] <= a.p[1] && o.p[1] >= a.p[0]); }); if (!l.length) return;
        var start = 0, moves = [];
        l.forEach(function (a) {
          function r1(v) { return Math.round(v * 100) / 100; }
          if (a.kind === 'entr') {
            if (e.in1) return; e.in1 = 1; var k = IN[a.name]; if (k === undefined) { k = 'fade'; note('An effect that this app doesn’t have became a fade'); } if (k === 'fly') k = SIDE[a.sub] || 'up';
            if (a.from > .02) e.wait = r1(a.from); if (k) { e.enter = k; var m = moveOf(ENTER, k), q = a.secs / m[2]; if (q > 1.5) e.pace = 'slow'; else if (q < .6) e.pace = 'fast'; start = a.from + m[2] * ({ slow: 2, fast: .5 }[e.pace] || 1); } else start = a.from + (a.from > .02 ? 0 : 0);
          } else if (a.kind === 'exit') { if (e.till) return; var x = IN[a.name]; if (x === 'fly') x = SIDE[a.sub] || 'down'; if (!moveOf(EXIT, x)) x = 'fade'; e.exit = x; e.till = r1(Math.max(.3, a.from)); }
          else if (a.kind === 'path') { var am = deep(a.node, 'animMotion')[0], pts = pathPoints(at(am, 'path')); if (pts.length > 1) moves.push({ a: a, at: function (u) { var i = 1; while (i < pts.length - 1 && pts[i][2] < u) i++; var p = pts[i - 1], q = pts[i], f = q[2] > p[2] ? Math.max(0, Math.min(1, (u - p[2]) / (q[2] - p[2]))) : 1; var s = size1(); return { dx: (p[0] + (q[0] - p[0]) * f) * s[0], dy: (p[1] + (q[1] - p[1]) * f) * s[1] }; }, cuts: pts.length > 2 ? pts.slice(1, -1).map(function (p) { return p[2]; }) : [] }); }
          else if (a.kind === 'emph') {
            var rot = deep(a.node, 'animRot')[0], sc = deep(a.node, 'animScale')[0], by = rot && num(rot, 'by') / 60000, big = sc && num(kid(sc, 'by') || kid(sc, 'to'), 'x', 100000) / 1000, see = deep(a.node, 'set').concat(deep(a.node, 'anim')).filter(function (n) { return /opacity/.test((deep(n, 'attrName')[0] || {}).textContent || ''); })[0];
            if (rot && by) { if (a.times === 'indefinite' && Math.abs(by) === 360) { e.loop = 'spin'; e.pace = e.pace || (a.secs > 11 ? 'slow' : a.secs < 5.6 ? 'fast' : undefined); if (!e.pace) delete e.pace; return; } moves.push({ a: a, at: function (u) { return { turn: by * u }; } }); }
            else if (sc) { if (a.times === 'indefinite') { e.loop = 'pulse'; return; } moves.push({ a: a, at: function (u) { return { size: 1 + (big / 100 - 1) * u }; } }); }
            else if (see) { var to = parseFloat(at(deep(see, 'strVal')[0] || deep(see, 'fltVal')[0], 'val')); if (!isNaN(to)) moves.push({ a: a, at: function (u) { return { see: 1 + (to - 1) * u }; } }); } else note('A change of colour or font while it plays was left out');
          }
        });
        delete e.in1; if (!moves.length) return;
        // All movements on one line: where one begins, ends or bends, a step ends
        var T = [], end = 0, forever = moves.filter(function (m) { return m.a.times === 'indefinite'; }).length; moves.forEach(function (m) { var n = m.a.times && m.a.times !== 'indefinite' ? Math.max(1, Math.min(5, m.a.times / 1000)) : 1, one = m.a.secs; m.n = n; m.one = one * (m.a.back ? 2 : 1); for (var k = 0; k < n; k++) { var b0 = m.a.from + k * m.one; T.push(b0, b0 + one); if (m.a.back) T.push(b0 + 2 * one); (m.cuts || []).forEach(function (c) { T.push(b0 + c * one); if (m.a.back) T.push(b0 + (2 - c) * one); }); } end = Math.max(end, m.a.from + n * m.one); });
        function state(t, left) { // left: just before t
          var s = { dx: 0, dy: 0, turn: 0, size: 100, see: 100 };
          moves.forEach(function (m) { var x = (t - m.a.from) / m.one, u; if (x <= 0) return; if (x >= m.n) u = m.a.back ? 0 : 1; else { x = x % 1; if (x < 1e-6 && left) x = 1; u = m.a.back ? 1 - Math.abs(2 * x - 1) : x; if (m.a.back && x === 1) u = 0; } var v = m.at(u); if (v.dx !== undefined) { s.dx += v.dx; s.dy += v.dy; } if (v.turn) s.turn += v.turn; if (v.size !== undefined) s.size *= v.size; if (v.see !== undefined) s.see *= v.see; });
          ['dx', 'dy', 'turn', 'size', 'see'].forEach(function (k) { s[k] = Math.round(s[k] * 100) / 100; }); return s;
        }
        T = T.filter(function (t) { return t > start + .01; }).sort(function (a, b) { return a - b; }).filter(function (t, i, l) { return !i || t - l[i - 1] > .04; }); var was = start, bends = moves.some(function (m) { return m.cuts && m.cuts.length; });
        e.steps = T.slice(0, 60).map(function (t) { var s = Object.assign({ secs: Math.round((t - was) * 100) / 100 }, state(t, true)); if (bends) s.even = true; was = t; return s; }); if (!e.steps.length) delete e.steps; else if (forever && forever === moves.length) e.again = moves.every(function (m) { return m.a.back; }) || !moves.some(function (m) { return m.a.back; }) ? 'loop' : '';
        if (e.again === '') delete e.again; if (e.again && moves[0].a.from > start + .05) { e.wait = Math.round(moves[0].a.from * 100) / 100; if (e.enter) delete e.again; else if (e.steps.length > 1) { e.steps.shift(); } }
      });
    }
    function size1() { return [pct(slideW * K, size[0]), pct(slideH * K, size[1])]; }
    var slideW, slideH;

    // ---- The background
    function ground(s, C) {
      var l = [C.slide, C.layout, C.master], i, bg; for (i = 0; i < 3 && !bg; i++) { bg = kid(l[i].root, 'cSld/bg'); if (bg) var D = l[i]; } s.back = (colour1('bg1', C) || { hex: '#ffffff' }).hex; if (!bg) return Promise.resolve();
      var f = fillOf(kid(bg, 'bgPr'), C), r = kid(bg, 'bgRef'), src = D; if (r) { var ph = colour(r, C), n = kids(kid(C.themeDoc.root, 'themeElements/fmtScheme/bgFillStyleLst'))[num(r, 'idx') - 1001]; if (n) { var w = n.ownerDocument.createElementNS('x', 'w'); w.appendChild(n.cloneNode(true)); f = fillOf(w, C, ph); src = C.themeDoc; } if (!f && ph) f = { c: ph }; }
      if (!f) return Promise.resolve(); if (f.c) { s.back = f.c.hex; return Promise.resolve(); }
      if (f.stops) { var c = document.createElement('canvas'); c.width = size[0]; c.height = size[1]; var g = c.getContext('2d'); g.fillStyle = s.back; g.fillRect(0, 0, c.width, c.height); g.fillStyle = paint(g, f, c.width, c.height); g.fillRect(0, 0, c.width, c.height); return put(c).then(function (file) { s.media = { file: file, name: 'Background', r: size[0] / size[1] }; }); }
      return picture(f.pic, { x: 0, y: 0, w: size[0], h: size[1], turn: 0 }, Object.assign({}, C, { doc: src }), null).then(function (e) { if (e) s.media = { file: e.media.file, name: 'Background', r: e.media.r }; });
    }

    function slide(path, pres) {
      var C = { pres: pres }, s = { id: d.uid(), type: 'page', name: 'Slide ' + nr, secs: 8, x: 0, y: 0, next: null, els: [] };
      return doc(path).then(function (x) { C.slide = C.doc = x; return doc(x.of('slideLayout').path); }).then(function (x) { C.layout = x; return doc(x.of('slideMaster').path); }).then(function (x) { C.master = x; return doc(x.of('theme').path); }).then(function (x) {
        C.themeDoc = x; C.theme = {}; kids(kid(x.root, 'themeElements/clrScheme')).forEach(function (c) { var v = kids(c)[0]; C.theme[c.localName] = at(v, 'lastClr') || at(v, 'val'); });
        C.map = {}; [kid(C.master.root, 'clrMap'), kid(C.layout.root, 'clrMapOvr/overrideClrMapping'), kid(C.slide.root, 'clrMapOvr/overrideClrMapping')].forEach(function (m) { if (m) [].forEach.call(m.attributes, function (a) { C.map[a.localName] = a.value; }); });
        C.fonts = { j: at(kid(x.root, 'themeElements/fontScheme/majorFont/latin'), 'typeface'), n: at(kid(x.root, 'themeElements/fontScheme/minorFont/latin'), 'typeface') };
        // The places in the layout and in the master that a place on the slide takes after
        C.holders = function (ph) {
          function find(root, byType) { var l = deep(kid(root, 'cSld/spTree'), 'sp').map(function (s1) { return [s1, kid(s1, 'nvSpPr/nvPr/ph')]; }).filter(function (q) { return q[1]; }), T = function (q) { return at(q[1], 'type') || 'body'; }, kind = { ctrTitle: 'title', subTitle: 'body', obj: 'body', body: 'body' }; return (!byType && ph.idx !== null && l.filter(function (q) { return at(q[1], 'idx') === ph.idx; })[0] || l.filter(function (q) { return T(q) === ph.type; })[0] || l.filter(function (q) { return (kind[T(q)] || T(q)) === (kind[ph.type] || ph.type); })[0] || [])[0]; }
          return [find(C.layout.root), find(C.master.root, true)].filter(Boolean);
        };
        // The board gets the colours of the slides, for its lists and for cards that are added
        if (show.theme !== 'own' || nr === 1) { show.theme = 'own'; show.own = { bg: (colour1('bg1', C) || { hex: '#ffffff' }).hex, accent: (colour1('accent1', C) || { hex: '#4472c4' }).hex }; }
        return ground(s, C);
      }).then(function () {
        var line = timeline(kid(C.slide.root, 'timing')), split = {}, lay = Object.assign({}, C, { doc: C.layout }), mas = Object.assign({}, C, { doc: C.master }); line.all.forEach(function (a) { if (a.p) split[a.sp] = true; });
        var showL = at(C.slide.root, 'showMasterSp') !== '0', showM = showL && at(C.layout.root, 'showMasterSp') !== '0';
        return (showM ? content(kid(C.master.root, 'cSld/spTree'), mas, [], {}, ['m'], true) : Promise.resolve([])).then(function (a) { return (showL ? content(kid(C.layout.root, 'cSld/spTree'), lay, [], {}, ['l'], true) : Promise.resolve([])).then(function (b) { a.concat(b).forEach(function (o) { s.els.push(o.el); }); }); })
          .then(function () { return content(kid(C.slide.root, 'cSld/spTree'), C, [], split, []); }).then(function (l) {
            moveAll(l, line); l.forEach(function (o) { s.els.push(o.el); });
            var tr = deep(C.slide.root, 'transition'), t = tr.filter(function (x) { return deep(x, 'morph').length; })[0] || tr[0], k = t && kids(t)[0], adv = t && at(t, 'advTm'), name = deep(kid(C.slide.root, 'cSld/spTree'), 'sp').filter(function (x) { return /^(title|ctrTitle)$/.test(at(kid(x, 'nvSpPr/nvPr/ph'), 'type') || ''); }).map(function (x) { return deep(x, 't').map(function (w) { return w.textContent; }).join(' ').trim(); })[0];
            if (name) s.name = name.slice(0, 60); s.secs = Math.max(2, Math.min(3600, Math.ceil(Math.max(adv ? adv / 1000 : line.end ? 0 : 8, line.end ? line.end + 2 : 0))));
            if (k && k.localName === 'morph') { s.come = 'morph'; var du = tr.map(function (x) { return [].filter.call(x.attributes, function (a) { return a.localName === 'dur'; })[0]; }).filter(Boolean)[0]; s.comeSecs = du ? Math.max(.3, Math.min(10, du.value / 1000)) : 2; if (!adv) s.secs = Math.max(s.secs, Math.ceil(s.comeSecs + 4)); }
            else if (k && k.localName === 'cut') s.come = 'cut'; else if (k && k.localName !== 'fade') note('A change of slides that this app doesn’t have became a fade');
            if (on((at(C.slide.root, 'show') || '1')) === false) s.hidden = true;
            return s;
          });
      });
    }

    return unzip(blob).then(function (z) { zip = z; if (!z.has('ppt/presentation.xml')) throw new Error('other'); return doc('ppt/presentation.xml'); }).then(function (pres) {
      var z = kid(pres.root, 'sldSz'), l = kids(kid(pres.root, 'sldIdLst'), 'sldId').map(function (x) { return pres.rel(ref(x, 'id')); }).filter(Boolean); slideW = num(z, 'cx', 12192000); slideH = num(z, 'cy', 6858000); if (!l.length) throw new Error('empty');
      show = d.newShow(d.name); show.shape = slideW >= slideH ? 'wide' : 'tall'; delete show.logo; size = show.shape === 'wide' ? [1920, 1080] : [1080, 1920]; K = Math.min(size[0] / slideW, size[1] / slideH); OX = (size[0] - slideW * K) / 2; OY = (size[1] - slideH * K) / 2; show.slides = [];
      return Promise.all(l.map(function (r) { return doc(r.path).then(function (x) { if (deep(x.root, 'morph').length) hasMorph = true; }); })).then(fontsReady).then(function () {
        return l.reduce(function (p, r, i) { return p.then(function () { nr = i + 1; if (d.tell) d.tell(nr, l.length); return slide(r.path, pres).then(function (s) { show.slides.push(s); delete docs[r.path]; }, function () { note('This slide could not be read'); }); }); }, Promise.resolve());
      });
    }).then(function () {
      if (!show.slides.length) throw new Error('broken'); show.slides.forEach(function (s, i) { if (show.slides[i + 1]) s.next = show.slides[i + 1].id; }); show.first = show.slides[0].id; return { show: show, notes: notes };
    }).then(function (r) { done(); return r; }, function (e) { done(); throw e; });
    function done() { if (ruler) ruler.remove(); ruler = null; docs = {}; photos = {}; }
  }
  var WHY = { old: 'This is an old .ppt file, or it has a password. In PowerPoint, choose Save as, then .pptx, without a password.', other: 'That isn’t a PowerPoint file (.pptx).', empty: 'There are no slides in this file.', gone: 'The PowerPoint file is damaged.', broken: 'The PowerPoint file is damaged.' };
  return { open: open, why: function (e) { return WHY[e.message] || 'The PowerPoint file could not be read.'; } };
})();
