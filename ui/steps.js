'use strict';
// Animation in steps, like keyframes: move, turn, grow or fade, one after the other. The drawing is in page.js.
// d: {change, again, play, goal, page, cut}
var STEPS = [ // [name, words on the button, what changes from the step before]
  ['left', 'Move left', function (s) { s.dx -= 25; }], ['right', 'Move right', function (s) { s.dx += 25; }], ['up', 'Move up', function (s) { s.dy -= 25; }], ['down', 'Move down', function (s) { s.dy += 25; }],
  ['turn', 'Turn round', function (s) { s.turn += 360; }], ['grow', 'Small to big', function (s, first) { if (first) first.size = 20; else s.size = Math.min(400, s.size * 1.5); }], ['shrink', 'Big to small', function (s) { s.size = Math.max(5, s.size / 2); }],
  ['fade', 'Fade away', function (s) { s.see = 0; }], ['back', 'Back to its place', function (s) { Object.assign(s, STILL, { turn: Math.round(s.turn / 360) * 360 }); }], ['wait', 'Wait', function () {}]
];
// Adds a step to an element. Gives its number.
function addStep(e, name) {
  var l = e.steps || [], last = l[l.length - 1], s = Object.assign({ secs: 3 }, STILL, last || e.begin, { secs: name === 'wait' ? 1 : 3 }), first = l.length ? null : Object.assign({}, STILL, e.begin);
  STEPS.filter(function (x) { return x[0] === name; })[0][2](s, first);
  if (first && Object.keys(STILL).some(function (k) { return first[k] !== STILL[k]; })) e.begin = first;
  s.size = Math.round(s.size); e.steps = l.concat(s); return e.steps.length - 1;
}
// What a step does, in words.
function stepWords(s, before) {
  before = Object.assign({}, STILL, before); s = Object.assign({}, STILL, s); var o = [], x = s.dx - before.dx, y = s.dy - before.dy, t = s.turn - before.turn;
  if (Math.abs(x) > .05 || Math.abs(y) > .05) o.push('move ' + [Math.abs(y) > Math.abs(x) / 4 && Math.abs(y) > .05 && (y < 0 ? 'up' : 'down'), Math.abs(x) > Math.abs(y) / 4 && Math.abs(x) > .05 && (x < 0 ? 'left' : 'right')].filter(Boolean).join(' and '));
  if (t) o.push('turn ' + (t < 0 ? 'left' : 'right')); if (s.size !== before.size) o.push(s.size > before.size ? 'grow' : 'shrink'); if (s.see !== before.see) o.push(s.see > before.see ? 'appear' : 'fade');
  var w = o.join(', ') || 'wait'; return w[0].toUpperCase() + w.slice(1);
}
function stepsPart(d) {
  var at = 0; // the step that is open; -1 is how it starts
  function now(e) { var n = (e.steps || []).length; at = Math.max(-1, Math.min(at, n - 1)); return at < 0 ? Object.assign({}, STILL, e.begin) : e.steps[at]; }
  function before(e, i) { return i > 0 ? e.steps[i - 1] : e.begin || STILL; }
  function goal(e) {
    var s = now(e), b = at < 0 ? STILL : before(e, at);
    d.goal(e, { to: { x: e.x + (s.dx || 0), y: e.y + (s.dy || 0) }, from: { x: e.x + (b.dx || 0), y: e.y + (b.dy || 0) }, text: at < 0 ? 'Starts here' : 'Step ' + (at + 1), look: 'rotate(' + (s.turn || 0) + 'deg) scale(' + (s.size === undefined ? 100 : s.size) / 100 + ')',
      put: function (p) { s.dx = d.cut(p.x - e.x); s.dy = d.cut(p.y - e.y); if (at < 0) e.begin = s; } });
  }
  function panel(e) {
    var l = e.steps || [], s = now(e), all = stepSecs(e), pg = d.page(), secs = Math.max(2, pg.secs || 10), need = Math.ceil(((+e.wait || 0) + all) * 2) / 2 + .5;
    function set(fn) { d.change(fn); d.again(); d.play(e); }
    function num(k, text, min, max, step, unit) {
      return h('label.f', null, h('span', null, text + (unit ? ', ' + unit : '')), h('input', { type: 'number', min: min, max: max, step: step, value: Math.round((s[k] === undefined ? STILL[k] : s[k]) * 10) / 10, onchange: function () { var v = Math.max(min, Math.min(max, +this.value)); if (isNaN(v) || this.value === '') return d.again(); set(function () { s[k] = v; if (at < 0) e.begin = s; }); } }));
    }
    function open(i) { return function () { at = i; d.again(); }; }
    function editor() {
      return h('div.stepedit', null, h('p.soft', null, at < 0 ? 'How it is before step 1. Drag the orange box to where it starts.' : 'Drag the orange box on the page to where this step ends.'),
        h('div.four', null, at >= 0 && num('secs', 'Takes', .1, 60, .5, 's'), num('size', 'Size', 0, 400, 10, '%'), num('turn', 'Turned', -3600, 3600, 45, '°'), num('see', 'Seen', 0, 100, 10, '%')),
        at >= 0 && h('div.buttons', null, h('button', { disabled: at === 0, onclick: function () { set(function () { l.splice(at - 1, 0, l.splice(at, 1)[0]); at--; }); } }, 'Earlier'), h('button', { disabled: at === l.length - 1, onclick: function () { set(function () { l.splice(at + 1, 0, l.splice(at, 1)[0]); at++; }); } }, 'Later'),
          h('button.danger', { onclick: function () { set(function () { l.splice(at, 1); if (!l.length) { delete e.steps; delete e.begin; delete e.again; } }); } }, 'Delete')));
    }
    return h('div.steps', null,
      l.length ? [h('div.stepl', null, [-1].concat(l.map(function (x, i) { return i; })).map(function (i) {
        return [h('button.steprow' + (i === at ? '.on' : ''), { 'aria-expanded': String(i === at), onclick: open(i) }, h('b', null, i < 0 ? 'Start' : String(i + 1)), h('span', null, i < 0 ? stepWords(e.begin || STILL) === 'Wait' ? 'In its place' : 'Its own place and size' : stepWords(l[i], before(e, i))), i >= 0 && h('i', null, l[i].secs + ' s')), i === at && editor()];
      })), h('h3', null, 'Add the next step')] : h('p.soft', null, 'Build a movement step by step, for example: move left in 3 seconds, then turn round, then float by itself.'),
      h('div.addstep', null, STEPS.filter(function (x) { return l.length || x[0] !== 'back'; }).map(function (x) { return h('button', { onclick: function () { set(function () { at = addStep(e, x[0]); }); } }, x[1]); })),
      l.length ? [h('label.f', null, h('span', null, 'After the last step'), h('select', { onchange: function () { var v = this.value; set(function () { if (v) e.again = v; else delete e.again; }); } }, [['', 'Stay there'], ['loop', 'Start again at step 1'], ['back', 'Go back the same way, again and again']].map(function (o) { return h('option', { value: o[0], selected: (e.again || '') === o[0] }, o[1]); }))),
        h('p.soft', null, e.again ? 'All steps together take ' + d.cut(all) + ' seconds.' : 'All steps together take ' + d.cut(all) + ' seconds. To let it pulse, float or spin afterwards, choose that under “By itself”.'),
        need - .5 > secs && !e.again && h('p.warnbox', null, 'The page shows for ' + secs + ' seconds, so the last steps are cut off. ', h('button', { onclick: function () { set(function () { pg.secs = need; }); } }, 'Show the page for ' + need + ' seconds'))] : null);
  }
  // The ends of the steps on the timeline. Drag one to make its step shorter or longer.
  function marks(e, secs, track, pick) {
    if (!(e.steps || []).length) return null; var t = +e.wait || 0, k = { slow: 2, fast: .5 }[e.pace] || 1, i0 = moveOf(ENTER, e.enter); if (i0) t += i0[2] * k;
    return e.steps.map(function (s, i) {
      t += s.secs; if (t > secs) return null;
      var m = h('u', { title: 'End of step ' + (i + 1) + ', at ' + Math.round(t * 10) / 10 + ' s', style: 'left:' + t / secs * 100 + '%' }), t0 = t;
      m.onpointerdown = function (v) {
        if (v.button) return; v.preventDefault(); v.stopPropagation(); var x0 = v.clientX, w = m.parentNode.getBoundingClientRect().width, n = s.secs, to = n;
        track(v, function (q) { to = Math.max(.5, Math.round((n + (q.clientX - x0) / w * secs) * 2) / 2); m.style.left = (t0 - n + to) / secs * 100 + '%'; }, function (q, c) { at = i; if (c || to === n) return pick(e.id); d.change(function () { s.secs = to; }); d.again(); });
      }; return m;
    });
  }
  return { panel: panel, goal: goal, marks: marks };
}
if (typeof module !== 'undefined') module.exports = { STEPS: STEPS, addStep: addStep, stepWords: stepWords };
