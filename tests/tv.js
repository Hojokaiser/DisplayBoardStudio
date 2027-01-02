// The TV's page with a pretend program, driven in one headless Chrome. Used by tests/player.js.
process.env.TMPDIR=require('child_process').execFileSync('bash',['-c','. "$0" && temp_here && echo "$TMPDIR"',__dirname+'/../packaging/where.sh']).toString().trim(); // temporary files: see packaging/where.sh
// Chrome leaves the folder of its socket behind; the profile says where it is.
const socketOf=d=>{try{const p=require('path').dirname(require('fs').readlinkSync(d+'/SingletonSocket'));return /com\.google\.Chrome\.\w+$/.test(p)?p:''}catch(e){return ''}},drop=p=>p&&require('fs').rmSync(p,{recursive:true,force:true});
const http=require('http'),fs=require('fs'),cp=require('child_process'),os=require('os');
const UI=__dirname+'/../ui/';
const T={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf'};
exports.UI=UI;
exports.start=async function(o={}){
  const S={show:null,notices:'',media:{},log:[],ev:[],patch:{},info:{name:'TV',code:'123456',address:'10.0.0.5',turn:''},fetch:null,check:null,mediaDelay:0,active:0,most:0};
  const srv=http.createServer((q,r)=>{const u=q.url.slice(1),p=u.split('?')[0],qs=u.split('?')[1]||'';let b=[];q.on('data',d=>b.push(d));q.on('end',async()=>{b=Buffer.concat(b);
    S.log.push([Date.now(),q.method,u,b.length<4000?b.toString():'('+b.length+')']);
    if(p==='api/load'){if(qs==='notices')return r.end(S.notices);return r.end(qs==='screen'?(S.show?JSON.stringify(S.show):''):S.state||'')}
    if(p==='api/save'){S.saved=b.toString();return r.end()}
    if(p==='api/info')return r.end(JSON.stringify(S.info));
    if(p==='api/events'){r.setHeader('Content-Type','text/event-stream');r.write('retry: 1000\n\n');S.ev.push(r);r.on('close',()=>{S.ev=S.ev.filter(x=>x!==r)});return}
    if(p==='api/trial')return r.end('');
    if(p==='api/fetch'){S.active++;S.most=Math.max(S.most,S.active);let t;try{t=await S.fetch(b.toString())}catch(e){S.active--;r.statusCode=502;return r.end(String(e.message||e))}S.active--;r.setHeader('X-Status','200');r.setHeader('Content-Type','text/plain; charset=utf-8');return r.end(t)}
    if(p==='api/check'){S.active++;S.most=Math.max(S.most,S.active);const t=S.check?await S.check(b.toString()):{state:'up',ms:5,code:200,err:''};S.active--;return r.end(JSON.stringify(t))}
    if(p==='api/stats')return r.end('{"cpu":5,"mem":40,"disk":50}');
    if(p==='api/webfile'){S.web=b.toString();return r.end('')}
    if(p==='api/web'){r.setHeader('Content-Type','text/html; charset=utf-8');return r.end(S.web||'')}
    if(p.startsWith('api/'))return r.end('');
    if(p.startsWith('media/')){const m=S.media[p.slice(6)];if(!m){r.statusCode=404;return r.end()}const send=()=>{if(S.hang&&S.hang(p.slice(6))){r.setHeader('Content-Type','video/mp4');r.setHeader('Content-Length',m.length);r.setHeader('Accept-Ranges','bytes');r.setHeader('Cache-Control','no-store');r.write(m.subarray(0,Math.floor(m.length*.4)));return}const e=p.split('.').pop();r.setHeader('Content-Type',{mp4:'video/mp4',webm:'video/webm',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',mp3:'audio/mpeg'}[e]||'application/octet-stream');r.setHeader('Accept-Ranges','bytes');r.setHeader('Cache-Control',S.cache===false?'no-store':'private, max-age=86400');
      const g=/^bytes=(\d+)-(\d*)/.exec(q.headers.range||'');if(g){const a=+g[1],z=g[2]?+g[2]:m.length-1;r.statusCode=206;r.setHeader('Content-Range','bytes '+a+'-'+z+'/'+m.length);r.setHeader('Content-Length',z-a+1);return r.end(m.subarray(a,z+1))}r.setHeader('Content-Length',m.length);r.end(m)};const d=typeof S.mediaDelay==='function'?S.mediaDelay(p.slice(6)):S.mediaDelay;return d?setTimeout(send,d):send()}
    const n=p||(o.page||'viewer.html'),f=UI+n;if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('Content-Type',T[f.split('.').pop()]||'application/octet-stream');let t=fs.readFileSync(f);if(S.patch[n])t=Buffer.from(S.patch[n](t.toString()));r.end(t)})});
  await new Promise(k=>srv.listen(0,'127.0.0.1',k));const url='http://127.0.0.1:'+srv.address().port+'/';
  const dir=fs.mkdtempSync(os.tmpdir()+'/dbs-tv-');
  const ch=cp.spawn('google-chrome',['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--disable-background-networking','--disable-component-update','--mute-audio','--autoplay-policy=no-user-gesture-required',...(o.flags||[]),'--window-size='+(o.size||'1920,1080'),'about:blank'],{stdio:['ignore','ignore','pipe'],detached:true});
  const ws=await new Promise((k,no)=>{let s='';ch.stderr.on('data',d=>{s+=d;const m=s.match(/ws:\S+/);if(m)k(m[0])});setTimeout(()=>no(new Error('chrome did not start '+s.slice(0,400))),25000)});const port=new URL(ws).port;
  async function page(){const t=await(await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent('about:blank'),{method:'PUT'})).json();const w=new WebSocket(t.webSocketDebuggerUrl);await new Promise(k=>w.onopen=k);let id=0;const W={},errs=[],P={errs};
    w.onmessage=m=>{m=JSON.parse(m.data);if(m.id){if(W[m.id])W[m.id](m);delete W[m.id]}else{if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;errs.push(((d.exception&&d.exception.description)||d.text).split('\n').slice(0,3).join(' | '))}if(P.on)P.on(m)}};
    P.send=(method,params={})=>new Promise(k=>{W[++id]=k;w.send(JSON.stringify({id,method,params}))});
    await P.send('Runtime.enable');await P.send('Page.enable');
    P.ev=async e=>{const r=await P.send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});if(r.result.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails.exception||r.result));return r.result.result.value};
    P.wait=n=>new Promise(k=>setTimeout(k,n));
    P.before=s=>P.send('Page.addScriptToEvaluateOnNewDocument',{source:s});
    P.go=async(x='')=>{await P.send('Page.navigate',{url:url+x});};
    P.until=async(e,n=15000)=>{const t=Date.now();while(Date.now()-t<n){try{if(await P.ev(e))return true}catch(x){}await P.wait(50)}return false};
    P.close=()=>Promise.race([P.send('Page.close').catch(()=>{}),new Promise(k=>setTimeout(k,1500))]);
    P.shot=async f=>fs.writeFileSync(f,Buffer.from((await P.send('Page.captureScreenshot')).result.data,'base64'));
    P.metrics=async()=>{const m=(await P.send('Performance.getMetrics')).result.metrics;return Object.fromEntries(m.map(x=>[x.name,x.value]))};
    return P}
  const push=(e)=>S.ev.forEach(r=>r.write('event: '+e+'\ndata: 1\n\n'));
  return{S,url,page,push,stop:()=>new Promise(k=>{const sock=socketOf(dir),end=()=>{drop(sock);srv.closeAllConnections();srv.close();setTimeout(()=>{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});k()},300)};ch.on('exit',end);try{process.kill(-ch.pid,'SIGTERM')}catch(e){ch.kill()}setTimeout(()=>{try{process.kill(-ch.pid,'SIGKILL')}catch(e){}},4000)})};
};
exports.run=async(o,fn)=>{let C;const kill=setTimeout(()=>{console.log('TIME OVER');if(C)C.stop().then(()=>process.exit(1));else process.exit(1)},(o.limit||55)*1000);try{C=await exports.start(o);await fn(C,C.S)}catch(e){console.log('ERR',e.stack||e)}finally{clearTimeout(kill);if(C)await C.stop()}};
exports.menu=(id,next,more)=>Object.assign({id,type:'menu',title:'Menu '+id,secs:3,next:next||null,rows:[{name:'Burger',price:'95.00'},{name:'Pasta',price:'85.00'},{name:'Tea',price:'20.00'}]},more);
exports.board=(slides,more)=>Object.assign({id:'b1',name:'One',shape:'wide',theme:'slate',first:slides[0]&&slides[0].id,slides},more);
