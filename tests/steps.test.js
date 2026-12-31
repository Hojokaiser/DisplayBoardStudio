// Animation steps become keyframes, and the "made with" line is in every place where a board can be seen.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),ui=f=>fs.readFileSync(__dirname+'/../ui/'+f,'utf8');
const css=[]; global.document={createElement:()=>({appendChild(n){css.push(n);}}),head:{appendChild(){}},createTextNode:t=>t,querySelectorAll:()=>[]}; global.setInterval=()=>{};
global.baseOf=()=>[2000,1000]; for(const f of ['page.js','steps.js']) vm.runInThisContext(ui(f).replace("'use strict';",''));
const e={type:'text',x:50,y:10,w:20,h:10,wait:1}; addStep(e,'left'); addStep(e,'turn'); addStep(e,'wait');
assert.deepEqual(e.steps.map(s=>[s.secs,s.dx,s.turn]),[[3,-25,0],[3,-25,360],[1,-25,360]]); assert(!e.begin);
assert.deepEqual(e.steps.map((s,i)=>stepWords(s,e.steps[i-1])),['Move left','Turn right','Wait']);
let m=motion(Object.assign({loop:'float'},e),20,{}); assert.match(m.steps,/^k-1 7\.00s linear 1\.00s 1 both$/); assert.match(m.loop,/^m-float 4\.00s ease-in-out 8\.00s infinite/,'moves by itself after the last step');
assert.match(css[0],/^@keyframes k-1\{0%\{transform:translate\(0px,0px\) rotate\(0deg\) scale\(1\);opacity:1;.*42\.86%\{transform:translate\(-500px,0px\) rotate\(0deg\).*100%\{transform:translate\(-500px,0px\) rotate\(360deg\)/);
motion(e,20,{}); assert.equal(css.length,1,'the same steps are written once'); assert.match(motion(Object.assign({again:'back'},e),20,{}).steps,/infinite alternate/);
const g={}; addStep(g,'grow'); assert.equal(g.begin.size,20); assert.equal(g.steps[0].size,100); assert.equal(stepWords(g.steps[0],g.begin),'Grow');
const o=otherShape([Object.assign({id:'a'},e,{x:0,y:0,w:40,h:100}),{id:'b',type:'text',x:50,y:0,w:50,h:100}],true); assert.equal(o[0].steps[0].dx,-25/45*100,'moves fit the other shape');
animateAll([e],'No animation'); assert(!e.steps);
// The line
const sl=ui('slides.js'); const cr=ui('credit.js'); assert(cr.includes("['Made with free open source app:', 'Display Board Studio']")); assert(sl.includes('MADE = CREDIT.words')); require('child_process').execFileSync('python3',[__dirname+'/../seal.py','check']); assert(sl.split("function drawSlide(")[1].slice(0,600).includes("madeLine"));
const v=ui('video.js'); assert.equal((v.match(/bareSlide\(/g)||[]).length,(v.match(/madeWith\(g/g)||[]).length); assert(!/drawSlide\(/.test(v));
assert(!/made.*setTimeout|setTimeout.*made/.test(ui('player.js'))); assert(/sayMade\(\); drawNotice/.test(ui('player.js'))); assert(ui('web.js').includes("madeLine('p.by', true)"));
assert(cr.includes("page: 'https://hojokaiser.github.io/DisplayBoardStudio/'"),'boards out there point to this address: never change it'); assert(cr.includes("thanks: 'https://hojokaiser.github.io/DisplayBoardStudio/thanks/'")&&sl.includes('qrCode(THANKS)')); assert(fs.existsSync(__dirname+'/../docs/thanks/index.html'));
// The app's own styles must not use a name that animations use.
const root=/:root\{([^}]*)\}/.exec(ui('app.css'))[1]; for(const n of ['--lift','--far','--dx','--dy','--an','--from','--to']) assert(!root.includes(n+':'),n);
console.log('steps ok');
