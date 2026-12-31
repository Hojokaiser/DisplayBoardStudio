'use strict';
// The phone version of a board: one card per page, to swipe through. WEB = {show, media, order} is written into the page by share.js.
(function () {
  var show = WEB.show, box = document.getElementById('pages'), dots = document.getElementById('dots'), pages = [];
  var plain = h; // pictures and videos are inside this file
  h = function (tag, props) { if (props && typeof props.src === 'string' && props.src.slice(0, 6) === 'media/') { props = Object.assign({}, props); props.src = WEB.media[props.src.slice(6).split('#')[0]] || ''; } return plain.apply(null, [tag, props].concat([].slice.call(arguments, 2))); };
  coin = show.currency;
  var look = drawSlide({ type: 'page', els: [] }, show); document.body.className = look.className.replace(/slide|page|tall/g, '').trim(); document.body.style.cssText = look.style.cssText;

  // Lists are set in letters that can be read on a phone, and scroll if they are long.
  function list(s) {
    var rows = during(show, true, function () { return rowsOf(s); }).filter(function (r) { return r.name; });
    return h('div.list', null, show.logo && h('img.logo', { src: 'media/' + show.logo.file, alt: '' }), s.photo && seenAt(h('img.photo', { src: 'media/' + s.photo.file, alt: '' }), s.photo), s.title && h('h1', null, s.title), s.sub && h('p.sub', null, s.sub), rows.map(function (r) {
      if (r.head) return h('h2', null, r.name);
      var right = s.type === 'menu' ? (r.off ? 'Sold out' : r.price && money(r.price)) : [r.value, r.unit].filter(Boolean).join(' ') + (s.type === 'workload' && r.max ? ' of ' + r.max : '');
      return h('div.item' + (r.off ? '.off' : ''), null, r.photo && seenAt(h('img', { src: 'media/' + r.photo.file, alt: '' }), r.photo), h('div', null, h('span', null, r.name), right && h('b', null, right)), r.desc && h('small', null, r.desc));
    }));
  }
  function advert(s) {
    if (!s.media) return h('div.words', null, s.title && h('h1', null, s.title), s.text && h('p', null, s.text));
    var v = VIDEO.test(s.media.file), src = 'media/' + s.media.file;
    return h('div.advert', null, v ? h('video', { src: src, muted: true, loop: true, playsinline: true, preload: 'metadata' }) : h('img', { src: src, alt: s.title || s.name || '' }), (s.title || s.text) && h('div.under', null, s.title && h('h1', null, s.title), s.text && h('p', null, s.text)));
  }
  // A page someone built is drawn as on a tall screen of the phone's own shape.
  function built(s, holder) {
    var W = holder.clientWidth, H = holder.clientHeight; if (!W || !H) return;
    var f = fitTo({ shape: show.shape }, W, H, true), k = Math.min(W / f.w, H / f.h), eff = Object.assign({}, show, { shape: f.tall ? 'tall' : 'wide', px: [f.w, f.h], other: f.tall !== (show.shape !== 'wide') });
    var stay = Object.assign({}, s, { els: s.els.map(function (e) { var c = Object.assign({}, e); modern(c); delete c.exit; delete c.till; return c; }) }), el = bareSlide(stay, eff, true);
    holder.textContent = ''; el.style.width = f.w + 'px'; el.style.height = f.h + 'px'; el.style.transform = 'translate(-50%,-50%) scale(' + k + ')'; holder.appendChild(el); fitSlide(el);
    [].forEach.call(holder.querySelectorAll('video'), function (v) { v.muted = true; });
  }
  function due() { var now = new Date(); return show.slides.filter(function (s) { return isDue(s.when, now) && ruleOk(s.only, now) && !nothingOn(s, now); }); }
  function key() { var now = new Date(); return due().map(function (s) { return s.id + ':' + dueKey(s, now); }).join(); }
  function draw() {
    var now = Math.max(0, at()), l = due(); box.textContent = ''; dots.textContent = ''; pages = l;
    if (!l.length) box.appendChild(h('section', null, h('div.words', null, h('h1', null, show.name), h('p', null, 'There is nothing to show right now.'))));
    l.forEach(function (s, i) {
      var sec = h('section', { 'aria-label': s.title || s.name || 'Page ' + (i + 1) }); box.appendChild(sec);
      if (s.type === 'page') { var b = h('div.built'); sec.appendChild(b); built(s, b); } else sec.appendChild(s.type === 'advert' ? advert(s) : list(s));
      dots.appendChild(h('button', { 'aria-label': 'Page ' + (i + 1), onclick: function () { go(i); } }));
    });
    document.getElementById('nav').hidden = l.length < 2; box.scrollLeft = Math.min(now, l.length - 1) * box.clientWidth; mark();
  }
  function at() { return Math.round(box.scrollLeft / (box.clientWidth || 1)); }
  function go(i) { i = (i + pages.length) % pages.length; box.scrollTo({ left: i * box.clientWidth, behavior: 'smooth' }); }
  function mark() {
    var n = at();
    [].forEach.call(dots.children, function (d, i) { if (i === n) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    [].forEach.call(box.children, function (s, i) { [].forEach.call(s.querySelectorAll('video'), function (v) { v.muted = true; if (i === n) { var p = v.play(); if (p) p.catch(function () { v.controls = true; }); } else v.pause(); }); });
  }
  document.body.appendChild(madeLine('p.by', true));
  document.getElementById('back').onclick = function () { go(at() - 1); };
  document.getElementById('next').onclick = function () { go(at() + 1); };
  document.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') go(at() + 1); if (e.key === 'ArrowLeft') go(at() - 1); });
  var t, wide = 0; box.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(mark, 80); });
  window.addEventListener('resize', function () { if (box.clientWidth === wide) return; wide = box.clientWidth; draw(); }); // not when only the address bar hides
  wide = box.clientWidth; draw();
  var was = key(); setInterval(function () { var n = key(); if (n !== was) { was = n; draw(); } }, 30000);
})();
