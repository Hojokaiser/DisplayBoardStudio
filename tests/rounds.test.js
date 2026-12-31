// Files that can't choose a path by themselves: one for each different round, with its times.
const p=require('../ui/player.js'),D=require('../ui/data.js'),a=require('assert'),fs=require('fs'),vm=require('vm');
const c=vm.createContext({console,require,setInterval:()=>0}); for(const f of ['data.js','player.js']) vm.runInContext(fs.readFileSync(__dirname+'/../ui/'+f,'utf8').replace("'use strict';",'').replace(/if \(typeof module.*$/m,''),c);
const from=new Date(2026,0,5,9), W=(f,t,days=[])=>({from:f,to:t,days}), get=(s,ok=()=>true)=>JSON.parse(JSON.stringify(c.roundsOf(s,ok,from))).map(r=>r.cards.map(x=>x.id).join('')+'|'+r.name+'|'+r.text).sort();
const card=(id,next,o)=>Object.assign({id,type:'menu',next:next||null},o), choice=(paths,o)=>Object.assign({id:'?',type:'choice',next:null,other:null,paths:paths.map(([name,when,to])=>({name,when,to}))},o);
let s={first:'a',slides:[card('a','?'),card('b'),card('l'),card('d'),choice([['Breakfast',W('06:00','11:00'),'b'],['Lunch',W('11:00','16:00'),'l'],['Oven broken',{bad:'x'},'d']])]};
a.deepEqual(get(s),['ab|Breakfast|06:00 to 11:00','al|Lunch|11:00 to 16:00','a||16:00 to 06:00'].sort()); // and trouble is never in a file
a.deepEqual(get({first:'a',slides:[card('a','b')  ,card('b')]}),['ab||all day']);
s={first:'a',slides:[card('a','?'),card('b'),choice([['Weekday',W('08:00','17:00',[1,2,3,4,5]),'b']])]};
a(get(s).includes('ab|Weekday|08:00 to 17:00, Mon to Fri'),get(s).join());
s.slides[2].paths[0].when.days=[6,0]; a(get(s).includes('ab|Weekday|08:00 to 17:00, Sat, Sun'),get(s).join());
s.slides[2].paths[0].when={from:'00:00',to:'00:00',days:[],dates:{from:'2026-12-25',to:'2026-12-25'}}; a(get(s).includes('ab|Weekday|all day, 25 December'),get(s).join());
// a dish that is only there at lunch makes another round, a card that is not picked is in none
s={first:'a',slides:[card('a',null,{rows:[{name:'x'},{name:'y',when:W('12:00','14:00')}]})]}; a.equal(get(s).length,2); a.equal(get(s,()=>false).length,0);
console.log('rounds ok');
