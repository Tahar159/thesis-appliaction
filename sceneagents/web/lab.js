/* Maths lab: the first six interactive topics (labs2.js adds three more). Everything is computed in the browser; no language model is used here. */
const Lab = (() => {
const $=i=>document.getElementById(i), esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const cv=$('stage'), g=cv.getContext('2d');
const C={bg:'#0d1b22',grid:'#1b303a',axis:'#5d7884',ink:'#e8f1f4',mut:'#9db3bd',blue:'#338ced',orange:'#e76624',aqua:'#00a888',yellow:'#d28e05'};
const RAMP=['#0e3d7e','#0f4a96','#1757ac','#1b64be','#2370cd','#257de0','#338ced','#519ced','#6aabf1','#84b9f3','#9dc8f7','#b6d5f8','#cce3fd'];
const ramp=k=>RAMP[Math.max(0,Math.min(12,Math.floor(k*13)))];
const n=(v,d=3)=>!Number.isFinite(v)?'undefined':Math.abs(v)>=1e5||(v!==0&&Math.abs(v)<10**-d/2)?v.toExponential(2).replace('e+','e').replace(/^-/,'−'):String(+v.toFixed(d)).replace('-','−');
const vals=o=>`<div class="vals">${Object.entries(o).map(([k,v])=>`<span>${k}</span><b>${v}</b>`).join('')}</div>`;
const eq=s=>`<div class="eq">${s}</div>`, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let w=800,h=500;

/* ---------- drawing helpers ---------- */
function view(r,x0,x1,y0,y1) { return {r,x0,x1,y0,y1,X:x=>r.x+(x-x0)/(x1-x0)*r.w,Y:y=>r.y+r.h-(y-y0)/(y1-y0)*r.h,ix:p=>x0+(p-r.x)/r.w*(x1-x0),iy:p=>y0+(r.y+r.h-p)/r.h*(y1-y0)}; }
/* same scale on both axes, centred on (cx, cy), at least +-half shown */
function square(r,half,cx=0,cy=0) { const s=Math.min(r.w,r.h)/(2*half); return view(r,cx-r.w/2/s,cx+r.w/2/s,cy-r.h/2/s,cy+r.h/2/s); }
const nice=r=>{ const e=10**Math.floor(Math.log10(r/8)),m=r/8/e; return (m<1.5?1:m<3.5?2:m<7.5?5:10)*e; };
function text(s,x,y,o={}) { g.font=`${o.b?600:500} ${o.z||13}px "IBM Plex Sans","Segoe UI","Noto Sans SC",system-ui,sans-serif`; g.textAlign=o.a||'left'; g.textBaseline=o.v||'middle'; g.fillStyle=o.c||C.mut; g.fillText(s,x,y); }
function axes(v,lab=true) {
  const {r}=v, sx=nice(v.x1-v.x0), sy=nice(v.y1-v.y0); g.lineWidth=1; g.strokeStyle=C.grid; g.beginPath();
  for (let x=Math.ceil(v.x0/sx)*sx;x<=v.x1;x+=sx) { g.moveTo(v.X(x),r.y); g.lineTo(v.X(x),r.y+r.h); }
  for (let y=Math.ceil(v.y0/sy)*sy;y<=v.y1;y+=sy) { g.moveTo(r.x,v.Y(y)); g.lineTo(r.x+r.w,v.Y(y)); } g.stroke();
  const ox=clamp(v.X(0),r.x,r.x+r.w), oy=clamp(v.Y(0),r.y,r.y+r.h); g.strokeStyle=C.axis; g.beginPath(); g.moveTo(r.x,oy); g.lineTo(r.x+r.w,oy); g.moveTo(ox,r.y); g.lineTo(ox,r.y+r.h); g.stroke();
  if (!lab) return; const ty=Math.min(oy+13,r.y+r.h-9), left=ox<r.x+34;
  for (let x=Math.ceil(v.x0/sx)*sx;x<=v.x1-sx*.3;x+=sx) if (Math.abs(x)>1e-9&&v.X(x)>r.x+14) text(n(x),v.X(x),ty,{a:'center',z:12});
  for (let y=Math.ceil(v.y0/sy)*sy;y<=v.y1-sy*.2;y+=sy) if (Math.abs(y)>1e-9&&v.Y(y)<r.y+r.h-14) text(n(y),left?ox+6:ox-6,v.Y(y),{a:left?'left':'right',z:12});
}
const clip=(r,f)=>{ g.save(); g.beginPath(); g.rect(r.x,r.y,r.w,r.h); g.clip(); f(); g.restore(); };
function curve(v,f,col,lw=2.5,dash=[],a=v.x0,b=v.x1) { g.strokeStyle=col; g.lineWidth=lw; g.setLineDash(dash); g.lineJoin='round'; g.beginPath(); let on=false,py=0; const N=Math.ceil(v.r.w*(b-a)/(v.x1-v.x0)); for (let i=0;i<=N;i++) { const x=a+(b-a)*i/N,y=f(x); if (!Number.isFinite(y)||(on&&Math.abs(y-py)>20*(v.y1-v.y0))) { on=false; py=y; continue; } const Y=clamp(v.Y(y),-1e4,1e4); on?g.lineTo(v.X(x),Y):g.moveTo(v.X(x),Y); on=true; py=y; } g.stroke(); g.setLineDash([]); }
function dot(x,y,r,col,ring=C.bg) { g.beginPath(); g.arc(x,y,r,0,7); g.fillStyle=col; g.fill(); if (ring) { g.lineWidth=2; g.strokeStyle=ring; g.stroke(); } }
function seg(x1,y1,x2,y2,col,lw=2,dash=[]) { g.strokeStyle=col; g.lineWidth=lw; g.setLineDash(dash); g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2); g.stroke(); g.setLineDash([]); }
function arrow(x1,y1,x2,y2,col,lw=3,z=11) { const d=Math.hypot(x2-x1,y2-y1); if (d<1) return; const u=(x2-x1)/d,v=(y2-y1)/d; z=Math.min(z,d*.7); seg(x1,y1,x2-u*z*.7,y2-v*z*.7,col,lw); g.fillStyle=col; g.beginPath(); g.moveTo(x2,y2); g.lineTo(x2-u*z-v*z*.45,y2-v*z+u*z*.45); g.lineTo(x2-u*z+v*z*.45,y2-v*z-u*z*.45); g.fill(); }
function path(pts,col,lw=2) { if (pts.length<2) return; g.strokeStyle=col; g.lineWidth=lw; g.lineJoin='round'; g.beginPath(); pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])); g.stroke(); }
const full=(m=0)=>({x:m,y:m,w:w-2*m,h:h-2*m});
const eig2=(a,b,c,d)=>{ const T=a+d,D=a*d-b*c,q=T*T/4-D; return q>=0?{re:[T/2+Math.sqrt(q),T/2-Math.sqrt(q)],im:0}:{re:[T/2,T/2],im:Math.sqrt(-q)}; };

