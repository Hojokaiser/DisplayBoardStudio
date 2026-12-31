'use strict';
// The Choice card: up to six paths, the first one whose time fits is played. Only the person who makes the board sees it.
var CHOICE = { most: 6, head: 58, row: 36, wide: 236 };
function choiceTall(c) { return CHOICE.head + lanesOf(c).length * CHOICE.row + 12; }
// Gives every card in the flow its place: paths in rows below each other, what comes after them to the right.
// z: {w, t, foot, gap}. A choice also gets the point where its paths come together (jx, jy) and its lowest edge (jb).
function layFlow(show, z) {
  function put(chain, x, y) {
    var low = y + z.t + z.foot;
    chain.forEach(function (n) {
      n.s.x = x; n.s.y = y; if (!n.lanes) { x += z.w + z.gap; return; }
      var lx = x + Math.max(z.w, CHOICE.wide) + z.gap + 46, ly = y, far = lx, end = y;
      n.lanes.forEach(function (l) { var r = l.length ? put(l, lx, ly) : { x: lx + 150, low: ly + 80 }; far = Math.max(far, r.x); end = r.low; ly = r.low + 70; });
      low = Math.max(low, end, y + choiceTall(n.s)); n.s.jx = far + 6; n.s.jy = y; n.s.jb = low; x = far + z.gap + 6;
    });
    return { x: x, low: low };
  }
  return put(flowRows(show), 0, 0);
}
// The next moment at which this path is the one that plays, or null if another path is always before it.
function laneTime(c, i, from) {
  var d = new Date(from || new Date()), w = i < (c.paths || []).length && c.paths[i].when, r = w && w.dates; d.setSeconds(0, 0);
  if (r && r.from && !onDates(r, d)) { var s = new Date(r.from + 'T00:00'); if (r.yearly) { s.setFullYear(d.getFullYear()); if (s < d) s.setFullYear(d.getFullYear() + 1); } if (s > d) d = s; }
  for (var n = 0; n < 7 * 288; n++) { if (laneNow(c, d) === i) return d; d = new Date(d.getTime() + 300000 - d.getTime() % 300000); }
  return null;
}
// d: {show, change, again, choices, days, chooser, timer, play, toast, field, first}
function choicePart(d) {
  function laneOf(c, i) { // the cards of a path as they stand in its row
    var out = []; (function find(chain) { chain.forEach(function (n) { if (n.s === c) out = n.lanes[i] || []; else if (n.lanes) n.lanes.forEach(find); }); })(flowRows(d.show())); return out;
  }
  function edit(fn) { d.change(fn); d.again(); }
  function nameOf(c, i) { var l = lanesOf(c)[i]; return l.name || 'Path ' + (i + 1); }
  // Where a path goes when its cards are done
  function then(c, i) {
    var l = lanesOf(c), cards = laneOf(c, i), end = cards.length ? cards[cards.length - 1].s : null, now = end ? end.next : l[i].to, first = d.show().first, list = [['', end ? 'Go on after the choice' : 'Show nothing, go on']];
    if (end) list.push(['self', 'Repeat this path while it fits', l[i].to]);
    if (first !== c.id) list.push(['first', 'Back to card 1', first]);
    l.forEach(function (x, j) { if (j !== i && x.to && x.to !== l[i].to || j !== i && !end && x.to) list.push(['lane' + j, (end ? 'Go to “' : 'Same as “') + nameOf(c, j) + '”', x.to]); });
    var on = !slideOf(d.show(), now) ? list[0] : list.filter(function (x) { return x[2] === now; })[0]; if (!on) list.push(on = ['hand', 'The card you linked it to', now]);
    return h('label.f', null, h('span', null, end ? 'Then' : 'Shows'), h('select', { onchange: function () {
      var v = this.value, x = list.filter(function (y) { return y[0] === v; })[0]; edit(function () { if (end) end.next = x[2] || null; else setLane(c, i, x[2] || null); });
    } }, list.map(function (x) { return h('option', { value: x[0], selected: x === on }, x[1]); })));
  }
  function lane(c, l, i, all) {
    var n = laneOf(c, i).length, other = i === all.length - 1, bad = !!(l.when && l.when.bad), at = bad ? new Date() : laneTime(c, i), p = c.paths, w = d.watch();
    function trouble(id) { edit(function () { l.when = { bad: id }; }); }
    function move(by) { return h('button.quiet', { 'aria-label': by < 0 ? 'Earlier' : 'Later', title: by < 0 ? 'Check this path earlier' : 'Check this path later', disabled: i + by < 0 || i + by >= p.length, onclick: function () { edit(function () { p.splice(i + by, 0, p.splice(i, 1)[0]); }); } }, by < 0 ? '↑' : '↓'); }
    return h('div.lanebox' + (laneNow(c, new Date()) === i ? '.now' : ''), null, h('div.lanetop', null, h('b', null, other ? '–' : i + 1), other ? h('strong', null, 'Otherwise') : d.field(l, 'name', 'Name of this path'), !other && [move(-1), move(1), h('button.quiet', { 'aria-label': 'Remove path', title: 'Remove this path', onclick: function () { edit(function () { p.splice(i, 1); }); if (n) d.toast('The path is gone. Its cards wait below, not playing.'); } }, '×')]),
      other ? h('p.soft', null, 'When none of the paths above fits.') : [h('div.seg.whens', null, d.choices(l, d.again).slice(1), (w.length > 0 || bad) && h('button' + (bad ? '.on' : ''), { 'aria-pressed': String(bad), onclick: function () { if (w[0]) trouble(w[0].id); } }, 'Trouble')),
        bad ? [h('label.f', null, h('span', null, 'When there is trouble with'), h('select', { onchange: function () { trouble(this.value); } }, w.map(function (x) { return h('option', { value: x.id, selected: x.id === l.when.bad }, x.name || 'Without a name'); }))), h('p.warnbox', null, 'Everyone in front of the screen sees this path. Use it for an IT team, not for customers.')] : l.when && d.days(l.when)],
      h('p.soft', null, n ? (n === 1 ? '1 card' : n + ' cards') + (laneNow(c, new Date()) === i ? ', playing now' : '') : l.to ? 'Plays cards of another path.' : 'Customers see nothing of this path.'),
      !at && h('p.warnbox', null, other ? 'This never shows: the paths above fill the whole week.' : 'This never shows: a path above it covers the same times.'),
      then(c, i), h('div.buttons', null, h('button', { onclick: function () { d.chooser({ of: c, lane: i }); } }, 'Add a card'), !other && !bad && h('button', { onclick: function () { d.timer({ of: c, lane: i }, nameOf(c, i)); } }, 'Add a timer card'), n > 0 && !bad && h('button', { disabled: !at, onclick: function () { d.play(laneOf(c, i)[0].s, at); } }, 'Play this path')));
  }
  function form(c) {
    var all = lanesOf(c), full = c.paths.length >= CHOICE.most;
    return h('div', null, h('p.okbox', null, 'Only you see this card. Screens play the first path that fits, and customers only see its cards.'), h('label.f', null, h('span', null, 'Name'), d.field(c, 'name', 'Choice')), all.map(function (l, i) { return lane(c, l, i, all); }),
      h('div.buttons', null, h('button.primary', { disabled: full, onclick: function () { edit(function () { c.paths.push({ id: d.uid(), name: 'Path ' + (c.paths.length + 1), when: { from: '14:00', to: '17:00', days: [] }, to: null }); }); } }, full ? 'Six paths is the most' : 'Add a path')));
  }
  // The card in the flow: one line with a dot for each path
  function face(c, name) {
    var on = laneNow(c, new Date());
    return [h('div.chead', null, h('b', null, name), h('span', null, 'Only you see this')), h('div.clanes', null, lanesOf(c).map(function (l, i, all) {
      return h('div.clane' + (i === on ? '.now' : ''), null, h('b', null, i === all.length - 1 ? 'Otherwise' : l.name || 'Path ' + (i + 1)), h('span', null, !l.when ? '' : l.when.bad ? 'trouble' : l.when.dates && l.when.from === l.when.to ? 'dates' : l.when.from + '–' + l.when.to), h('div.port.out', { 'data-lane': i, title: 'Drag to the card this path starts with' }));
    }))];
  }
  return { form: form, face: face };
}
if (typeof module !== 'undefined') module.exports = { layFlow: layFlow, laneTime: laneTime, CHOICE: CHOICE };
