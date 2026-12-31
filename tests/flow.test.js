// The order cards play in.
const p=require('../ui/player.js'),a=require('assert');
const show=(first,...c)=>({first,slides:c.map(([id,next])=>({id,next}))});
function run(s,n,may=()=>true){let at=null,o='';for(let i=0;i<n;i++){at=p.flowStep(s,at,may);if(!at)return o+'-';o+=at.id}return o}
a.equal(run(show('a',['a','b'],['b',null]),5),'ababa');
a.equal(run(show('a',['a','b'],['b','c'],['c','b']),6),'abcbcb'); // a line back to card 2: card 1 plays once
a.equal(run(show('a',['a','b'],['b','a'],['c',null]),4),'abab'); // a line back to card 1
a.equal(run(show('a',['a','b'],['b','c'],['c',null]),4,s=>s.id!=='b'),'acac');
a.equal(run(show('a',['a',null]),2,()=>false),'-');a.equal(run(show(null),1),'-');console.log('flow ok');