/* ========== 1. Calculus ========== */
const calculus={name:'Calculus',sub:'limits, integrals, Taylor',
  init:()=>({expr:'x^3/6 - x^2/2 + 2',mode:'derivative',x:-0.6,h:1.6,a:-1,b:3,n:6,rule:'midpoint',at:0,order:3,zoom:4}),
  tip:S=>({derivative:'Drag the point along the curve. Play shrinks h towards 0.',integral:'Drag the two limits. Play adds more slices.',taylor:'Drag the centre a. Play adds more terms.'})[S.mode],
  ctl:S=>[{k:'expr',t:'text',l:'Your function f(x)'},{k:'pre',t:'pick',l:'Or choose one',o:{'':'Choose…','x^3/6 - x^2/2 + 2':'Cubic','sin(x)':'Sine','exp(-x^2)':'Gaussian bell','1/(1+x^2)':'Runge function','x*sin(3x)/2':'Growing wave','ln(x+4)':'Logarithm'}},
    {k:'mode',t:'pick',l:'Idea',o:{derivative:'Derivative as a limit',integral:'Integral as a sum',taylor:'Taylor polynomial'}},
    ...({derivative:[{k:'x',l:'Point x',a:-4,b:4,s:.01},{k:'h',l:'Step h',a:.001,b:3,s:.001}],
      integral:[{k:'n',l:'Slices n',a:2,b:80,s:2},{k:'rule',t:'pick',l:'Rule',o:{left:'Left rectangles',midpoint:'Midpoint rectangles',trapezoid:'Trapezoids',simpson:'Simpson parabolas'}},{k:'a',l:'Lower limit a',a:-4,b:4,s:.05},{k:'b',l:'Upper limit b',a:-4,b:4,s:.05}],
      taylor:[{k:'order',l:'Order n',a:0,b:15,s:1},{k:'at',l:'Centre a',a:-3.5,b:3.5,s:.05},{k:'x',l:'Test point x',a:-4,b:4,s:.01}]})[S.mode],{k:'zoom',l:'Visible range ±',a:1,b:12,s:.5}],
  set(S,k) { if (k==='pre'&&S.pre) { S.expr=S.pre; S.pre=''; } let msg=''; try { const f=Engine.compile(S.expr); Jets.series(S.expr,.37,2); S.ok=S.expr; if (![-3,-1,.5,2].some(x=>Number.isFinite(f(x)))) msg='No finite values here.'; } catch (e) { msg=e.message; } S.err=msg; return k==='pre'||k==='mode'||k==='expr'; },
  f:S=>Engine.compile(S.ok||S.expr),
  quad(f,a,b,m,rule) { const d=(b-a)/m; let s=0; for (let i=0;i<m;i++) { const l=a+i*d; s+=rule==='left'?f(l):rule==='midpoint'?f(l+d/2):rule==='trapezoid'?(f(l)+f(l+d))/2:0; } if (rule==='simpson') { m+=m%2; const e=(b-a)/m; s=f(a)+f(b); for (let i=1;i<m;i++) s+=(i%2?4:2)*f(a+i*e); return s*e/3; } return s*d; },
  calc(S) { const f=this.f(S), o={f};
    if (S.mode==='derivative') { const j=Jets.series(S.ok||S.expr,S.x,2); o.y=f(S.x); o.d=j[1]; o.dd=2*j[2]; o.sec=(f(S.x+S.h)-o.y)/S.h; }
    if (S.mode==='integral') { o.I=this.quad(f,S.a,S.b,2000,'simpson'); o.S=this.quad(f,S.a,S.b,S.n,S.rule); o.S2=this.quad(f,S.a,S.b,2*S.n,S.rule); o.err=Math.abs(o.S-o.I); o.p=Math.log2(o.err/Math.abs(o.S2-o.I)); }
    if (S.mode==='taylor') { o.c=Jets.series(S.ok||S.expr,S.at,S.order+1); o.next=o.c.pop(); o.P=Jets.poly(o.c,S.at); o.err=Math.abs(f(S.x)-o.P(S.x)); } return o; },
  view(S,f) { const z=S.zoom, r=full(), y=[]; for (let i=0;i<=200;i++) { const v=f(-z+2*z*i/200); if (Number.isFinite(v)) y.push(v); } y.sort((a,b)=>a-b); let lo=y[24]??-1,hi=y[y.length-25]??1; lo=Math.min(lo,0); hi=Math.max(hi,0); const m=Math.max(hi-lo,.8); return view(r,-z,z,lo-m*.22,hi+m*.22); },
  draw(S) { const o=this.calc(S), f=o.f, v=S.v=this.view(S,f); axes(v);
    if (S.mode==='derivative') {
      const d=x=>{ try { return Jets.series(S.ok||S.expr,x,1)[1]; } catch { return NaN; } };
      curve(v,d,C.aqua,1.5,[5,5]); const x2=S.x+S.h,L=(m,col,lw,da)=>curve(v,x=>o.y+m*(x-S.x),col,lw,da);
      L(o.sec,C.orange,2); L(o.d,C.ink,2); curve(v,f,C.blue,3);
      const Y2=f(x2); seg(v.X(S.x),v.Y(o.y),v.X(x2),v.Y(o.y),C.mut,1,[4,4]); seg(v.X(x2),v.Y(o.y),v.X(x2),v.Y(Y2),C.mut,1,[4,4]);
      if (S.h*v.r.w/(v.x1-v.x0)>26) text('h',(v.X(S.x)+v.X(x2))/2,v.Y(o.y)+15,{a:'center',c:C.ink,z:15});
      dot(v.X(x2),v.Y(Y2),6,C.orange); dot(v.X(S.x),v.Y(o.y),9,C.ink); dot(v.X(S.x),v.Y(o.d),5,C.aqua);
    } else if (S.mode==='integral') {
      const N=S.rule==='simpson'?S.n/2:S.n, dx=(S.b-S.a)/N, y0=v.Y(0);
      for (let i=0;i<N;i++) { const a=S.a+i*dx,b=a+dx; g.beginPath(); g.moveTo(v.X(a),y0);
        if (S.rule==='simpson') { const A=f(a),M=f(a+dx/2),B=f(b); for (let q=0;q<=12;q++) { const t=q/12; g.lineTo(v.X(a+t*dx),v.Y(A*(1-t)*(1-2*t)+4*M*t*(1-t)+B*t*(2*t-1))); } }
        else { const L=S.rule==='trapezoid'?f(a):S.rule==='left'?f(a):f(a+dx/2), R=S.rule==='trapezoid'?f(b):L; g.lineTo(v.X(a),v.Y(L)); g.lineTo(v.X(b),v.Y(R)); }
        g.lineTo(v.X(b),y0); g.closePath(); g.fillStyle=C.orange+'66'; g.fill(); g.strokeStyle=C.orange; g.lineWidth=1; g.stroke(); }
      curve(v,f,C.blue,3); for (const [k,x] of [['a',S.a],['b',S.b]]) { seg(v.X(x),0,v.X(x),h,C.mut,1,[4,4]); dot(v.X(x),y0,9,C.ink); text(k,v.X(x)+14,y0-16,{c:C.ink,z:16,b:1}); }
    } else { curve(v,f,C.blue,3); curve(v,o.P,C.orange,2.5); const y=f(S.x),p=o.P(S.x); seg(v.X(S.x),v.Y(y),v.X(S.x),clamp(v.Y(p),-50,h+50),C.ink,2,[3,3]); dot(v.X(S.x),v.Y(y),6,C.blue); dot(v.X(S.x),v.Y(p),6,C.orange); dot(v.X(S.at),v.Y(f(S.at)),9,C.ink); text('a',v.X(S.at)+13,v.Y(f(S.at))-14,{c:C.ink,z:16,b:1}); } },
  key:S=>({derivative:[[C.blue,'f(x)'],[C.orange,'secant line'],[C.ink,'tangent line'],[C.aqua,'derivative f′(x)']],integral:[[C.blue,'f(x)'],[C.orange,'slices']],taylor:[[C.blue,'f(x)'],[C.orange,'Taylor polynomial']]})[S.mode],
  math(S) { const o=this.calc(S);
    if (S.mode==='derivative') return eq(`<i>f</i>′(<i>x</i>) = lim<sub><i>h</i>→0</sub> [<i>f</i>(<i>x</i>+<i>h</i>) − <i>f</i>(<i>x</i>)] / <i>h</i>`)+vals({'secant slope':n(o.sec,4),'true slope f′(x)':n(o.d,4),'difference':n(Math.abs(o.sec-o.d),4),'second derivative f″(x)':n(o.dd,4)})+(![o.sec,o.d,o.dd].every(Number.isFinite)?'<p>The function has no value or no slope here. Choose another point x.</p>':`<p>The error of the secant is about <i>h</i>·f″(x)/2 = ${n(Math.abs(S.h*o.dd/2),4)}, so halving <i>h</i> roughly halves the error. ${Math.abs(o.d)<.03?'The slope is zero here: '+(o.dd>0?'a local minimum.':o.dd<0?'a local maximum.':'check the second derivative.'):o.d>0?'The function is rising here.':'The function is falling here.'}</p>`);
    if (S.mode==='integral') { const T={left:1,midpoint:2,trapezoid:2,simpson:4}[S.rule]; return eq(`∫<sub><i>a</i></sub><sup><i>b</i></sup> <i>f</i>(<i>x</i>) d<i>x</i> ≈ ${S.rule==='simpson'?'Δ<i>x</i>/3 · (<i>f</i><sub>0</sub>+4<i>f</i><sub>1</sub>+2<i>f</i><sub>2</sub>+…+<i>f<sub>n</sub></i>)':'Σ '+({left:'<i>f</i>(<i>x<sub>i</sub></i>)',midpoint:'<i>f</i>(<i>x<sub>i</sub></i>+Δ<i>x</i>/2)',trapezoid:'½[<i>f</i>(<i>x<sub>i</sub></i>)+<i>f</i>(<i>x<sub>i</sub></i><sub>+1</sub>)]'})[S.rule]+' Δ<i>x</i>'}`)+vals({'sum with n slices':n(o.S,5),'integral':n(o.I,5),'error':n(o.err,5),'measured order p':o.err>1e-11&&Number.isFinite(o.p)?n(o.p,2):'at rounding limit'})+`<p>In theory this rule has order ${T}: doubling <i>n</i> divides the error by about ${2**T} on smooth functions. The measured order comes from comparing <i>n</i> with 2<i>n</i>.</p>`; }
    const T=o.c.map((c,k)=>Math.abs(c)<1e-10?'':`${c<0?'− ':'+ '}${n(Math.abs(c),4)}${k?`(<i>x</i>−<i>a</i>)${k>1?`<sup>${k}</sup>`:''}`:''}`).filter(Boolean); return eq(`<i>P<sub>n</sub></i>(<i>x</i>) = Σ <i>f</i><sup>(<i>k</i>)</sup>(<i>a</i>)/<i>k</i>! · (<i>x</i>−<i>a</i>)<sup><i>k</i></sup>`)+`<div class="eq" style="font-size:15px">${(T.slice(0,6).join(' ')||'0').replace(/^\+ /,'')}${T.length>6?' + …':''}</div>`+vals({'f(x)':n(o.f(S.x),5),'Pₙ(x)':n(o.P(S.x),5),'error':n(o.err,5)})+`<p>The coefficients are exact: they come from automatic differentiation (Taylor arithmetic), not from finite differences.${/1\/\(1\+x\^2\)/.test(S.expr)?' For the Runge function the series only converges when |x − a| < √(1+a²), however many terms you add.':''}</p>`; },
  goals:[['Find a point where the slope is zero.',S=>S.mode==='derivative'&&Math.abs(calculus.calc(S).d)<.03,'Drag the point to the top of a hill or the bottom of a valley.'],
    ['Reach an integral error below 0.001 with at most 10 slices on a function that is not a polynomial.',S=>S.mode==='integral'&&S.n<=10&&S.b-S.a>=2&&/[a-w]{2,}|\/\s*\(/.test(S.ok||'')&&calculus.calc(S).err<.001,'Compare the four rules on sin(x).'],
    ['Approximate sin(x) at x = 3 to within 0.01, expanding around a = 0.',S=>S.mode==='taylor'&&/^\s*sin\(x\)\s*$/.test(S.ok||'')&&Math.abs(S.at)<.03&&Math.abs(S.x-3)<.03&&calculus.calc(S).err<.01,'Set the test point to 3 and raise the order.']],
  step(S,dt) { S.T=(S.T||0)+dt; if (S.mode==='derivative') { S.h*=Math.exp(-dt*.9); if (S.h<.002) S.h=2.5; } else if (S.T>.35) { S.T=0; if (S.mode==='integral') S.n=S.n>=80?2:S.n+2; else S.order=S.order>=15?0:S.order+1; } },
  down(S,x) { const v=S.v, X=v.ix(x); S.grab=S.mode==='integral'?(Math.abs(X-S.a)<Math.abs(X-S.b)?'a':'b'):S.mode==='taylor'?(Math.abs(X-S.at)<Math.abs(X-S.x)?'at':'x'):'x'; this.move(S,x); },
  move(S,x) { if (!S.grab) return; const X=+clamp(S.v.ix(x),S.grab==='at'?-3.5:-4,S.grab==='at'?3.5:4).toFixed(2); if (S.grab==='a') S.a=Math.min(X,S.b-.1); else if (S.grab==='b') S.b=Math.max(X,S.a+.1); else S[S.grab]=X; },
  /* the same picture as a Scene Integrated Representation, for the scene builder */
  scene(S) { const o=this.calc(S), v=S.v, q=x=>+x.toFixed(2), obj=[], geo={}, rel=[], tl=[]; let at=0;
    const put=(id,type,label,p,act='appear',on)=>{ obj.push({id,type,label}); geo[id]=p; if (on) rel.push({type:'on',from:id,to:on}); tl.push({action:act,target:id,start:at,dur:1}); at+=.8; };
    put('title','text','title',{x:24,y:1.75,size:1.4,text:`f(x) = ${S.ok||S.expr}`}); put('ax','axes','axes',{x:4,y:4,w:40,h:19,xmin:q(v.x0),xmax:q(v.x1),ymin:q(v.y0),ymax:q(v.y1)});
    if (S.mode==='integral') { put('sum','riemann','slices',{curve:'f',a:S.a,b:S.b,n:S.n},'draw','ax'); }
    put('f','curve','f(x)',{axes:'ax',expr:S.ok||S.expr},'draw','ax');
    if (S.mode==='derivative') { const a=q(v.x0*.7),b=q(v.x1*.7); put('tan','tangent','tangent line',{curve:'f',at:a,len:12},'draw','f'); put('note','text','slope',{x:24,y:25,size:1.2,text:'slope = {tan.slope}'}); tl.push({action:'drive',target:'tan',set:{at:`${a}+${q((b-a)/8)}*t`},start:at,dur:8}); }
    if (S.mode==='integral') put('note','text','sum',{x:24,y:25,size:1.2,text:'left-rectangle sum = {sum.value} with {sum.n} slices'});
    if (S.mode==='taylor') { let e='', top=0; o.c.forEach((c,k)=>{ const term=`${e?'+':''}(${+c.toFixed(5)})${k?`*(x-(${S.at}))^${k}`:''}`; if (Math.abs(c)>1e-6&&e.length+term.length<=160) { e+=term; top=k; } }); /* a formula in the SIR holds 160 characters */
      put('p','curve','Taylor polynomial',{axes:'ax',expr:e||'0'},'draw','ax'); put('note','text','order',{x:24,y:25,size:1.2,text:`Taylor polynomial up to power ${top}`}); }
    return {title:`f(x) = ${S.ok||S.expr}`,semantic:{objects:obj,relations:rel,motion:''},geometric:geo,visual:{theme:'board',styles:{}},timeline:tl}; }
};

/* ========== 2. Linear algebra ========== */
const linear={name:'Linear maps',sub:'matrices, eigenvectors',
  init:()=>({a:2,b:1,c:1,d:2,k:1,eig:true,circ:false,vx:1,vy:-.5,zoom:4}),
  tip:()=>'Drag the tips of the blue and orange arrows, or the white vector v.',
  ctl:()=>[{k:'pre',t:'pick',l:'Preset',o:{'':'Choose…','2,1,1,2':'Symmetric','0,-1,1,0':'Rotation by 90°','0.87,-0.5,0.5,0.87':'Rotation by 30°','1,1,0,1':'Shear','1,0,0,-1':'Reflection','1,1,0.5,0.5':'Projection to a line','0.5,0,0,2':'Stretch'}},{k:'a',l:'a',a:-3,b:3,s:.05},{k:'b',l:'b',a:-3,b:3,s:.05},{k:'c',l:'c',a:-3,b:3,s:.05},{k:'d',l:'d',a:-3,b:3,s:.05},{k:'eig',t:'chk',l:'Show eigenvectors'},{k:'circ',t:'chk',l:'Show unit circle and its image'},{k:'zoom',l:'Visible range ±',a:2,b:8,s:.5}],
  set(S,k) { if (k==='pre'&&S.pre) { [S.a,S.b,S.c,S.d]=S.pre.split(',').map(Number); S.pre=''; S.k=0; S.go=true; return true; } },
  info(S) { const {a,b,c,d}=S, det=a*d-b*c, e=eig2(a,b,c,d), T=a*a+b*b+c*c+d*d, r=Math.sqrt(Math.max(0,T*T/4-det*det)); const vec=l=>{ let x=b,y=l-a; if (Math.hypot(x,y)<1e-6) { x=l-d; y=c; } if (Math.hypot(x,y)<1e-6) return null; const m=Math.hypot(x,y); return [x/m,y/m]; };
    const same=e.im===0&&Math.abs(b)<1e-9&&Math.abs(c)<1e-9&&Math.abs(a-d)<1e-9; return {det,e,s1:Math.sqrt(T/2+r),s2:Math.sqrt(Math.max(0,T/2-r)),v:e.im?[]:same?[]:e.re.map(vec),same}; },
  draw(S) { const v=S.v=square(full(),S.zoom), k=S.k, k2=k*k*(3-2*k), M=[1+(S.a-1)*k2,S.b*k2,S.c*k2,1+(S.d-1)*k2], A=(x,y)=>[v.X(M[0]*x+M[1]*y),v.Y(M[2]*x+M[3]*y)], I=this.info(S);
    axes(v); g.lineWidth=1.2; g.strokeStyle='#2f6f9e'; g.beginPath(); for (let i=-12;i<=12;i++) { g.moveTo(...A(i,-12)); g.lineTo(...A(i,12)); g.moveTo(...A(-12,i)); g.lineTo(...A(12,i)); } g.stroke();
    if (S.eig) I.v.forEach((e,i)=>{ if (!e) return; seg(v.X(-20*e[0]),v.Y(-20*e[1]),v.X(20*e[0]),v.Y(20*e[1]),C.yellow,2,[8,6]); const R=S.zoom*.82, up=e[1]>=0?1:-1; text(`λ = ${n(I.e.re[i],2)}`,v.X(e[0]*R*up)+10,v.Y(e[1]*R*up),{c:C.ink,z:14,b:1}); });
    const q=[[0,0],[1,0],[1,1],[0,1]].map(p=>A(...p)); g.beginPath(); q.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p)); g.closePath(); g.fillStyle=(I.det<0?C.orange:C.aqua)+'66'; g.fill();
    if (S.circ) for (const on of [0,1]) { const P=[]; for (let i=0;i<=90;i++) { const t=i*Math.PI/45; P.push(on?A(Math.cos(t),Math.sin(t)):[v.X(Math.cos(t)),v.Y(Math.sin(t))]); } path(P,on?C.ink:C.mut,on?2:1); }
    const O=[v.X(0),v.Y(0)]; arrow(...O,...A(1,0),C.blue,4,14); arrow(...O,...A(0,1),C.orange,4,14); arrow(...O,v.X(S.vx),v.Y(S.vy),C.mut,2,10); arrow(...O,...A(S.vx,S.vy),C.ink,3,12);
    const L=(s,p,c)=>text(s,p[0]+10,p[1]-10,{c,z:15,b:1}); L('Ae₁',A(1,0),C.ink); L('Ae₂',A(0,1),C.ink); L('v',[v.X(S.vx),v.Y(S.vy)],C.mut); L('Av',A(S.vx,S.vy),C.ink); },
  key:()=>[[C.blue,'image of e₁'],[C.orange,'image of e₂'],[C.aqua,'unit square, area = |det A|'],[C.yellow,'eigenvector lines']],
  math(S) { const I=this.info(S), {e}=I; return eq(`<i>A</i> = <span class="mx"><span>${n(S.a,2)}</span><span>${n(S.b,2)}</span><span>${n(S.c,2)}</span><span>${n(S.d,2)}</span></span>`)+eq(`<i>A</i><b>v</b> = λ<b>v</b>, det(<i>A</i> − λ<i>I</i>) = 0`)+vals({'determinant':n(I.det,3),'trace':n(S.a+S.d,3),'eigenvalues':e.im?`${n(e.re[0],2)} ± ${n(e.im,2)}i`:`${n(e.re[0],2)}, ${n(e.re[1],2)}`,'singular values':`${n(I.s1,2)}, ${n(I.s2,2)}`})+`<p>${Math.abs(I.det)<.02?'The determinant is 0: the plane is flattened onto a line, so A has no inverse.':`Every area is multiplied by ${n(Math.abs(I.det),2)}${I.det<0?', and the plane is turned over (orientation reversed)':''}.`} ${e.im?'The eigenvalues are complex, so no real direction is preserved: the map rotates every vector.':I.same?'Every direction is an eigenvector: the map only scales.':'Vectors on the dashed lines keep their direction and are only stretched by λ.'}</p>`; },
  goals:[['Flatten the plane onto a line.',S=>Math.abs(linear.info(S).det)<.02&&Math.hypot(S.a,S.b,S.c,S.d)>.5,'Make the two arrows point along the same line.'],['Find a matrix with no real eigenvectors.',S=>linear.info(S).e.im>.05,'What does a rotation do to every direction?'],['Place v on an eigenvector line, so that v and Av line up.',S=>{ const I=linear.info(S),x=S.a*S.vx+S.b*S.vy,y=S.c*S.vx+S.d*S.vy,L=Math.hypot(S.vx,S.vy),R=Math.hypot(x,y); return !I.e.im&&!I.same&&L>.4&&R>.2&&Math.abs(x*S.vy-y*S.vx)/(L*R)<.03; },'Drag the tip of v onto a dashed line.']],
  step(S,dt) { S.k=S.k>=1&&!S.go?0:Math.min(1,S.k+dt/1.6); if (S.k>=1) { S.go=false; return true; } },
  down(S,x,y) { S.k=1; const v=S.v, P={A:[S.a,S.c],B:[S.b,S.d],V:[S.vx,S.vy]}; let b=null,m=40; for (const q in P) { const d=Math.hypot(v.X(P[q][0])-x,v.Y(P[q][1])-y); if (d<m) { m=d; b=q; } } S.grab=b; },
  move(S,x,y) { if (!S.grab) return; const r=q=>+(Math.round(clamp(q,-3,3)/.05)*.05).toFixed(2), X=r(S.v.ix(x)), Y=r(S.v.iy(y)); if (S.grab==='A') { S.a=X; S.c=Y; } else if (S.grab==='B') { S.b=X; S.d=Y; } else { S.vx=X; S.vy=Y; } }
};

