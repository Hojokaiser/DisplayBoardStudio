// Which things on two pages are the same thing. node tests/morph.test.js
const a=require('assert'),m=require('../ui/morph.js'),E=(id,o)=>Object.assign({id,type:'text',text:id,x:0,y:0,w:10,h:10},o),ids=(p,q)=>m.morphPairs(p,q).map(x=>x[0].id+'>'+x[1].id).sort().join();
a.equal(ids([E('a',{text:'Burger'})],[E('b',{text:'Burger',x:60})]),'a>b');
a.equal(ids([E('a',{text:'one',x:5}),E('b',{text:'one',x:80})],[E('c',{text:'one',x:78}),E('d',{text:'one',x:9})]),'a>d,b>c','the nearest');
a.equal(ids([E('a',{text:'x',morph:'!!t'}),E('b',{text:'y'})],[E('c',{text:'y',morph:'!!t',x:50,y:50,w:30,h:30})]),'a>c','the name wins');
a.equal(ids([E('a',{text:'old'})],[E('b',{text:'new'})]),'a>b','new words in the same place');
a.equal(ids([E('a',{text:'old'})],[E('b',{text:'new',x:50,y:50,w:30,h:30})]),'','something else');
a.equal(ids([E('a',{type:'box',back:'#f00'})],[E('b',{text:'a'})]),'','another kind');
a.equal(m.comeSecs({come:'morph',comeSecs:99}),10); a.equal(m.comeSecs({come:'morph'}),1.2);
console.log('morph ok');
