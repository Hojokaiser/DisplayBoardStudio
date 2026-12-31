// Watching quietly, dates, and that customers never see trouble.
const a=require('assert'),fs=require('fs'),vm=require('vm'),d=require('../ui/data.js');
const c={console,setInterval(){},setTimeout(){},window:{},document:undefined,Date,host:{}};vm.createContext(c);
for(const f of ['credit.js','data.js','slides.js','player.js'])vm.runInContext(fs.readFileSync(__dirname+'/../ui/'+f,'utf8'),c);
const run=s=>vm.runInContext(s,c);
const D=(s)=>new Date(s);
const X={from:'00:00',to:'00:00',days:[],dates:{from:'2026-12-20',to:'2027-01-02'}};
a(d.isDue(X,D('2026-12-20T00:00')));a(d.isDue(X,D('2027-01-02T23:59')));a(!d.isDue(X,D('2026-12-19T23:59')));a(!d.isDue(X,D('2027-12-25T12:00')));
X.dates.yearly=true;a(d.isDue(X,D('2029-12-25T12:00')));a(d.isDue(X,D('2029-01-01T12:00')));a(!d.isDue(X,D('2029-06-01T12:00')));
const N={from:'22:00',to:'02:00',days:[],dates:{from:'2026-12-31',to:'2026-12-31'}};a(d.isDue(N,D('2027-01-01T01:00')));a(!d.isDue(N,D('2026-12-31T01:00'))); // the night belongs to the day it began
c.s={first:'a',slides:[{id:'a',type:'menu',next:'?',rows:[{name:'Burgers',head:true},{name:'Beef burger',unless:'w'},{name:'Drinks',head:true},{name:'Juice'}]},{id:'b',type:'menu',unless:'w'},
 {id:'?',type:'choice',other:null,next:null,paths:[{name:'IT',when:{bad:'w'},to:'t'}]},{id:'t',type:'menu'}],watch:[{id:'w',type:'text',name:'Buns',op:'below',limit:'10',data:{url:'x',last:{v:'40'}}}]};
const names=()=>run("during(s,true,()=>rowsOf(s.slides[0])).map(r=>r.name).join()"),flow=()=>run("(()=>{let at=null,o='';for(let i=0;i<4;i++){at=flowStep(s,at,()=>true);o+=at.id}return o})()");
run('watchOver(s)');a.equal(names(),'Burgers,Beef burger,Drinks,Juice');a.equal(flow(),'aaaa');a.equal(run("isAway(s.slides[1])"),false);const k=run("dueKey(s.slides[0],new Date(),isAway)");
c.s.watch[0].data.last.v='8 pcs';a.equal(names(),'Drinks,Juice');a.equal(run("isAway(s.slides[1])"),true);a.notEqual(run("dueKey(s.slides[0],new Date(),isAway)"),k);a.equal(flow(),'atat');a.equal(run("watchText(s.watch[0])"),'Buns: 8 pcs, below 10');
a.equal(run("rowsOf(s.slides[0]).length"),4); // in the editor everything stays
a.equal(run("calmRules(pathRules(s,s.slides[3])).length"),0); // the phone page never has the path for trouble
c.s.watch[0].data.last.v='n/a';a.equal(names().length>12,true);c.s.watch[0].op='above';c.s.watch[0].data.last.v='1,200.50';a(/above 10/.test(run("watchText(s.watch[0])")));
c.s.watch=[{id:'w',type:'servers',name:'Till',rows:[{address:'till'}]}];run("watchOver(s);live.w={checks:{till:{state:'down',since:Date.now()-5000}}}");a.equal(run("watchBad('w')"),false);run("live.w.checks.till.since-=60000");a.equal(run("watchText(s.watch[0])"),'Till is not working.');
a.equal(d.gapsOf([{when:{from:'00:00',to:'00:00',days:[],dates:{from:'2001-01-01',to:'2001-01-02'}}}]).length>0,true);
console.log('watch ok');