/* ========== 3. Optimisation ========== */
const FNS={bowl:{l:'Stretched bowl',R:3,f:(x,y)=>.5*(x*x+10*y*y),s:[-2.6,1.4]},rosen:{l:'Rosenbrock valley (b = 10)',R:2.2,f:(x,y)=>(1-x)**2+10*(y-x*x)**2,s:[-1.5,1.8]},himmel:{l:'Himmelblau, four minima',R:5,f:(x,y)=>(x*x+y-11)**2+(x+y*y-7)**2,s:[-.5,-.5]},saddle:{l:'Saddle point',R:2.4,f:(x,y)=>x*x-y*y+y**4/4+1,s:[1.8,.02]},egg:{l:'Many local minima',R:4,f:(x,y)=>(x*x+y*y)/2+2*(2-Math.cos(4*x)-Math.cos(4*y)),s:[-3.1,2.6]}};
const optim={name:'Optimisation',sub:'gradient descent, Adam',
  init:()=>optim.start({fn:'rosen',lr:-2,speed:20,yaw:.7,pitch:.95}),
  start(S,p) { p=p||S.p0||FNS[S.fn].s; S.p0=p; S.k=0; S.run=['Gradient descent','Momentum','Adam'].map((l,i)=>({l,c:[C.blue,C.orange,C.aqua][i],p:[...p],m:[0,0],v:[0,0],path:[[...p]],loss:[FNS[S.fn].f(...p)],dead:false})); return S; },
  tip:()=>'Click the map to choose a start. Drag the 3D surface to turn it.',
  ctl:()=>[{k:'fn',t:'pick',l:'Loss surface',o:Object.fromEntries(Object.entries(FNS).map(([k,v])=>[k,v.l]))},{k:'lr',l:'Learning rate η',a:-4,b:0,s:.05,f:v=>n(10**v,5)},{k:'speed',l:'Steps per second',a:1,b:60,s:1}],
  set(S,k) { if (k==='fn') { S.p0=null; this.start(S); } else if (k==='lr') this.start(S); },
  grad(f,x,y) { const e=1e-5; return [(f(x+e,y)-f(x-e,y))/2/e,(f(x,y+e)-f(x,y-e))/2/e]; },
  hess(f,x,y) { const e=1e-3,z=f(x,y); return [(f(x+e,y)-2*z+f(x-e,y))/e/e,(f(x+e,y+e)-f(x+e,y-e)-f(x-e,y+e)+f(x-e,y-e))/4/e/e,(f(x,y+e)-2*z+f(x,y-e))/e/e]; },
  one(S) { const F=FNS[S.fn], lr=10**S.lr; S.k++; S.run.forEach((r,i)=>{ if (r.dead) return; const G=this.grad(F.f,...r.p);
      if (i===0) r.p=r.p.map((p,j)=>p-lr*G[j]); else if (i===1) { r.m=r.m.map((m,j)=>.9*m+G[j]); r.p=r.p.map((p,j)=>p-lr*r.m[j]); }
      else { r.m=r.m.map((m,j)=>.9*m+.1*G[j]); r.v=r.v.map((v,j)=>.999*v+.001*G[j]**2); r.p=r.p.map((p,j)=>p-lr*(r.m[j]/(1-.9**S.k))/(Math.sqrt(r.v[j]/(1-.999**S.k))+1e-8)); }
      const L=F.f(...r.p); if (!Number.isFinite(L)||Math.hypot(...r.p)>50*F.R) { r.dead=true; return; } r.path.push([...r.p]); r.loss.push(L); }); },
  field(S) { if (S.fk===S.fn) return; S.fk=S.fn; const F=FNS[S.fn], N=220, c=document.createElement('canvas'); c.width=c.height=N; const q=c.getContext('2d'), im=q.createImageData(N,N); let mx=0; const Z=[]; for (let j=0;j<N;j++) for (let i=0;i<N;i++) { const z=Math.log1p(Math.max(0,F.f(-F.R+2*F.R*i/(N-1),F.R-2*F.R*j/(N-1)))); Z.push(z); mx=Math.max(mx,z); } Z.forEach((z,i)=>{ const c=ramp(z/mx*.999).slice(1); for (let k=0;k<3;k++) im.data[4*i+k]=parseInt(c.slice(2*k,2*k+2),16); im.data[4*i+3]=255; }); q.putImageData(im,0,0); S.map=c; S.mx=mx; },
  draw(S) { this.field(S); const F=FNS[S.fn], wide=w>620, ch=Math.round(h*.27), top=h-ch-14, s=Math.min(wide?w*.44:w*.5,top-34), mr={x:w-s-14,y:26,w:s,h:s}, v=S.v=view(mr,-F.R,F.R,-F.R,F.R);
    text(wide?'Map of the loss (dark = low)':'Map (dark = low)',mr.x,13,{c:C.ink}); g.imageSmoothingEnabled=true; g.drawImage(S.map,mr.x,mr.y,mr.w,mr.h);
    clip(mr,()=>S.run.forEach(r=>{ const P=r.path.map(p=>[v.X(p[0]),v.Y(p[1])]); path(P,C.bg,5); path(P,r.c,2.5); const e=P.at(-1); dot(...e,6,r.c,'#fff'); })); dot(v.X(S.p0[0]),v.Y(S.p0[1]),4,'#fff');
    /* 3D surface, painted from back to front */
    const cx=(w-s-20)/2, cy=top*.56, sc=Math.min(cx*.68,top*.42), cs=Math.cos(S.yaw), sn=Math.sin(S.yaw), sp=Math.sin(S.pitch), cp=Math.cos(S.pitch); S.split=mr.x-8; S.top=top;
    const pr=(x,y,z)=>{ const a=x*cs-y*sn,b=x*sn+y*cs; return [cx+a*sc,cy-b*sc*cp*.9-(z-.4)*sc*sp*1.15,b]; }, hz=(x,y)=>Math.log1p(Math.max(0,F.f(x,y)))/S.mx, N=30, Q=[];
    for (let i=0;i<N;i++) for (let j=0;j<N;j++) { const P=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([a,b])=>{ const x=-1+2*a/N,y=-1+2*b/N,z=hz(x*F.R,y*F.R); return [...pr(x,y,z),z]; }); Q.push({P,d:P[0][2]+P[2][2],z:(P[0][3]+P[1][3]+P[2][3]+P[3][3])/4}); }
    Q.sort((a,b)=>b.d-a.d); g.lineWidth=.6; for (const q of Q) { g.beginPath(); q.P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])); g.closePath(); g.fillStyle=ramp(q.z*.999); g.fill(); g.strokeStyle='#0d1b2255'; g.stroke(); }
    S.run.forEach(r=>{ const P=r.path.filter(p=>Math.abs(p[0])<=F.R&&Math.abs(p[1])<=F.R).map(p=>pr(p[0]/F.R,p[1]/F.R,hz(...p)+.015)); if (!P.length) return; path(P,C.bg,5); path(P,r.c,2.5); dot(P.at(-1)[0],P.at(-1)[1],6,r.c,'#fff'); }); text(wide?'Loss surface (log height)':'Loss surface',12,13,{c:C.ink});
    /* loss curves */
    const lr={x:48,y:h-ch+6,w:w-62,h:ch-26}, m=Math.max(40,S.k), L=z=>Math.log10(Math.max(z,1e-8)), hi=Math.max(1,...S.run.map(r=>Math.max(...r.loss.map(L)))), u=view(lr,0,m,-8,hi); g.strokeStyle=C.grid; g.lineWidth=1; for (const e of [-8,-4,0,Math.floor(hi)]) if (e<=hi) { seg(lr.x,u.Y(e),lr.x+lr.w,u.Y(e),C.grid,1); if (e<1||hi>2.4) text(`1e${e}`,lr.x-6,u.Y(e),{a:'right',z:12}); }
    text(`Loss after ${S.k} steps (log scale)`,lr.x,lr.y-10,{c:C.ink}); S.run.forEach(r=>path(r.loss.map((z,i)=>[u.X(i),u.Y(L(z))]),r.c,2)); },
  key:()=>[[C.blue,'Gradient descent'],[C.orange,'Momentum'],[C.aqua,'Adam']],
  math(S) { const F=FNS[S.fn], r=S.run[0], G=this.grad(F.f,...r.p), H=this.hess(F.f,...r.p), e=eig2(H[0],H[1],H[1],H[2]).re, lim=2/e[0];
    return eq(`<b>x</b><sub><i>t</i>+1</sub> = <b>x</b><sub><i>t</i></sub> − η ∇<i>f</i>(<b>x</b><sub><i>t</i></sub>)`)+vals(Object.fromEntries([...S.run.map(q=>[q.l+' loss',q.dead?'diverged':n(q.loss.at(-1),4)]),['∇f at the blue point',r.dead?'none':`(${n(G[0],2)}, ${n(G[1],2)})`],['Hessian eigenvalues',r.dead?'none':`${n(e[0],2)}, ${n(e[1],2)}`],['stability limit 2/λ',!r.dead&&e[0]>0?n(lim,4):'none']]))+`<p>${r.dead?'Gradient descent diverged: each step overshot by more than the last.':e[1]<0?'One curvature is negative: the blue point is in a saddle or hill region.':10**S.lr>lim?'η is above 2/λ, so gradient descent cannot settle here. It bounces across the valley or diverges.':'η is below 2/λ, so gradient descent is locally stable. The larger the ratio of the two eigenvalues, the slower the progress along the valley.'}</p>`; },
  goals:[['Make gradient descent diverge on the stretched bowl while Adam stays finite.',S=>S.fn==='bowl'&&S.run[0].dead&&!S.run[2].dead,'The limit is η = 2/λ. Read λ from the Hessian.'],['Reach a loss below 0.0001 in the Rosenbrock valley with any method.',S=>S.fn==='rosen'&&S.run.some(r=>r.loss.at(-1)<1e-4),'Momentum helps along a flat valley floor.'],['On Himmelblau, send two methods to different minima from one start.',S=>{ if (S.fn!=='himmel') return false; const q=S.run.filter(r=>!r.dead&&r.loss.at(-1)<.01); return q.some((a,i)=>q.slice(i+1).some(b=>Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1])>1)); },'Start near the hill in the middle and try a larger η.']],
  step(S,dt) { S.T=(S.T||0)+dt*S.speed; let c=0; while (S.T>=1&&c++<8) { S.T--; this.one(S); } if (S.k>=1500) return true; },
  down(S,x,y) { if (x>S.split&&y<S.top) { const F=FNS[S.fn]; this.start(S,[clamp(S.v.ix(x),-F.R,F.R),clamp(S.v.iy(y),-F.R,F.R)]); } else S.grab=[x,y,S.yaw,S.pitch]; },
  move(S,x,y) { if (S.grab) { S.yaw=S.grab[2]-(x-S.grab[0])*.01; S.pitch=clamp(S.grab[3]-(y-S.grab[1])*.006,.25,1.4); } }
};

