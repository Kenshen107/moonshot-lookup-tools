// Table performance probe (2026-12-20): what the real (non-test) desktop game costs per second, idle and with the mouse moving,
// and what each layer costs when hidden. Plays a hidden-lab scenario (?uilab=<preset>) with effects ON, in headless Chromium with no graphics
// card, so absolute fps is lower than on a real machine; compare runs with each other.
// Usage: node tests/perf_table.js <preset> [width] [height] [cssSelectorsToHide,comma,separated]
// Env: MAT=<sanctum|plains|island|swamp|mountain|forest> DUR=<seconds> SKIP_HOVER=1 SKIP_IDLE=1 VIEW=<tab under the table> NOBD=1 (no backdrop blur)
//      NOFILTER=1 / NOCOMP=1 (turn canvas filters / blend modes off) PROFILE=1 (CPU profile) COUNT=1 (canvas calls per second) LIST_ANIM=1
// Reading it: "script" is the game's JavaScript, "task" is everything the main thread does (drawing included). A big task with a small script
// means pixel work (canvases, filters, video), not game logic.
const fs=require('fs'),path=require('path');
const R=path.resolve(__dirname,'..');
const pw=require('./lib/harness').loadPlaywright();
const os=require('os');
const preset=process.argv[2]||'duel', W=+process.argv[3]||1440, H=+process.argv[4]||900, hide=(process.argv[5]||'').split(',').filter(Boolean);
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.gz':'application/gzip','.txt':'text/plain'};
(async()=>{
 const ctx=await pw.chromium.launchPersistentContext(path.join(os.tmpdir(),'sp-perf-'+process.pid),{executablePath:process.env.PW_CHROMIUM||'/opt/pw-browsers/chromium',args:['--no-sandbox'],viewport:{width:W,height:H},proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'127.0.0.1,localhost'}:undefined,ignoreHTTPSErrors:true});
 await ctx.route('http://spellslinger.test/**',r=>{let p=decodeURIComponent(new URL(r.request().url()).pathname);if(p==='/')p='/Spellslinger_Duels.html';const f=path.join(R,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:'nf'});r.fulfill({status:200,contentType:TYPES[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)});});
 // pictures: let local art through (real cost), block remote card images and fonts
 await ctx.route(/cards\.scryfall\.io|fonts\.(googleapis|gstatic)\.com|api\.qrserver\.com/,r=>r.abort());
 await ctx.addInitScript((fl)=>{
  if(fl.nofilter){Object.defineProperty(CanvasRenderingContext2D.prototype,'filter',{set(v){},get(){return 'none'},configurable:true});}
  if(fl.nocomp){const d=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,'globalCompositeOperation');Object.defineProperty(CanvasRenderingContext2D.prototype,'globalCompositeOperation',{set(v){d.set.call(this,'source-over');},get(){return d.get.call(this);},configurable:true});}
  window.__cnt={};const C=CanvasRenderingContext2D.prototype;const wrap=(n,area)=>{const o=C[n];C[n]=function(){const k=(this.canvas&&this.canvas.id||'other')+':'+n;const c=window.__cnt[k]||(window.__cnt[k]={n:0,px:0});c.n++;try{c.px+=area?area.apply(this,arguments):0;}catch(e){}return o.apply(this,arguments);};};
  wrap('fillRect',(x,y,w,h)=>Math.abs(w*h));wrap('drawImage',function(i,a,b,c,d,e,f,g,h){return arguments.length>=9?Math.abs(g*h):arguments.length>=5?Math.abs(c*d):0;});wrap('fill',function(){return 0;});wrap('stroke');wrap('createRadialGradient');wrap('createLinearGradient');wrap('arc');wrap('clearRect',(x,y,w,h)=>w*h);
  window.__prof={raf:{},timers:{},tcount:{}};
  const where=()=>{const s=(new Error().stack||'').split('\n').slice(3,6).join(' ');const m=s.match(/([\w\-.]+\.js):(\d+)/);return m?m[1]+':'+m[2]:'?';};
  const oraf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=function(cb){const w=where();return oraf(function(t){const t0=performance.now();try{return cb(t);}finally{const d=performance.now()-t0;const o=window.__prof.raf[w]||(window.__prof.raf[w]={n:0,ms:0,max:0});o.n++;o.ms+=d;if(d>o.max)o.max=d;}});};
  const osi=window.setInterval.bind(window);
  window.setInterval=function(cb,ms,...a){const w=where();return osi(function(){const t0=performance.now();try{return cb.apply(this,arguments);}finally{const d=performance.now()-t0;const o=window.__prof.timers[w]||(window.__prof.timers[w]={every:ms,n:0,ms:0,max:0});o.n++;o.ms+=d;if(d>o.max)o.max=d;}},ms,...a);};
  window.__prof.long=[];try{new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__prof.long.push(Math.round(e.duration))) ).observe({entryTypes:['longtask']});}catch(e){}
 },{nofilter:!!process.env.NOFILTER,nocomp:!!process.env.NOCOMP});
 const page=await ctx.newPage();
 const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto('http://spellslinger.test/Spellslinger_Duels.html?uilab='+preset+'&panel=0',{waitUntil:'load'});
 await page.waitForFunction(()=>window.__gameLoaded&&window.G&&G.players,{timeout:60000}).catch(()=>{});
 await page.waitForTimeout(3000);
 if(process.env.NOBD) await page.evaluate(()=>{const st=document.createElement('style');st.textContent='*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';document.head.appendChild(st);});
 if(hide.length) await page.evaluate(h=>{const st=document.createElement('style');st.textContent=h.map(s=>s+'{display:none!important}').join('');document.head.appendChild(st);},hide);
 if(process.env.VIEW){await page.evaluate(v=>{showView(v);document.getElementById('game').classList.remove('hidden');},process.env.VIEW);await page.waitForTimeout(1500);}
 if(process.env.MAT){await page.evaluate(m=>{const g=document.getElementById('game');g.dataset.mat=m;},process.env.MAT);await page.waitForTimeout(1500);}
 if(process.env.COUNT){await page.evaluate(()=>{window.__cnt={};});await page.waitForTimeout(3000);const c=await page.evaluate(()=>window.__cnt);console.log('PER SECOND canvas ops');Object.entries(c).map(([k,v])=>[k,v.n/3,v.px/3/1e6]).sort((a,b)=>b[2]-a[2]||b[1]-a[1]).slice(0,16).forEach(r=>console.log('  '+r[0].padEnd(26)+(r[1].toFixed(0)+'/s').padStart(8)+'  '+(r[2]?r[2].toFixed(1)+' Mpx/s':'')));}
 const cdp=await ctx.newCDPSession(page);await cdp.send('Performance.enable');
 const met=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
 const run=async(label,ms,act)=>{
  await page.evaluate(()=>{window.__prof.raf={};window.__prof.timers={};window.__prof.long=[];window.__fr=[];let l=performance.now();(function f(t){window.__fr.push(t-l);l=t;if(window.__fr.length<4000)requestAnimationFrame(f);})(l);});
  const a=await met();const t0=Date.now();
  if(act) await act(); else await page.waitForTimeout(ms);
  const b=await met();const el=(Date.now()-t0)/1000;
  const o=await page.evaluate(()=>{const f=window.__fr.slice(2);f.sort((x,y)=>x-y);const sum=f.reduce((s,x)=>s+x,0);return {fps:f.length/(sum/1000),p95:f[Math.floor(f.length*.95)]||0,max:f[f.length-1]||0,long:window.__prof.long,raf:window.__prof.raf,timers:window.__prof.timers,anim:document.getAnimations().length,nodes:document.getElementsByTagName('*').length,cv:[...document.querySelectorAll('canvas')].filter(c=>c.offsetWidth).map(c=>c.id||c.className+':'+c.width+'x'+c.height)};});
  const d=k=>((b[k]-a[k])/el*1000).toFixed(0);
  console.log(`\n== ${label} (${el.toFixed(1)}s) fps=${o.fps.toFixed(1)} p95frame=${o.p95.toFixed(0)}ms max=${o.max.toFixed(0)}ms longtasks=${o.long.length}${o.long.length?' ['+o.long.slice(0,8).join(',')+']':''}`);
  console.log(`   per second: task ${d('TaskDuration')}ms script ${d('ScriptDuration')}ms layout ${d('LayoutDuration')}ms style ${d('RecalcStyleDuration')}ms | running CSS animations ${o.anim} | DOM ${o.nodes} | canvases ${o.cv.join(' ')}`);
  const rows=Object.entries(o.raf).map(([k,v])=>[k,v.n/el,v.ms/el,v.ms/v.n,v.max]).sort((x,y)=>y[2]-x[2]).slice(0,7);
  rows.forEach(r=>console.log(`   rAF ${r[0].padEnd(28)} ${r[1].toFixed(0).padStart(3)}/s  ${r[2].toFixed(0).padStart(4)} ms/s  avg ${r[3].toFixed(2)}ms max ${r[4].toFixed(1)}ms`));
  Object.entries(o.timers).map(([k,v])=>[k,v.every,v.n/el,v.ms/el,v.ms/v.n,v.max]).sort((x,y)=>y[3]-x[3]).slice(0,5).forEach(r=>console.log(`   timer ${r[0].padEnd(26)} every ${r[1]}ms ${r[2].toFixed(1)}/s ${r[3].toFixed(0).padStart(4)} ms/s avg ${r[4].toFixed(2)}ms max ${r[5].toFixed(1)}ms`));
 };
 console.log('preset',preset,W+'x'+H,'hidden:',hide.join(' ')||'(none)');
 if(process.env.PROFILE){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:500});await cdp.send('Profiler.start');await page.waitForTimeout(4000);const pr=(await cdp.send('Profiler.stop')).profile;const self={};const byId={};pr.nodes.forEach(n=>byId[n.id]=n);const dt=pr.timeDeltas;pr.samples.forEach((id,i)=>{const n=byId[id];const k=n.callFrame.functionName+' '+(n.callFrame.url||'').split('/').pop()+':'+n.callFrame.lineNumber;self[k]=(self[k]||0)+dt[i]/1000;});const tot=Object.values(self).reduce((a,b)=>a+b,0);console.log('PROFILE total sampled ms',tot.toFixed(0));Object.entries(self).sort((a,b)=>b[1]-a[1]).slice(0,14).forEach(([k,v])=>console.log('  '+v.toFixed(0).padStart(6)+' ms  '+k));}
 if(!process.env.SKIP_IDLE) await run('idle '+(process.env.DUR||6)+'s',(process.env.DUR||6)*1000);
 if(process.env.LIST_ANIM){const l=await page.evaluate(()=>document.getAnimations().map(a=>{const e=a.effect&&a.effect.target;return (a.animationName||a.transitionProperty||'?')+' on '+(e?((e.id?'#'+e.id:'')+(e.className&&e.className.baseVal===undefined?'.'+String(e.className).split(' ').slice(0,2).join('.'):e.tagName)):'?')+' '+(a.effect&&a.effect.getTiming?(a.effect.getTiming().iterations):'')}));const c={};l.forEach(x=>c[x]=(c[x]||0)+1);console.log(Object.entries(c).map(([k,v])=>v+' x '+k).join('\n'));}
 if(!process.env.SKIP_HOVER) await run('mouse over hand and board 6s',0,async()=>{for(let i=0;i<60;i++){await page.mouse.move(200+i*18,H-60-(i%5)*20);await page.waitForTimeout(40);}for(let i=0;i<60;i++){await page.mouse.move(300+i*15,300+(i%7)*30);await page.waitForTimeout(40);}});
 if(errs.length) console.log('page errors:',errs.slice(0,3));
 await ctx.close();
})().catch(e=>{console.error(e);process.exit(1)});
