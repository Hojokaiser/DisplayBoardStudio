// Automatic order: nothing overlaps or leaves the page, and lists keep every row in its column.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),read=f=>fs.readFileSync(__dirname+'/../ui/'+f,'utf8');
vm.runInThisContext(read('order.js').replace("'use strict';",'')); const sl=read('slides.js');
vm.runInThisContext('function rowsOf(s){return s.rows}'+sl.slice(sl.indexOf('function menuCols'),sl.indexOf('function drawMenu')));
const hit=(a,b)=>a.x+a.w>b.x+.1&&b.x+b.w>a.x+.1&&a.y+a.h>b.y+.1&&b.y+b.h>a.y+.1;
const T=['text','media','menu','clock','qr','ticker','numbers','countdown']; let seed=7; const rnd=n=>(seed=seed*16807%2147483647)%n;
for(let t=0;t<800;t++){ const wide=t%2===0,els=[]; if(t%5===0)els.push({type:'box',x:0,y:0,w:48,h:100});
  for(let i=rnd(7);i>=0;i--)els.push({type:T[rnd(8)],x:rnd(60),y:rnd(70),w:10+rnd(40),h:6+rnd(50)});
  autoAssign(els); for(let k=0;k<3;k++){ if(k){const e=els.find(e=>e.zone!=='back'&&e.type!=='ticker'); if(e)intoZone(els,e,Object.keys(ZONES)[rnd(4)],rnd(100));} autoPlace(els,wide);
  const l=els.filter(e=>e.zone!=='back'); l.forEach((a,i)=>{ assert(a.w>0&&a.h>0&&a.x>=-.01&&a.y>=-.01&&a.x+a.w<=100.01&&a.y+a.h<=100.01,JSON.stringify(a)); l.slice(i+1).forEach(b=>assert(!hit(a,b),JSON.stringify([a,b]))); }); } }
for(let n=1;n<30;n++)for(const c of [undefined,1,2,3]){ const s={rows:Array.from({length:n},(_,i)=>({name:'r'+i,head:i%6===0}))},before=s.rows.map(r=>r.name).join(); spreadCols(s,c);
  assert.equal(s.rows.map(r=>r.name).join(),before); assert.equal(menuCols(s).flat().length,n); if(c)assert.equal(s.columns,c); }
console.log('order ok');