/* ========== 4. Fourier ========== */
const M=256, WAVES={square:t=>t<.5?1:-1,saw:t=>1-2*t,triangle:t=>t<.25?4*t:t<.75?2-4*t:4*t-4,pulse:t=>t<.15?1:-.3};
const fourier={name:'Fourier series',sub:'waves from circles',
  init:()=>fourier.load({wave:'square',N:5,th:.9,sp:.18}),
  load(S) { if (WAVES[S.wave]) S.y=Array.from({length:M},(_,i)=>WAVES[S.wave]((i+.5)/M)); return this.dft(S); },
  dft(S) { S.a0=S.y.reduce((a,b)=>a+b)/M; S.H=[]; for (let k=1;k<=40;k++) { let a=0,b=0; for (let i=0;i<M;i++) { const t=2*Math.PI*k*(i+.5)/M; a+=S.y[i]*Math.cos(t); b+=S.y[i]*Math.sin(t); } a*=2/M; b*=2/M; S.H.push({k,A:Math.hypot(a,b),p:Math.atan2(a,b)}); } S.E=S.y.reduce((s,v)=>s+(v-S.a0)**2,0)/M; return S; },
  tip:()=>'Draw your own wave on the right with the mouse.',
  ctl:S=>[{k:'wave',t:'pick',l:'Wave',o:{square:'Square',saw:'Sawtooth',triangle:'Triangle',pulse:'Short pulse',own:'Your drawing'}},{k:'N',l:'Number of circles',a:1,b:40,s:1},{k:'sp',l:'Speed',a:.02,b:.5,s:.02}],
  set(S,k) { if (k==='wave') this.load(S); },
  sum:(S,t,N=S.N)=>S.H.slice(0,N).reduce((s,q)=>s+q.A*Math.sin(2*Math.PI*q.k*t+q.p),S.a0),
  stat(S) { const e=S.H.slice(0,S.N).reduce((s,q)=>s+q.A*q.A/2,0); let mx=-9; for (let i=0;i<1500;i++) mx=Math.max(mx,this.sum(S,i/1500)); return {part:S.E?e/S.E:1,rms:Math.sqrt(Math.max(0,S.E-e)),max:mx,top:Math.max(...S.y)}; },
  draw(S) { const sh=Math.round(h*.24), H=h-sh-10, lw=w*.38, R=Math.min(lw*.29,H*.30), v=S.v=view({x:lw+20,y:10,w:w-lw-34,h:H-20},0,1,-H/2/R,H/2/R), mid=H/2; S.v.r.y=0; S.v.r.h=H;
    for (const y of [-1,0,1]) { seg(lw+20,v.Y(y),w-14,v.Y(y),y?C.grid:C.axis,1); text(n(y),lw+14,v.Y(y),{a:'right',z:12}); }
    curve(v,t=>S.y[clamp(Math.floor(t*M),0,M-1)],C.mut,1.5); curve(v,t=>this.sum(S,t),C.blue,3);
    let lo=0, hi=0; for (let i=0;i<120;i++) { const e=S.H.slice(0,S.N).reduce((s,q)=>s+q.A*Math.cos(2*Math.PI*q.k*i/120+q.p),0)*R; lo=Math.min(lo,e); hi=Math.max(hi,e); } const left=Math.max(S.H[0].A*R,-lo)+10; let x=Math.max(left,Math.min(lw*.42,lw-4-Math.max(S.H[0].A*R,hi))), y=mid-S.a0*R; const t=S.th%1; S.H.slice(0,S.N).forEach((q,i)=>{ const a=2*Math.PI*q.k*t+q.p; g.beginPath(); g.arc(x,y,q.A*R,0,7); g.strokeStyle='#4d6a77'; g.lineWidth=1.2; g.stroke(); const X=x+q.A*R*Math.cos(a), Y=y-q.A*R*Math.sin(a); seg(x,y,X,Y,C.ink,1.8); x=X; y=Y; });
    seg(x,y,v.X(t),y,C.orange,1.5,[5,4]); dot(x,y,6,C.orange); dot(v.X(t),y,7,C.orange);
    const bw=(w-60)/40, by=h-22, mx=Math.max(...S.H.map(q=>q.A),1e-9); text('Amplitude of each frequency',46,h-sh+4,{c:C.ink}); S.H.forEach((q,i)=>{ const z=q.A/mx*(sh-52); g.fillStyle=i<S.N?C.blue:'#2b4a59'; g.fillRect(46+i*bw,by-z,Math.max(1,bw-2),z); if (q.k===1||q.k%5===0) text(q.k,46+i*bw+bw/2-1,by+11,{a:'center',z:12}); }); },
  key:()=>[[C.mut,'target wave'],[C.blue,'sum of the circles'],[C.orange,'the moving point']],
  math(S) { const s=this.stat(S); return eq(`<i>f</i>(<i>t</i>) ≈ <i>a</i><sub>0</sub> + Σ<sub><i>k</i>=1</sub><sup>${S.N}</sup> <i>A<sub>k</sub></i> sin(2π<i>kt</i> + φ<sub><i>k</i></sub>)`)+vals({'energy captured (Parseval)':n(s.part*100,1)+' %','RMS error':n(s.rms,4),'peak of the sum':n(s.max,3),'peak of the target':n(s.top,3)})+`<p>${S.wave==='square'?`Near each jump the sum overshoots. The overshoot moves closer to the jump with more circles but does not shrink: it stays near 9 % of the jump. This is the Gibbs phenomenon.`:S.wave==='triangle'?'The triangle has no jumps, so its amplitudes fall like 1/k² and a few circles are enough.':S.wave==='saw'?'The sawtooth has a jump, so its amplitudes fall slowly, like 1/k.':'Smooth shapes need few circles. Sharp edges and jumps need many.'}</p>`; },
  goals:[['Capture at least 99 % of the triangle wave with at most 3 circles.',S=>S.wave==='triangle'&&S.N<=3&&fourier.stat(S).part>=.99,'Only odd frequencies matter here.'],['Show the Gibbs phenomenon: 30 circles or more, and the square wave still overshoots.',S=>S.wave==='square'&&S.N>=30,'Raise the number of circles and watch the peak.'],['Draw a wave that 5 circles capture to 98 %.',S=>S.wave==='own'&&S.E>.02&&S.N<=5&&fourier.stat(S).part>=.98,'Draw something smooth and join the two ends.']],
  step(S,dt) { S.th+=dt*S.sp; },
  down(S,x,y) { if (x>S.v.r.x-6&&y<S.v.r.h) { S.wave='own'; S.grab=null; S.dr=true; this.move(S,x,y); return true; } },
  move(S,x,y) { if (!S.dr) return; const i=clamp(Math.floor(S.v.ix(x)*M),0,M-1), z=clamp(S.v.iy(y),-1.3,1.3), p=S.grab||[i,z], d=Math.max(1,Math.abs(i-p[0])); for (let k=0;k<=d;k++) S.y[Math.round(p[0]+(i-p[0])*k/d)]=p[1]+(z-p[1])*k/d; S.grab=[i,z]; this.dft(S); },
  up(S) { S.dr=false; }
};

