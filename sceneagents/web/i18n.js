/* English and Chinese. The pages are written in English; this file swaps the text while it is shown.
   A dictionary key is the English text with every number and every $formula$ replaced by #. The Chinese text uses # in the
   same order, or {1}, {2} ... when the order changes. So one entry covers an exercise with any numbers.
   zh.js holds the interface, labs and exercises; zh-lessons.js holds the lessons. */
const I18N = (() => {
const KEY='scene-lang'; let lang='en'; try { lang=new URLSearchParams(location.search).get('lang')||localStorage.getItem(KEY)||'en'; if (lang!=='zh') lang='en'; localStorage.setItem(KEY,lang); } catch {}
const zh=lang==='zh', D=new Map(), miss=new Map(), lessons={};
const RX=/\$\$[^$]+\$\$|\$[^$]+\$|&#\d+;|[−-]?\d+(?:[.,]\d+)*(?:e[−-]?\d+)?/g;
const split=s=>{ const v=[]; return [s.replace(RX,m=>{ if (m.startsWith('&#')) return m; v.push(m); return '#'; }).replace(/\s+/g,' ').trim(),v]; };
/* a whole string first, then sentence by sentence, then the few patterns in rules. ok is false when a part has no translation. */
const SENT=/(?<=[.!?:。？！：](?:<\/\w+>)?)\s+(?=[A-Z“<\u4e00-\u9fff])/, HAN=/[\u4e00-\u9fff]/, rules=[], bare=k=>k.replace(/<[^>]*>|&\w+;/g,''), needs=k=>/[A-Za-z]{2}/.test(bare(k));
const fill=(t,v)=>{ let i=0; return t.replace(/\{(\d)\}|#/g,(m,d)=>v[d?d-1:i++]??''); };
function look(s,quiet) { const [k,v]=split(s), w=D.get(k); if (w!==undefined) return [fill(w,v),true]; let ok=true, at=0;
  const one=q=>{ const m=(q.match(/#/g)||[]).length, w=v.slice(at,at+m), t=D.get(q), raw=fill(q,w); at+=m; if (t!==undefined) return fill(t,w); for (const [x,y] of rules) if (x.test(raw)) return raw.replace(x,y); if (needs(q)&&!HAN.test(q)) { ok=false; if (!quiet) miss.set(q,raw); } return raw; };
  return [k.split(SENT).map(one).reduce((a,b)=>a+(!a||/[\u3000-\u303f\uff00-\uffef]$/.test(bare(a))?'':' ')+b,''),ok]; }
function tr(s) { return !zh||typeof s!=='string'||!/[A-Za-z]{2}/.test(s)?s:s.match(/^\s*/)[0]+look(s)[0]+s.match(/\s*$/)[0]; }
const add=o=>{ for (const k in o) D.set(k.replace(/\s+/g,' ').trim(),o[k]); };

/* words for the voice: formulas inside a sentence are read in a simple way */
const W=zh?{over:'分之',sq:'的平方 ',pow:'的',root:'根号',mat:' 矩阵 ',neg:'负',cmd:{le:'小于等于',ge:'大于等于',lt:'小于',gt:'大于',to:'趋于',approx:'约等于',ne:'不等于',cdot:'乘',times:'乘',pm:'正负',propto:'正比于',partial:'偏',nabla:'梯度',infty:'无穷大',int:'积分',sum:'求和',varphi:'phi',xi:'xi',mid:'竖线',cdots:'等等'},ch:{'=':'等于','+':'加','-':'减','<':'小于','>':'大于'}}
 :{over:' over ',sq:' squared ',pow:' to the power ',root:' root of ',mat:' the matrix ',neg:' minus ',cmd:{le:'is at most',ge:'is at least',lt:'is less than',gt:'is greater than',to:'to',approx:'is about',ne:'is not',cdot:'times',times:'times',pm:'plus or minus',propto:'is proportional to',partial:'partial',nabla:'gradient',infty:'infinity',int:'the integral of',sum:'the sum of',varphi:'phi',xi:'xi',mid:'given',cdots:'and so on'},ch:{'=':' equals ','+':' plus ','-':' minus ','<':' is less than ','>':' is greater than '}};
function math(t) { let o; t=t.replace(/\\begin\{\w+\}([\s\S]*?)\\end\{\w+\}/g,(m,x)=>W.mat+x.replace(/&|\\\\/g,', ')).replace(/\\(?:mathbf|text|bar|hat)\{([^{}]*)\}/g,' $1'); do { o=t; t=t.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g,(m,a,b)=>zh?`${b}${W.over}${a}`:`${a}${W.over}${b}`).replace(/\\sqrt\{([^{}]*)\}/g,(m,a)=>W.root+a).replace(/\^\{([^{}]*)\}/g,(m,a)=>zh?`的${a}次方`:W.pow+a).replace(/_\{([^{}]*)\}/g,' $1'); } while (o!==t);
  return t.replace(/\^2/g,W.sq).replace(/\^(\w)/g,(m,a)=>zh?`的${a}次方`:W.pow+a).replace(/_/g,' ').replace(/'/g,zh?'撇':' prime').replace(/\\(?:,|;|!|left|right|quad)/g,' ').replace(/\\([a-z]+)/gi,(m,a)=>` ${W.cmd[a]??a} `).replace(/(^|[(,=]\s*)-/g,(m,a)=>a+W.neg).replace(/[-=+<>]/g,m=>W.ch[m]).replace(/[{}|\\]/g,' '); }
const say=s=>{ const d=document.createElement('div'); d.innerHTML=s.replace(/\$\$[^$]+\$\$/g,' ').replace(/\$([^$]+)\$/g,(m,x)=>` ${math(x).replace(/</g,'')} `); return d.textContent.replace(/\s+/g,' ').trim(); };

/* the lessons are replaced as a whole, step by step; states, tests and formulas of the proofs stay as they are */
function apply(L,tracks) { if (!zh) return; for (const k in tracks) tracks[k]=tr(tracks[k]); for (const l of L) { const z=lessons[l.id]; if (!z) { miss.set('lesson '+l.id,l.id); continue; } l.title=z.title; l.why=z.why; z.steps.forEach((q,i)=>{ const s=l.steps[i]; s.t=q.t; s.h=q.h; if (q.task) s.task=[q.task,s.task[1]]; if (q.ask) s.ask={...s.ask,q:q.ask[0],o:q.ask[1],w:q.ask[2]}; }); l.proof={c:z.proof[0],r:l.proof.r.map((r,i)=>[r[0],z.proof[1][i]])}; } }

/* ---------- the page itself ---------- */
const SKIP='script,style,textarea,pre,code,math,.eq,[translate=no]', INLINE=/^(I|B|SUB|SUP|A|SPAN|SMALL|BR|EM|STRONG)$/;
function node(x) { if (x.nodeType===3) { if (!x.parentElement||x.parentElement.closest(SKIP)) return; const t=tr(x.data); if (t!==x.data) x.data=t; return; }
  if (x.nodeType!==1||x.closest(SKIP)) return; for (const a of ['aria-label','placeholder','title','alt']) if (x.hasAttribute(a)) { const v=x.getAttribute(a),t=tr(v); if (t!==v) x.setAttribute(a,t); }
  if (/^(P|LI|H1|H2|H3|DIV)$/.test(x.tagName)&&x.firstElementChild&&[...x.querySelectorAll('*')].every(e=>INLINE.test(e.tagName))) { const h=x.innerHTML, [t,ok]=look(h,true); if (ok) { if (HAN.test(t)&&t!==h.replace(/\s+/g,' ').trim()) x.innerHTML=t; return; } }
  for (const c of [...x.childNodes]) node(c); }
function button() { const nav=document.querySelector('header nav'); if (!nav||nav.querySelector('.lang')) return; const b=document.createElement('button'); b.className='lang'; b.type='button'; b.setAttribute('translate','no'); b.lang=zh?'en':'zh-CN'; b.textContent=zh?'English':'中文'; b.style.cssText='background:none;color:#fff;border:1px solid #ffffff80;border-radius:6px;min-height:0;padding:6px 13px;margin-left:8px;font:inherit;font-weight:600;cursor:pointer'; b.onclick=()=>{ try { localStorage.setItem(KEY,zh?'en':'zh'); } catch {} const u=new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.set('lang',zh?'en':'zh'); location.replace(u); } else location.reload(); }; nav.append(b); }
button();
if (zh) { document.documentElement.lang='zh-CN'; const c=CanvasRenderingContext2D.prototype, own=x=>x.canvas.id!=='stage'&&x.canvas.id!=='hero'; for (const f of ['fillText','measureText']) { const o=c[f]; c[f]=function(s,...a) { return o.call(this,own(this)?s:tr(String(s)),...a); }; }
  const all=()=>{ document.title=tr(document.title); node(document.body); }; new MutationObserver(L=>{ for (const m of L) { if (m.type==='childList') m.addedNodes.forEach(node); else node(m.target); } }).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-label','placeholder','title']}); all(); addEventListener('DOMContentLoaded',all); }
return {zh,lang,rules,tr,add,say,apply,lessons,miss,split,D};
})();
