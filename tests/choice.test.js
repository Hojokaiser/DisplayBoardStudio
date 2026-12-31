// Choices: which path plays when, where paths go on, and that nothing of it reaches a screen or a phone page.
const p=require('../ui/player.js'),a=require('assert'),g=global;g.isDue=require('../ui/data.js').isDue;
const T=(t,day=4)=>{const d=new Date(2026,0,day,...t.split(':'));return d};
const W=(from,to,days=[])=>({from,to,days});
const mk=(cards,paths,o={})=>({first:o.first||'a',slides:[...cards.map(([id,next])=>({id,type:'menu',next:next||null})),{id:'?',type:'choice',next:o.next||null,other:o.other||null,paths:paths.map(([when,to],i)=>({name:'SECRET'+i,when,to}))},...(o.more||[])]});
function run(s,t,n,may=()=>true){let at=null,o='';for(let i=0;i<n;i++){at=p.flowStep(s,at,may,T(t));if(!at)return o+'-';o+=at.id}return o}
const B=W('06:00','11:00'),L=W('11:00','16:00');
let s=mk([['a','?'],['b','c'],['c'],['l'],['x'],['z']],[[B,'b'],[L,'l']],{next:'z',other:'x'});
a.equal(run(s,'08:00',6),'abczab');a.equal(run(s,'12:00',4),'alza');a.equal(run(s,'20:00',4),'axza');
a.equal(p.flowOrder(s).map(x=>x.id).join(''),'abclxz');
s.slides.find(x=>x.id==='?').other=null;a.equal(run(s,'20:00',4),'azaz'); // otherwise shows nothing
// the first path that fits wins
a.equal(run(mk([['a','?'],['b'],['l']],[[W('06:00','20:00'),'b'],[L,'l']]),'12:00',3),'aba');
// a path that repeats itself, until its time is over
s=mk([['a','?'],['b','c'],['c','b'],['l'],['z']],[[B,'b'],[L,'l']],{next:'z'});
a.equal(run(s,'08:00',6),'abcbcb');
a.equal(p.flowStep(s,p.slideOf(s,'b'),()=>true,T('12:00')).id,'l'); // at lunch it chooses again
a.equal(run(s,'08:00',3,c=>c.id==='z'||c.id==='a'),'aza'); // nothing on the path may play: it is not stuck
// one card that repeats itself
s=mk([['a','?'],['b','b']],[[B,'b']]);a.equal(run(s,'08:00',4),'abbb');a.equal(p.flowStep(s,p.slideOf(s,'b'),()=>true,T('12:00')).id,'a');
// a path goes to another path, or back to card 1
s=mk([['a','?'],['b','l'],['l'],['z']],[[B,'b'],[L,'l']],{next:'z'});
a.equal(run(s,'08:00',5),'ablza');a.equal(run(s,'12:00',4),'alza');
s=mk([['a','?'],['b','a'],['z']],[[B,'b']],{next:'z'});a.equal(run(s,'08:00',4),'abab');
// two paths with the same cards; back to the choice itself
s=mk([['a','?'],['b']],[[B,'b'],[L,'b']]);a.equal(run(s,'12:00',4),'abab');
s=mk([['a','?'],['b','?']],[[B,'b']]);a.equal(run(s,'08:00',4),'abbb');a.equal(run(s,'12:00',2),'aa');
// only a choice, or nothing fits: the screen stays empty, without hanging
a.equal(run(mk([],[[B,null]],{first:'?'}),'08:00',2),'-');a.equal(run(mk([['b']],[[B,'b']],{first:'?'}),'12:00',2),'-');a.equal(run(mk([],[[B,'?']],{first:'?'}),'08:00',2),'-');
// a choice on a path
const inner={id:'!',type:'choice',next:null,other:null,paths:[{when:W('08:00','09:00'),to:'i'}]};
s=mk([['a','?'],['b','!'],['i'],['z']],[[B,'b']],{next:'z',more:[inner]});
a.equal(run(s,'08:30',5),'abiza');a.equal(run(s,'10:00',4),'abza');a.equal(run(s,'12:00',3),'aza');
// days
a.equal(run(mk([['a','?'],['b']],[[W('00:00','00:00',[1]),'b']]),'08:00',2),'aa');
// random boards never hang, and never give a choice or a card whose path doesn't fit
let seed=7;const R=n=>(seed=seed*16807%2147483647)%n;
for(let k=0;k<4000;k++){const n=2+R(6),id=()=>R(4)?'c'+R(n):null,b={first:'c0',slides:[]};for(let i=0;i<n;i++)b.slides.push(R(3)?{id:'c'+i,type:'menu',next:id()}:{id:'c'+i,type:'choice',next:id(),other:id(),paths:Array.from({length:1+R(6)},()=>({when:R(2)?B:L,to:id()}))});
 let at=null;const all=p.flowAll(b);a.equal(new Set(all).size,all.length);const {layFlow}=(Object.assign(g,p),require('../ui/choice.js'));layFlow(b,{w:264,t:148,foot:70,gap:64});all.forEach(c=>a(isFinite(c.x)&&isFinite(c.y)));
 all.forEach((c,i)=>all.slice(i+1).forEach(d=>a(Math.abs(c.x-d.x)>=200||Math.abs(c.y-d.y)>=140,'cards on top of each other '+JSON.stringify(b))));
 for(let i=0;i<8;i++){const t=T(i<4?'08:00':'12:00');at=p.flowStep(b,at,()=>true,t);if(!at)break;a(!p.isChoice(at));a(p.ruleOk(p.pathRules(b,at),t))}}
// timers follow the end of the path; the flat board knows nothing of paths
s=mk([['a','?'],['b'],['z']],[[B,'b']],{next:'z'});s.at=T('08:00');s.slides[1].els=[{id:'t',type:'countdown',follow:true}];
a.deepEqual(p.endsOf(s,s.slides[1].els[0]),['11:00']);a.equal(p.nextOf(['11:00'],T('08:00'))-T('08:00'),3*36e5);a.equal(p.nextOf(['02:00'],T('23:00'))-T('23:00'),3*36e5);
const f=JSON.stringify(p.flowFlat(s));a(!/SECRET|choice|follow/.test(f));a(/"time":"11:00"/.test(f));a(!/SECRET/.test(JSON.stringify(p.pathRules(s,s.slides[1]))));
console.log('choice ok');
