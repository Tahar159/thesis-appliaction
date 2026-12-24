/* A small neural network written from the formulas: data, forward pass, backpropagation and mini-batch gradient descent.
   No library and no language model. neural.js draws it. */
const Net = (() => {
const R=6; /* the plane goes from -6 to 6 on both axes */
const random=seed=>()=>{ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const FEATURES=[['x₁','x_1',(x,y)=>x],['x₂','x_2',(x,y)=>y],['x₁²','x_1^2',(x,y)=>x*x],['x₂²','x_2^2',(x,y)=>y*y],['x₁x₂','x_1x_2',(x,y)=>x*y],['sin x₁','\\sin(x_1)',x=>Math.sin(x)],['sin x₂','\\sin(x_2)',(x,y)=>Math.sin(y)]];
/* activation function, and its derivative written with z and a */
const ACT={tanh:[Math.tanh,(z,a)=>1-a*a],relu:[z=>Math.max(0,z),z=>z>0?1:0],sigmoid:[z=>1/(1+Math.exp(-z)),(z,a)=>a*(1-a)],linear:[z=>z,()=>1]};
const bump=(x,y,a,b)=>Math.exp(-((x-a)**2+(y-b)**2)/5);
/* each maker returns [x, y, target]; q() is a random number from 0 to 1, e is the noise from 0 to 1 */
const DATA={
 circle:(q,e)=>{ const c=q()<.5, r=c?q()*2.5:3.5+q()*1.5, a=q()*2*Math.PI, x=r*Math.cos(a), y=r*Math.sin(a), u=x+(q()*2-1)*5*e, v=y+(q()*2-1)*5*e; return [x,y,Math.hypot(u,v)<3?1:0]; },
 xor:(q,e)=>{ const p=()=>{ const v=(q()*2-1)*5; return v+(v>0?.3:-.3); }, x=p(), y=p(); return [x,y,(x+(q()*2-1)*5*e)*(y+(q()*2-1)*5*e)>=0?1:0]; },
 clouds:(q,e)=>{ const c=q()<.5, r=Math.sqrt(-2*Math.log(1-q()))*(.8+2.2*e), a=q()*2*Math.PI, m=c?2:-2; return [m+r*Math.cos(a),m+r*Math.sin(a),c?1:0]; },
 spiral:(q,e,i,n)=>{ const c=i%2, k=(i>>1)/(n/2), a=1.75*k*2*Math.PI+(c?0:Math.PI), r=k*5; return [r*Math.sin(a)+(q()*2-1)*e,r*Math.cos(a)+(q()*2-1)*e,c]; },
 plane:(q,e)=>{ const x=(q()*2-1)*R, y=(q()*2-1)*R; return [x,y,(x+y+(q()*2-1)*12*e)/12]; },
 hills:(q,e)=>{ const x=(q()*2-1)*R, y=(q()*2-1)*R; return [x,y,bump(x,y,-3,2.5)+bump(x,y,3,-2.5)-bump(x,y,3,2.5)-bump(x,y,-3,-2.5)+(q()*2-1)*e]; }};
const KIND={classification:['circle','xor','clouds','spiral'],regression:['plane','hills']};
const N=500;

const defaults=()=>({problem:'classification',data:'circle',on:[1,1,0,0,0,0,0],hidden:[4,2],act:'tanh',lr:.03,reg:'none',rate:0,noise:0,batch:10,share:50,seed:1});
function makeData(S) { const q=random(S.seed*7919+KIND.classification.concat(KIND.regression).indexOf(S.data)), P=Array.from({length:N},(_,i)=>DATA[S.data](q,S.noise/100,i,N)); for (let i=N-1;i>0;i--) { const j=Math.floor(q()*(i+1)); [P[i],P[j]]=[P[j],P[i]]; } const m=Math.round(N*S.share/100); S.train=P.slice(0,m); S.test=P.slice(m); S.example=0; }
function makeWeights(S) { S.q=random(S.seed*104729+11); S.used=S.on.map((v,i)=>v?i:-1).filter(i=>i>=0); S.size=[S.used.length,...S.hidden,1]; S.W=[]; S.b=[]; for (let l=1;l<S.size.length;l++) { const k=1/Math.sqrt(S.size[l-1]); S.W.push(Array.from({length:S.size[l]},()=>Array.from({length:S.size[l-1]},()=>(S.q()*2-1)*k))); S.b.push(Array(S.size[l]).fill(.1)); } S.epoch=0; S.broken=false; S.history=[score(S)]; }

const classify=S=>S.problem==='classification', sigmoid=ACT.sigmoid[0];
/* A[l] are the outputs of layer l and Z[l] the sums before the activation function; layer 0 holds the inputs */
function forward(S,x,y) { const A=[S.used.map(i=>FEATURES[i][2](x,y))], Z=[null], f=ACT[S.act][0], last=S.W.length-1; for (let l=0;l<=last;l++) { const a=A[l], z=S.W[l].map((w,j)=>{ let s=S.b[l][j]; for (let i=0;i<w.length;i++) s+=w[i]*a[i]; return s; }); Z.push(z); A.push(l<last?z.map(f):classify(S)?z.map(sigmoid):z); } return {A,Z}; }
/* D[l][j] is the derivative of the loss by z of neuron j in layer l: "a - y" at the output, then the chain rule backwards */
function backward(S,o,y) { const m=S.size.length-1, D=Array(m+1), df=ACT[S.act][1]; D[m]=[o.A[m][0]-y]; for (let l=m-1;l>0;l--) D[l]=o.A[l].map((a,j)=>{ let s=0; for (let k=0;k<D[l+1].length;k++) s+=D[l+1][k]*S.W[l][k][j]; return s*df(o.Z[l][j],a); }); return D; }
/* cross-entropy for two classes, half the squared error for numbers */
function loss(S,p) { const z=forward(S,p[0],p[1]).Z.at(-1)[0]; return classify(S)?Math.max(z,0)-z*p[2]+Math.log1p(Math.exp(-Math.abs(z))):(z-p[2])**2/2; }
const mean=(P,f)=>P.length?P.reduce((s,p)=>s+f(p),0)/P.length:NaN;
function score(S) { return [mean(S.train,p=>loss(S,p)),mean(S.test,p=>loss(S,p))]; }
const right=(S,P=S.test)=>mean(P,p=>(forward(S,p[0],p[1]).Z.at(-1)[0]>0)===(p[2]===1)?1:0), off=(S,P=S.test)=>mean(P,p=>Math.abs(forward(S,p[0],p[1]).Z.at(-1)[0]-p[2]));

/* one round through the training data, in small random groups */
function epoch(S) { if (S.broken) return; const P=S.train, order=P.map((_,i)=>i); for (let i=P.length-1;i>0;i--) { const j=Math.floor(S.q()*(i+1)); [order[i],order[j]]=[order[j],order[i]]; }
  for (let s=0;s<P.length;s+=S.batch) { const m=Math.min(S.batch,P.length-s), G=S.W.map(w=>w.map(r=>r.map(()=>0))), B=S.b.map(r=>r.map(()=>0));
    for (let k=s;k<s+m;k++) { const p=P[order[k]], o=forward(S,p[0],p[1]), D=backward(S,o,p[2]); for (let l=0;l<S.W.length;l++) for (let j=0;j<S.W[l].length;j++) { const d=D[l+1][j], a=o.A[l]; B[l][j]+=d; for (let i=0;i<a.length;i++) G[l][j][i]+=d*a[i]; } }
    for (let l=0;l<S.W.length;l++) for (let j=0;j<S.W[l].length;j++) { S.b[l][j]-=S.lr*B[l][j]/m; const w=S.W[l][j]; for (let i=0;i<w.length;i++) { let v=w[i]-S.lr*G[l][j][i]/m; if (S.reg==='L2') v-=S.lr*S.rate*w[i]; else if (S.reg==='L1') { const c=S.lr*S.rate; v=Math.abs(v)<=c?0:v-c*Math.sign(v); } w[i]=v; } } }
  S.epoch++; const now=score(S); if (!now.every(v=>Number.isFinite(v)||!S.test.length)||!Number.isFinite(now[0])||now[0]>1e6) S.broken=true; S.history.push(now); if (S.history.length>800) S.history=S.history.filter((_,i)=>i%2===0||i===S.history.length-1); }

/* what every neuron answers on a grid of n x n points; M[l][j] is a list of numbers, row by row from the top left */
function maps(S,n) { const X=new Float32Array(n*n), Y=new Float32Array(n*n); for (let j=0;j<n;j++) for (let i=0;i<n;i++) { X[j*n+i]=-R+2*R*(i+.5)/n; Y[j*n+i]=R-2*R*(j+.5)/n; }
  const M=[S.used.map(k=>Float32Array.from(X,(x,i)=>FEATURES[k][2](x,Y[i])))], f=ACT[S.act][0], last=S.W.length-1; S.W.forEach((w,l)=>M.push(w.map((r,j)=>{ const o=new Float32Array(n*n).fill(S.b[l][j]); r.forEach((v,i)=>{ const a=M[l][i]; for (let k=0;k<o.length;k++) o[k]+=v*a[k]; }); if (l<last) for (let k=0;k<o.length;k++) o[k]=f(o[k]); return o; }))); return M; }
const input=(k,n)=>{ const o=new Float32Array(n*n); for (let j=0;j<n;j++) for (let i=0;i<n;i++) o[j*n+i]=FEATURES[k][2](-R+2*R*(i+.5)/n,R-2*R*(j+.5)/n); return o; };
/* the derivative of the loss by one weight, measured by changing that weight a little */
function measure(S,l,j,i) { const p=S.train[S.example], w=S.W[l-1][j], v=w[i], e=1e-5; w[i]=v+e; const a=loss(S,p); w[i]=v-e; const b=loss(S,p); w[i]=v; return (a-b)/2/e; }
return {R,N,FEATURES,ACT,DATA,KIND,defaults,makeData,makeWeights,classify,forward,backward,loss,score,right,off,epoch,maps,input,measure};
})();
