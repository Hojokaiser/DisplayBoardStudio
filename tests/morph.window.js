// The Morph transition (effects/morph.bsfx) in a real browser: node tests/morph.window.js [folder for pictures, or -] [part of a scene's name]
// Where it is known what moved, the moment in the middle must look like the real one, and far better than a fade.
const L=require('./browser.js'),{S,board}=L,a=require('assert'),fs=require('fs'),os=require('os'),out=process.argv[2]!=='-'&&process.argv[2],only=process.argv[3]||'';
(async()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/dbs-fx-'); S.flags=process.env.CARD?['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=vulkan','--ignore-gpu-blocklist']:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader']; const C=await L.start(dir);
  try {
    const P=await C.page(); S.saved=board([]); await P.open();
    const r=await P.ev(`(async()=>{
      for(const f of ['looks.js','effects.js'])await new Promise((ok,no)=>{const s=document.createElement('script');s.src=f;s.onload=ok;s.onerror=no;document.body.append(s)});
      const MIXES=${JSON.stringify(JSON.stringify(require('../effects/pack.js').mixes()))};eval(${JSON.stringify(fs.readFileSync(__dirname+'/between.js','utf8').replace("'use strict';",''))}+';window.between=between');const g=await effects.openCard(true);if(!g)return null;const look=JSON.parse(MIXES).find(m=>m.name==='Morph'),q=effects.start(look),W=480,H=270,o=[];
      const cv=f=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.scale(.5,.5);f(x);x.setTransform(1,0,0,1,0,0);return c};
      const back=(x,n)=>{const l=x.createLinearGradient(0,0,960,540);l.addColorStop(0,n?'#3a1d4f':'#10324a');l.addColorStop(1,n?'#7a4a20':'#1d6b5c');x.fillStyle=l;x.fillRect(0,0,960,540)};
      const burger=(x,cx,cy,k,t)=>{x.save();x.translate(cx,cy);x.rotate(t||0);x.scale(k,k);for(const [c,y,h] of [['#d9913a',-50,40],['#4f9d3a',-12,12],['#c43b2b',0,12],['#6b3a1e',12,22],['#d9913a',34,26]]){x.fillStyle=c;x.beginPath();x.roundRect(-80,y,160,h,12);x.fill()}x.fillStyle='#fff3d0';for(let i=0;i<9;i++){x.beginPath();x.ellipse(-60+i*15,-35+(i%3)*6,4,2.5,i,0,7);x.fill()}x.restore()};
      const word=(x,t,px,py,s,c)=>{x.fillStyle=c;x.font='800 '+s+'px Inter,sans-serif';x.fillText(t,px,py)};
      const scenes={
        'moves across':t=>x=>{back(x);burger(x,220+t*420,300-t*120,1.3);word(x,'Burger day',60,90,64,'#fff')},
        'grows':t=>x=>{back(x);burger(x,480,290,1+t*.5)},
        'turns a little':t=>x=>{back(x);burger(x,300+t*200,290,1.4,t*.35)},
        'two cross':t=>x=>{back(x);burger(x,200+t*500,170,1);burger(x,760-t*500,400,1)},
        'words move':t=>x=>{back(x);word(x,'Only 95.00',80+t*330,180+t*210,80,'#ffd257')}};
      const px=c=>c.getContext('2d').getImageData(0,0,W,H).data,err=(a,b)=>{const p=px(a),q=px(b);let s=0;for(let i=0;i<p.length;i++)s+=(p[i]-q[i])**2;return Math.sqrt(s/p.length)};
      for(const n in scenes){if(!n.includes(${JSON.stringify(only)}))continue;const A=cv(scenes[n](0)),B=cv(scenes[n](1)),M=cv(scenes[n](.5)),d=cv(()=>{}),x=d.getContext('2d'),f=cv(x=>{x.drawImage(A,0,0,960,540);x.globalAlpha=.5;x.drawImage(B,0,0,960,540)});
        const m=await between(g,look,q,A,B).catch(e=>{throw new Error(e.why||e.message)}),t0=performance.now();await m.at(.5,x);const ms=performance.now()-t0,mid=err(d,M),url=d.toDataURL();await m.at(0,x);const e0=err(d,A);await m.at(1,x);const e1=err(d,B);
        let strip=cv(()=>{});strip.width=W*1.5;strip.height=H;const sx=strip.getContext('2d');if(${!!out})for(let i=0;i<6;i++){await m.at(i/5,x);sx.drawImage(d,(i%3)*W/2,(i/3|0)*H/2,W/2,H/2)}
        m.close();o.push({n,mid,fade:err(f,M),e0,e1,ms:Math.round(ms),pic:strip.toDataURL('image/jpeg',.9)})}
      // wrong sizes and a closed card are said, not crashed on
      const no=[await between(g,look,q,cv(()=>{}),document.createElement('canvas')).then(()=>'ran',e=>e.message),await between(null,look,q,cv(()=>{}),cv(()=>{})).then(()=>'ran',e=>e.message)];effects.closeCard(g);
      return{o,no}})()`);
    a(r,'no card to imitate');
    for(const x of r.o){ if(out)fs.writeFileSync(out+'/morph-'+x.n.replace(/ /g,'-')+'.jpg',Buffer.from(x.pic.split(',')[1],'base64')); console.log(x.n.padEnd(16),'morph',x.mid.toFixed(1),' fade',x.fade.toFixed(1),' start',x.e0.toFixed(2),' end',x.e1.toFixed(2),' ms',x.ms); }
    a.deepEqual(r.no,['card','card']); for(const x of r.o){ a(x.e0<.6&&x.e1<.6,x.n+': does not begin and end with the pictures'); a(x.mid<x.fade*.6,x.n+': not better than a fade'); }
    a.deepEqual(P.errs,[]); console.log('morph window ok');
  } finally { await C.stop(); fs.rmSync(dir,{recursive:true,force:true,maxRetries:5}); }
})().catch(e=>{console.log('FAILED',e.message,e.stack.split('\n')[1]);process.exitCode=1});
