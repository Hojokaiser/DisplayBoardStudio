#!/usr/bin/env node
// Shorter copies of the scripts for the program: no comments and spaces, and short names inside functions. They do the same,
// and every name that another script uses stays. It needs terser (Debian: apt install terser); without it the program gets
// the scripts as they are, which works as well. A copy that is newer than its script is kept.
//   packaging/shorten.js <folder for the copies>
const fs = require('fs'), path = require('path'), ui = path.join(__dirname, '../ui'), out = process.argv[2];
let terser;
for (const p of ['terser', '/usr/share/nodejs/terser']) { try { terser = terser || require(p); } catch (e) { /* not here */ } }
if (!terser) { fs.rmSync(out, { recursive: true, force: true }); console.log('terser is not here: the scripts stay as they are'); process.exit(); }
fs.mkdirSync(out, { recursive: true });
const age = f => { try { return fs.statSync(f).mtimeMs; } catch (e) { return 0; } }, own = age(__filename);
(async () => {
  const names = fs.readdirSync(ui).filter(f => f.endsWith('.js') && f !== 'credit.js'); // the credit is sealed, byte for byte
  for (const f of fs.readdirSync(out)) if (!names.includes(f)) fs.rmSync(path.join(out, f), { recursive: true });
  let was = 0, is = 0;
  for (const f of names) {
    const from = path.join(ui, f), to = path.join(out, f);
    if (age(to) <= Math.max(age(from), own)) {
      // ecma 5: nothing newer than what the script itself uses, for old browsers.
      const r = await terser.minify({ [f]: fs.readFileSync(from, 'utf8') }, { ecma: 5, toplevel: false, compress: { passes: 2 }, mangle: true, format: { comments: false } });
      fs.writeFileSync(to + '.new', r.code + '\n'); fs.renameSync(to + '.new', to);
    }
    was += fs.statSync(from).size; is += fs.statSync(to).size;
  }
  console.log('scripts shortened from ' + Math.round(was / 1024) + ' to ' + Math.round(is / 1024) + ' KB');
})().catch(e => { console.error(e.message); process.exit(1); });
