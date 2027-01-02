// serves ui/ read-only with a stub of api/, and drives a headless Chrome of its own
process.env.TMPDIR=require('child_process').execFileSync('bash',['-c','. "$0" && temp_here && echo "$TMPDIR"',__dirname+'/../packaging/where.sh']).toString().trim(); // temporary files: see packaging/where.sh
// Chrome leaves the folder of its socket behind; the profile says where it is.
const socketOf=d=>{try{const p=require('path').dirname(require('fs').readlinkSync(d+'/SingletonSocket'));return /com\.google\.Chrome\.\w+$/.test(p)?p:''}catch(e){return ''}},drop=p=>p&&require('fs').rmSync(p,{recursive:true,force:true});
const http=require('http'),fs=require('fs'),cp=require('child_process'),UI=__dirname+'/../ui/';
const T={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'};
const S={saved:'',saves:0,mediaDelay:0,flags:[],pic:null};
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
exports.S=S;
exports.start=async function(profile){
  const srv=http.createServer((q,r)=>{let u=q.url.slice(1),b=[];q.on('data',d=>b.push(d));q.on('end',()=>{b=Buffer.concat(b);const p=u.split('?')[0];
    // S.core: the address of a real program (http://127.0.0.1:port/secret/), which answers api/bsfx itself
    if(S.core&&(p==='api/bsfx'||p.startsWith('api/bsfx/'))){const c=new URL(S.core);return fetch(S.core+u,{method:q.method,body:q.method==='POST'?b:undefined,headers:{Host:c.host}}).then(async x=>{r.statusCode=x.status;r.end(Buffer.from(await x.arrayBuffer()))},()=>{r.statusCode=502;r.end('connect')})}
    if(p==='api/load')return r.end(S.saved);if(p==='api/save'){S.saved=b.toString();S.saves++;return r.end()}
    if(p==='api/media'&&S.keep){const n=String(S.keep.n=(S.keep.n||0)+1).padStart(16,'0')+'.'+(q.url.split('?')[1]||'png');S.keep[n]=b;return r.end(n)}
    if(p==='api/media')return setTimeout(()=>r.end('00000000000000aa.png'),S.mediaDelay);
    if(p.startsWith('media/')){const x=S.keep?S.keep[p.slice(6)]:S.pic&&S.pic(p.slice(6));r.setHeader('Content-Type',x&&x[0]===255?'image/jpeg':'image/png');return r.end(x||PNG)}
    if(p==='api/grab'){r.setHeader('X-Status','200');S.grabbed=(S.grabbed||[]).concat(b.toString());return r.end('part')}
    if(p==='api/fetch'){r.setHeader('X-Status','200');return r.end(S.fetch?S.fetch(b.toString()):'1')}
    if(p==='api/till'){r.setHeader('X-Status','200');return r.end(S.till(b.toString().split('\n')))}if(p==='api/send'){S.sent=(S.sent||[]).concat(b.toString());return r.end(S.answer||'ok')}
    if(p==='api/events'){r.setHeader('Content-Type','text/event-stream');return r.write(':\n\n')}
    if(p==='api/screens')return r.end('[]');if(p==='api/parts')return r.end(S.parts||'');if(p==='api/part'){r.setHeader('X-Status','200');S.added=(S.added||[]).concat(b.toString());return r.end('ok')}if(p==='api/trial')return r.end('');if(p.startsWith('api/'))return r.end('{}');
    const f=UI+(p||'designer.html');if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('Content-Type',T[f.split('.').pop()]||'application/octet-stream');r.end(fs.readFileSync(f))})});
  await new Promise(k=>srv.listen(0,'127.0.0.1',k));const url='http://127.0.0.1:'+srv.address().port+'/';
  const ch=cp.spawn('google-chrome',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-component-update',...S.flags,'--window-size=1380,860','about:blank'],{stdio:['ignore','ignore','pipe']});
  const ws=await new Promise(k=>{let s='';ch.stderr.on('data',d=>{s+=d;const m=s.match(/ws:\S+/);if(m)k(m[0])})});const port=new URL(ws).port;
  async function page(){const t=await(await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent('about:blank'),{method:'PUT'})).json();const w=new WebSocket(t.webSocketDebuggerUrl);await new Promise(k=>w.onopen=k);let id=0;const W={},errs=[];
    w.onmessage=m=>{m=JSON.parse(m.data);if(m.id){W[m.id](m);delete W[m.id]}else if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;errs.push(((d.exception&&d.exception.description)||d.text).split('\n').slice(0,3).join(' | '))}};
    const send=(method,params={})=>new Promise(k=>{W[++id]=k;w.send(JSON.stringify({id,method,params}))});
    await send('Runtime.enable');await send('Page.enable');
    const P={errs,send,ev:async e=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});if(r.result.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails.exception||r.result));return r.result.result.value},
     wait:n=>new Promise(k=>setTimeout(k,n)),
     mouse:(type,x,y,c=1,extra={})=>send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'&&!extra.down?'none':'left',buttons:type==='mouseReleased'?0:(extra.down||type==='mousePressed')?1:0,clickCount:c,...extra.p}),
     click:async(x,y,c=1)=>{await P.mouse('mouseMoved',x,y);await P.mouse('mousePressed',x,y,c);await P.mouse('mouseReleased',x,y,c);await P.wait(60)},
     dbl:async(x,y)=>{await P.click(x,y,1);await P.click(x,y,2);await P.wait(250)},
     drag:async(a,b)=>{await P.mouse('mouseMoved',a[0],a[1]);await P.mouse('mousePressed',a[0],a[1]);for(let i=1;i<=8;i++)await P.mouse('mouseMoved',a[0]+(b[0]-a[0])*i/8,a[1]+(b[1]-a[1])*i/8,1,{down:1});await P.mouse('mouseReleased',b[0],b[1]);await P.wait(200)},
     at:s=>P.ev(`(()=>{const n=${s};if(!n)return null;n.scrollIntoView({block:'nearest'});const r=n.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`),
     press:async s=>{const p=await P.at(s);if(!p)throw new Error('missing '+s);await P.click(p[0],p[1])},
     btn:(t,root='document')=>`[...${root}.querySelectorAll('button')].filter(b=>b.offsetParent&&b.textContent.trim()===${JSON.stringify(t)})[0]`,
     key:async(key,code,vk,mod=0,text)=>{await send('Input.dispatchKeyEvent',{type:text?'keyDown':'rawKeyDown',key,code,windowsVirtualKeyCode:vk,modifiers:mod,text});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk,modifiers:mod})},
     open:async()=>{await send('Page.navigate',{url});for(let i=0;i<60;i++){await P.wait(200);if(await P.ev(`!!document.querySelector('.home')`))break}await P.ev(`document.querySelector('.home')&&document.querySelector('.home').remove()`);await P.wait(200)},
     shot:async f=>fs.writeFileSync(f,Buffer.from((await send('Page.captureScreenshot')).result.data,'base64'))};return P}
  return{page,url,stop:()=>new Promise(k=>{const sock=socketOf(profile);ch.on('exit',()=>{drop(sock);srv.closeAllConnections();srv.close();k()});ch.kill()})};
};
exports.board=(slides,more)=>JSON.stringify({v:1,screens:{},current:'b1',shows:[Object.assign({id:'b1',name:'One',shape:'wide',theme:'slate',first:slides[0]&&slides[0].id,slides},more)]});
exports.menu=(id,next)=>({id,type:'menu',title:'Menu '+id,secs:12,x:0,y:0,next:next||null,rows:[{name:'Burger',price:'95.00'},{name:'Pasta',price:'85.00'},{name:'Tea',price:'20.00'}]});
