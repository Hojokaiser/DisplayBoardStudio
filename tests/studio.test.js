// The workspace: lining up, equal space, and what the page still needs.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
vm.runInThisContext(fs.readFileSync(__dirname+'/../ui/studio.js','utf8').replace("'use strict';",''));
const mk=()=>[{type:'text',x:10,y:20,w:20,h:10},{type:'box',x:50,y:5,w:10,h:30},{type:'qr',x:80,y:60,w:15,h:20}];
const go=how=>{const l=mk();alignTo(l,how);return l;}, near=(a,b)=>assert(Math.abs(a-b)<.01,a+' '+b);
assert(go('left').every(e=>e.x===10)); go('right').forEach(e=>near(e.x+e.w,95)); go('centre').forEach(e=>near(e.x+e.w/2,52.5));
assert(go('top').every(e=>e.y===5)); go('bottom').forEach(e=>near(e.y+e.h,80)); go('middle').forEach(e=>near(e.y+e.h/2,42.5));
let l=go('across'); near(l[1].x-(l[0].x+l[0].w),l[2].x-(l[1].x+l[1].w)); near(l[0].x,10); near(l[2].x,80);
l=go('down').sort((a,b)=>a.y-b.y); near(l[1].y-(l[0].y+l[0].h),l[2].y-(l[1].y+l[1].h));
l=go('wide'); assert.equal(l[1].w,20); assert.equal(l[2].w,15,'a QR code keeps its shape');
const why=e=>toCheck([e]).map(x=>x[1]);
assert.equal(why({type:'media',x:0,y:0,w:10,h:10}).length,1); assert.equal(why({type:'media',media:{},x:-5,y:0,w:110,h:10}).length,0);
assert.equal(why({type:'text',text:'Soup',x:5,y:5,w:20,h:10}).length,0); assert.equal(why({type:'text',text:'Soup',x:90,y:5,w:20,h:10}).length,1);
assert.equal(why({type:'text',text:'',data:{},x:5,y:5,w:20,h:10}).length,0); assert.equal(why({type:'text',text:'Your words',size:10,x:120,y:5,w:20,h:10}).length,3);
const t={type:'text',text:'A',x:5,y:5,w:20,h:10}; assert.equal(toCheck([t,Object.assign({},t)]).length,1);
console.log('studio ok');
