// Effects in a real browser: node tests/effects.window.js [engine | app] [folder for pictures]. The browser imitates a graphics card, to compare it with the processor.
const L=require('./browser.js'),{S,board}=L,a=require('assert'),fs=require('fs'),os=require('os'),part=process.argv[2],out=process.argv[3];
(async()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/dbs-fx-'); S.flags=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader']; const C=await L.start(dir);
  try {
    const P=await C.page(),until=async(f,w,n=80)=>{for(let i=0;i<n;i++){if(await f())return;await P.wait(150)}throw new Error('never: '+w)};
    const card={id:'p1',type:'advert',name:'Photo',secs:5,x:0,y:0,next:'',media:{file:'00000000000000bb.png',name:'x.png',r:1.5}};
    S.saved=board([card]); await P.open();
    await P.ev(`(async()=>{for(const f of ['looks.js','effects.js'])await new Promise((ok,no)=>{const s=document.createElement('script');s.src=f;s.onload=ok;s.onerror=no;document.body.append(s)});
      window.pic=(w,h,clear)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'#123c8c');g.addColorStop(.5,'#ffd27a');g.addColorStop(1,'#8c1f12');x.fillStyle=g;if(!clear)x.fillRect(0,0,w,h);else{x.beginPath();x.arc(w/2,h/2,h/3,0,7);x.fill()}for(let i=0;i<60;i++){x.fillStyle='hsl('+i*47+' 80% '+(20+i%5*18)+'%)';x.fillRect(i*131%w,i*89%h,w/20,h/14)}return c};
      window.diff=(a,b)=>{const g=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data,p=g(a),q=g(b);let most=0,sum=0;for(let i=0;i<p.length;i++){const al=i%4===3?1:Math.min(p[i|3],q[i|3])/255,d=Math.abs(p[i]-q[i])*al;sum+=d;if(d>most)most=d}return[Math.round(most),+(sum/p.length).toFixed(3)]}})()`);
    if(part!=='app') {
    // the card and the processor give the same, for every effect, on photos and on cut-outs, also when a photo is cut into tiles
    const r=await P.ev(`(async()=>{const g=await effects.openCard(true);if(!g)return null;const o=[];for(const [w,h,clear] of [[700,430,false],[1300,300,true]])for(const l of LOOKS){const c=pic(w,h,clear),q=effects.start(l);if(q.amount===1)q.amount=.8;if('brightness' in q){q.brightness=.1;q.contrast=1.3;q.saturation=1.5}if('radius' in q)q.radius=w>1000?70:18;const x=await effects.run(l,q,c,{card:g}),y=await effects.run(l,q,c,{});if(g.lost)throw new Error('lost');o.push([l.name,w,...diff(x,y),...diff(c,y)])}effects.closeCard(g);return o})()`);
    a(r,'the test browser has no card to imitate'); for(const x of r){ console.log(x.join('  ')); a(x[2]<=(x[1]>1000?9:4)&&x[3]<.6,'card and processor differ: '+x); a(x[5]>.2,'does nothing: '+x); }
    const seam=await P.ev(`(async()=>{const o=[];for(const n of ['blur','glow']){const l=LOOKS.find(l=>l.id.endsWith(n)),c=pic(1500,1100),q=effects.start(l);q.radius=90;const t=await effects.run(l,q,c,{}),w=c.getContext('2d').getImageData(0,0,1500,1100);effects.own[l.id](w.data,1500,1100,q,{x:0,y:0,W:1500,H:1100});const f=pic(1500,1100);f.getContext('2d').putImageData(w,0,0);o.push(diff(t,f))}return o})()`); console.log('tiles or in one piece',JSON.stringify(seam)); seam.forEach(s=>a(s[0]<=2,'a seam shows'));
    console.log('4K photo on the processor, seconds',JSON.stringify(await P.ev(`(async()=>{const o={},c=pic(3840,2160);for(const l of LOOKS){const t=performance.now();const r=await effects.run(l,effects.sized(l,effects.start(l),3840,1),c,{});r.width=0;o[l.name]=+((performance.now()-t)/1000).toFixed(1)}return o})()`)));
    a.deepEqual(await P.ev(`(async()=>{const u=pic(2600,1300).toDataURL('image/png'),b=await photo.smaller(u,1280),i=await createImageBitmap(b.blob);return[i.width,i.height,b.ext,await photo.smaller(u,2600)]})()`),[1280,640,'jpg',null],'photos beside dishes are kept small');
    // an effect that nobody knows how to do without a card
    a.equal(await P.ev(`effects.run({id:'x.y',code:'',params:[]},{},pic(20,20),{}).then(()=>'ran',e=>e.message)`),'card');
    }
    if(part!=='engine') { // In the app: with and without a card
    const b64=await P.ev(`pic(1800,1200).toDataURL('image/png').split(',')[1]`); S.pic=()=>Buffer.from(b64,'base64'); const now=()=>JSON.parse(S.saved).shows[0].slides[0].media;
    for(const slow of [false,true]) {
      S.saved=board([card]); await P.open(); a.equal(await P.ev(`typeof effects`),'undefined','read only when needed');
      await P.press(`document.querySelector('.card')`); await P.wait(300); await P.press(P.btn('Effects')); await until(()=>P.ev(`document.querySelectorAll('.fx').length===7`),'tiles'); if(slow){ await P.ev(`effects.slow=true`); await P.press(P.btn('Close')); await P.press(P.btn('Effects')); await until(()=>P.ev(`document.querySelectorAll('.fx').length===7`),'tiles'); }
      await P.press(`[...document.querySelectorAll('.fx')].find(b=>b.textContent==='Vignette')`); await P.wait(600); if(out)await P.shot(out+'/effects'+(slow?'-card':'')+'.png');
      await P.ev(`(()=>{const i=document.querySelector('.fxset input');i.value=1;i.oninput()})()`); await P.wait(300); await P.press(P.btn('Use this')); await until(()=>now().fx,'used'); a.equal(now().file,'00000000000000aa.png'); a.equal(now().fx.from,card.media.file); a.equal(now().fx.p.amount,1); a.equal(await P.ev(`document.querySelectorAll('.shade').length`),0);
      await P.press(P.btn('Change the effect')); await until(()=>P.ev(`!!document.querySelector('.fx.on')&&document.querySelector('.fx.on').textContent==='Vignette'`),'remembers'); a.equal(await P.ev(`document.querySelector('.fxset input').value`),'1');
      await P.press(`document.querySelector('.fx')`); await P.press(P.btn('Use the original')); await until(()=>!now().fx,'original'); a.equal(now().file,card.media.file);
      await P.key('z','KeyZ',90,2); await until(()=>now().fx,'undo'); await P.key('z','KeyZ',90,2); await until(()=>!now().fx,'undo twice');
    }
    // Opening and closing again and again leaves nothing behind
    await P.send('Performance.enable'); const m=async()=>{ for(let i=0;i<3;i++)await P.send('HeapProfiler.collectGarbage'); const l=(await P.send('Performance.getMetrics')).result.metrics,g=k=>l.find(x=>x.name===k).value; return {KB:Math.round(g('JSHeapUsedSize')/1024),nodes:g('Nodes'),listeners:g('JSEventListeners')}; }, l=[];
    for(let i=0;i<24;i++){ await P.press(P.btn('Effects')); await until(()=>P.ev(`document.querySelectorAll('.fx').length===7`),'tiles'); await P.press(`document.querySelectorAll('.fx')[${1+i%6}]`); if(i%3)await P.wait(200); await P.press(P.btn('Close')); if(i%8===7){ await P.wait(500); l.push(await m()); } }
    console.log('opened 8, 16 and 24 times',JSON.stringify(l)); a(l[2].KB-l[0].KB<300&&l[2].nodes-l[0].nodes<120&&l[2].listeners-l[0].listeners<40,'grows');
    await P.send('Emulation.setDeviceMetricsOverride',{width:390,height:800,deviceScaleFactor:1,mobile:true}); await P.wait(400); if(await P.ev(`!!${P.btn('Effects')}`)){ await P.press(P.btn('Effects')); await P.wait(1500); await P.press(`document.querySelectorAll('.fx')[4]`); await P.wait(700); if(out)await P.shot(out+'/effects-phone.png'); }
    }
    a.deepEqual(P.errs,[]); console.log('effects window ok');
  } finally { await C.stop(); await new Promise(k=>setTimeout(k,300)); fs.rmSync(dir,{recursive:true,force:true,maxRetries:5}); }
})().catch(e=>{console.log('FAILED',e.message,e.stack.split('\n')[1]);process.exitCode=1});
