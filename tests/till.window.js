// The till window with a real mouse and a pretend Loyverse: node tests/till.window.js [folder for pictures]
const L=require('./browser.js'),{S,board,menu}=L,a=require('assert'),fs=require('fs'),os=require('os'),out=process.argv[2];
(async()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/dbs-till-'),C=await L.start(dir); let price={Burger:99.9,Pasta:85,Tea:22,Cake:40},asked=[],added=[];
  S.till=l=>{asked.push(l.join('|')); if(l[0]==='list')return '['+['loyverse','zoho-inventory','zoho-books'].map(n=>fs.readFileSync(__dirname+'/../ui/till-'+n+'.json','utf8')).concat(added)+']'; if(l[0]==='add'){added.push(l.slice(3).join('\n'));return ''} if(l[0]!=='get')return ''; if(l[2].startsWith('/v1.0/categories'))return JSON.stringify({categories:[{id:'f',name:'Food'},{id:'d',name:'Drinks'}]});
    return JSON.stringify({items:Object.keys(price).map(n=>({item_name:n,category_id:n==='Tea'?'d':'f',variants:[{variant_id:'v'+n,default_price:price[n]}]}))})};
  try {
    const b=JSON.parse(board([menu('m1')])); b.screens={tv:{name:'TV',addr:'1.2.3.4',key:'k',board:'b1'}}; S.saved=JSON.stringify(b);
    const P=await C.page(); await P.open(); const now=()=>JSON.parse(S.saved),rows=()=>now().shows[0].slides[0].rows.map(r=>r.price).join(' '),until=async(f,w)=>{for(let i=0;i<60;i++){if(await f())return;await P.wait(150)}throw new Error('never: '+w)};
    const go=t=>P.press(P.btn(t)),text=()=>P.ev(`document.querySelector('.till').innerText`);
    // The TV has the newest board: sent once by hand
    await go('Send to screen'); await until(()=>P.ev(`!!${P.btn('Send “One” to TV')}`),'send button'); await go('Send “One” to TV'); await until(()=>now().screens.tv.print,'sent'); await go('Close');
    await P.press(`[...document.querySelectorAll('.top button')].find(b=>/^Till/.test(b.textContent))`); if(out)await P.shot(out+'/till1.png');
    await P.press(`[...document.querySelectorAll('.tillway summary')].find(s=>s.textContent==='Loyverse')`); await P.press(`[...document.querySelectorAll('.tillway')].find(s=>s.textContent.startsWith('Loyverse')).querySelector('input')`); await P.send('Input.insertText',{text:'SecretKey9'});
    await P.press(`[...document.querySelectorAll('.tillway')].find(s=>s.textContent.startsWith('Loyverse')).querySelector('button')`); await until(async()=>/connected: 4 items/.test(await text()),'connected'); await P.wait(500);
    a(asked.includes('set|loyverse|key=SecretKey9')); a(!S.saved.includes('SecretKey9'),'the key is not in the boards');
    await go('Match 3 with the same name'); await until(async()=>/Waiting for your OK/.test(await text()),'waiting'); a.match(await text(),/3 of 3/); a.equal(rows(),'95.00 85.00 20.00'); if(out)await P.shot(out+'/till2.png');
    // Tea only: the burger is not ticked
    await P.press(`[...document.querySelectorAll('.till .changed')].find(r=>r.textContent.includes('Burger')).querySelector('input')`); await go('Change 1 price'); await until(()=>rows()==='95.00 85.00 22.00','tea'); await until(()=>(S.sent||[]).length===2,'sent by itself'); a(S.sent[1].includes('22.00'));
    await go('Keep my prices'); await P.wait(600); a.doesNotMatch(await text(),/Waiting for your OK/); a.equal(rows(),'95.00 85.00 22.00');
    // Drinks by itself, food still asks
    await P.ev(`(()=>{const s=document.querySelector('[aria-label="Rule for Drinks"]');s.value='auto';s.dispatchEvent(new Event('change'))})()`); if(out){await P.ev(`document.querySelector('[aria-label="Rule for Drinks"]').scrollIntoView()`);await P.shot(out+'/till3.png')}
    price.Tea=25; price.Pasta=88; await go('Read the till now'); await until(()=>rows()==='95.00 85.00 25.00','tea by itself'); await until(()=>S.sent.length===3,'sent again'); a.match(await text(),/88\.00/); a.doesNotMatch(await text(),/Burger\n.*→/);
    price.Tea=0; await go('Read the till now'); await P.wait(800); a.equal(rows(),'95.00 85.00 25.00'); a.match(await text(),/Big change/); price.Tea=25;
    // A board changed by hand since is not sent by itself
    await go('Close'); await P.press(`document.querySelector('.showname')`); await P.send('Input.insertText',{text:'New '}); await P.wait(600); await P.ev('document.activeElement.blur()');
    await P.press(`[...document.querySelectorAll('.top button')].find(b=>/^Till/.test(b.textContent))`); price.Tea=26; await go('Read the till now'); await until(()=>rows()==='95.00 85.00 26.00','tea again'); await P.wait(500); a.equal(S.sent.length,3);
    const wide=await P.ev(`document.querySelector('.dialog').scrollWidth<=document.querySelector('.dialog').clientWidth+1`); if(out)await P.shot(out+'/till5.png'); a(wide,'fits '+await P.ev(`[...document.querySelectorAll('.till *')].filter(e=>e.getBoundingClientRect().right>document.querySelector('.till').getBoundingClientRect().right+1).slice(0,4).map(e=>e.outerHTML.slice(0,150)).join(' ## ')`));
    await P.send('Emulation.setDeviceMetricsOverride',{width:375,height:800,deviceScaleFactor:1,mobile:true}); await P.wait(300); a(await P.ev(`document.querySelector('.dialog').scrollWidth<=document.querySelector('.dialog').clientWidth+1`),'fits a phone'); if(out)await P.shot(out+'/till4.png');
    await P.send('Emulation.clearDeviceMetricsOverride'); await go('Disconnect'); await P.wait(600); a(!now().till); a(asked.includes('drop|loyverse')); a.equal(rows(),'95.00 85.00 26.00');
    await go('Close');
    for(const w of [920,1024,1180,1280,1380,1500,1600]){ await P.send('Emulation.setDeviceMetricsOverride',{width:w,height:800,deviceScaleFactor:1,mobile:false}); await P.wait(150); const over=await P.ev(`document.querySelector('.top').scrollWidth-document.querySelector('.top').clientWidth`); if(out&&w===1024)await P.shot(out+"/till6.png"); if(over>0){ console.log('toolbar too wide at',w,'by',over); process.exitCode=1; } }
    a.deepEqual(P.errs,[]); console.log('till window ok');
  } finally { await C.stop(); await new Promise(k=>setTimeout(k,300)); fs.rmSync(dir,{recursive:true,force:true,maxRetries:5}); }
})().catch(e=>{console.log('FAILED',e.message);process.exitCode=1});
