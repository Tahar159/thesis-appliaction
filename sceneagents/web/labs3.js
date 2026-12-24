/* Solid geometry for the Maths lab: a plane cuts a solid, the cut is drawn in its true shape, and the areas of all cuts add up to the volume.
   Same interface as the topics in lab.js. Everything is computed in the browser. */
(() => {
const {C,n,vals,eq,clamp,text,seg,dot,path,view,g,size}=Lab.tools, T=(s,b)=>eq(Tex(s,b));
const dotp=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], unit=a=>{ const m=Math.hypot(...a); return a.map(v=>v/m); };
const N=72, RR=1/Math.sqrt(Math.sin(2*Math.PI/N)/(2*Math.PI/N)); /* radius of the 72-gon that has exactly the area of the unit circle */
const ring=z=>Array.from({length:N},(_,i)=>[RR*Math.cos(2*Math.PI*i/N),RR*Math.sin(2*Math.PI*i/N),z]), upto=(k,o=0)=>Array.from({length:k},(_,i)=>i+o);
/* corners P, faces F as lists of corner numbers. The origin lies inside every solid. */
const SOL={
 cube:{l:'Cube (edge 2)',P:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],F:[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],V:8,t:'V=a^3=8'},
 tetra:{l:'Regular tetrahedron',P:[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],F:[[0,1,2],[0,1,3],[0,2,3],[1,2,3]],V:8/3,t:'V=\\frac{a^3}{6\\sqrt{2}}=\\frac{8}{3}'},
 pyramid:{l:'Square pyramid (base 2, height 2)',P:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[0,0,1]],F:[[0,1,2,3],[0,1,4],[1,2,4],[2,3,4],[3,0,4]],V:8/3,t:'V=\\frac{1}{3}Bh=\\frac{8}{3}'},
 cylinder:{l:'Cylinder (radius 1, height 2)',P:[...ring(-1),...ring(1)],F:[upto(N),upto(N,N),...upto(N).map(i=>[i,(i+1)%N,(i+1)%N+N,i+N])],V:2*Math.PI,t:'V=\\pi r^2h=2\\pi',round:true},
 cone:{l:'Cone (radius 1, height 2)',P:[...ring(-1),[0,0,1]],F:[upto(N),...upto(N).map(i=>[i,(i+1)%N,N])],V:2*Math.PI/3,t:'V=\\frac{1}{3}\\pi r^2h=\\frac{2\\pi}{3}',round:true},
 sphere:{l:'Sphere (radius 1)',P:[],F:[],V:4*Math.PI/3,t:'V=\\frac{4}{3}\\pi r^3',round:true}};
for (const k in SOL) { const O=SOL[k], M=new Map(); O.N=O.F.map(f=>{ const v=unit(cross(sub(O.P[f[1]],O.P[f[0]]),sub(O.P[f[2]],O.P[f[1]]))); return dotp(v,O.P[f[0]])<0?v.map(x=>-x):v; });
  O.F.forEach((f,j)=>f.forEach((a,i)=>{ const b=f[(i+1)%f.length], q=a<b?`${a},${b}`:`${b},${a}`; M.set(q,[...(M.get(q)||[]),j]); })); O.E=[...M].map(([q,f])=>{ const [a,b]=q.split(',').map(Number); return {a,b,f,sharp:dotp(O.N[f[0]],O.N[f[1]])<.9}; }); }
const NAMES={3:'triangle',4:'quadrilateral',5:'pentagon',6:'hexagon'}, REG={3:'equilateral triangle',4:'square',5:'regular pentagon',6:'regular hexagon'};
const area=p=>Math.abs(p.reduce((s,a,i)=>{ const b=p[(i+1)%p.length]; return s+a[0]*b[1]-b[0]*a[1]; },0))/2;