/* ========== 5. Differential equations ========== */
const SYS={pendulum:{l:'Pendulum',eq:'θ″ = −sin θ − <i>c</i> θ′',P:{c:[0,1,.01,.0,'Friction c']},f:(p,q)=>[p[1],-Math.sin(p[0])-q.c*p[1]],V:[-7,7,-3.4,3.4],s:[1.6,0],ax:['angle θ','speed θ′'],fp:()=>[[0,0],[Math.PI,0]],E:p=>p[1]**2/2+1-Math.cos(p[0])},
 prey:{l:'Predator and prey',eq:'<i>x</i>′ = <i>x</i>(1 − <i>y</i>), <i>y</i>′ = <i>r y</i>(<i>x</i> − 1)',P:{r:[.2,2,.05,.8,'Predator rate r']},f:(p,q)=>[p[0]*(1-p[1]),q.r*p[1]*(p[0]-1)],V:[-.2,4.4,-.2,3.2],s:[2.2,1],ax:['prey x','predators y'],fp:()=>[[0,0],[1,1]],E:(p,q)=>q.r*(p[0]-Math.log(p[0]))+p[1]-Math.log(p[1])},
 vdp:{l:'Van der Pol oscillator',eq:'<i>x</i>″ = μ(1 − <i>x</i>²)<i>x</i>′ − <i>x</i>',P:{mu:[-.5,3,.05,1,'Strength μ']},f:(p,q)=>[p[1],q.mu*(1-p[0]**2)*p[1]-p[0]],V:[-5,5,-5,5],s:[.2,0],ax:['x','x′'],fp:()=>[[0,0]]},
 lorenz:{l:'Lorenz attractor (chaos, 3D)',eq:'<i>x</i>′ = 10(<i>y</i>−<i>x</i>), <i>y</i>′ = <i>x</i>(ρ−<i>z</i>)−<i>y</i>, <i>z</i>′ = <i>xy</i> − 8<i>z</i>/3',P:{rho:[1,40,.5,28,'Parameter ρ']},f:(p,q)=>[10*(p[1]-p[0]),p[0]*(q.rho-p[2])-p[1],p[0]*p[1]-8/3*p[2]],s:[1,1,20]}};
