// Times on elements and rows: what is there at a moment, and no heading without anything below it.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),read=f=>fs.readFileSync(__dirname+'/../ui/'+f,'utf8');
const D=require('../ui/data.js'); global.isDue=D.isDue; global.isAway=()=>false; const sl=read('slides.js');
vm.runInThisContext(sl.slice(sl.indexOf('var drawAt'),sl.indexOf('\n}\n',sl.indexOf('function rowsOf'))+2));
const at=(h,m)=>new Date(2026,11,24,h,m||0),W=(from,to)=>({from,to,days:[]});
const s={rows:[{name:'Breakfast',head:true},{name:'Eggs',when:W('06:00','11:00')},{name:'All day',head:true},{name:'Coffee'},{name:'Soup',when:W('11:00','15:00')}]};
const names=h=>during({at:at(h)},true,()=>rowsOf(s).map(r=>r.name).join());
assert.equal(names(8),'Breakfast,Eggs,All day,Coffee'); assert.equal(names(12),'All day,Coffee,Soup'); assert.equal(names(20),'All day,Coffee');
assert.equal(during({},false,()=>rowsOf(s).length),5); // everything stays in the editor
const p={id:'a',els:[{when:W('08:00','09:00')},{},{hidden:true},{rows:s.rows}]};
assert.notEqual(D.dueKey(p,at(8,59)),D.dueKey(p,at(9))); assert.equal(D.dueKey(p,at(9,1)),D.dueKey(p,at(10)));
assert.equal(D.timedOf({slides:[p]}).length,1+4+5);
console.log('times ok');
