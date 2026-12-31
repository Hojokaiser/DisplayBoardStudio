// Every ready-made board: complete, plays all its cards and has a drawing for every picture.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const c=vm.createContext({console}); vm.runInContext(fs.readFileSync(__dirname+'/../ui/templates.js','utf8')+';this.T=TEMPLATES;this.P=templatesPart',c);
let n=0; const p=c.P({uid:()=>'i'+(++n),brand:s=>s,elements:l=>l.map(e=>Object.assign({type:e[0],x:e[1],y:e[2],w:e[3],h:e[4]},e[5]))});
const names=new Set();
for(const t of c.T.list){ const s=p.make(t); assert(!names.has(t[0])); names.add(t[0]); assert(c.T.groups.includes(t[1]),t[0]); assert(s.theme!=='own'||s.own.bg&&s.own.accent);
  let k=0,x=s.first; while(x){k++;x=s.slides.find(a=>a.id===x).next} assert.equal(k,s.slides.length); assert(k>=3,t[0]); assert(s.slides.some(a=>!a.when),t[0]+' could be empty');
  for(const a of s.slides){ assert(a.name,t[0]); for(const e of a.els||[]){ assert(e.x>=0&&e.y>=0&&e.x+e.w<=100.01&&e.y+e.h<=100.01,t[0]+' '+a.name); if(e.type==='media')assert(c.T.art[e.art],e.art) } } }
console.log(names.size+' ready-made boards ok');