const ode={name:'Dynamics',sub:'phase plane, chaos',
  init:()=>ode.start({sys:'pendulum',dt:.1,cmp:true,yaw:.3}),
  start(S,keep) { const D=SYS[S.sys]; if (!keep) for (const k in D.P) S[k]=D.P[k][3]; S.T=0; S.tr=[]; S.sep=[]; this.add(S,D.s); return S; },
  add(S,p) { const D=SYS[S.sys]; if (S.sys==='lorenz') { S.tr=[{m:'rk',c:C.blue,p:[...p],path:[[...p]]},{m:'rk',c:C.orange,p:[p[0]+1e-5,p[1],p[2]],path:[[...p]]}]; return; }
    if (S.tr.length>11) S.tr.splice(0,S.cmp?2:1); const T={p0:[...p],p:[...p],path:[[...p]]}; S.tr.push({...T,m:'rk',c:C.blue}); if (S.cmp) S.tr.push({...T,path:[[...p]],m:'eu',c:C.orange}); },
  tip:S=>S.sys==='lorenz'?'Two starts differ by 0.00001. Press Play and watch them separate. Drag to turn.':'Click anywhere to release a new trajectory, then press Play.',
  ctl:S=>[{k:'sys',t:'pick',l:'System',o:Object.fromEntries(Object.entries(SYS).map(([k,v])=>[k,v.l]))},...Object.entries(SYS[S.sys].P).map(([k,[a,b,s,,l]])=>({k,l,a,b,s})),...(S.sys==='lorenz'?[]:[{k:'dt',l:'Solver step Δt',a:.02,b:.4,s:.02},{k:'cmp',t:'chk',l:'Compare with Euler method'}])],
  set(S,k) { if (k==='sys') { this.start(S); return true; } if (k!=='dt') this.start(S,true); else this.start(S,true); },
  adv(S,t,dt) { const D=SYS[S.sys], f=p=>D.f(p,S), ax=(a,b,k)=>a.map((v,i)=>v+b[i]*k), k1=f(t.p); if (t.m==='eu') t.p=ax(t.p,k1,dt); else { const k2=f(ax(t.p,k1,dt/2)),k3=f(ax(t.p,k2,dt/2)),k4=f(ax(t.p,k3,dt)); t.p=t.p.map((v,i)=>v+dt/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i])); } if (t.p.every(v=>Math.abs(v)<1e4)) { t.path.push(t.p); if (t.path.length>4000) t.path.shift(); } else { t.p=t.path.at(-1); t.dead=true; } },
  kind(S,p) { const f=q=>SYS[S.sys].f(q,S), e=1e-5, a=f([p[0]+e,p[1]]),b=f([p[0]-e,p[1]]),c=f([p[0],p[1]+e]),d=f([p[0],p[1]-e]), E=eig2((a[0]-b[0])/2/e,(c[0]-d[0])/2/e,(a[1]-b[1])/2/e,(c[1]-d[1])/2/e); const z=1e-6; return {E,s:E.im?(Math.abs(E.re[0])<z?'centre':E.re[0]<0?'stable spiral':'unstable spiral'):E.re[0]*E.re[1]<0?'saddle':E.re[0]<0?'stable node':'unstable node'}; },
  draw(S) { const D=SYS[S.sys];
    if (S.sys==='lorenz') { const ch=h*.24, H=h-ch, sc=Math.min(w/52,H/54), c=Math.cos(S.yaw), s=Math.sin(S.yaw), pr=p=>[w/2+(p[0]*c+p[1]*s)*sc,H/2-(p[2]-25)*sc+(p[1]*c-p[0]*s)*sc*.18];
      S.tr.forEach(t=>path(t.path.slice(-2600).map(pr),t.c+'cc',1.3)); S.tr.forEach(t=>dot(...pr(t.p),7,t.c,'#fff'));
      const r={x:52,y:H+20,w:w-66,h:ch-34}, u=view(r,0,Math.max(30,S.T),-6,2.2); for (const e of [-5,-2,1]) { seg(r.x,u.Y(e),r.x+r.w,u.Y(e),C.grid,1); text(`1e${e}`,r.x-6,u.Y(e),{a:'right',z:12}); } path(S.sep.map(([a,b])=>[u.X(a),u.Y(Math.log10(Math.max(b,1e-6)))]),C.ink,2); text('Distance between the two trajectories (log scale)',r.x,r.y-9,{c:C.ink}); return; }
    const v=S.v=view(full(),...D.V); axes(v); const N=Math.round(w/38), Nh=Math.round(h/38); for (let i=0;i<N;i++) for (let j=0;j<Nh;j++) { const X=(i+.5)*w/N,Y=(j+.5)*h/Nh,d=D.f([v.ix(X),v.iy(Y)],S), a=d[0]*w/(v.x1-v.x0),b=-d[1]*h/(v.y1-v.y0),m=Math.hypot(a,b); if (m>1e-9) arrow(X-a/m*10,Y-b/m*10,X+a/m*10,Y+b/m*10,'#4a6b7a',1.2,6); }
    S.tr.forEach(t=>path(t.path.map(p=>[v.X(p[0]),v.Y(p[1])]),t.c,2.2)); S.tr.forEach(t=>dot(v.X(t.p[0]),v.Y(t.p[1]),6,t.c,'#fff'));
    D.fp(S).forEach(p=>{ const x=v.X(p[0]),y=v.Y(p[1]), s=this.kind(S,p).s; dot(x,y,6,s.startsWith('stable')||s==='centre'?C.ink:C.bg,C.ink); g.font='600 13px system-ui'; const q=g.measureText(s).width; g.fillStyle='#0d1b22d9'; g.fillRect(x+10,y-27,q+10,20); text(s,x+15,y-17,{c:C.ink,b:1}); });
    text(D.ax[0],w-12,v.Y(0)-12,{a:'right',c:C.ink}); text(D.ax[1],v.X(0)+10,14,{c:C.ink}); },
  key:S=>S.sys==='lorenz'?[[C.blue,'first start'],[C.orange,'second start, 0.00001 away']]:[[C.blue,'Runge-Kutta 4'],...(S.cmp?[[C.orange,'Euler']]:[]),[C.ink,'fixed points']],
  math(S) { const D=SYS[S.sys]; if (S.sys==='lorenz') { const d=S.sep.at(-1)?.[1]??1e-5; return eq(D.eq)+vals({'time':n(S.T,1),'distance now':n(d,5),'grown by a factor of':n(d/1e-5,0)})+`<p>${S.rho>=24.74?'The distance grows roughly exponentially until it is as large as the attractor. Prediction fails although the equations contain no randomness: this is deterministic chaos.':S.rho>1?'For this ρ the trajectories can settle on a fixed point instead of the butterfly. For ρ above about 24.74 both non-zero fixed points are unstable.':'For ρ up to 1 every trajectory falls to the origin.'}</p>`; }
    const o={}; D.fp(S).forEach(p=>{ const k=this.kind(S,p); o[`eigenvalues at (${n(p[0],2)}, ${n(p[1],2)})`]=k.E.im?`${n(k.E.re[0],2)} ± ${n(k.E.im,2)}i`:`${n(k.E.re[0],2)}, ${n(k.E.re[1],2)}`; }); const r=S.tr.findLast(t=>t.m==='rk'), u=S.tr.findLast(t=>t.m==='eu'); const keeps=D.E&&(S.sys!=='pendulum'||!S.c);
    if (keeps&&r) { const E0=D.E(r.p0,S); o['RK4 energy drift']=n(D.E(r.p,S)-E0,5); if (u) o['Euler energy drift']=n(D.E(u.p,S)-E0,4); } o.time=n(S.T,1);
    return eq(D.eq)+vals(o)+`<p>${keeps?'This system conserves a quantity, so true trajectories repeat. Euler’s method adds energy at every step and spirals outwards; Runge-Kutta 4 almost keeps it.':S.sys==='vdp'?(S.mu>0?'The origin repels and large motions shrink, so every trajectory ends on the same closed loop: a limit cycle.':'For μ below 0 the origin attracts nearby trajectories, and the limit cycle repels.'):'Friction removes energy, so the origin becomes attracting.'} The eigenvalues of the linearised system decide the type of each fixed point.</p>`; },
  goals:[['Turn the centre of the pendulum into a stable spiral.',S=>S.sys==='pendulum'&&S.c>0&&S.c<2,'Real pendulums lose energy.'],['Release a pendulum that swings over the top.',S=>S.sys==='pendulum'&&S.tr.some(t=>t.m==='rk'&&t.p0&&Math.abs(t.p[0]-t.p0[0])>2*Math.PI+.5),'Give it a high starting speed, then press Play.'],['Let the two Lorenz trajectories separate by more than 10.',S=>S.sys==='lorenz'&&(S.sep.at(-1)?.[1]??0)>10,'Use ρ = 28 and wait.']],
  step(S,dt) { S.acc=(S.acc||0)+dt*(S.sys==='lorenz'?1.5:1.6); const q=S.sys==='lorenz'?.01:S.dt; let c=0; while (S.acc>=q&&c++<40) { S.acc-=q; S.T+=q; S.tr.forEach(t=>t.dead||this.adv(S,t,q)); if (S.sys==='lorenz'&&Math.round(S.T/q)%5===0) S.sep.push([S.T,Math.hypot(...S.tr[0].p.map((v,i)=>v-S.tr[1].p[i]))]); } if (S.sys==='lorenz') S.yaw+=dt*.12; if (S.T>90) return true; },
  down(S,x,y) { if (S.sys==='lorenz') S.grab=[x,S.yaw]; else { let p=[S.v.ix(x),S.v.iy(y)]; if (S.sys==='prey') p=p.map(q=>Math.max(.05,q)); this.add(S,p); } },
  move(S,x) { if (S.grab) S.yaw=S.grab[1]+(x-S.grab[0])*.01; }
};

