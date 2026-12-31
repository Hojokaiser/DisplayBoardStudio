// The credit line: the QR code can be scanned at every size, the two rows are as high as the code, and all of it fits.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),ui=f=>fs.readFileSync(__dirname+'/../ui/'+f,'utf8');
const c={console,h(){}}; vm.createContext(c); vm.runInContext(ui('credit.js')+';'+ui('qr.js')+';'+ui('slides.js').replace(/^'use strict';/,'')+';this.o={madeCode,madeSize,MROWS,n:madeQr().length+MADE_EDGE*2}',c); const {madeCode,madeSize,MROWS,n}=c.o;
for(const [w,h,k,least] of [[1920,1080,1,2],[1080,1920,1,2],[1920,1080,2,3],[1920,1080,2/3,2],[1920,1080,.71,2],[1080,1350,1,2],[2700,1080,600/1080,1],[3780,1080,400/1080,1],[2880,1080,288/1080,1]]){
  const q=madeCode(w,h,k),z=madeSize(w,h,k),dot=q*k/n; assert(Math.abs(dot-Math.round(dot))<1e-6&&dot>=least,'whole dots: '+[w,h,k,dot]); assert(z*21+q<=w*.961); assert(q<=Math.min(w,h)*.13+1e-6,'never large: '+[w,h,k,q]);
  if(z*21+q<w*.959) assert(Math.abs(z*MROWS-q)<1,'as high as the code: '+[w,h,k,z*MROWS,q]); }
for(const [w,h,k] of [[1080,1080,.1],[2160,1080,200/1080]]){ const z=madeSize(w,h,k); assert.equal(madeCode(w,h,k),0,'too few dots: words only'); assert(z>0&&z*21<=w*.96&&z*MROWS<=Math.min(w,h)*.111); }
// All files share one space for names: the line's own names may be set in slides.js only, or another file changes how it looks.
for(const f of fs.readdirSync(__dirname+'/../ui').filter(f=>/\.js$/.test(f)&&f!=='slides.js')) for(const name of ['MADE','MADE_EDGE','MADE_WHITE','MROWS','LOGO','INNER','PAGE','THANKS','pageQr']) assert(!new RegExp('^(var [^;]*?\\b|function )'+name+'(\\s*=[^=]|\\()','m').test(ui(f)),name+' is set again in '+f);
console.log('made ok');
