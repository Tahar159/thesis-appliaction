/* A small TeX-to-MathML converter, so formulas are typeset by the browser itself (no library, no fonts to download).
   Tex('\\frac{a}{b}') gives <math>; Tex.html('text $a^2$ and $$b$$') converts the formulas inside a string of HTML. */
const Tex = (() => {
const GREEK={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',eta:'η',theta:'θ',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',xi:'ξ',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',phi:'φ',varphi:'φ',chi:'χ',psi:'ψ',omega:'ω',Delta:'Δ',Sigma:'Σ',Phi:'Φ',Omega:'Ω',Lambda:'Λ',Theta:'Θ',infty:'∞',partial:'∂',nabla:'∇',ell:'ℓ',top:'⊤',dots:'…',R:'ℝ',odot:'⊙'};
const OPS={cdot:'⋅',times:'×',le:'≤',ge:'≥',lt:'<',gt:'>',ne:'≠',approx:'≈',pm:'±',to:'→',Rightarrow:'⇒',iff:'⇔',in:'∈',propto:'∝',cdots:'⋯',perp:'⊥',mid:'|',equiv:'≡',cap:'∩'};
const FN=['sin','cos','tan','ln','log','exp','det','max','min','arg','Var','softmax','sign'];
const LIM={sum:'∑',prod:'∏',int:'∫',lim:'lim'};
const e=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function convert(src,block) {
  const tk=src.match(/\\[a-zA-Z]+|\\.|[{}^_&']|\d+(?:\.\d+)?|\s+|[^\s]/gu)?.filter(t=>t.trim())||[]; let i=0;
  const group=()=>{ if (tk[i]==='{') { i++; const r=row('}'); i++; return r; } return atom(); };
  const raw=()=>{ i++; let s=''; while (i<tk.length&&tk[i]!=='}') s+=tk[i++]; i++; return s; };
  function row(...stop) { let o=''; while (i<tk.length&&!stop.includes(tk[i])) o+=scripts(); return `<mrow>${o}</mrow>`; }
  function scripts() { const t=tk[i], big=LIM[t.slice(1)]&&t[0]==='\\', limits=big&&t!=='\\int'||t==='\\max'||t==='\\min'; let a=atom(), sub='', sup='';
    for (;;) { if (tk[i]==='_') { i++; sub=group(); } else if (tk[i]==='^') { i++; sup+=group(); } else if (tk[i]==="'") { i++; sup+='<mo>′</mo>'; } else break; }
    if (sub||sup) { const S=`<mrow>${sup}</mrow>`; a=limits&&block?(sub&&sup?`<munderover>${a}${sub}${S}</munderover>`:sub?`<munder>${a}${sub}</munder>`:`<mover>${a}${S}</mover>`):(sub&&sup?`<msubsup>${a}${sub}${S}</msubsup>`:sub?`<msub>${a}${sub}</msub>`:`<msup>${a}${S}</msup>`); }
    if ((FN.includes(t.slice(1))||t==='\\lim'||big)&&t[0]==='\\'&&tk[i]&&!/^[()=,}]$/.test(tk[i])) a+='<mspace width=".17em"></mspace>';
    return a; }
  function atom() { const t=tk[i++]; if (t===undefined) return '<mrow></mrow>';
    if (t==='{') { i--; return group(); }
    if (/^\d/.test(t)) return `<mn>${t}</mn>`;
    if (/^\p{L}$/u.test(t)) return `<mi>${t}</mi>`;
    if (t[0]!=='\\') return t==='-'?'<mo>−</mo>':/^[()[\]|]$/.test(t)?`<mo stretchy="false">${t}</mo>`:t===','?'<mo separator="true">,</mo>':`<mo>${e(t)}</mo>`;
    const k=t.slice(1);
    if (k==='frac') { const a=group(),b=group(); return `<mfrac>${a}${b}</mfrac>`; }
    if (k==='sqrt') return `<msqrt>${group()}</msqrt>`;
    if (k==='text') { let s=''; const at=src; s=raw(); return `<mtext>${e(s.replace(/~/g,'\u00a0'))}</mtext>`; }
    if (k==='mathbf') return raw().split('').map(c=>`<mi class="vec" mathvariant="normal">${c}</mi>`).join('');
    if (k==='hat'||k==='bar') return `<mover accent="true">${group()}<mo stretchy="false">${k==='hat'?'^':'¯'}</mo></mover>`;
    if (k==='left'||k==='right') { const c=tk[i++]; return c==='.'?'':`<mo stretchy="true" fence="true">${e(c.replace('\\',''))}</mo>`; }
    if (k==='begin') { const kind=raw(); const rows=[[]]; while (i<tk.length&&tk[i]!=='\\end') { rows.at(-1).push(row('&','\\\\','\\end')); if (tk[i]==='&') i++; else if (tk[i]==='\\\\') { i++; rows.push([]); } } i++; raw(); const m=`<mtable>${rows.map(r=>`<mtr>${r.map(c=>`<mtd>${c}</mtd>`).join('')}</mtr>`).join('')}</mtable>`; return kind==='pmatrix'?`<mrow><mo stretchy="true" fence="true">(</mo>${m}<mo stretchy="true" fence="true">)</mo></mrow>`:kind==='cases'?`<mrow><mo stretchy="true" fence="true">{</mo>${m}</mrow>`:m; }
    if (k===','||k===';') return '<mspace width=".2em"></mspace>'; if (k==='quad') return '<mspace width="1.2em"></mspace>';
    if (k==='{'||k==='}'||k==='%') return `<mo stretchy="false">${k}</mo>`;
    if (LIM[k]) return k==='lim'?'<mi>lim</mi>':`<mo${k==='int'?'':' movablelimits="false"'}>${LIM[k]}</mo>`;
    if (FN.includes(k)) return `<mi>${k}</mi>`;
    if (GREEK[k]) return `<mi${/[∞∂∇⊤…ℝ]/.test(GREEK[k])?' mathvariant="normal"':''}>${GREEK[k]}</mi>`;
    if (OPS[k]) return `<mo>${e(OPS[k])}</mo>`;
    throw Error(`Tex: unknown command \\${k} in ${src}`); }
  let out=''; while (i<tk.length) out+=scripts(); return `<math${block?' display="block"':''}>${out}</math>`;
}
const T=(s,block=false)=>convert(s,block);
/* a space inside \text{...} is written as ~ because the tokeniser drops spaces */
const fix=s=>s.replace(/\\text\{([^}]*)\}/g,(m,x)=>`\\text{${I18N.tr(x).replace(/ /g,'~')}}`);
const F=(s,b)=>T(fix(s),b);
F.html=s=>I18N.tr(s).replace(/\$\$([^$]+)\$\$/g,(m,x)=>F(x,true)).replace(/\$([^$]+)\$/g,(m,x)=>F(x));
return F;
})();
