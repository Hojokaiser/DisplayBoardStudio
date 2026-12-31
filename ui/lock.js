'use strict';
// PINs. Only a salted hash is kept. A PIN keeps people out of the app's pages; it does not encrypt the files.
var lock = (function () {
  var wrong = 0, until = 0;
  function hex(b) { return [].map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function hash(pin, salt) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150000 }, k, 256);
    }).then(hex);
  }
  function make(pin) { var salt = hex(crypto.getRandomValues(new Uint8Array(16))); return hash(pin, salt).then(function (x) { return { salt: salt, hash: x }; }); }
  function test(pin, rec) { return rec ? hash(pin, rec.salt).then(function (x) { return x === rec.hash; }) : Promise.resolve(false); }
  // Shows a page that asks for a PIN. recs: {role: record}; ok gets the role whose PIN it was.
  function page(title, recs, ok, back) {
    var input = h('input', { type: 'password', autocomplete: 'off', maxlength: 40, 'aria-label': 'PIN' }), note = h('p.error', { role: 'alert' }), busy = false;
    function go(e) {
      e.preventDefault(); if (busy) return;
      var left = Math.ceil((until - Date.now()) / 1000);
      if (left > 0) { note.textContent = 'Too many wrong tries. Wait ' + left + ' seconds.'; return; }
      var pin = input.value, roles = Object.keys(recs).filter(function (r) { return recs[r]; }); if (!pin) return;
      busy = true;
      Promise.all(roles.map(function (r) { return test(pin, recs[r]); })).then(function (yes) {
        busy = false; input.value = '';
        var i = yes.indexOf(true);
        if (i >= 0) { wrong = 0; box.remove(); ok(roles[i]); return; }
        if (++wrong >= 5) { wrong = 0; until = Date.now() + 30000; }
        note.textContent = 'That PIN isn’t right.'; input.focus();
      });
    }
    var box = h('div.home.viewer.lockpage', null, h('form.v-page', { onsubmit: go }, h('div.brand', null, h('img', { src: 'icon.svg', alt: '' }), 'Display Board Studio'),
      h('h1', null, title), h('div.pin', null, input, h('button.primary', { type: 'submit' }, 'Open')), note, back && h('button.plain', { type: 'button', onclick: function () { box.remove(); back(); } }, 'Back to the board')));
    document.body.appendChild(box); input.focus();
    return box;
  }
  return { make: make, test: test, page: page };
})();