/* ========== 6. Cross-attention ========== */
const WORDS=['the','red','circle','is','above','the','blue','square'], WV={red:[1,0,0,0,0,0,0,0],blue:[0,1,0,0,0,0,0,0],circle:[0,0,0,1,0,0,0,0],square:[0,0,0,0,1,0,0,0],above:[0,0,0,0,0,0,1,0]};
const THINGS=[null,{l:'red circle',c:0,s:0},{l:'blue square',c:1,s:1},{l:'green triangle',c:2,s:2},{l:'blue circle',c:1,s:0}], PC=['#eb6263','#338ced','#0aac23'];
const attention={name:'Cross-attention',sub:'linking words to images',
  init:()=>({img:[0,1,0,0,0,3,0,2,0],q:1,beta:4,sq:true,head:'all'}),
  tip:()=>'Click a word to select it. Click an image patch to change what it contains.',
  ctl:()=>[{k:'beta',l:'Similarity strength β',a:0,b:20,s:.5},{k:'sq',t:'chk',l:'Divide by √d'},{k:'head',t:'pick',l:'Attention head',o:{all:'All features',colour:'Colour only',shape:'Shape only',place:'Position only'}}],
  set() {},
  calc(S) { const on={all:[0,8],colour:[0,3],shape:[3,6],place:[6,8]}[S.head], K=S.img.map((t,i)=>{ const v=Array(8).fill(0),o=THINGS[t]; if (o) { v[o.c]=1; v[3+o.s]=1; } if (i<3) v[6]=1; if (i>5) v[7]=1; return v; });
    return WORDS.map(wd=>{ const q=WV[wd]||Array(8).fill(0), s=K.map(k=>S.beta*k.reduce((a,b,i)=>a+(i>=on[0]&&i<on[1]?b*q[i]:0),0)/(S.sq?Math.sqrt(8):1)), m=Math.max(...s), e=s.map(v=>Math.exp(v-m)), z=e.reduce((a,b)=>a+b); return {s,a:e.map(v=>v/z)}; }); },
  draw(S) { const A=this.calc(S), wide=w>640, top=34, ph=wide?h-60:h*.56, ps=Math.min(wide?w*.38:w*.6,ph-20), px=wide?w*.17+20:w-ps-16, py=top+(ph-20-ps)/2, c=ps/3, rh=Math.min(46,(ph-10)/8), tw=Math.min(92,w*.2); S.hit=[]; text('Words (queries)',10,16,{c:C.ink,b:1}); text('Image patches (keys)',px,16,{c:C.ink,b:1});
    const ty=i=>top+(ph-10-rh*8)/2+rh*(i+.5), at=A[S.q].a, mid=i=>[px+(i%3+.5)*c,py+(Math.floor(i/3)+.5)*c];
    at.forEach((a,i)=>{ const [x,y]=mid(i); g.beginPath(); g.moveTo(10+tw,ty(S.q)); g.bezierCurveTo(10+tw+50,ty(S.q),x-c*.9,y,x-c*.3,y); g.globalAlpha=.12+.88*a; g.strokeStyle=C.yellow; g.lineWidth=1+13*a; g.stroke(); g.globalAlpha=1; });
    for (let i=0;i<9;i++) { const x=px+(i%3)*c,y=py+Math.floor(i/3)*c,t=THINGS[S.img[i]],m=mid(i),R=c*.24; g.fillStyle='#17303b'; g.globalAlpha=.55; g.fillRect(x+2,y+2,c-4,c-4); g.globalAlpha=1; g.lineWidth=1+5*at[i]; g.strokeStyle=at[i]>.2?C.yellow:'#335766'; g.strokeRect(x+4,y+4,c-8,c-8);
      if (t) { g.fillStyle=PC[t.c]; g.beginPath(); if (t.s===0) g.arc(...m,R,0,7); else if (t.s===1) g.rect(m[0]-R,m[1]-R,2*R,2*R); else { g.moveTo(m[0],m[1]-R*1.1); g.lineTo(m[0]+R*1.1,m[1]+R*.9); g.lineTo(m[0]-R*1.1,m[1]+R*.9); } g.fill(); } text(`${Math.round(at[i]*100)}%`,x+c-9,y+16,{a:'right',c:C.ink,z:13,b:1}); S.hit.push([x,y,c,c,'p',i]); }
    WORDS.forEach((wd,i)=>{ const y=ty(i),on=i===S.q; g.fillStyle=on?C.yellow:'#17303b'; g.beginPath(); g.roundRect(10,y-rh/2+3,tw,rh-6,6); g.fill(); text(wd,10+tw/2,y,{a:'center',c:on?'#0b0b0b':C.ink,z:15,b:on}); S.hit.push([10,y-rh/2,tw,rh,'w',i]); });
    const mw=wide?w-px-ps-40:w-90, mx=wide?px+ps+30:76, my=wide?py+16:h*.56+34, mh=wide?ps-16:h-my-14, cw=mw/9, rw=mh/8; text('All attention weights',mx,my-14,{c:C.ink,b:1}); A.forEach((r,i)=>{ r.a.forEach((a,j)=>{ g.fillStyle=ramp(a); g.fillRect(mx+j*cw,my+i*rw,cw-2,rw-2); }); if (!wide) text(WORDS[i],mx-6,my+(i+.5)*rw,{a:'right',z:12}); S.hit.push([mx,my+i*rw,mw,rw,'w',i]); }); g.strokeStyle=C.yellow; g.lineWidth=2.5; g.strokeRect(mx-2,my+S.q*rw-2,mw+2,rw+2); if (wide) { text('one row per word, one column per patch',mx,my+mh+12,{z:12}); } },
  key:()=>[[C.yellow,'attention of the selected word (thicker = more)'],['#cce3fd','weight near 100 %'],['#0e3d7e','weight near 0']],
  math(S) { const r=this.calc(S)[S.q], H=-r.a.reduce((s,a)=>s+(a>1e-12?a*Math.log2(a):0),0), i=r.a.indexOf(Math.max(...r.a)); return eq(`Attention(<i>Q</i>,<i>K</i>,<i>V</i>) = softmax( <i>QK</i><sup>⊤</sup> / √<i>d</i> ) <i>V</i>`)+vals({'selected word':`“${WORDS[S.q]}”`,'largest weight':`${n(r.a[i]*100,1)} %`,'largest score':n(r.s[i],3),'entropy':`${n(H,2)} of ${n(Math.log2(9),2)} bits`})+`<p>${H>3.16?'All patches get the same weight: this word carries no visual feature in this head, so its attention is uniform.':H<.6?'The softmax has nearly become a hard choice of one patch.':'The word shares its attention between several patches.'} In a trained network large scores make the gradients vanish, which is why scores are divided by √<i>d</i>.</p><p class="m">This is a teaching model with 8 hand-set features per word and patch. It shows how the fusion step in the thesis proposal works; it is not a trained module.</p>`; },
  goals:[['Make “red” put at least 90 % of its attention on one patch.',S=>WORDS[S.q]==='red'&&Math.max(...attention.calc(S)[S.q].a)>=.9,'Raise β, or stop dividing by √d.'],['Make “circle” split its attention equally between two patches.',S=>{ if (WORDS[S.q]!=='circle'||S.beta<4) return false; const a=[...attention.calc(S)[S.q].a].sort((x,y)=>y-x); return Math.abs(a[0]-a[1])<1e-6&&a[1]>a[2]*1.5; },'Put a circle in a second patch.'],['Find the head in which “blue” cannot find anything.',S=>WORDS[S.q]==='blue'&&S.beta>0&&(S.head==='shape'||S.head==='place'),'“blue” has only one feature.']],
  step(S,dt) { S.T=(S.T||0)+dt; if (S.T>1.1) { S.T=0; S.q=(S.q+1)%8; } },
  down(S,x,y) { const t=S.hit.find(b=>x>=b[0]&&x<b[0]+b[2]&&y>=b[1]&&y<b[1]+b[3]); if (!t) return; if (t[4]==='w') S.q=t[5]; else S.img[t[5]]=(S.img[t[5]]+1)%THINGS.length; }, move() {}
};

