// The effects that come with the app are packed as they are, and broken ones are refused. node tests/effects.test.js
const a=require('assert'),fs=require('fs'),{check,text,OUT}=require('../effects/pack.js'),D=__dirname+'/../effects/';
a.equal(fs.readFileSync(OUT,'utf8'),text(),'run node effects/pack.js');
const L=require('../ui/looks.js'),E=require('../ui/effects.js'); a.equal(L.length>=6,true); a.equal(new Set(L.map(l=>l.id)).size,L.length);
const j=()=>JSON.parse(fs.readFileSync(D+'glow.bsfx/effect.json','utf8')),c=fs.readFileSync(D+'glow.bsfx/effect.wgsl','utf8'); check(j(),c);
for(const [n,f,code] of [['version',e=>e.format='bsfx 0.3'],['member',e=>e.extra=1],['kind',e=>e.kind='transition'],['one picture',e=>{e.format='bsfx 0.2';e.kind='transition'}],['two pictures',e=>{e.format='bsfx 0.2';e.inputs.push({name:'Target'})}],['progress',e=>{e.format='bsfx 0.2';e.params[0].id='progress'}],['name',e=>e.name=''],['licence',e=>e.license='Proprietary'],['reserved',e=>e.params[0].id='size'],['twice',e=>e.params[1].id='threshold'],['default',e=>e.params[0].default=9],['margin',e=>e.margin='nothing'],['pass',e=>e.passes.push('none')],['mask',e=>e.inputs.push({name:'Mask'})],['binding',e=>e,c+'\n@group(0) @binding(9) var<storage> x: array<f32>;']]) a.throws(()=>{const e=j();f(e);check(e,code||c)},undefined,n);
// on the processor
const px=()=>Uint8ClampedArray.from({length:64*4},(_,i)=>i%4===3?255:i*7%256),run=(n,P)=>{const l=L.find(l=>l.id.endsWith(n)),d=px();E.own[l.id](d,8,8,Object.assign(E.start(l),P),{x:0,y:0,W:8,H:8});return d};
const near=(x,y,by)=>x.forEach((v,i)=>a(Math.abs(v-y[i])<=by,i+': '+v+' '+y[i]));
near(run('invert',{amount:0}),px(),0); near(run('invert',{amount:1}).map((v,i)=>i%4===3?v:255-v),px(),0); near(run('adjust',{}),px(),1); near(run('grayscale',{amount:0}),px(),1); near(run('blur',{radius:0}),px(),1); near(run('glow',{strength:0}),px(),1); near(run('vignette',{amount:0}),px(),1);
const g=run('grayscale',{}); for(let i=0;i<g.length;i+=4) a(g[i]===g[i+1]&&g[i]===g[i+2]);
const s=E.sized(L.find(l=>l.id.endsWith('blur')),{radius:200},4000,.5); a.equal(s.radius,100,'never more than the effect allows');
console.log('effects ok');
