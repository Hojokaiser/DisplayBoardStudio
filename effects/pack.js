#!/usr/bin/env node
// Checks every effect here against the BSFX rules (format "bsfx 0.1") and writes them into ui/looks.js. An effect that breaks a rule stops it.
//   node effects/pack.js          then release them with ./part.py release effects "…"
//   node effects/pack.js check    only says whether ui/looks.js is up to date
'use strict';
const fs = require('fs'), OUT = __dirname + '/../ui/looks.js', FIRST = ['adjust', 'grayscale', 'vignette', 'glow', 'blur', 'invert'];
const WORD = /^(?!_$|__)[A-Za-z_]\w*$/, TAKEN = /^(size|origin|tile|time|frame|src|dst|samp|P|prev|mask|bsfx_.*)$/;
const TOP = 'format kind id name group description version license author inputs params margin passes'.split(' '), PARAM = 'id name type default min max unit choices keyframes'.split(' '), num = v => typeof v === 'number' && isFinite(v);
function check(e, code) {
  const need = (ok, why) => { if (!ok) throw new Error(why); }, known = (o, l) => Object.keys(o).forEach(k => need(l.includes(k) || k.startsWith('x-'), 'unknown member "' + k + '"'));
  known(e, TOP); need(e.format === 'bsfx 0.1' || e.format === 'bsfx 0.2', 'format'); need(e.kind === undefined || (e.format === 'bsfx 0.2' && ['effect', 'transition'].includes(e.kind)), 'kind'); const two = e.kind === 'transition'; need(/^[\w.-]{1,120}$/.test(e.id || '') && e.id.includes('.'), 'id'); need(typeof e.name === 'string' && e.name, 'name'); need(['MIT', 'Apache-2.0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'CC0-1.0', '0BSD', 'Zlib', 'GPL-3.0-or-later'].includes(e.license), 'licence is not one of the allowed open source ones');
  need(Array.isArray(e.inputs) && e.inputs.map(i => i.name).join() === (two ? 'Source,Target' : 'Source'), two ? 'inputs: a transition has Source and Target' : 'inputs: this app gives only the photo');
  const ps = e.params || [], ids = ps.map(p => p.id), passes = e.passes || ['main'];
  need(ps.length <= 64 && new Set(ids).size === ids.length, 'params'); need(passes.length > 0 && passes.length <= 8 && new Set(passes).size === passes.length && passes.every(p => WORD.test(p)), 'passes');
  ps.forEach(p => {
    known(p, PARAM); need(WORD.test(p.id) && !TAKEN.test(p.id) && !(e.format === 'bsfx 0.2' && /^(next|progress)$/.test(p.id)) && p.name, 'setting ' + p.id); const n = p.type === 'double' || p.type === 'int', d = p.default;
    need(n || (p.min === undefined && p.max === undefined), p.id + ': min and max'); need((p.type === 'choice') === (p.choices !== undefined), p.id + ': choices');
    if (n) need(num(d) && num(p.min) && num(p.max) && p.min <= d && d <= p.max && (p.type !== 'int' || [d, p.min, p.max].every(Number.isInteger)), p.id + ': default, min and max');
    else if (p.type === 'bool') need(typeof d === 'boolean', p.id); else if (p.type === 'choice') need(p.choices.length > 0 && Number.isInteger(d) && p.choices[d] !== undefined, p.id);
    else if (p.type === 'rgba') need(d.length === 4 && d.every(v => num(v) && v >= 0), p.id); else if (p.type === 'point2d') need(d.length === 2 && d.every(v => num(v) && v >= 0 && v <= 1), p.id); else need(false, p.id + ': type');
  });
  const m = e.margin; need(m === undefined || m === 'all' || (Number.isInteger(m) && m >= 0 && m <= 4096) || ps.some(p => p.id === m && num(p.max)), 'margin');
  need(!/@group|@binding|var\s*<\s*storage|texture_storage/.test(code), 'the maths may not ask for memory of its own');
  passes.forEach(p => need(new RegExp('@compute\\s+@workgroup_size\\(8,\\s*8\\)\\s+fn\\s+' + p + '\\s*\\(').test(code), 'no pass "' + p + '"'));
}
function all() {
  const at = n => (FIRST.indexOf(n) + 1 || 99);
  return fs.readdirSync(__dirname).filter(f => f.endsWith('.bsfx')).map(f => f.slice(0, -5)).sort((a, b) => at(a) - at(b) || (a < b ? -1 : 1)).map(n => {
    const d = __dirname + '/' + n + '.bsfx/', e = JSON.parse(fs.readFileSync(d + 'effect.json', 'utf8')), code = fs.readFileSync(d + 'effect.wgsl', 'utf8');
    try { check(e, code); } catch (x) { throw new Error(n + '.bsfx: ' + x.message); }
    delete e.format; delete e.inputs; if (e.kind === 'effect') delete e.kind; e.code = code; return e;
  });
}
const lines = f => all().filter(f).map(e => JSON.stringify(e)).join(',\n');
const text = () => "'use strict';\n// Made by effects/pack.js from effects/*.bsfx: change those, not this.\nvar LOOKS = [\n" + lines(e => !e.kind) + '\n];\nif (typeof module !== \'undefined\') module.exports = LOOKS;\n';
module.exports = { check, text, OUT, mixes: () => all().filter(e => e.kind) };
if (require.main === module) { if (process.argv[2] === 'check') { if (fs.readFileSync(OUT, 'utf8') !== text()) { console.log('ui/looks.js is old: run node effects/pack.js'); process.exit(1); } } else { fs.writeFileSync(OUT, text()); console.log('Wrote ui/looks.js, ' + all().length + ' effects checked, transitions stay out of the app'); } }