/* ---------- page ---------- */
const LABS={calculus,linear,optim,fourier,ode,attention}, state={}; let cur='calculus', playing=false, dirty=true, last=0, seen='', only=null, hook=null;
const WON='scene-lab-goals'; let won={}; try { won=JSON.parse(localStorage.getItem(WON))||{}; } catch {}
const L=()=>LABS[cur], S=()=>state[cur];
function controls() { $('ctl').innerHTML=L().ctl(S()).filter(c=>!only||only.includes(c.k)).map(c=>c.t==='pick'?`<label class="ctl">${c.l}<select data-k="${c.k}">${Object.entries(c.o).map(([v,l])=>`<option value="${esc(v)}" ${String(S()[c.k]??'')===v?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`:c.t==='text'?`<label class="ctl">${c.l}<input type="text" data-k="${c.k}" spellcheck="false" value="${esc(S()[c.k])}"></label><p class="err" id="err" role="status">${esc(S().err||'')}</p>`:c.t==='chk'?`<label class="ctl chk"><input type="checkbox" data-k="${c.k}" ${S()[c.k]?'checked':''}>${c.l}</label>`:`<label class="ctl"><span>${c.l}<output data-o="${c.k}"></output></span><input type="range" data-k="${c.k}" min="${c.a}" max="${c.b}" step="${c.s}"></label>`).join(''); sync(); }
function sync() { for (const c of L().ctl(S())) if (!c.t) { const i=$('ctl').querySelector(`[data-k="${c.k}"]`),o=$('ctl').querySelector(`[data-o="${c.k}"]`); if (!i) continue; if (document.activeElement!==i||playing||+i.value!==S()[c.k]) i.value=S()[c.k]; o.textContent=c.f?c.f(S()[c.k]):n(S()[c.k],3); } }
function goals() { if (!$('goals')) return; $('goals').innerHTML=L().goals.map(([q,,hint],i)=>`<li class="${won[cur+i]?'won':''}"><i aria-hidden="true">${won[cur+i]?'✓':i+1}</i><div>${q}${won[cur+i]?' <b>Solved</b>':''}<details><summary>Hint</summary>${hint}</details></div></li>`).join(''); }
function paint() { const d=Math.min(2,devicePixelRatio||1), W=cv.clientWidth, H=Math.round(clamp(W*.64,W<560?(document.querySelector('.film')?350:480):400,660)); if (cv.width!==Math.round(W*d)||cv.height!==Math.round(H*d)) { cv.style.height=H+'px'; cv.width=Math.round(W*d); cv.height=Math.round(H*d); } w=W; h=H; g.setTransform(d,0,0,d,0,0); g.fillStyle=C.bg; g.fillRect(0,0,w,h); g.lineCap='round'; L().draw(S());
  const m=L().math(S()); if (m!==seen) { seen=m; $('math').innerHTML=m; } const k=L().key(S()).map(([c,l])=>`<span><i style="background:${c}"></i>${l}</span>`).join(''); if ($('key').dataset.k!==k) { $('key').innerHTML=k; $('key').dataset.k=k; } $('tip').textContent=L().tip(S()); sync();
  let ch=false; L().goals.forEach((q,i)=>{ if (!won[cur+i]&&S().touched&&q[1](S())) { won[cur+i]=1; ch=true; } }); if (ch) { try { localStorage.setItem(WON,JSON.stringify(won)); } catch {} goals(); } hook?.(S()); }
function setPlay(p) { playing=p; $('play').textContent=p?'Pause':'Play'; }
function tick(now) { const dt=Math.min(.08,(now-last)/1000); last=now; if (playing) { if (L().step(S(),dt)) setPlay(false); dirty=true; } if (dirty&&S()) { dirty=false; paint(); } requestAnimationFrame(tick); }
function open(k) { if (k==='neural'&&$('tabs')) { const u='neural.html'+location.search; location.hash==='#neural'?location.replace(u):location.assign(u); return; } /* this topic has its own page; lessons still use the picture here */
  cur=Object.hasOwn(LABS,k)?k:'calculus'; state[cur]??=L().init(); if (cur==='calculus') calculus.set(S(),''); setPlay(false); if ($('tabs')) $('tabs').innerHTML=Object.entries(LABS).map(([i,l])=>`<button role="tab" data-k="${i}" aria-selected="${i===cur}">${l.name}<small>${l.sub}</small></button>`).join(''); $('send').hidden=!L().scene; cv.setAttribute('aria-label',`Interactive picture: ${L().name}`); controls(); goals(); dirty=true; if ($('tabs')&&location.hash.slice(1)!==cur) history.replaceState(null,'','#'+cur); }
if ($('tabs')) $('tabs').onclick=e=>{ const b=e.target.closest('button'); if (b) { open(b.dataset.k); $('tabs').querySelector('[aria-selected=true]').focus(); } };
if ($('tabs')) $('tabs').onkeydown=e=>{ const K=Object.keys(LABS), d={ArrowRight:1,ArrowLeft:-1}[e.key]; if (d) { open(K[(K.indexOf(cur)+d+K.length)%K.length]); $('tabs').querySelector('[aria-selected=true]').focus(); } };
const change=e=>{ const k=e.target.dataset.k; if (!k) return; const s=S(), t=e.target; s[k]=t.type==='checkbox'?t.checked:t.type==='range'?+t.value:t.value; s.touched=true;
  if (cur==='calculus') { if (s.a>s.b-.1) { if (k==='a') s.a=+(s.b-.1).toFixed(2); else s.b=+(s.a+.1).toFixed(2); } } if (cur==='linear'&&'abcd'.includes(k)) s.k=1;
  const re=L().set(s,k); if (k==='expr') $('err').textContent=s.err; else if (re) { controls(); $('ctl').querySelector(`[data-k="${k}"]`)?.focus(); } if (cur==='linear'&&s.go) setPlay(true); dirty=true; };
$('ctl').oninput=e=>{ if (e.target.tagName!=='SELECT') change(e); }; $('ctl').onchange=e=>{ if (e.target.tagName==='SELECT') change(e); };
const at=e=>{ const r=cv.getBoundingClientRect(); return [(e.clientX-r.left)*w/r.width,(e.clientY-r.top)*h/r.height]; }; let held=false;
cv.onpointerdown=e=>{ held=true; cv.setPointerCapture(e.pointerId); S().touched=true; S().grab=null; if (L().down(S(),...at(e))) controls(); dirty=true; };
cv.onpointermove=e=>{ if (held) { L().move(S(),...at(e)); dirty=true; } };
cv.onpointerup=cv.onpointercancel=()=>{ held=false; S().grab=null; L().up?.(S()); };
cv.onkeydown=e=>{ if (e.key===' ') { e.preventDefault(); $('play').click(); } };
$('play').onclick=()=>{ S().touched=true; setPlay(!playing); };
$('reset').onclick=()=>{ if (again) go(...again); else { state[cur]=L().init(); open(cur); } };
$('send').onclick=()=>{ try { sessionStorage.setItem('scene-open',JSON.stringify({sir:L().scene(S()),ask:`Plot f(x) = ${S().ok||S().expr} on axes and explain its ${S().mode}.`})); location.href='builder.html'; } catch (e) { $('tip').textContent='The scene could not be passed on: '+e.message; } };
new ResizeObserver(()=>{ dirty=true; }).observe(cv.parentElement); /* a lesson shows one lab in a chosen state, with only the controls it needs */
let again=null;
function go(k,patch={},show=null) { again=[k,patch,show]; const l=LABS[k], s=l.init(); Object.assign(s,structuredClone(patch)); if (k==='ode') { l.start(s); Object.assign(s,patch); l.start(s,true); } else if (k==='optim') l.start(s,patch.p0); else if (k==='fourier') l.load(s); else if (k==='neural') l.build(s); only=show; state[k]=s; open(k); }
addEventListener('DOMContentLoaded',()=>{ if ($('tabs')) { addEventListener('hashchange',()=>open(location.hash.slice(1))); open(location.hash.slice(1)||'calculus'); } requestAnimationFrame(t=>{ last=t; tick(t); }); });
return {LABS,state,paint,go,play:p=>setPlay(p),watch:f=>hook=f,tools:{C,n,vals,eq,esc,clamp,view,square,text,axes,clip,curve,dot,seg,arrow,path,full,eig2,ramp,g,size:()=>[w,h]}};
})();
