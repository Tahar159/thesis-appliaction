/* Scene engine: SIR (Scene Integrated Representation), geometry solver, renderer, quality checks.
   No language model is used in this file; everything here is deterministic.
   Stage: 48 x 27 grid cells, origin top-left, y grows downward. 1 cell = 20 px. Snap step = 0.25 cell. */
const Engine = (() => {
const W = 48, H = 27, U = 20, STEP = 0.25;
const TYPES = ['axes','curve','point','tangent','area','riemann','bars','circle','rect','polygon','line','link','text'];
const RELATIONS = ['left_of','right_of','above','below','inside','connected','on','aligned_h','aligned_v'];
const ACTIONS = ['appear','draw','fade','tween','drive','highlight','sort'];
const THEMES = {
  board: {bg:'#15191c', fg:'#f2f0e9', grid:'#ffffff12', colors:['#7cc7dd','#e8615a','#f0b04f','#a883c9','#8fcf7a','#f2f0e9']},
  paper: {bg:'#ffffff', fg:'#1b2226', grid:'#00455f14', colors:['#006a94','#d1422f','#d98200','#7a4fa3','#2f8a4c','#1b2226']},
  blueprint: {bg:'#063f5c', fg:'#f4fbff', grid:'#ffffff18', colors:['#9fe0ff','#ffd166','#ff8a73','#c9b6ff','#a6f0c0','#f4fbff']}
};
const CPK = {H:'#e9edef',C:'#6d757a',N:'#3f63e0',O:'#e03b2f',S:'#e3c229',P:'#ee8a1d',F:'#58c46a',Cl:'#3fb64f',Br:'#9b3a22',Na:'#8f5fd6'};

/* ---------- safe maths expressions (no eval) ---------- */
const FN = {sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,exp:Math.exp,ln:Math.log,log:Math.log,sqrt:Math.sqrt,abs:Math.abs,floor:Math.floor,min:Math.min,max:Math.max,pow:Math.pow,sign:Math.sign};
const cache = new Map();
function compile(src) {
  src = String(src);
  if (cache.has(src)) return cache.get(src);
  const tk = src.replace(/\*\*/g,'^').match(/\d+\.?\d*(?:e[-+]?\d+)?|\.\d+|[a-z]+|\S/gi) || [];
  let i = 0;
  const need = c => { if (tk[i++] !== c) throw Error(`expected "${c}" in "${src}"`); };
  const add = () => { let a = mul(); while (tk[i]==='+'||tk[i]==='-') { const o=tk[i++], l=a, r=mul(); a = o==='+' ? v=>l(v)+r(v) : v=>l(v)-r(v); } return a; };
  const mul = () => { let a = un(); for (;;) {
      const o = tk[i];
      if (o==='*'||o==='/') { i++; const l=a, r=un(); a = o==='*' ? v=>l(v)*r(v) : v=>l(v)/r(v); }
      else if (o && /^[a-z(]/i.test(o)) { const l=a, r=pow(); a = v=>l(v)*r(v); }
      else return a; } };
  const un = () => { if (tk[i]==='-') { i++; const a=un(); return v=>-a(v); } if (tk[i]==='+') { i++; return un(); } return pow(); };
  const pow = () => { const a = atom(); if (tk[i]==='^') { i++; const b=un(); return v=>Math.pow(a(v),b(v)); } return a; };
  const atom = () => {
    const k = tk[i++];
    if (k === undefined) throw Error(`"${src}" ends too early`);
    if (k === '(') { const a=add(); need(')'); return a; }
    if (/^[\d.]/.test(k)) { const n=parseFloat(k); return () => n; }
    if (k==='x'||k==='t') return v => v;
    if (k==='pi') return () => Math.PI;
    if (k==='e') return () => Math.E;
    if (Object.hasOwn(FN,k)) { need('('); const args=[add()]; while (tk[i]===',') { i++; args.push(add()); } need(')'); return v => FN[k](...args.map(a=>a(v))); }
    throw Error(`unknown symbol "${k}" in "${src}"`);
  };
  const f = add();
  if (i < tk.length) throw Error(`unexpected "${tk[i]}" in "${src}"`);
  cache.set(src, f); return f;
}

/* ---------- normalise anything an agent or a person writes into a valid SIR ---------- */
const NUM = ['x','y','w','h','cx','cy','r','x1','y1','x2','y2','xmin','xmax','ymin','ymax','from_x','to_x','at','len','a','b','n','size','dx','dy','order'];
const STR = ['expr','curve','axes','from','to','style','text','anchor','element','align'];
const okId = s => typeof s === 'string' && /^[A-Za-z]\w{0,40}$/.test(s);
function normGeo(p) {
  const o = {};
  if (!p || typeof p !== 'object') return o;
  for (const k of NUM) if (p[k] !== undefined && p[k] !== null && p[k] !== '' && Number.isFinite(+p[k])) o[k] = +p[k];
  for (const k of STR) if (p[k] !== undefined && p[k] !== null) o[k] = String(p[k]).slice(0,160);
  if (Array.isArray(p.values)) o.values = p.values.map(Number).filter(v=>Number.isFinite(v)&&v>=0).slice(0,24);
  if (Array.isArray(p.points)) o.points = p.points.filter(q=>Array.isArray(q)&&q.length===2).map(q=>q.map(Number)).filter(q=>q.every(Number.isFinite)).slice(0,40);
  return o;
}
function normEvent(e) {
  if (!e || !ACTIONS.includes(e.action) || !okId(e.target)) return null;
  const o = {action:e.action, target:e.target, start:Math.max(0,Math.min(120,+e.start||0)), dur:Math.max(.05,Math.min(60,+e.dur||1))};
  if (e.action==='tween') { if (!NUM.includes(e.param) || !Number.isFinite(+e.to)) return null; o.param=e.param; o.to=+e.to; if (e.from!=null && Number.isFinite(+e.from)) o.from=+e.from; }
  if (e.action==='drive') { o.set={}; for (const k in e.set||{}) if (NUM.includes(k)) o.set[k]=String(e.set[k]).slice(0,200); if (!Object.keys(o.set).length) return null; }
  if (e.action==='sort') o.algorithm = ['bubble','selection','insertion'].includes(e.algorithm) ? e.algorithm : 'bubble';
  return o;
}
function normalize(s) {
  s = s && typeof s === 'object' ? s : {};
  const sem = s.semantic||{}, seen = new Set();
  const objects = (Array.isArray(sem.objects)?sem.objects:[]).filter(o=>o&&okId(o.id)&&TYPES.includes(o.type)&&!seen.has(o.id)&&seen.add(o.id)).slice(0,60)
    .map(o=>({id:o.id,type:o.type,label:String(o.label||o.id).slice(0,120)}));
  const relations = (Array.isArray(sem.relations)?sem.relations:[]).filter(r=>r&&RELATIONS.includes(r.type)&&okId(r.from)&&okId(r.to)).slice(0,80).map(r=>({type:r.type,from:r.from,to:r.to}));
  const geometric = {}, styles = {}, sv = s.visual||{};
  for (const o of objects) {
    if (s.geometric && Object.hasOwn(s.geometric,o.id)) geometric[o.id] = normGeo(s.geometric[o.id]);
    const v = sv.styles && Object.hasOwn(sv.styles,o.id) ? sv.styles[o.id] : null, t = {};
    if (v) { if (/^#[0-9a-f]{6}$/i.test(v.color)) t.color=v.color; if (+v.width>0) t.width=Math.min(12,+v.width); if (v.fill!=null&&Number.isFinite(+v.fill)) t.fill=Math.max(0,Math.min(1,+v.fill)); if (v.dash===true) t.dash=true; }
    if (Object.keys(t).length) styles[o.id]=t;
  }
  return {title:String(s.title||'Untitled scene').slice(0,120),
    semantic:{objects, relations, motion:String(sem.motion||'').slice(0,600)}, geometric,
    visual:{theme:Object.hasOwn(THEMES,sv.theme)?sv.theme:'board', grid:sv.grid===true, styles},
    timeline:(Array.isArray(s.timeline)?s.timeline:[]).map(normEvent).filter(Boolean).slice(0,120).sort((a,b)=>a.start-b.start)};
}
const DEFAULTS = {
  axes:{x:8,y:4,w:30,h:18,xmin:-1,xmax:5,ymin:-1,ymax:5}, curve:{}, point:{r:.4}, tangent:{len:10}, area:{}, riemann:{n:6},
  bars:{x:6,y:5,w:36,h:18,values:[]}, circle:{r:1}, rect:{w:6,h:3}, polygon:{points:[]}, line:{}, link:{style:'line',order:1}, text:{size:1.1,align:'center'}
};
const duration = s => Math.max(2, ...s.timeline.map(e=>e.start+e.dur)) + 1;

/* ---------- algorithm traces (computed, never guessed by the model) ---------- */
const traces = new Map();
function trace(values, algo) {
  const key = algo+values.join(); if (traces.has(key)) return traces.get(key);
  const a=[...values], f=[], done=new Set(), n=a.length;
  const push=(type,i,j)=>f.push({type,i,j,arr:[...a],done:new Set(done)});
  const swap=(i,j)=>{push('swap',i,j);[a[i],a[j]]=[a[j],a[i]];};
  if (algo==='selection') for (let i=0;i<n;i++) { let m=i; for (let j=i+1;j<n;j++) { push('cmp',m,j); if (a[j]<a[m]) m=j; } if (m!==i) swap(i,m); done.add(i); }
  else if (algo==='insertion') { for (let i=1;i<n;i++) for (let j=i;j>0;j--) { push('cmp',j-1,j); if (a[j-1]<=a[j]) break; swap(j-1,j); } }
  else for (let i=0;i<n;i++) { let s=false; for (let j=0;j<n-1-i;j++) { push('cmp',j,j+1); if (a[j]>a[j+1]) { swap(j,j+1); s=true; } } done.add(n-1-i); if (!s) break; }
  for (let i=0;i<n;i++) done.add(i);
  push('end',-1,-1); traces.set(key,f); return f;
}

/* ---------- scene state at time t ---------- */
const ease = k => k*k*(3-2*k);
function stateAt(s, t) {
  const st = {};
  for (const o of s.semantic.objects) st[o.id] = {id:o.id,type:o.type,label:o.label,p:{...DEFAULTS[o.type],...(s.geometric[o.id]||{})},o:1,prog:1,glow:0,missing:!s.geometric[o.id]};
  const intro = new Set();
  for (const e of s.timeline) if ((e.action==='appear'||e.action==='draw') && st[e.target] && !intro.has(e.target)) { intro.add(e.target); st[e.target].o=0; }
  for (const e of s.timeline) {
    const q = st[e.target]; if (!q || t < e.start) continue;
    const k = Math.min(1,(t-e.start)/e.dur);
    if (e.action==='appear') { q.o=ease(k); q.prog=1; }
    else if (e.action==='draw') { q.o=1; q.prog=ease(k); }
    else if (e.action==='fade') q.o=1-ease(k);
    else if (e.action==='tween') { const f=e.from??q.p[e.param]??0; q.p[e.param]=f+(e.to-f)*ease(k); }
    else if (e.action==='drive') for (const key in e.set) { try { const v=compile(e.set[key])(Math.min(t-e.start,e.dur)); if (Number.isFinite(v)) q.p[key]=v; } catch {} }
    else if (e.action==='highlight') q.glow = k<1 ? Math.sin(Math.PI*k) : 0;
    else if (e.action==='sort' && q.p.values?.length) { const f=trace(q.p.values,e.algorithm), z=k*(f.length-1), i=Math.min(f.length-1,Math.floor(z)); q.frame=f[i]; q.fk=ease(z-i); }
  }
  return st;
}

/* ---------- geometry ---------- */
const exprOf = (st,q) => q.p.expr ?? st[q.p.curve]?.p.expr;
const axesOf = (st,q) => { const a=st[q.p.axes ?? st[q.p.curve]?.p.axes]; return a?.type==='axes' ? a : null; };
const toStage = (a,x,y) => [a.x+(x-a.xmin)/(a.xmax-a.xmin)*a.w, a.y+a.h-(y-a.ymin)/(a.ymax-a.ymin)*a.h];
const slope = (f,x) => (f(x+1e-4)-f(x-1e-4))/2e-4;
function fnOf(st,q) { try { return compile(exprOf(st,q)); } catch { return null; } }
function center(st,id,depth=0) {
  const q=st[id]; if (!q||depth>4) return null; const p=q.p;
  switch (q.type) {
    case 'circle': return [p.cx,p.cy];
    case 'axes': case 'rect': case 'bars': return [p.x+p.w/2,p.y+p.h/2];
    case 'point': case 'tangent': { const a=axesOf(st,q); const X=q.type==='point'?p.x:p.at;
      if (!a) return [p.cx??p.x,p.cy??p.y]; const f=fnOf(st,q), y=f?f(X):p.y; return toStage(a.p,X,y); }
    case 'text': { if (p.anchor && st[p.anchor]) { const c=center(st,p.anchor,depth+1); return c&&[c[0]+(p.dx||0),c[1]+(p.dy??-2)]; } return [p.x,p.y]; }
    case 'line': return [(p.x1+p.x2)/2,(p.y1+p.y2)/2];
    case 'link': { const a=center(st,p.from,depth+1),b=center(st,p.to,depth+1); return a&&b&&[(a[0]+b[0])/2,(a[1]+b[1])/2]; }
    case 'polygon': { const n=p.points.length; return n?[p.points.reduce((s,q)=>s+q[0],0)/n+(p.dx||0),p.points.reduce((s,q)=>s+q[1],0)/n+(p.dy||0)]:null; }
    default: { const a=axesOf(st,q); return a&&[a.p.x+a.p.w/2,a.p.y+a.p.h/2]; }
  }
}
let mctx=null;
const FONT = px => `500 ${px}px "IBM Plex Sans","Noto Sans SC",system-ui,sans-serif`;
function textWidth(str,size) { if (typeof document!=='undefined') { mctx??=document.createElement('canvas').getContext('2d'); mctx.font=FONT(100); return mctx.measureText(str).width/100*size; } return [...str].length*size*.55; }
function fillText(st,str) {
  return String(str??'').replace(/\{(\w+)\.(\w+)\}/g,(m,id,k)=>{ const q=st[id]; if (!q) return m; let v=q.p[k];
    const f=['tangent','point','riemann','area'].includes(q.type)&&fnOf(st,q);
    if (f&&k==='slope') v=slope(f,q.p.at); if (f&&k==='y') v=f(q.p.x??q.p.at);
    if (f&&k==='value') { const n=q.type==='area'?400:Math.max(1,Math.round(q.p.n)), d=(q.p.b-q.p.a)/n; v=0; for (let i=0;i<n;i++) v+=f(q.p.a+(i+(q.type==='area'?.5:0))*d)*d; }
    if (k==='n') v=Math.round(v); return Number.isFinite(v)?String(+v.toFixed(2)):m; });
}
/* bounding box [x0,y0,x1,y1] in cells, or null if the element cannot be placed */
function bbox(st,id) {
  const q=st[id]; if (!q||q.missing) return null; const p=q.p; let b;
  const c = () => center(st,id);
  switch (q.type) {
    case 'axes': b=[p.x,p.y,p.x+p.w,p.y+p.h]; break;
    case 'rect': case 'bars': b=[p.x,p.y,p.x+p.w,p.y+p.h]; break;
    case 'circle': b=[p.cx-p.r,p.cy-p.r,p.cx+p.r,p.cy+p.r]; break;
    case 'point': { const k=c(); b=k&&[k[0]-p.r,k[1]-p.r,k[0]+p.r,k[1]+p.r]; break; }
    case 'line': b=[Math.min(p.x1,p.x2),Math.min(p.y1,p.y2),Math.max(p.x1,p.x2),Math.max(p.y1,p.y2)]; break;
    case 'link': { const A=center(st,p.from),B=center(st,p.to); b=A&&B&&[Math.min(A[0],B[0]),Math.min(A[1],B[1]),Math.max(A[0],B[0]),Math.max(A[1],B[1])]; break; }
    case 'polygon': { const X=p.points.map(v=>v[0]+(p.dx||0)),Y=p.points.map(v=>v[1]+(p.dy||0)); b=X.length>2&&[Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)]; break; }
    case 'text': { const k=c(); if (!k) return null; const w=textWidth(fillText(st,p.text??q.label),p.size), x=p.align==='left'?k[0]:p.align==='right'?k[0]-w:k[0]-w/2; b=[x,k[1]-p.size*.6,x+w,k[1]+p.size*.6]; break; }
    default: { const a=axesOf(st,q); b=a&&[a.p.x,a.p.y,a.p.x+a.p.w,a.p.y+a.p.h]; }
  }
  return b && b.every(Number.isFinite) ? b : null;
}
const overlap=(a,b,m=.1)=>a[0]<b[2]-m&&b[0]<a[2]-m&&a[1]<b[3]-m&&b[1]<a[3]-m;
const inStage=(b,m=.05)=>b[0]>=-m&&b[1]>=-m&&b[2]<=W+m&&b[3]<=H+m;

/* ---------- quality checks: every check is pass/fail, score = passed / total ---------- */
const SOLID=new Set(['axes','bars','circle','rect']);
const POS={axes:['x','y','w','h'],rect:['x','y','w','h'],bars:['x','y','w','h'],circle:['cx','cy'],line:['x1','y1','x2','y2'],text:['x','y','dx','dy']};
function evaluate(s) {
  const st=stateAt(s,1e6), base=stateAt({...s,timeline:[]},0), D=duration(s), ids=s.semantic.objects.map(o=>o.id);
  const tot={loc:0,lay:0,sem:0}, ok={loc:0,lay:0,sem:0}, issues=[];
  const chk=(m,pass,layer,id,msg)=>{ tot[m]++; if (pass) ok[m]++; else issues.push({metric:m,layer,id,msg}); };
  const samples=Array.from({length:25},(_,i)=>stateAt(s,D*i/24));
  const moving=new Set(s.timeline.filter(e=>e.action==='tween'||e.action==='drive').map(e=>e.target));
  if (!ids.length) chk('sem',false,'semantic','scene','the scene has no objects');
  for (const o of s.semantic.objects) {
    const q=base[o.id], b=bbox(base,o.id);
    chk('sem',!q.missing,'geometric',o.id,'has no geometry');
    if (q.missing) continue;
    chk('loc',!!b,'geometric',o.id,'cannot be placed: a coordinate or a reference (axes, curve, anchor, from, to) is missing or wrong');
    if (!b) continue;
    chk('loc',inStage(b),'geometric',o.id,`leaves the stage: box ${b.map(v=>+v.toFixed(1)).join(', ')} must stay inside 0, 0, ${W}, ${H}`);
    if (POS[o.type]) chk('loc',POS[o.type].every(k=>q.p[k]===undefined||Math.abs(q.p[k]/STEP-Math.round(q.p[k]/STEP))<.01),'geometric',o.id,`is not aligned to the ${STEP}-cell grid`);
    if (['curve','point','tangent','area','riemann'].includes(o.type)&&(o.type!=='point'||exprOf(base,q)!==undefined)) {
      const a=axesOf(base,q), f=fnOf(base,q); let good=!!(a&&f), vis=false;
      if (good) { const L=o.type==='curve'?(q.p.from_x??a.p.xmin):a.p.xmin, R=o.type==='curve'?(q.p.to_x??a.p.xmax):a.p.xmax; let fin=0; for (let i=0;i<=40;i++) { const y=f(L+(R-L)*i/40); if (Number.isFinite(y)) { fin++; if (y>=a.p.ymin&&y<=a.p.ymax) vis=true; } } good=fin>20; }
      chk('loc',good,'geometric',o.id,'its function cannot be evaluated on the axes');
      if (good) chk('loc',vis,'geometric',o.id,'its function never enters the visible range of the axes');
    }
    if (moving.has(o.id)) chk('loc',samples.every(z=>{const k=bbox(z,o.id);return k&&inStage(k,.3);}),'timeline',o.id,'leaves the stage during the animation');
    chk('sem',samples.some(z=>z[o.id].o>.5),'timeline',o.id,'is never visible');
  }
  for (const e of s.timeline) {
    chk('sem',!!base[e.target],'timeline',e.target,`is animated ("${e.action}") but does not exist`);
    if (e.action==='drive') for (const k in e.set) { let g=true; try { g=Number.isFinite(compile(e.set[k])(0.5)); } catch { g=false; } chk('loc',g,'timeline',e.target,`has an invalid motion formula for ${k}`); }
  }
  for (const r of s.semantic.relations) {
    const A=base[r.from],B=base[r.to]; let pass=false;
    if (A&&B&&!A.missing&&!B.missing) pass=related(base,r);
    chk('sem',pass,A&&B?'geometric':'semantic',r.from,`relation "${r.from} ${r.type} ${r.to}" does not hold`);
  }
  for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) {
    const a=st[ids[i]],b=st[ids[j]], ta=a.type==='text',tb=b.type==='text';
    if (!(ta&&tb)&&!(SOLID.has(a.type)&&SOLID.has(b.type))&&!(ta&&SOLID.has(b.type)||tb&&SOLID.has(a.type))) continue;
    if (tied(s,a,b)) continue;
    if ((ta&&b.type==='axes')||(tb&&a.type==='axes')) continue;
    const ba=bbox(base,a.id),bb=bbox(base,b.id); if (!ba||!bb) continue;
    const shown=samples.filter(z=>z[a.id].o>.3&&z[b.id].o>.3);
    chk('lay',!shown.some(z=>{const u=bbox(z,a.id),v=bbox(z,b.id);return u&&v&&overlap(u,v);}),'geometric',a.id,`overlaps "${b.id}"`);
  }
  const sc=m=>tot[m]?ok[m]/tot[m]:1;
  return {loc:sc('loc'),lay:sc('lay'),sem:sc('sem'),tot,ok,issues};
}
function tied(s,a,b) {
  if (a.p.anchor===b.id||b.p.anchor===a.id) return true;
  if (s.semantic.relations.some(r=>(r.from===a.id&&r.to===b.id||r.from===b.id&&r.to===a.id)&&(r.type==='inside'||r.type==='on'))) return true;
  return false;
}
function related(st,r) {
  const A=st[r.from],B=st[r.to],a=center(st,r.from),b=center(st,r.to),ba=bbox(st,r.from),bb=bbox(st,r.to); if (!a||!b||!ba||!bb) return false;
  switch (r.type) {
    case 'left_of': return a[0]<b[0]; case 'right_of': return a[0]>b[0];
    case 'above': return a[1]<b[1]; case 'below': return a[1]>b[1];
    case 'aligned_h': return Math.abs(a[1]-b[1])<=.5; case 'aligned_v': return Math.abs(a[0]-b[0])<=.5;
    case 'inside': return ba[0]>=bb[0]-.5&&ba[1]>=bb[1]-.5&&ba[2]<=bb[2]+.5&&ba[3]<=bb[3]+.5;
    case 'connected': return Object.values(st).some(q=>q.type==='link'&&(q.p.from===r.from&&q.p.to===r.to||q.p.from===r.to&&q.p.to===r.from))
      ||A.type==='link'&&(A.p.from===r.to||A.p.to===r.to)||B.type==='link'&&(B.p.from===r.from||B.p.to===r.from)||A.p.anchor===r.to||B.p.anchor===r.from
      ||[A,B].some(q=>q.type==='line')&&overlap([ba[0]-.5,ba[1]-.5,ba[2]+.5,ba[3]+.5],bb,0);
    case 'on': return A.p.axes===B.id||A.p.curve===B.id||A.p.anchor===B.id||(exprOf(st,A)!==undefined&&exprOf(st,A)===exprOf(st,B))||axesOf(st,A)===B&&!!B
      ||a[0]>=bb[0]-.5&&a[0]<=bb[2]+.5&&ba[3]>=bb[1]-.5&&ba[1]<=bb[3]+.5;
  }
  return false;
}

/* ---------- parameter fine-tuning: snap to grid, pull into stage, move labels off other elements ---------- */
function tune(s0) {
  const s=structuredClone(s0), fixes=[]; const snap=v=>Math.round(v/STEP)*STEP;
  const base=()=>stateAt({...s,timeline:[]},0);
  for (const o of s.semantic.objects) { const g=s.geometric[o.id]; if (!g||!POS[o.type]) continue; let ch=false; for (const k of POS[o.type]) if (g[k]!==undefined&&Math.abs(snap(g[k])-g[k])>1e-9) { g[k]=snap(g[k]); ch=true; } if (ch) fixes.push(`${o.id}: snapped to grid`); }
  for (const o of s.semantic.objects) {
    const g=s.geometric[o.id]; if (!g) continue; let b=bbox(base(),o.id); if (!b||inStage(b)) continue;
    if (b[2]-b[0]>W-2||b[3]-b[1]>H-2) { const k=Math.min((W-2)/(b[2]-b[0]),(H-2)/(b[3]-b[1])); if (['axes','rect','bars'].includes(o.type)) { g.w=Math.floor((g.w??DEFAULTS[o.type].w)*k/STEP)*STEP; g.h=Math.floor((g.h??DEFAULTS[o.type].h)*k/STEP)*STEP; } else if (o.type==='text') g.size=(g.size??1.1)*k; else if (o.type==='circle') g.r*=k; b=bbox(base(),o.id); }
    const dx=snap(b[0]<0?Math.ceil((.5-b[0])/STEP)*STEP:b[2]>W?Math.floor((W-.5-b[2])/STEP)*STEP:0), dy=snap(b[1]<0?Math.ceil((.5-b[1])/STEP)*STEP:b[3]>H?Math.floor((H-.5-b[3])/STEP)*STEP:0);
    if (shift(s,o,dx,dy)) fixes.push(`${o.id}: moved inside the stage`);
  }
  const ids=s.semantic.objects.map(o=>o.id);
  for (const o of s.semantic.objects.filter(o=>o.type==='text'&&s.geometric[o.id])) {
    const st=base(), me=bbox(st,o.id); if (!me) continue;
    const others=ids.filter(i=>i!==o.id&&(st[i].type==='text'||SOLID.has(st[i].type)&&st[i].type!=='axes')&&!tied(s,st[o.id],st[i])).map(i=>bbox(st,i)).filter(Boolean);
    const free=(x,y)=>{const b=[me[0]+x,me[1]+y,me[2]+x,me[3]+y];return inStage(b)&&!others.some(v=>overlap(b,v,0));};
    if (free(0,0)||!others.some(v=>overlap(me,v))) continue;
    search: for (let r=.5;r<=10;r+=.5) for (let k=0;k<16;k++) { const x=snap(r*Math.cos(k*Math.PI/8-Math.PI/2)),y=snap(r*Math.sin(k*Math.PI/8-Math.PI/2)); if (free(x,y)) { shift(s,o,x,y); fixes.push(`${o.id}: moved off another element`); break search; } }
  }
  return {sir:s,fixes};
}
function shift(s,o,dx,dy) {
  const g=s.geometric[o.id]; if (!g||(!dx&&!dy)) return false; const d=DEFAULTS[o.type], mv=(k,v)=>{g[k]=(g[k]??d[k]??0)+v;};
  if (o.type==='text'&&g.anchor) { g.dx=(g.dx??0)+dx; g.dy=(g.dy??-2)+dy; }
  else if (['axes','rect','bars','text'].includes(o.type)) { mv('x',dx); mv('y',dy); }
  else if (o.type==='circle') { mv('cx',dx); mv('cy',dy); }
  else if (o.type==='line') { mv('x1',dx); mv('x2',dx); mv('y1',dy); mv('y2',dy); }
  else if (o.type==='polygon') g.points=g.points.map(p=>[p[0]+dx,p[1]+dy]);
  else return false;
  return true;
}

/* ---------- renderer ---------- */
function render(ctx,s,t,opt={}) {
  const th=THEMES[s.visual.theme], st=stateAt(s,t), k=ctx.canvas.width/W;
  ctx.setTransform(k,0,0,k,0,0); ctx.globalAlpha=1; ctx.fillStyle=th.bg; ctx.fillRect(0,0,W,H);
  if (opt.grid) { ctx.lineWidth=.05; ctx.strokeStyle=th.grid; ctx.beginPath(); for (let x=0;x<=W;x++) { ctx.moveTo(x,0); ctx.lineTo(x,H); } for (let y=0;y<=H;y++) { ctx.moveTo(0,y); ctx.lineTo(W,y); } ctx.stroke(); }
  ctx.lineCap='round'; ctx.lineJoin='round';
  const write=(str,x,y,size,color,align='center')=>{ ctx.save(); ctx.translate(x,y); ctx.scale(size/40,size/40); ctx.font=FONT(40); ctx.textAlign=align; ctx.textBaseline='middle'; ctx.fillStyle=color; ctx.fillText(str,0,2); ctx.restore(); };
  const Z={axes:0,area:1,riemann:1,rect:2,polygon:2,bars:2,curve:3,link:3,line:3,tangent:4,circle:5,point:6,text:7};
  const list=s.semantic.objects.map((o,i)=>({q:st[o.id],i})).filter(v=>v.q.o>.001&&bbox(st,v.q.id)).sort((a,b)=>Z[a.q.type]-Z[b.q.type]||a.i-b.i);
  for (const {q,i} of list) {
    const p=q.p, v=s.visual.styles[q.id]||{}, plain=q.type==='text'||q.type==='axes'||q.type==='link'||q.type==='line';
    const col=v.color||(p.element&&CPK[p.element])||(plain?th.fg:th.colors[i%5]), lw=(v.width||(q.type==='axes'?2:3))/U;
    ctx.save(); ctx.globalAlpha=q.o; ctx.strokeStyle=col; ctx.fillStyle=col; ctx.lineWidth=lw*(1+q.glow*.8);
    if (q.glow>.01) { ctx.shadowColor=col; ctx.shadowBlur=24*q.glow*k/U; }
    if (v.dash) ctx.setLineDash([.5,.5]);
    const a=axesOf(st,q), f=a&&fnOf(st,q);
    const clip=()=>{ ctx.beginPath(); ctx.rect(a.p.x,a.p.y,a.p.w,a.p.h); ctx.clip(); };
    const plot=(L,R)=>{ let on=false; for (let n=0;n<=240;n++) { const x=L+(R-L)*n/240,y=f(x); if (!Number.isFinite(y)) { on=false; continue; } const [X,Y]=toStage(a.p,x,Math.max(a.p.ymin-9*(a.p.ymax-a.p.ymin),Math.min(a.p.ymax+9*(a.p.ymax-a.p.ymin),y))); on?ctx.lineTo(X,Y):ctx.moveTo(X,Y); on=true; } };
    switch (q.type) {
      case 'axes': drawAxes(ctx,p,q.prog,col,write,lw); break;
      case 'curve': if (f) { clip(); ctx.beginPath(); const L=p.from_x??a.p.xmin,R=p.to_x??a.p.xmax; plot(L,L+(R-L)*q.prog); ctx.stroke(); } break;
      case 'area': if (f) { clip(); const B=p.a+(p.b-p.a)*q.prog; ctx.beginPath(); plot(p.a,B); ctx.lineTo(...toStage(a.p,B,0)); ctx.lineTo(...toStage(a.p,p.a,0)); ctx.closePath(); ctx.globalAlpha*=v.fill??.35; ctx.fill(); } break;
      case 'riemann': if (f) { clip(); const n=Math.max(1,Math.min(200,Math.round(p.n))),d=(p.b-p.a)/n; for (let j=0;j<n*q.prog;j++) { const x=p.a+j*d,[X,Y]=toStage(a.p,x,f(x)),[X2,Y0]=toStage(a.p,x+d,0); ctx.globalAlpha=q.o*(v.fill??.55); ctx.fillRect(X,Math.min(Y,Y0),X2-X,Math.abs(Y0-Y)); ctx.globalAlpha=q.o; ctx.lineWidth=Math.min(lw*.6,(X2-X)/6); ctx.strokeRect(X,Math.min(Y,Y0),X2-X,Math.abs(Y0-Y)); } } break;
      case 'tangent': if (f) { clip(); const m=slope(f,p.at),[cx,cy]=toStage(a.p,p.at,f(p.at)),sx=a.p.w/(a.p.xmax-a.p.xmin),sy=a.p.h/(a.p.ymax-a.p.ymin); let dx=sx,dy=-m*sy; const z=Math.hypot(dx,dy)||1,l=p.len/2*q.prog; dx*=l/z; dy*=l/z; ctx.beginPath(); ctx.moveTo(cx-dx,cy-dy); ctx.lineTo(cx+dx,cy+dy); ctx.stroke(); } break;
      case 'point': { const c=center(st,q.id); disc(c[0],c[1],p.r*(1+q.glow*.4)*Math.max(.01,q.prog)); ctx.fill(); break; }
      case 'bars': drawBars(q,col,v); break;
      case 'circle': { disc(p.cx,p.cy,p.r*(1+q.glow*.12)*Math.max(.01,q.prog)); if (p.element) { const g=ctx.createRadialGradient(p.cx-p.r*.35,p.cy-p.r*.4,p.r*.1,p.cx,p.cy,p.r*1.05); g.addColorStop(0,mix(col,'#ffffff',.45)); g.addColorStop(1,mix(col,'#000000',.25)); ctx.fillStyle=g; ctx.fill(); } else { ctx.globalAlpha=q.o*(v.fill??1); ctx.fill(); ctx.globalAlpha=q.o; if ((v.fill??1)<1) ctx.stroke(); }
        ctx.shadowBlur=0; const L=p.element||p.text; if (L) write(L,p.cx,p.cy,Math.min(p.r*1.05,1.8*p.r/Math.max(.6,textWidth(L,1))),(v.fill??1)>.5?contrast(col):th.fg); break; }
      case 'rect': ctx.beginPath(); ctx.rect(p.x,p.y,p.w*q.prog,p.h); ctx.globalAlpha=q.o*(v.fill??.2); ctx.fill(); ctx.globalAlpha=q.o; ctx.stroke(); if (p.text) write(p.text,p.x+p.w/2,p.y+p.h/2,Math.min(p.h*.5,1.2,(p.w-.6)/Math.max(.1,textWidth(p.text,1))),(v.fill??.2)>.5?contrast(col):th.fg); break;
      case 'polygon': ctx.beginPath(); p.points.forEach((z,n)=>ctx[n?'lineTo':'moveTo'](z[0]+(p.dx||0),z[1]+(p.dy||0))); ctx.closePath(); ctx.globalAlpha=q.o*(v.fill??.2)*q.prog; ctx.fill(); ctx.globalAlpha=q.o; { const per=p.points.reduce((s,z,n)=>{const w=p.points[(n+1)%p.points.length];return s+Math.hypot(w[0]-z[0],w[1]-z[1]);},0); if (q.prog<1) ctx.setLineDash([per*q.prog,per]); } ctx.stroke(); break;
      case 'line': seg([p.x1,p.y1],[p.x1+(p.x2-p.x1)*q.prog,p.y1+(p.y2-p.y1)*q.prog],p.style,p.order); break;
      case 'link': { const A=center(st,p.from),B=center(st,p.to); const D=Math.hypot(B[0]-A[0],B[1]-A[1])||1, ra=(st[p.from].p.r||0), rb=(st[p.to].p.r||0), ux=(B[0]-A[0])/D,uy=(B[1]-A[1])/D; const a0=p.style==='arrow'?[A[0]+ux*(ra+.2),A[1]+uy*(ra+.2)]:A, b0=p.style==='arrow'?[B[0]-ux*(rb+.2),B[1]-uy*(rb+.2)]:B; seg(a0,[a0[0]+(b0[0]-a0[0])*q.prog,a0[1]+(b0[1]-a0[1])*q.prog],p.style,p.order); break; }
      case 'text': { const c=center(st,q.id); const str=fillText(st,p.text??q.label); write(q.prog<1?[...str].slice(0,Math.ceil([...str].length*q.prog)).join(''):str,c[0],c[1],p.size,col,p.align); break; }
    }
    ctx.restore();
  }
  if (opt.selected) { const b=bbox(st,opt.selected); if (b) { ctx.lineWidth=.1; ctx.strokeStyle='#e0115f'; ctx.setLineDash([.4,.3]); ctx.strokeRect(b[0]-.3,b[1]-.3,b[2]-b[0]+.6,b[3]-b[1]+.6); ctx.setLineDash([]); } }
  return st;
  function disc(x,y,r) { ctx.beginPath(); ctx.arc(x,y,Math.max(.001,r),0,7); }
  function seg(A,B,style,order) {
    const d=Math.hypot(B[0]-A[0],B[1]-A[1]); if (d<.01) return; const ux=(B[0]-A[0])/d,uy=(B[1]-A[1])/d;
    ctx.beginPath();
    if (style==='spring') { const n=24; ctx.moveTo(...A); for (let j=1;j<n;j++) { const m=d*(.08+.84*j/n),w=j===1||j===n-1?0:(j%2?.6:-.6); ctx.lineTo(A[0]+ux*m-uy*w,A[1]+uy*m+ux*w); } ctx.lineTo(...B); ctx.stroke(); return; }
    const n=Math.max(1,Math.min(3,Math.round(order||1)));
    for (let j=0;j<n;j++) { const w=(j-(n-1)/2)*.4; ctx.moveTo(A[0]-uy*w,A[1]+ux*w); ctx.lineTo(B[0]-uy*w,B[1]+ux*w); }
    ctx.stroke();
    if (style==='arrow') { ctx.setLineDash([]); const z=.9; ctx.beginPath(); ctx.moveTo(B[0]+ux*.1,B[1]+uy*.1); ctx.lineTo(B[0]-ux*z-uy*z*.45,B[1]-uy*z+ux*z*.45); ctx.lineTo(B[0]-ux*z+uy*z*.45,B[1]-uy*z-ux*z*.45); ctx.closePath(); ctx.fill(); }
  }
  function drawBars(q,col,v) {
    const p=q.p, fr=q.frame, arr=fr?fr.arr:p.values, n=arr.length; if (!n) return; const mx=Math.max(...arr,1e-9), cw=p.w/n, lab=cw>1.1;
    arr.forEach((val,i)=>{ let x=i; let c=col; if (fr) { if (fr.done.has(i)) c=th.colors[4]; if (i===fr.i||i===fr.j) c=fr.type==='swap'?th.colors[1]:th.colors[2]; if (fr.type==='swap') { if (i===fr.i) x=i+(fr.j-fr.i)*q.fk; if (i===fr.j) x=i+(fr.i-fr.j)*q.fk; } }
      const h=(p.h-(lab?1.4:0))*val/mx*q.prog; ctx.fillStyle=c; ctx.fillRect(p.x+x*cw+cw*.1,p.y+p.h-(lab?1.4:0)-h,cw*.8,h); if (x!==i) { ctx.strokeStyle=th.bg; ctx.lineWidth=.12; ctx.strokeRect(p.x+x*cw+cw*.1,p.y+p.h-(lab?1.4:0)-h,cw*.8,h); } if (lab) write(String(+val.toFixed(2)),p.x+(x+.5)*cw,p.y+p.h-.5,Math.min(.95,cw*.5),th.fg); });
  }
}
function drawAxes(ctx,p,prog,col,write,lw) {
  const X0=Math.max(p.xmin,Math.min(0,p.xmax)),Y0=Math.max(p.ymin,Math.min(0,p.ymax)),[ox]=toStage(p,X0,0),[,oy]=toStage(p,0,Y0);
  const head=(x,y,a)=>{ ctx.save(); ctx.translate(x,y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-.7,-.3); ctx.lineTo(-.7,.3); ctx.fill(); ctx.restore(); };
  ctx.beginPath(); ctx.moveTo(p.x,oy); ctx.lineTo(p.x+p.w*prog,oy); ctx.moveTo(ox,p.y+p.h); ctx.lineTo(ox,p.y+p.h-p.h*prog); ctx.stroke();
  if (prog<1) return; head(p.x+p.w,oy,0); head(ox,p.y,-Math.PI/2);
  const nice=r=>{const e=10**Math.floor(Math.log10(r/6)),m=r/6/e;return (m<1.5?1:m<3.5?2:m<7.5?5:10)*e;};
  const sx=nice(p.xmax-p.xmin),sy=nice(p.ymax-p.ymin); ctx.lineWidth=lw*.7; const z=.8;
  for (let v=Math.ceil(p.xmin/sx)*sx;v<p.xmax-sx*.3;v+=sx) { if (Math.abs(v)<1e-9) continue; const [x]=toStage(p,v,0); ctx.beginPath(); ctx.moveTo(x,oy-.2); ctx.lineTo(x,oy+.2); ctx.stroke(); write(String(+v.toFixed(4)),x,oy+.95,z,col); }
  for (let v=Math.ceil(p.ymin/sy)*sy;v<p.ymax-sy*.3;v+=sy) { if (Math.abs(v)<1e-9) continue; const [,y]=toStage(p,0,v); ctx.beginPath(); ctx.moveTo(ox-.2,y); ctx.lineTo(ox+.2,y); ctx.stroke(); write(String(+v.toFixed(4)),ox-.5,y,z,col,'right'); }
}
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const mix=(a,b,k)=>{const A=rgb(a),B=rgb(b);return `rgb(${A.map((v,i)=>Math.round(v+(B[i]-v)*k)).join()})`;};
const contrast=c=>{const [r,g,b]=rgb(c);return r*.299+g*.587+b*.114>150?'#14191c':'#ffffff';};

function hit(st,x,y) {
  let best=null,area=1e9;
  for (const q of Object.values(st)) { if (q.o<.1||['curve','area','riemann'].includes(q.type)) continue; let b=bbox(st,q.id); if (!b) continue;
    if (q.type==='tangent') { const c=center(st,q.id); b=[c[0]-.8,c[1]-.8,c[0]+.8,c[1]+.8]; }
    if (q.type==='link'||q.type==='line') { const A=q.type==='link'?center(st,q.p.from):[q.p.x1,q.p.y1],B=q.type==='link'?center(st,q.p.to):[q.p.x2,q.p.y2]; const L=(B[0]-A[0])**2+(B[1]-A[1])**2||1,k=Math.max(0,Math.min(1,((x-A[0])*(B[0]-A[0])+(y-A[1])*(B[1]-A[1]))/L)); if (Math.hypot(A[0]+k*(B[0]-A[0])-x,A[1]+k*(B[1]-A[1])-y)>.6) continue; if (500<area) { best=q.id; area=500; } continue; }
    if (x<b[0]-.3||x>b[2]+.3||y<b[1]-.3||y>b[3]+.3) continue; const z=(b[2]-b[0])*(b[3]-b[1]); if (z<area) { area=z; best=q.id; } }
  return best;
}
/* drag: move an element by whole grid steps; points and tangents slide along their curve */
function dragTo(s,id,g0,dx,dy) {
  const o=s.semantic.objects.find(v=>v.id===id); if (!o) return false; s.geometric[id]=structuredClone(g0); const sn=v=>Math.round(v/STEP)*STEP;
  if (o.type==='point'||o.type==='tangent') { const st=stateAt({...s,timeline:[]},0),a=axesOf(st,st[id]); if (a) { const k=o.type==='point'?'x':'at'; s.geometric[id][k]=+Math.max(a.p.xmin,Math.min(a.p.xmax,g0[k]+dx/a.p.w*(a.p.xmax-a.p.xmin))).toFixed(2); return true; } if (g0.cx===undefined) return false; s.geometric[id].cx+=sn(dx); s.geometric[id].cy+=sn(dy); return true; }
  return shift(s,o,sn(dx),sn(dy));
}
return {W,H,U,STEP,TYPES,RELATIONS,ACTIONS,THEMES,NUM,compile,normalize,normGeo,duration,stateAt,bbox,evaluate,tune,render,hit,dragTo,trace};
})();
if (typeof module!=='undefined') module.exports=Engine;
