// Prices from the till: reading them, and what each category allows.
const a=require('assert'),vm=require('vm'),fs=require('fs'),u=__dirname+'/../ui/';
const c=vm.createContext({console}); vm.runInContext(fs.readFileSync(u+'data.js','utf8')+fs.readFileSync(u+'till.js','utf8'),c);
const J=x=>JSON.parse(JSON.stringify(x)),row=(name,price,tillId)=>({name,price,tillId}),D=t=>new Date('2026-12-29T'+t+':00');
const table=c.parseTable('\uFEFFPLU;Description;Cost Price;Selling Price;Department\n1;Burger;40,00;99,90;Food\n2;Tea;5,00;22,00;Drinks\n2;Tea big;5,00;30,00;Drinks\n3;Bag;1,00;;Other'),m=c.tillGuess(table.cols);
a.deepEqual(J(m),{price:'Selling Price',id:'PLU',cat:'Department',name:'Description'});
a.deepEqual(J(c.tillRows(table,m)),[{id:'1',name:'Burger',cat:'Food',price:99.9},{id:'2',name:'Tea',cat:'Drinks',price:22}]);
const sys=n=>JSON.parse(fs.readFileSync(u+'till-'+n+'.json','utf8'));
a.deepEqual(J(c.tillItems(sys('loyverse'),[{item_name:'Coffee',category_id:'k',variants:[{variant_id:'v1',option1_value:'Large',option2_value:null,default_price:35},{variant_id:'v2',option1_value:'Small',default_price:null,stores:[{price:25}]},{variant_id:'v3',default_price:null}]},{item_name:'Gone',deleted_at:'x',variants:[{variant_id:'v4',default_price:1}]}],{k:'Drinks'},{})),
 [{id:'v1',name:'Coffee Large',cat:'Drinks',price:35},{id:'v2',name:'Coffee Small',cat:'Drinks',price:25}]);
