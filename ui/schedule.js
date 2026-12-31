'use strict';
// When cards show: the times of day, and the whole day at a glance. d: {show, change, dialog, draw, play, label, uid}
function schedulePart(d) {
  function whenText(w) {
    var p = partsOf(d.show()).filter(function (x) { return x.id === w.part; })[0];
    return (p ? p.name : w.dates && w.from === w.to ? '' : w.from + '–' + w.to) + (w.dates ? (w.from === w.to ? '' : ', ') + shortDay(w.dates.from) + ' to ' + shortDay(w.dates.to) : '') + (w.days && w.days.length ? ' on some days' : '');
  }
  function shortDay(t) { return +t.slice(8) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.slice(5, 7) - 1]; }
  function days2(n) { var d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); }
  function kept(o, w) { if (w && w.dates) o.dates = w.dates; return o; }
  // Only between two dates, for a when that is there
  function datesForm(w, then) {
    function day(k) { return timeField('date', w.dates[k], k === 'from' ? 'First day' : 'Last day', function (v) { if (v < '2000') return; d.change(function () { w.dates[k] = v; }); }, function () { if (w.dates.to < w.dates.from) d.change(function () { w.dates[k === 'from' ? 'to' : 'from'] = w.dates[k]; }); then(); }); } // a year is typed digit by digit
    return h('div.dates', null, !(w.dates && w.from === w.to) && h('label.check', null, h('input', { type: 'checkbox', checked: !!w.dates, onchange: function () { var on = this.checked; d.change(function () { if (on) w.dates = { from: days2(0), to: days2(7) }; else delete w.dates; }); then(); } }), 'Only between two dates'),
      w.dates && h('div.secs', null, day('from'), 'to', day('to')), w.dates && h('label.check', null, h('input', { type: 'checkbox', checked: !!w.dates.yearly, onchange: function () { var on = this.checked; d.change(function () { if (on) w.dates.yearly = true; else delete w.dates.yearly; }); then(); } }), 'Every year, like Christmas'));
  }
  function whenChoices(s, then) {
    var w = s.when && !s.when.bad ? s.when : null, all = w && w.dates && w.from === w.to;
    function b(t, on, fn) { return h('button' + (on ? '.on' : ''), { 'aria-pressed': String(!!on), onclick: function () { d.change(fn); then(); } }, t); }
    return [b('Always', !w, function () { delete s.when; })].concat(partsOf(d.show()).map(function (p) {
      return b(p.name, w && w.part === p.id, function () { s.when = kept({ part: p.id, from: p.from, to: p.to, days: w && w.days || [] }, w); });
    }), b('Dates', all, function () { s.when = { from: '00:00', to: '00:00', days: [], dates: w && w.dates || { from: days2(0), to: days2(7) } }; }), b('Own times', w && !all && !partsOf(d.show()).some(function (p) { return p.id === w.part; }), function () { s.when = kept({ from: w && !all ? w.from : '08:00', to: w && !all ? w.to : '11:00', days: w && w.days || [] }, all ? null : w); }));
  }
  // ---- The whole day at a glance
  var lookAt = null;
  function clock(m) { m = m % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  function dayText(d) { return d.length === 7 ? 'every day' : 'on ' + d.map(function (i) { return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]; }).join(', '); }
  function atTime() { var d = new Date(), p = lookAt.split(':'); d.setHours(+p[0], +p[1], 0, 0); return d; }
  function open() {
    if (!lookAt) lookAt = clock(new Date().getHours() * 60 + new Date().getMinutes());
    var order = flowOrder(d.show()).concat(d.show().slides.filter(function (s) { return !isChoice(s) && flowOrder(d.show()).indexOf(s) < 0; })), own = flowOwn(d.show()), rules = {};
    order.forEach(function (s) { rules[s.id] = pathRules(d.show(), s, own); if (rules[s.id].length) { rules[s.id] = calmRules(rules[s.id]); if (!rules[s.id].length) rules[s.id] = [{ when: { from: '00:00', to: '00:00', days: [9] }, not: [], up: [] }]; } }); // paths for trouble don't count here
    function redo() { var w = document.querySelector('.dialog'), t = w ? w.scrollTop : 0; d.draw(); open(); w = document.querySelector('.dialog'); if (w) w.scrollTop = t; }
    function edit(fn, key) { d.change(function () { if (!d.show().parts) d.show().parts = JSON.parse(JSON.stringify(partsOf(d.show()))); fn(d.show().parts); }, key); }
    function partTime(p, i, k) { return timeField('time', p[k], p.name + ' ' + k, function (v) { edit(function (l) { l[i][k] = v; timedOf(d.show()).forEach(function (s) { if (s.when && s.when.part === p.id) s.when[k] = v; }); }); }, redo); }
    var due = order.filter(function (s) { return !s.hidden && isDue(s.when, atTime()) && ruleOk(rules[s.id], atTime()); }), gaps = order.length ? gapsOf(order, function (s, t) { return ruleOk(rules[s.id], t); }) : [];
    d.dialog('Schedule', h('div', null,
      h('p.soft', null, 'Choose when each card shows. The screen changes over by itself.'),
      h('div.sched', null, order.map(function (s) { return h('div.schedrow', null, h('b', null, d.label(s)), h('div.seg', null, whenChoices(s, redo)), s.when && h('span.soft', null, whenText(s.when).replace(/ on some days$/, '') + (s.when.days && s.when.days.length ? ', ' + dayText(s.when.days) : '')), own[s.id] && h('span.soft', null, ' Only on the path “' + own[s.id].map(function (o) { return lanesOf(o.c)[o.i].name || 'Otherwise'; }).join('”, “') + '”')); })),
      gaps.length ? h('p.warnbox', null, h('b', null, 'The screen will be empty '), gaps.slice(0, 3).map(function (g) { return clock(g.from) + '–' + (g.to === 1440 ? '24:00' : clock(g.to)) + ' ' + dayText(g.days); }).join('; ') + (gaps.length > 3 ? ' and more' : '') + '. If that is not what you want, set one card to Always.') : order.length ? h('p.okbox', null, 'Something shows at every hour of the week.') : null,
      h('h3', null, 'See another time'), h('div.buttons', null, timeField('time', lookAt, 'Time to look at', function (v) { lookAt = v; }, redo),
        h('button.primary', { disabled: !due.length, onclick: function () { d.dialog.close(); d.play(null, { at: atTime() }); } }, 'Play the board as at ' + lookAt)),
      h('p.soft', null, due.length ? 'Today at ' + lookAt + ': ' + due.map(d.label).join(', ') + '.' : 'Nothing shows today at ' + lookAt + '.'),
      h('h3', null, 'Times of day'), h('div', null, partsOf(d.show()).map(function (p, i) {
        return h('div.partrow', null, h('input', { value: p.name, maxlength: 24, 'aria-label': 'Name', onchange: function () { var v = this.value.trim(); if (v) edit(function (l) { l[i].name = v; }); redo(); } }), partTime(p, i, 'from'), h('span', null, 'to'), partTime(p, i, 'to'),
          h('button.quiet', { onclick: function () { edit(function (l) { l.splice(i, 1); timedOf(d.show()).forEach(function (s) { if (s.when && s.when.part === p.id) delete s.when.part; }); }); redo(); } }, 'Remove'));
      })), h('div.buttons', null, h('button', { onclick: function () { edit(function (l) { l.push({ id: d.uid(), name: 'Special', from: '14:00', to: '17:00' }); }); redo(); } }, 'Add a time of day'))), true);
  }
  function now() { return lookAt || (lookAt = clock(new Date().getHours() * 60 + new Date().getMinutes())); }
  return { open: open, choices: whenChoices, text: whenText, dates: datesForm, time: function (t) { if (t) lookAt = t; return now(); } };
}