const solid={name:'Solid geometry',sub:'cuts, areas, volumes',
  init:()=>({sol:'cube',tilt:35,turn:30,pos:50,yaw:.5,el:.32}),
  tip:()=>'Drag the solid to turn it. Play moves the plane through it.',
  ctl:()=>[{k:'sol',t:'pick',l:'Solid',o:Object.fromEntries(Object.entries(SOL).map(([k,v])=>[k,v.l]))},{k:'tilt',l:'Tilt of the plane (degrees)',a:0,b:90,s:1},{k:'turn',l:'Turn of the plane (degrees)',a:0,b:180,s:1},{k:'pos',l:'Position of the plane, %',a:0,b:100,s:.5}],
  set() {},
  frame(S) { const t=S.tilt*Math.PI/180,a=S.turn*Math.PI/180, m=[Math.sin(t)*Math.cos(a),Math.sin(t)*Math.sin(a),Math.cos(t)], u=[-Math.sin(a),Math.cos(a),0], O=SOL[S.sol], h=O.P.map(p=>dotp(p,m)); return {O,m,u,v:cross(m,u),lo:O.P.length?Math.min(...h):-1,hi:O.P.length?Math.max(...h):1}; },
  /* the cut polygon: every edge that has its two ends on different sides of the plane gives one corner */
  cut(S,F,d) { const flat=p=>[dotp(p,F.u),dotp(p,F.v)]; if (S.sol==='sphere') { const r=Math.sqrt(Math.max(0,1-d*d)); return r<1e-9?[]:ring(0).map(p=>{ const a=p[0]*r,b=p[1]*r; return {p:[0,1,2].map(i=>F.m[i]*d+F.u[i]*a+F.v[i]*b),q:[a,b]}; }); }
    const out=[], P=F.O.P, h=P.map(p=>dotp(p,F.m)-d), put=p=>{ if (!out.some(o=>Math.hypot(...sub(o.p,p))<1e-7)) out.push({p,q:flat(p)}); };
    for (const {a,b} of F.O.E) { if (Math.abs(h[a])<1e-9) put(P[a]); if (Math.abs(h[b])<1e-9) put(P[b]); if (h[a]*h[b]<-1e-16) { const t=h[a]/(h[a]-h[b]); put(P[a].map((x,i)=>x+t*(P[b][i]-x))); } }
    if (out.length<3) return []; const c=[0,1].map(i=>out.reduce((s,o)=>s+o.q[i],0)/out.length); out.sort((x,y)=>Math.atan2(x.q[1]-c[1],x.q[0]-c[0])-Math.atan2(y.q[1]-c[1],y.q[0]-c[0]));
    return out.filter((o,i)=>{ const a=out.at(i-1).q,b=out[(i+1)%out.length].q; return Math.abs((o.q[0]-a[0])*(b[1]-o.q[1])-(o.q[1]-a[1])*(b[0]-o.q[0]))>1e-9; }); },
  /* area of the cut at 240 heights, and the volume up to each of them */
  profile(S,F) { const key=[S.sol,S.tilt,S.turn].join(); if (S.pk===key) return S.pf; const K=240, w=(F.hi-F.lo)/K, A=[], V=[0]; for (let i=0;i<K;i++) { const a=area(this.cut(S,F,F.lo+(i+.5)*w).map(o=>o.q)); A.push(a); V.push(V[i]+a*w); } S.pk=key; return S.pf={A,V,w,K}; },
  at(S) { const F=this.frame(S), d=F.lo+(F.hi-F.lo)*S.pos/100, c=this.cut(S,F,d), q=c.map(o=>o.q), L=q.map((a,i)=>{ const b=q[(i+1)%q.length]; return Math.hypot(a[0]-b[0],a[1]-b[1]); }), A=q.length?area(q):0, pf=this.profile(S,F), x=S.pos/100*pf.K, i=Math.min(pf.K-1,Math.floor(x));
    const k=q.length, m=L.reduce((a,b)=>a+b,0), reg=!F.O.round&&k>2&&L.every(l=>Math.abs(l-m/k)<.02*m/k)&&Math.abs(A-m*m/(4*k*Math.tan(Math.PI/k)))<.02*A;
    const low=c.some(o=>o.p[2]<-1+1e-6), high=c.some(o=>o.p[2]>1-1e-6); let kind=!k?'one point or edge':F.O.round?'circle':reg?REG[k]:NAMES[k];
    if (k&&S.sol==='cylinder'&&S.tilt>0) kind=S.tilt===90?'rectangle':low||high?'part of an ellipse':'ellipse';
    if (k&&S.sol==='cone'&&S.tilt>0) kind=S.tilt===63?'almost a parabola':S.tilt>63?(S.tilt===90&&Math.abs(d)<1e-9?'triangle':'hyperbola'):low?'part of an ellipse':'ellipse';
    return {F,d,c,q,k:F.O.round?0:k,A,len:m,reg,kind,pf,below:Math.min(F.O.V,pf.V[i]+(x-i)*(pf.V[i+1]-pf.V[i])),V:F.O.V}; },
  draw(S) { const [w,h]=size(), o=this.at(S), {F}=o, wide=w>560, aw=wide?w*.56:w, ah=wide?h:h*.54, sc=Math.min(aw,ah*1.02)/4.1, cx=aw/2, cy=ah*.52, cs=Math.cos(S.yaw), sn=Math.sin(S.yaw), se=Math.sin(S.el), ce=Math.cos(S.el), eye=[-sn*ce,-cs*ce,se]; S.cut3=wide?[aw,h]:[w,ah];
    const pr=p=>[cx+(p[0]*cs-p[1]*sn)*sc,cy-((p[0]*sn+p[1]*cs)*se+p[2]*ce)*sc], O=F.O, poly=(P,fill,line,lw=1,dash=[])=>{ g.beginPath(); P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])); g.closePath(); if (fill) { g.fillStyle=fill; g.fill(); } if (line) { g.strokeStyle=line; g.lineWidth=lw; g.setLineDash(dash); g.stroke(); g.setLineDash([]); } };
    const vis=O.N.map(v=>dotp(v,eye)>1e-9), edges=front=>O.E.forEach(e=>{ const a=vis[e.f[0]],b=vis[e.f[1]]; if (!e.sharp&&a===b) return; const seen=a||b; if (seen===front) seg(...pr(O.P[e.a]),...pr(O.P[e.b]),seen?C.ink:'#6f8b98',seen?2:1.3,seen?[]:[5,5]); });
    const plane=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pr([0,1,2].map(i=>F.m[i]*o.d+(F.u[i]*a+F.v[i]*b)*1.75)));
    if (S.sol==='sphere') { const q=g.createRadialGradient(cx-sc*.35,cy-sc*.4,sc*.1,cx,cy,sc); q.addColorStop(0,'#338ced66'); q.addColorStop(1,'#338ced1f'); g.beginPath(); g.arc(cx,cy,sc,0,7); g.fillStyle=q; g.fill(); }
    else { O.F.forEach((f,j)=>{ if (!vis[j]) poly(f.map(i=>pr(O.P[i])),'#338ced1f'); }); edges(false); }
    poly(plane,'#ffffff0d','#7d98a4',1,[2,5]); if (o.c.length) poly(o.c.map(x=>pr(x.p)),C.orange+'b0',C.orange,2.5);
    if (S.sol==='sphere') { g.beginPath(); g.arc(cx,cy,sc,0,7); g.strokeStyle=C.ink; g.lineWidth=2; g.stroke(); } else { O.F.forEach((f,j)=>{ if (vis[j]) poly(f.map(i=>pr(O.P[i])),'#338ced26'); }); edges(true); }
    if (o.k) o.c.forEach(x=>dot(...pr(x.p),5,C.orange,'#fff')); if (!O.round) O.P.forEach((p,i)=>{ const q=pr(p), m=Math.hypot(q[0]-cx,q[1]-cy)||1; text('ABCDEFGH'[i],q[0]+(q[0]-cx)/m*15,q[1]+(q[1]-cy)/m*15,{a:'center',c:C.ink,z:15,b:1}); }); text('The solid and the plane',12,15,{c:C.ink,b:1});
    /* the cut in its true shape */
    const bx=wide?{x:aw+10,y:30,w:w-aw-24,h:h*.5-36}:{x:12,y:ah+26,w:w*.44-16,h:h-ah-40}, s2=Math.min(bx.w,bx.h)/3.7, mx=bx.x+bx.w/2, my=bx.y+bx.h/2; text(wide?'The cut in its true shape':'The cut, true shape',bx.x,bx.y-14,{c:C.ink,b:1}); g.strokeStyle='#24404c'; g.lineWidth=1; g.strokeRect(bx.x,bx.y,bx.w,bx.h);
    if (o.q.length) { const c=[0,1].map(i=>(Math.min(...o.q.map(q=>q[i]))+Math.max(...o.q.map(q=>q[i])))/2), Q=o.q.map(q=>[mx+(q[0]-c[0])*s2,my-(q[1]-c[1])*s2]); poly(Q,C.orange+'70',C.orange,2.5); if (o.k) Q.forEach(q=>dot(...q,4.5,C.orange,'#fff')); text(`A = ${n(o.A,3)}`,bx.x+bx.w-8,bx.y+bx.h-13,{a:'right',c:C.ink,z:15,b:1}); } else text('no area here',mx,my,{a:'center'});
    /* area against position: the filled part is the volume below the plane */
    const gr=wide?{x:aw+46,y:h*.5+34,w:w-aw-62,h:h*.5-68}:{x:w*.44+40,y:ah+26,w:w*.56-54,h:h-ah-54}, top=Math.max(...o.pf.A)*1.12, v=view(gr,F.lo,F.hi,0,top); text(wide?'Area of the cut at every position':'Area at every position',wide?aw+10:gr.x-28,gr.y-14,{c:C.ink,b:1});
    const pts=o.pf.A.map((a,i)=>[v.X(F.lo+(i+.5)*o.pf.w),v.Y(a)]), X=v.X(o.d); g.save(); g.beginPath(); g.rect(gr.x,gr.y,X-gr.x,gr.h); g.clip(); poly([[pts[0][0],v.Y(0)],...pts,[pts.at(-1)[0],v.Y(0)]],C.aqua+'77'); g.restore();
    seg(gr.x,v.Y(0),gr.x+gr.w,v.Y(0),C.axis,1); seg(gr.x,gr.y,gr.x,gr.y+gr.h,C.axis,1); path(pts,C.blue,2.5); seg(X,gr.y,X,v.Y(0),C.orange,1.5,[4,4]); dot(X,v.Y(o.A),6,C.orange,'#fff'); text('0',gr.x-7,v.Y(0),{a:'right',z:12}); text(n(top/1.12,2),gr.x-7,v.Y(top/1.12),{a:'right',z:12}); text('position of the plane',gr.x+gr.w,v.Y(0)+14,{a:'right',z:12}); },
  key:()=>[[C.orange,'the cut'],[C.blue,'area of the cut'],[C.aqua,'volume below the plane']],
  math(S) { const o=this.at(S), O=o.F.O; return T('V=\\int A(h)\\,dh')+T(O.t)+vals({'shape of the cut':o.kind,'area of the cut':n(o.A,3),'perimeter of the cut':n(o.len,2),'volume below the plane':n(o.below,3),'whole volume':n(O.V,3)})+`<p>${{cube:'A cube has 6 faces, so a cut has at most 6 sides.',tetra:'A tetrahedron has 4 faces, so a cut has 3 or 4 sides.',pyramid:'Parallel to the base every cut is a square, and its area shrinks with the square of the distance from the tip.',cylinder:'A tilted plane cuts a cylinder in an ellipse, as long as it misses the two ends.',cone:'The side of this cone rises at 63.4°. A flatter plane gives an ellipse, a steeper one a hyperbola, and exactly 63.4° a parabola.',sphere:'Every cut of a sphere is a circle.'}[S.sol]}</p>`+(O.round?'':`<p>Corners − edges + faces = ${O.P.length} − ${O.E.length} + ${O.F.length} = 2. Euler found that this is true for every convex solid.</p>`)+'<p>Turn the plane: the blue curve changes completely, but the area under it is always the same volume.</p>'; },
  goals:[['Cut the cube so that the cut is a regular hexagon.',S=>S.sol==='cube'&&(o=>o.k===6&&o.reg)(solid.at(S)),'The plane must be perpendicular to a space diagonal and go through the centre.'],['Cut the tetrahedron so that the cut is a square.',S=>S.sol==='tetra'&&(o=>o.k===4&&o.reg)(solid.at(S)),'Choose a plane parallel to two opposite edges.'],['Cut the sphere so that the circle has half the area of the largest one.',S=>S.sol==='sphere'&&Math.abs(solid.at(S).A/Math.PI-.5)<.02,'The radius of the circle is √(1 − d²).']],
  step(S,dt) { S.dir??=1; S.pos+=S.dir*dt*22; if (S.pos>=100) { S.pos=100; S.dir=-1; } if (S.pos<=0) { S.pos=0; S.dir=1; } },
  down(S,x,y) { if (x<S.cut3[0]&&y<S.cut3[1]) S.grab=[x,y,S.yaw,S.el]; },
  move(S,x,y) { if (S.grab) { S.yaw=S.grab[2]-(x-S.grab[0])*.01; S.el=clamp(S.grab[3]+(y-S.grab[1])*.008,-1.4,1.4); } }
};
const L=Lab.LABS, old={...L}; for (const k in old) delete L[k];
for (const k in old) { L[k]=old[k]; if (k==='surface') L.solid=solid; }
Lab.SOL=SOL;
})();
