// The Effects window with the BSFX component, against the real program: offered while missing, then its effects as more tiles, and Sepia used on a photo.
// node tests/bsfx.window.js <program> [the component's .tar.gz] [folder for pictures]. Silent; needs a graphics card.
const L=require('./browser.js'),{S,board}=L,a=require('assert'),fs=require('fs'),os=require('os'),cp=require('child_process');
const prog=process.argv[2],arc=process.argv[3]||__dirname+'/../../VideoBlockSplicer/bsfx/build/bsfx-0.1-linux-x86_64.tar.gz',out=process.argv[4];
(async()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/dbs-bsfxw-'),data=fs.mkdtempSync(os.tmpdir()+'/dbs-bsfxd-'),p=cp.spawn(prog,['--no-window'],{env:{...process.env,DISPLAY_BOARD_STUDIO_DATA:data},stdio:['ignore','pipe','inherit']});
  S.core=await new Promise(k=>{let t='';p.stdout.on('data',d=>{t+=d;const m=t.match(/http:\S+\//);if(m)k(m[0])})});
  const C=await L.start(dir);
  try {
    const P=await C.page(),until=async(f,w,n=100)=>{for(let i=0;i<n;i++){if(await f())return;await P.wait(150)}throw new Error('never: '+w)},tiles=()=>P.ev(`document.querySelectorAll('.fx').length`);
    const card={id:'p1',type:'advert',name:'Photo',secs:5,x:0,y:0,next:'',media:{file:'00000000000000bb.png',name:'x.png',r:1.5}};
    S.saved=board([card]); await P.open(); const now=()=>JSON.parse(S.saved).shows[0].slides[0].media;
    const b64=await P.ev(`(()=>{const c=document.createElement('canvas');c.width=900;c.height=600;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,900,600);g.addColorStop(0,'#123c8c');g.addColorStop(.5,'#ffd27a');g.addColorStop(1,'#20a050');x.fillStyle=g;x.fillRect(0,0,900,600);return c.toDataURL('image/png').split(',')[1]})()`); S.pic=()=>Buffer.from(b64,'base64'); S.saved=board([card]); await P.open();
    // missing: the six of the app, and an offer
    await P.press(`document.querySelector('.card')`); await P.wait(300); await P.press(P.btn('Effects')); await until(async()=>await tiles()===7,'own tiles').catch(async e=>{console.log(await tiles(),P.errs,await P.ev(`document.querySelector('.effects')&&document.querySelector('.effects').textContent`));throw e});
    await until(()=>P.ev(`!!${P.btn('Get them')}`),'the offer'); console.log('offer:',await P.ev(`document.querySelector('.fxmore').textContent`)); if(out)await P.shot(out+'/bsfx-offer.png');
    // got from the same file, as "From a file" sends it
    await P.ev(`effects.get(new Blob([new Uint8Array(${JSON.stringify([...fs.readFileSync(arc)])})]))`);
    await P.press(P.btn('Close')); await P.press(P.btn('Effects')); await until(async()=>await tiles()>=14,'the component\'s tiles too'); a.ok(await P.ev(`['Sepia','Posterize','Vignette','Chroma Key','Flip'].every(n=>[...document.querySelectorAll('.fx')].some(b=>b.textContent===n))`),'its effects among the tiles');
    a.equal(await P.ev(`document.querySelector('.fxmore').textContent`),'','no offer once it is there');
    await until(()=>P.ev(`[...document.querySelectorAll('.fx canvas')].every(c=>c.style.opacity!=='0.3')`),'every tile drawn',40);
    console.log('tiles:',await P.ev(`[...document.querySelectorAll('.fx')].map(b=>b.textContent).join(', ')`));
    await P.press(`[...document.querySelectorAll('.fx')].find(b=>b.textContent==='Sepia')`); await P.wait(1200); if(out)await P.shot(out+'/bsfx-sepia.png');
    a.deepEqual(await P.ev(`[document.querySelector('.cutview').width,document.querySelector('.cutview').height]`),[640,427],'the photo is shown');
    const warm=await P.ev(`(()=>{const c=document.querySelector('.cutview'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let w=0,n=0;for(let i=0;i<d.length;i+=4*97){n++;if(d[i]>=d[i+1]&&d[i+1]>=d[i+2])w++}return w/n})()`);
    console.log('sepia: warm share of pixels',warm); a(warm>.98,'sepia looks like sepia');
    a.equal(await P.ev(`document.querySelector('.cutnote').textContent`),'');
    await P.press(P.btn('Use this')); await until(()=>now().fx,'used'); a.equal(now().fx.id,'org.lumasonus.sepia'); a.equal(now().fx.from,card.media.file);
    await P.press(P.btn('Change the effect')); await until(()=>P.ev(`!!document.querySelector('.fx.on')&&document.querySelector('.fx.on').textContent==='Sepia'`),'remembers a component effect');
    a.deepEqual(P.errs,[]); console.log('bsfx window ok');
  } finally { await C.stop(); p.kill(); await new Promise(k=>setTimeout(k,300)); for(const d of [dir,data])fs.rmSync(d,{recursive:true,force:true,maxRetries:5}); }
})().catch(e=>{console.error(e);process.exit(1)});
