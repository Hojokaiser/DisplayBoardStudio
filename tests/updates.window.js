// The quiet notice about updates, installing them, and a till system that came out later: node tests/updates.window.js [folder for pictures]
const L=require('./browser.js'),{S,board,menu}=L,a=require('assert'),fs=require('fs'),os=require('os'),out=process.argv[2];
(async()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/dbs-upd-'),C=await L.start(dir),A='https://example.org/parts/',own=['loyverse','zoho-books'].map(n=>fs.readFileSync(__dirname+'/../ui/till-'+n+'.json','utf8')); let list='',asked=[],tills=[];
  const shop='{"id":"shop","api":1,"version":1,"name":"Corner Till","host":"https://x.example.com","paths":"/a/","auth":"{key}","fields":[{"id":"key","name":"Key","secret":true}],"items":{"path":"/a/i","list":"l"},"item":{"id":"i","name":["n"],"price":["p"]}}';
  S.parts=A+'\t3\t2026.01.01.10.00\t\nvideo\tVideo export\t12\t12\t\ntill\tPrices from your till\t1\t1\t\n';
  S.fetch=u=>{asked.push(u); return u.includes('list.txt')?list:'VFLOWTILL\nsig\n'+shop}; S.till=l=>{ if(l[0]==='list')return '['+own.concat(tills)+']'; if(l[0]==='add')tills.push(l.slice(3).join('\n')); return ''; };
  try {
    S.saved=board([menu('m1')]); const P=await C.page(),text=s=>P.ev(`(document.querySelector('${s}')||{innerText:''}).innerText`),until=async(f,w)=>{for(let i=0;i<40;i++){if(await f())return;await P.wait(150)}throw new Error('never: '+w)};
    const go=t=>P.press(P.btn(t));
    list='till:loyverse\t1\t1\ttill-loyverse-1.till\tLoyverse\ntill:shop\t1\t1\ttill-shop-1.till\tCorner Till\nvideo\t12\t3\tvideo-12.flowpart\tx\napp\t2026.01.01.10.00\n';
    await P.open(); await P.wait(900); a.equal(await text('.news'),'','nothing newer, no notice');
    list='app\t2026.02.02.10.00\n'+list.replace('video\t12','video\t13').replace('video-12','video-13').replace(/app\t2026.01.*\n/,'')+'free\t9\t3\t../../x\tbad\n';
    await P.open(); await until(async()=>/2 updates are ready/.test(await text('.news')),'notice'); if(out)await P.shot(out+'/news.png');
    await P.press(P.btn('Later')); await until(()=>/"told"/.test(S.saved),'told'); await P.open(); await P.wait(900); a.equal(await text('.news'),'','not twice for the same');
    list=list.replace('video\t13','video\t14').replace('video-13','video-14'); await P.open(); await until(async()=>/2 updates/.test(await text('.news')),'a newer one'); await go('See it'); await until(()=>P.ev(`!!${P.btn('Check for updates')}`),'window'); a.equal(await text('.news'),'');
    await go('Check for updates'); await until(()=>P.ev(`!!${P.btn('Update now')}`),'one part'); a.match(await text('.dialog'),/whole app is ready/); if(out)await P.shot(out+'/updates.png');
    await go('Update now'); await until(()=>(S.added||[]).length===1,'installed'); a.deepEqual(S.grabbed,[A+'video-14.flowpart']); await P.open(); await P.wait(300);
    // A till system that this copy doesn't have
    await P.ev(`(document.querySelector('.home')||{remove(){}}).remove()`); await P.press(`[...document.querySelectorAll('.top button')].find(b=>/^Till/.test(b.textContent))`); await until(()=>P.ev(`!!${P.btn('Look for more till systems')}`),'till window'); await go('Look for more till systems');
    await until(()=>P.ev(`!!${P.btn('Add')}`),'offer'); a.equal(await P.ev(`document.querySelectorAll('.till .partline').length`),1); if(out)await P.shot(out+'/more.png');
    await go('Add'); await until(()=>P.ev(`[...document.querySelectorAll('.tillway summary')].some(s=>s.textContent==='Corner Till')`),'new system'); a.equal(tills.length,1); if(out)await P.shot(out+'/added.png');
    a.deepEqual(P.errs,[]); console.log('updates window ok');
  } finally { await C.stop(); await new Promise(k=>setTimeout(k,300)); fs.rmSync(dir,{recursive:true,force:true,maxRetries:5}); }
})().catch(e=>{console.log('FAILED',e.message);process.exitCode=1});