a.deepEqual(J(c.tillItems(sys('zoho-inventory'),[{item_id:7,name:'Pie',rate:30.5,status:'active'},{item_id:8,name:'Gone',rate:3,status:'inactive'}],{},{7:'Food'})),[{id:'7',name:'Pie',cat:'Food',price:30.5}]);
a.deepEqual(J(c.tillItems({item:{id:'a.id',name:['n'],price:['c'],cents:true}},[{a:{id:1},n:'X',c:'950'},{n:'no id',c:1}],{},{})),[{id:'1',name:'X',cat:'',price:9.5}]);
// Every file of a system, and one named on the command line: names that the program looks for come only once, and only as text
fs.readdirSync(u).filter(f=>/^till-.*\.json$/.test(f)).map(f=>u+f).concat(process.argv.slice(2)).forEach(f=>{
  const t=fs.readFileSync(f,'utf8'),s=JSON.parse(t); a(c.tillGood(s),f); a(t.length<60000,f); ['id','version','api','host','paths','auth','header','signin','hostfrom','hosttype'].forEach(k=>{ if(s[k]!==undefined)a.equal(t.match(new RegExp('"'+k+'"\\s*:'))&&t.slice(t.search(new RegExp('"'+k+'"\\s*:'))).match(/:\s*"?([^",\n]*)/)[1].split(' ')[0],String(s[k]).split(' ')[0],f+' '+k); });
  [s.items,s.cats,s.first].filter(Boolean).forEach(p=>a(p.path.startsWith(s.paths),f+' '+p.path)); s.fields.forEach(x=>a(/^[a-z]+$/.test(x.id)&&x.name,f));
});
[['95.00',99.9,'99.90'],['R95',100,'R100'],['R95',99.5,'R99.50'],['1.500 €',1650,'1.650 €'],['12,50 €',13,'13,00 €'],['',20,'20.00']].forEach(x=>a.equal(c.priceText(x[0],x[1]),x[2],x.join()));
const items=[['1','Food',100],['2','Drinks',22],['3','Drinks',0],['4','Breakfast',55],['5','Special',12],['6','Food',300]].map(x=>({id:x[0],cat:x[1],price:x[2],name:x[0]}));
const lines=['95.00','20.00','20.00','50.00','10.00','95.00'].map((p,i)=>({row:row('n'+i,p,String(i+1)),owner:{},show:{}})).concat({row:row('free','1.00'),owner:{},show:{}});
const t={rules:{Drinks:{how:'auto'},Breakfast:{how:'time',at:'06:00'},Special:{how:'never'}}},ids=l=>J(l).map(x=>x.item.id).join();
let p=c.tillPlan(t,lines,items,D('05:59')); a.equal(ids(p.go),'2'); a.equal(ids(p.ask),'1,3,6'); a.equal(ids(p.later),'4'); a.deepEqual(J(p.ask.map(x=>x.odd)),[false,true,true]);
p=c.tillPlan(t,lines,items,D('06:00')); a.equal(ids(p.go),'2,4'); a.deepEqual(J(p.times),['Breakfast']);
t.rules.Breakfast.done='2026-12-29'; p=c.tillPlan(t,lines,items,D('09:00')); a.equal(ids(p.later),'4');
t.no={1:100}; a.equal(ids(c.tillPlan(t,lines,items,D('09:00')).ask),'3,6'); items[0].price=101; a.equal(ids(c.tillPlan(t,lines,items,D('09:00')).ask),'1,3,6');
const shows=[{slides:[{type:'menu',rows:[{name:'Food',head:true},row('A','1')]},{type:'page',els:[{type:'menu',rows:[row('B','2')]}]},{type:'menu',link:{on:true},rows:[row('C','3')]}]}]; a.equal(c.tillLines(shows).map(l=>l.row.name).join(),'A,B');
// The price that customers pay, not the tax or what the shop pays.
a.equal(c.tillGuess(['Name','Tax rate','Price']).price,'Price'); a.equal(c.tillGuess(['handle','name','supply_price','retail_price']).price,'retail_price'); a.equal(c.tillGuess(['Item','Price excl VAT','Price incl VAT']).price,'Price incl VAT'); a.equal(c.tillGuess(['Item','Cost','Rate']).price,'Rate');
// Money with three decimals: "1.250" is one and a quarter when the till says so, else one thousand two hundred and fifty.
a.equal(c.priceText('1.250',1.5),'1.500'); a.equal(c.priceText('KD 1.250',1.3),'KD 1.300'); a.equal(c.priceText('1.250',1300),'1.300'); a.equal(c.priceText('45 / 80',50),'50 / 80');
a.equal(c.tillKey('Crème brûlée'.normalize('NFD')),c.tillKey('Crème brûlée')); a.notEqual(c.tillKey('कॉफ़ी'),c.tillKey('कफ'));
{ const M=()=>J({}),b=rows=>c.tillLines([{id:'b',name:'B',slides:[{id:'m',type:'menu',rows}]}]),items=[{id:'1',name:'Tea',cat:'Drinks',price:22}],plan=(t,d)=>c.tillPlan(t,b([row('Tea','20.00','1')]),items,d);
  const at=(day,t)=>new Date('2026-12-'+day+'T'+t+':00'),rule=(done)=>({rules:{Drinks:{how:'time',at:'22:00',done}}});
  a.equal(plan(rule('2026-12-28'),at(30,'08:00')).times.length,1,'closed at 22:00 yesterday: it is done in the morning'); a.equal(plan(rule('2026-12-29'),at(30,'08:00')).times.length,0,'done yesterday evening'); a.equal(plan(rule('2026-12-29'),at(30,'22:01')).times.length,1);
  a.equal(plan(rule(undefined),at(30,'08:00')).times.length,0,'a new rule waits for its first time'); a.equal(c.tillDay('22:00',at(30,'08:00')),'2026-12-29'); a.equal(c.tillDay('06:00',at(30,'08:00')),'2026-12-30');
  a.equal(c.tillPlan({rules:{Drinks:{how:'now'}}},b([row('Tea','R22.00','1')]),[{id:'1',name:'Tea',cat:'Drinks',price:22.004}],at(30,'08:00')).go.length,0,'less than the board can show'); }
console.log('till ok');
