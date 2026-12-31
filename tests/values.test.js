// Prices, times and single values from links.
const a=require('assert'),d=require('../ui/data.js'),p=(t,n,r)=>d.shiftPrice(t,v=>v*(1+n/100),r||'');
[['06:00','time'],['7pm','time'],['09:00 – 10:30','time'],['95.00','price'],['R95','price'],['$1,250.00','price'],['12,50 €','price'],['2024',''],['Open now',''],['5 kg',''],['','']].forEach(x=>a.equal(d.kindOf(x[0]),x[1],x[0])); a.equal(d.kindOf('95',true),'price'); a.equal(d.kindOf('Ask us',true),'');
[['95.00',5,'','99.75'],['95.00',5,'1','100.00'],['95.00',5,'0.5','100.00'],['R95',5,'','R99.75'],['R100',5,'','R105'],['12,50 €',10,'','13,75 €'],['$1,250.00',10,'','$1,375.00'],['999.00',10,'','1098.90'],['95.00',5,'.99','99.99'],['95.00',-10,'5','85.00'],['0.40',5,'1','1.00'],['0.00',5,'1','0.00'],['Only R95.00!',5,'','Only R99.75!'],['19.90',0,'','19.90']].forEach(x=>a.equal(p(x[0],x[1],x[2]),x[3],x.join(' ')));
[['06:00',15,'06:15'],['6:50',15,'7:05'],['9:50',15,'10:05'],['23:50',15,'00:05'],['00:10',-15,'23:55'],['09:00 – 10:30',30,'09:30 – 11:00'],['7pm',30,'7:30pm'],['11:45 AM',30,'12:15 PM'],['12:00 am',-30,'11:30 pm'],['17h00',-60,'16h00']].forEach(x=>a.equal(d.shiftTime(x[0],x[1]),x[2],x.join(' '))); a.equal(d.shiftTime('words',5),null); a.equal(d.shiftPrice('words',v=>v,''),null);
for(const t of ['{"rates":{"ZAR":17.75},"list":[{"name":"Gold","price":1},{"name":"Oil","price":80.5}],"n":null}','Item,Price,Left\nBurger,95.00,4\nPie,30,9','[[1,2],[3,4]]','42.5']){ const l=d.valuesIn(t); a(l.length); l.forEach(v=>a.equal(d.valueAt(t,v.path),v.v)); }
const one='[{"name":"Gold","price":1},{"name":"Oil","price":80}]',two='[{"name":"Oil","price":81},{"name":"Gold","price":2}]',oil=d.valuesIn(one).find(v=>v.v==='80'); a.equal(d.valueAt(two,oil.path),'81'); a.equal(d.valueAt('[]',oil.path),null);
a.equal(d.dataText({before:'R',digits:'2',after:'per kg',last:{v:'17.7504'}}),'R17.75 per kg'); a.equal(d.dataText({digits:'0',last:{v:'1234.6'}}),'1235');
[['1.500 €',10,'','1.650 €'],['Rp 15.000',10,'','Rp 16.500'],['1.234.567',0,'','1.234.567'],['1’500',10,'','1’650'],['R1 500.00',10,'','R1 650.00'],['0.500',10,'','0.550']].forEach(x=>a.equal(p(x[0],x[1],x[2]),x[3],x.join(' ')));
[['Sofa R1 500.00','Sofa','R1 500.00'],['Desk € 1 250,00','Desk','€ 1 250,00'],['Burger R89','Burger','R89'],['Coke 330ml 25','Coke 330ml','25']].forEach(x=>{ const r=d.parsePaste('menu',x[0])[0]; a.deepEqual([r.name,r.price],[x[1],x[2]]); });
// Prices with more in them than one number: only what is money changes, and all of it.
[['45 / 80',10,'','49.50 / 88'],['R95 – R120',10,'','R104.50 – R132'],['R95/kg',10,'','R104.50/kg'],['95.00 each',10,'','104.50 each'],['95.00*',10,'','104.50*'],['2 for 100',10,'','2 for 110'],['R100 for 2',10,'','R110 for 2'],['R95/100 g',10,'','R104.50/100 g'],['6 pcs 45.00',10,'','6 pcs 49.50'],['from R95',10,'','from R104.50'],['S 45 | L 60',10,'','S 49.50 | L 66'],['45,00 / 80,00 €',10,'','49,50 / 88,00 €'],['R1 500.00 / R2 500.00',10,'','R1 650.00 / R2 750.00'],['2 x 50',10,'','2 x 55']]
  .forEach(x=>{ a.equal(p(x[0],x[1],x[2]),x[3],x[0]); a.equal(d.kindOf(x[0],true),'price',x[0]); });
['6 pcs','10%','24/7','0800 123 456','Ask us','330 ml','12h30'].forEach(t=>a.notEqual(d.kindOf(t,true),'price',t)); a.equal(d.kindOf('45 / 80'),'','on a page only words say so');
a.equal(d.shiftPrice('45 / 80',()=>50,'',true),'50 / 80','a till changes the first one');
const off={hidden:true},page=l=>({type:'page',els:l}),now=new Date(2026,0,5,12);
a.equal(d.nothingOn(page([off]),now),true); a.equal(d.nothingOn(page([off,{}]),now),false); a.equal(d.nothingOn(page([]),now),false); a.equal(d.nothingOn({type:'hologram'},now),true,'a card of a newer version is left out');
a.equal(d.nothingOn({type:'menu',rows:[{head:true},{when:{from:'06:00',to:'10:00',days:[]}}]},now),true); a.equal(d.nothingOn({type:'menu',rows:[]},now),false);
// Excel writes "sep=;" first; a comma in a name isn't what stands between the cells.
a.deepEqual(d.parseTable('sep=;\nName;Price\nPie, big;30,50').rows,[{Name:'Pie, big',Price:'30,50'}]);
a.deepEqual(d.parseTable('Name, short;Price, new\nPie;30\nTea;20').cols,['Name, short','Price, new']);
console.log('values ok');
