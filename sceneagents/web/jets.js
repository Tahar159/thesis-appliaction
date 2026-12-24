/* Automatic differentiation with truncated Taylor series ("jets").
   A jet is the array [c0, c1, ... cN] of f(a+u) = c0 + c1 u + c2 u^2 + ..., so the k-th derivative is k! * c[k].
   Every rule below is exact (no finite differences). The grammar matches Engine.compile. */
const Jets = (() => {
const jet = (N,c,d=0) => { const a=new Array(N+1).fill(0); a[0]=c; if (N>0) a[1]=d; return a; };
const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), neg=a=>a.map(v=>-v);
const mul=(a,b)=>a.map((_,k)=>{ let s=0; for (let i=0;i<=k;i++) s+=a[i]*b[k-i]; return s; });
const div=(a,b)=>{ const c=[]; a.forEach((v,k)=>{ let s=v; for (let i=1;i<=k;i++) s-=b[i]*c[k-i]; c.push(s/b[0]); }); return c; };
const diff=a=>[...a.slice(1).map((v,i)=>v*(i+1)),0];
const integ=(a,c0)=>[c0,...a.slice(0,-1).map((v,i)=>v/(i+1))];
const exp=a=>{ const e=[Math.exp(a[0])]; for (let k=1;k<a.length;k++) { let s=0; for (let i=1;i<=k;i++) s+=i*a[i]*e[k-i]; e.push(s/k); } return e; };
const ln=a=>integ(div(diff(a),a),Math.log(a[0]));
const sincos=a=>{ const s=[Math.sin(a[0])],c=[Math.cos(a[0])]; for (let k=1;k<a.length;k++) { let p=0,q=0; for (let i=1;i<=k;i++) { p+=i*a[i]*c[k-i]; q-=i*a[i]*s[k-i]; } s.push(p/k); c.push(q/k); } return [s,c]; };
const isConst=a=>a.slice(1).every(v=>v===0);
function pow(a,b) {
  if (isConst(b)) { const r=b[0];
    if (Number.isInteger(r)&&Math.abs(r)<=64) { let p=jet(a.length-1,1); for (let i=0;i<Math.abs(r);i++) p=mul(p,a); return r<0?div(jet(a.length-1,1),p):p; }
    const p=[Math.pow(a[0],r)]; for (let k=1;k<a.length;k++) { let s=0; for (let i=1;i<=k;i++) s+=(i*r-(k-i))*a[i]*p[k-i]; p.push(s/(k*a[0])); } return p; }
  return exp(mul(b,ln(a)));
}
const one=a=>jet(a.length-1,1), sqrt=a=>pow(a,jet(a.length-1,.5));
const FN={ exp, ln, log:ln, sqrt, sin:a=>sincos(a)[0], cos:a=>sincos(a)[1], tan:a=>div(...sincos(a)),
  atan:a=>integ(div(diff(a),add(one(a),mul(a,a))),Math.atan(a[0])),
  asin:a=>integ(div(diff(a),sqrt(sub(one(a),mul(a,a)))),Math.asin(a[0])),
  acos:a=>integ(neg(div(diff(a),sqrt(sub(one(a),mul(a,a))))),Math.acos(a[0])),
  abs:a=>a[0]<0?neg(a):a, pow };
/* series(src, a, N): Taylor coefficients of src around x = a */
function series(src,at,N) {
  const tk=String(src).replace(/\*\*/g,'^').match(/\d+\.?\d*(?:e[-+]?\d+)?|\.\d+|[a-z]+|\S/gi)||[]; let i=0;
  const need=c=>{ if (tk[i++]!==c) throw Error(`expected "${c}"`); };
  const sum=()=>{ let a=prod(); while (tk[i]==='+'||tk[i]==='-') a=(tk[i++]==='+'?add:sub)(a,prod()); return a; };
  const prod=()=>{ let a=un(); for (;;) { const o=tk[i]; if (o==='*'||o==='/') { i++; a=(o==='*'?mul:div)(a,un()); } else if (o&&/^[a-z(]/i.test(o)) a=mul(a,power()); else return a; } };
  const un=()=>{ if (tk[i]==='-') { i++; return neg(un()); } if (tk[i]==='+') { i++; return un(); } return power(); };
  const power=()=>{ const a=atom(); if (tk[i]==='^') { i++; return pow(a,un()); } return a; };
  const atom=()=>{ const k=tk[i++]; if (k===undefined) throw Error('the formula ends too early');
    if (k==='(') { const a=sum(); need(')'); return a; }
    if (/^[\d.]/.test(k)) return jet(N,parseFloat(k));
    if (k==='x'||k==='t') return jet(N,at,1); if (k==='pi') return jet(N,Math.PI); if (k==='e') return jet(N,Math.E);
    if (Object.hasOwn(FN,k)) { need('('); const v=[sum()]; while (tk[i]===',') { i++; v.push(sum()); } need(')'); return FN[k](...v); }
    throw Error(`"${k}" cannot be differentiated here`); };
  const r=sum(); if (i<tk.length) throw Error(`unexpected "${tk[i]}"`); return r;
}
return {series, poly:(c,a)=>x=>{ let s=0; for (let k=c.length-1;k>=0;k--) s=s*(x-a)+c[k]; return s; }};
})();
if (typeof module!=='undefined') module.exports=Jets;
