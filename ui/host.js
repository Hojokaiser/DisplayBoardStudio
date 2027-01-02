'use strict';
// What the page needs from the device. The Display Board Studio program answers under api/; "Native" is the little that only the Android app can do.
var MEDIA = /\.(jpe?g|png|webp|gif|bmp|avif|mp4|m4v|webm|mov|mkv|ogv)$/i, VIDEO = /\.(mp4|m4v|webm|mov|mkv|ogv)$/i;
var SOUND = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;
var WHY = {
  dns: 'That address wasn’t found. Check the spelling and the internet connection.',
  connect: 'Nothing answered at that address.', timeout: 'It took too long to answer.',
  cert: 'The security certificate at that address isn’t trusted.', big: 'That file is too big (the limit is 5 MB).',
  bad: 'That isn’t a web address Display Board Studio can open.', http: 'The answer couldn’t be read.'
};
var host = (function () {
  var N = window.Native, waiting = {}, next = 1;
  window.nativeDone = function (id, value) { var f = waiting[id]; delete waiting[id]; if (f) f(value); };
  function call(name) {
    var args = [].slice.call(arguments, 1);
    return new Promise(function (ok) { var id = next++; waiting[id] = ok; N[name].apply(N, [id].concat(args)); });
  }
  function post(path, body) {
    return fetch('api/' + path, { method: 'POST', body: body }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(t); });
      return r;
    });
  }
  // A browser has six lines to the program. Slow answers may use three of them, so that pictures always come through.
  var asking = 0, line = [];
  function nextInLine() { while (asking < 3 && line.length) line.shift()(); }
  function inLine(ask) {
    return new Promise(function (ok, no) { line.push(function () { function end() { asking--; nextInLine(); } asking++; ask().then(function (x) { end(); ok(x); }, function (e) { end(); no(e); }); }); nextInLine(); });
  }
  function choose(accept, many) {
    return new Promise(function (ok) {
      var i = document.createElement('input');
      i.type = 'file'; i.accept = accept; i.multiple = many; i.style.display = 'none';
      i.onchange = function () { ok([].slice.call(i.files)); i.remove(); };
      i.addEventListener('cancel', function () { ok([]); i.remove(); });
      document.body.appendChild(i); i.click();
    });
  }
  // Files from a phone's gallery may come without an ending: then their type tells.
  var ENDS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/avif': 'avif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/x-matroska': 'mkv', 'video/ogg': 'ogv' };
  function ext(f) { var m = f.name.match(MEDIA); return m ? m[1].toLowerCase() : ENDS[f.type] || ''; }
  function upload(blob, e) { return post('media?' + e, blob).then(function (r) { return r.text(); }); }
  function shape(status, body) {
    if (status >= 200 && status < 300) return body;
    throw new Error(status === 429 ? 'The other side says it was asked too often. The app waits a while.' : status === 401 || status === 403 ? 'That link is private. It must be open to anyone who has it.'
      : status === 404 ? 'There is nothing at that link (error 404).' : 'The other side reported error ' + status + '.');
  }
  return {
    android: !!N,
    kind: ext,
    screen: false, // true on the page that is a screen: it keeps its show apart from the boards made here
    load: function () { return fetch('api/load' + (host.screen ? '?screen' : '')).then(function (r) { return r.text(); }); },
    // last: the window is closing. A small board is then still sent (browsers allow about 60 KB).
    save: function (text, last) {
      var b = last && new Blob([text]); if (!b || b.size > 60000) return post('save' + (host.screen ? '?screen' : ''), text);
      return fetch('api/save', { method: 'POST', body: b, keepalive: true }).then(function (r) { if (!r.ok) throw new Error('save'); return r; });
    },
    // Copies chosen pictures and videos into Display Board Studio. Gives [{file, name}], and {error, name} for the rest.
    pick: function (many, busy) { return choose('image/*,video/*,' + photo.extra, many).then(function (fs) { return host.addFiles(fs, busy); }); },
    // Any file from the internet, at most 30 MB, as a blob.
    grab: function (url) {
      return fetch('api/grab', { method: 'POST', body: url }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error(WHY[t] || WHY.http); });
        return r.blob().then(function (b) { return shape(+r.headers.get('X-Status'), b); });
      });
    },
    putSound: function (blob, end) { return upload(blob, end); },
    pickSound: function () {
      return choose('audio/*,.mp3,.m4a,.ogg,.wav,.flac', false).then(function (l) {
        if (!l.length) return null; var m = l[0].name.match(SOUND), e = m ? m[1].toLowerCase() : { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac' }[l[0].type];
        if (!e) throw new Error('type'); return upload(l[0], e).then(function (f) { return { file: f, name: l[0].name.replace(SOUND, '') }; });
      });
    },
    // Videos made here. In the Android app they go through the program, which can save and share them.
    canShare: !!(N && N.shareVideos),
    saveVideo: function (blob, name) {
      if (N) return post('video?1' + encodeURIComponent(name), blob).then(function () { return call('exportFile', name); });
      var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); return Promise.resolve('ok');
    },
    shareVideos: function (list) {
      return list.reduce(function (p, f, i) { return p.then(function () { return post('video?' + (i ? 0 : 1) + encodeURIComponent(f.name), f.blob); }); }, Promise.resolve()).then(function () { return call('shareVideos'); }).catch(function () { return 'error'; });
    },
    // Pictures, videos and a message for another app on the phone.
    canSend: !!(N && N.shareFiles),
    sendFiles: function (list, text) {
      return list.reduce(function (p, f, i) { return p.then(function () { return post('video?' + (i ? 0 : 1) + encodeURIComponent(f.name), f.blob); }); }, Promise.resolve()).then(function () { return call('shareFiles', list.length, text); }).catch(function () { return 'error'; });
    },
    // When the phone should remind, one line per time, also while the app is closed.
    remind: function (lines, ask) { return N && N.remind ? post('remind', lines).then(function () { return call('remind', !!ask); }) : Promise.resolve('none'); },
    put: function (blob, end) { return upload(blob, end); }, // a picture made here
    addFiles: function (fs, busy) {
      if (fs.length) busy();
      return fs.reduce(function (p, f) {
        return p.then(function (out) {
          return photo.ready(f).then(function (r) { return upload(r.blob, r.ext).then(function (file) { out.push({ file: file, name: f.name }); return out; }); },
            function (e) { out.push({ name: f.name, error: e.message }); return out; });
        });
      }, Promise.resolve([]));
    },
    fetch: function (url) {
      return inLine(function () {
        return fetch('api/fetch', { method: 'POST', body: url }).then(function (r) {
          return r.text().then(function (t) {
            if (!r.ok) throw new Error(WHY[t] || WHY.http);
            return shape(+r.headers.get('X-Status'), t);
          });
        });
      });
    },
    // The shop's till: what to do, which till, then values, one per line.
    till: function (l) { return post('till', l.join('\n')).then(function (r) { return r.text().then(function (t) { return shape(+r.headers.get('X-Status'), t); }); }); },
    check: function (a) { return inLine(function () { return post('check', a).then(function (r) { return r.json(); }); }); },
    stats: function () { return fetch('api/stats').then(function (r) { return r.json(); }); },
    clean: function (keep) { return post('clean', keep.join('\n')); },
    // 'board' or 'screen': what this device is from now on.
    mode: function (m) { return post('mode', m).then(function () { location.reload(); }); },
    playing: function (on) { if (N) N.playing(on); },
    // A .displayboard file (.flowboard before) holds a whole show with its pictures and videos. The device packs and unpacks it.
    exportShow: function (show, files, name) {
      var text = JSON.stringify(show);
      return post('prepare', files.join('\n') + '\n\n' + text).then(function () {
        if (N) return call('exportFile', name);
        var a = document.createElement('a');
        a.href = 'api/export/' + encodeURIComponent(name); a.download = name; document.body.appendChild(a); a.click(); a.remove();
        return 'ok';
      });
    },
    // The phone version: kept by the program, to look at (api/web) or to save.
    prepareFile: function (text) { return post('webfile', text); },
    saveFile: function (text, name) {
      return post('webfile', text).then(function () {
        if (N) return call('exportFile', name);
        var a = document.createElement('a'); a.href = 'api/webfile/' + encodeURIComponent(name); a.download = name; document.body.appendChild(a); a.click(); a.remove(); return 'ok';
      });
    },
    importShow: function (busy, slides) { // slides: PowerPoint too; gives {slideshow: the file}
      function read(t) { if (!t) throw new Error('That isn’t a Display Board Studio file, or there isn’t enough free space.'); return JSON.parse(t); }
      return choose('.displayboard,.flowboard' + (slides ? ',.pptx,.ppsx,.pptm,.potx,.ppt' : ''), false).then(function (l) {
        if (!l.length) return null; if (slides && /\.(ppt|pps|pot)[xm]?$/i.test(l[0].name)) return { slideshow: l[0] };
        busy();
        return post('import', l[0]).then(function (r) { return r.text(); }, function () { return ''; }).then(read);
      });
    },
    // Designer: finding screens and sending to them.
    screens: function (addr) { return post('screens', addr || '').then(function (r) { return r.text(); }).then(JSON.parse); },
    pair: function (addr, code) { return post('pair', addr + '\n' + code).then(function (r) { return r.text(); }); },
    send: function (addr, key, show, files) {
      var text = JSON.stringify(show);
      return post('send', addr + '\n' + key + '\n' + files.join('\n') + '\n\n' + text).then(function (r) { return r.text(); });
    },
    // Updating single parts of the app.
    parts: function () { return fetch('api/parts').then(function (r) { return r.text(); }); },
    addPart: function (blob) { return post('part', blob); },
    undoPart: function (id) { return post('partback', id); },
    pickPart: function (end) { return choose(end || '.flowpart,.till', !end); },
    sendParts: function (addr, key) { return post('partsend', addr + '\n' + key).then(function (r) { return r.text(); }, function () { return 'none'; }); },
    // Asks a screen that knows the key: what is 'status', 'notice', 'link' or 'turn'. Gives 'none' if it doesn't answer.
    ask: function (what, addr, key, text) { return post(what, addr + '\n' + key + '\n' + (text || '')).then(function (r) { return r.text(); }, function () { return 'none'; }); },
    // The phone's own page for the sound of these notifications
    sounds: N && N.sounds ? function () { N.sounds(); } : null,
    // The phone's own watcher: one line per screen, or nothing to stop it.
    watch: function (lines, ask) { return N && N.watch ? post('watch', lines).then(function () { return call('watch', !!ask); }) : Promise.resolve('none'); },
    // Viewer: notices, and what this screen says about itself.
    notices: function () { return fetch('api/load?notices').then(function (r) { return r.text(); }); },
    hang: function (turn) { return post('hang', turn); },
    report: function (text) { return post('report', text); },
    // Viewer: its name, code and address, and news of a show that arrives.
    info: function () { return fetch('api/info').then(function (r) { return r.json(); }); },
    rename: function (name) { return post('rename', name); },
    listen: function (onShow, onLost, onNotice) {
      var es = new EventSource('api/events'), lost;
      es.addEventListener('show', onShow);
      es.addEventListener('part', function () { location.reload(); });
      if (onNotice) es.addEventListener('notice', onNotice);
      es.onopen = function () { clearTimeout(lost); lost = 0; onLost(false); };
      es.onerror = function () { if (!lost) lost = setTimeout(function () { onLost(true); }, 4000); };
    }
  };
})();
