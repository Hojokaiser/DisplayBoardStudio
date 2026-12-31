// The pages stay level: a board that plays and a till that is read, over and over. Counts what is left after cleaning up. node tests/steady.js [till | board] [rounds]
const L=require('./browser.js'),{S,board,menu}=L,a=require('assert'),fs=require('fs'),os=require('os');
(async()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/dbs-steady-'),C=await L.start(dir); let n=0;
  S.till=l=>l[0]==='list'?'['+fs.readFileSync(__dirname+'/../ui/till-loyverse.json','utf8')+']':l[0]!=='get'?'':JSON.stringify(l[2].includes('/categories')?{categories:[{id:'f',name:'Food'}]}:{items:Array.from({length:400},(_,i)=>({item_name:i?'Item '+i:'Burger',category_id:'f',variants:[{variant_id:'v'+i,default_price:i?i+1:90+(n++%9)}]}))});
  try {
    const card=(id,next)=>({...menu(id,next),secs:2}),page={id:'p1',type:'page',name:'P',secs:2,x:0,y:0,next:'m1',els:[{id:'e1',type:'clock',x:5,y:5,w:40,h:20},{id:'e2',type:'text',text:'Hello',x:5,y:40,w:40,h:20,enter:{kind:'fade'},loop:{kind:'pulse'}}]};
    const b=JSON.parse(board([card('m1','m2'),card('m2','p1'),page])); b.shows[0].slides[0].rows[0].tillId='v0'; b.till={kind:'loyverse',rules:{Food:{how:'auto'}},no:{}}; S.saved=JSON.stringify(b);
    const measure=async P=>{ await P.send('HeapProfiler.collectGarbage'); await P.send('HeapProfiler.collectGarbage'); const m=(await P.send('Performance.getMetrics')).result.metrics,g=k=>m.find(x=>x.name===k).value; return {KB:Math.round(g('JSHeapUsedSize')/1024),nodes:g('Nodes'),listeners:g('JSEventListeners')}; };
    const run=async(name,start,step)=>{ const P=await C.page(); await P.send('Performance.enable'); await P.open(); await start(P); const l=[]; for(let r=0;r<(+process.argv[3]||4);r++){ for(let i=0;i<(step.times||1);i++) await step(P); l.push(await measure(P)); } console.log(name,JSON.stringify(l)); a.deepEqual(P.errs,[]);
      await P.wait(1500); const x=l[1],y=l[l.length-1]; a(y.KB-x.KB<400&&y.nodes-x.nodes<150&&y.listeners-x.listeners<60,name+' grows'); await Promise.race([P.send('Page.close').catch(()=>{}),new Promise(k=>setTimeout(k,1500))]); };
    const wait=P=>P.wait(9000); const read=async P=>{ await P.press(P.btn('Read the till now')); for(let i=0;i<40&&!(await P.ev(`!!${P.btn('Read the till now')}&&!${P.btn('Read the till now')}.disabled`));i++) await P.wait(50); await P.wait(60); }; read.times=25;
    if(process.argv[2]!=='board') await run('till read 100 times',async P=>{ await P.press(`[...document.querySelectorAll('.top button')].find(b=>/^Till/.test(b.textContent))`); await P.wait(1500); },read); if(process.argv[2]!=='board') { a(n>=100,'the till was not read'); a.equal(parseFloat(JSON.parse(S.saved).shows[0].slides[0].rows[0].price),90+(n-1)%9,'the last price was not saved'); }
    if(process.argv[2]!=='till') await run('board playing',async P=>{ await P.press(P.btn('Play here')); },wait);
    console.log('pages steady ok');
  } finally { await C.stop(); await new Promise(k=>setTimeout(k,300)); fs.rmSync(dir,{recursive:true,force:true,maxRetries:5}); }
})().catch(e=>{console.log('FAILED',e.message);process.exitCode=1});
