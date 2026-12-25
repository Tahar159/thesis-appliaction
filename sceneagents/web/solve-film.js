/* The teacher film: every sentence goes with something that is drawn in the picture or written on the blackboard, and it stays there.
   The script is a list of lines {step, say, head, board, do}. It is made here from the solution, without AI; the AI can write a richer one.
   Film.pose() puts the drawing into the state of one moment, so the film on the page and the saved video use the same code. */
const Film = (() => {
const zh=I18N.zh, G=Geo, nm=G.name, KIND={seg:2,length:2,angle:3,right:3,fill:3,point:1,equal:4,show:1,fold:0}, REL=/=|\\approx|≈|\\le|\\ge|<|>|\\Rightarrow|\\pm|\\perp/;
/* sentences, without breaking a formula; a displayed formula ends its sentence */
function sentences(s) { const out=[]; let a=''; s=String(s||''); const push=()=>{ const q=a.trim(); a=''; if (!q) return; if (out.length&&q.length<4) out[out.length-1]+=q; else out.push(q); };
  for (let i=0;i<s.length;) { const two=s.slice(i,i+2); if (two==='[[') { const j=s.indexOf(']]',i); a+=s.slice(i,j<0?undefined:j+2); i=j<0?s.length:j+2; continue; } if (s[i]==='$') { const d=two==='$$'?'$$':'$', j=s.indexOf(d,i+d.length); a+=s.slice(i,j<0?undefined:j+d.length); i=j<0?s.length:j+d.length; if (d==='$$') { while (/[.。]/.test(s[i]||'')) i++; push(); } continue; }
    a+=s[i]; if (/[。！？]/.test(s[i])||(/[.!?]/.test(s[i])&&(i+1>=s.length||/\s/.test(s[i+1])))) push(); i++; } push(); return out; }
const maths=s=>[...String(s).matchAll(/\$\$([^$]+)\$\$|\$([^$]+)\$/g)].map(m=>(m[1]??m[2]).trim());
/* what is worth writing on the blackboard */
const chalk=s=>maths(s).filter(x=>REL.test(x)).map(x=>x.replace(/[.,。，]\s*$/,''));
/* "$BDE$" in a sentence means three points of the drawing */
function letters(x,P) { const T=x.match(/[A-Z][₀-₉\d]*['′]?/g); if (!T||T.join('')!==x.replace(/\s/g,'')) return null; const Q=T.map(nm); return Q.every(k=>P[k])&&new Set(Q).size===Q.length?Q:null; }
/* one drawing action: ["seg","A","B"], ["length","A","B","5"], ["angle","B","A","C","60°"], ["right","B","A","C"], ["equal","A","B","C","D"], ["fill","A","B","C"], ["point","A"], ["show","id"], ["fold"].
   A length or an angle that does not agree with the drawing is not written. */
function action(q,b) { const L=(Array.isArray(q)?q:q&&typeof q==='object'?[q.a||q.type,...[].concat(q.pts||q.on||[]),...(q.label!==undefined?[q.label]:[])]:[q]).map(x=>String(x??'')), a=L[0]; if (!Object.hasOwn(KIND,a)) return null; if (a==='fold') return {a,pts:[]}; let R=L.slice(1);
  if (R.length&&/^[A-Z][A-Z\d'′₀-₉]+$/.test(R[0])&&a!=='show'&&!b.P[nm(R[0])]) { const T=R[0].match(/[A-Z][₀-₉\d]*['′]?/g); R=[...T,...R.slice(1)]; }
  if (a==='show') { const id=nm(R[0]||''); return b.O[id]||b.P[id]||b.list.some(o=>o.pts?.length===2&&[o.pts.join(''),[...o.pts].reverse().join('')].map(nm).includes(id))?{a,pts:[id]}:null; }
  const pts=[]; while (R.length&&b.P[nm(R[0])]&&(pts.length<(a==='fill'?8:a==='equal'?8:KIND[a]))) pts.push(nm(R.shift())); if (pts.length<KIND[a]||(a==='equal'&&pts.length%2)||new Set(pts).size<(a==='equal'?2:pts.length)) return null; const o={a:a==='right'?'angle':a,pts}; let wrong=false;
  if (a==='right'&&Math.abs(G.val(`ang(${pts.join(',')})`,b)-90)>.3) return {wrong:true}; if (a==='equal') { const D=[]; for (let i=0;i<pts.length;i+=2) D.push(G.val(`dist(${pts[i]},${pts[i+1]})`,b)); if (!D.every(d=>G.near(d,D[0],5e-3))) return {wrong:true}; }
  const lab=G.fill(R[0]||'',b).replace(/^\$+|\$+$/g,'').slice(0,24); if (lab&&a!=='right') { o.label=lab; if (a==='length'||a==='angle') { let v=null; try { v=G.val(lab.replace(/^[^=≈]*[=≈]/,''),{v:{},P:{},O:{}}); } catch {} if (v!==null&&!G.near(v,G.val(`${a==='length'?'dist':'ang'}(${pts.join(',')})`,b),8e-3)) { delete o.label; wrong=true; } } } return wrong?{...o,wrong}:o; }
const acts=(L,b)=>{ let wrong=0; const out=(Array.isArray(L)?L:[]).slice(0,6).map(q=>{ let o=null; try { o=action(q,b); } catch {} if (o?.wrong) { wrong++; delete o.wrong; } return o?.a?o:null; }).filter(Boolean); return {out,wrong}; };
const flat=p=>!Object.keys(p.points||{}).length&&!(p.objects||[]).length, slate=p=>flat(p)||p.visual==='board';
/* actions that follow from the words of a sentence */
function guess(s,b) { const out=[]; for (const x of maths(s)) { const Q=letters(x,b.P); if (!Q) continue; if (Q.length===1) out.push({a:'point',pts:Q}); if (Q.length===2) out.push({a:'seg',pts:Q}); if (Q.length===3) out.push({a:'fill',pts:Q}); } return out.slice(0,3); }
function auto(p,v) { const b=G.build(p,v), out=[], add=(step,text,head,given,show,write)=>sentences(text).forEach((s,i,A)=>{ let d=given?acts(i===A.length-1?given.slice(i).flat():given[i],b).out:guess(s,b); if (i===0&&show) d=[...acts(show.map(k=>['show',k]),b).out,...d]; out.push({step,say:s,head:i?'':head,board:write?[].concat(write[i]||[]):step<0?[]:chalk(s),do:d}); });
  add(-1,p.text,'',p.do); if (G.folds(p)&&out.length) { const q=out.at(-1); q.do=[{a:'fold',pts:[]}]; } (p.steps||[]).forEach((s,k)=>add(k,s.h||s.t,s.t,s.do,s.show,s.board)); if (p.answer?.text) out.push({step:p.steps.length-1,say:p.answer.text,head:zh?'答案':'Answer',board:[],do:[],end:true}); return {lines:out,by:'auto',wrong:0}; }
/* a script written by the AI: unknown names and wrong lengths are thrown away */
function tidy(o,p,v) { const b=G.build(p,v), str=(x,n)=>typeof x==='string'||typeof x==='number'?String(x).slice(0,n):''; let wrong=0, step=-1, seen=-2; const src=Array.isArray(o?.lines)?o.lines:[], lines=src.slice(0,60).map(q=>{ if (!q||typeof q!=='object') return null; const say=str(q.say,600).trim(); if (!say) return null; const k=Math.round(+q.step); if (Number.isFinite(k)) step=Math.max(step,Math.min(p.steps.length-1,k-1)); const r=acts(q.do,b); wrong+=r.wrong; const board=[].concat(q.board??[]).map(x=>str(x,300).trim().replace(/^\$+|\$+$/g,'')).filter(x=>x&&!Rich.bad([`$${x}$`]).length).slice(0,4), head=step>=0&&step!==seen?p.steps[step].t:''; seen=step; return {step,say,head,board,do:r.out}; }).filter(Boolean);
  if (lines.length<3) throw Error('the script has too few lines'); if (lines.at(-1).step<p.steps.length-1) throw Error('the script does not reach the last step'); lines.forEach(l=>l.board=l.board.filter(x=>{ const r=G.sums(`$${x}$`); wrong+=r.bad.length; return !r.bad.length; })); if (G.folds(p)&&!lines.some(l=>l.do.some(d=>d.a==='fold'))) { const i=Math.max(0,lines.findLastIndex(l=>l.step<0)); lines[i].do.push({a:'fold',pts:[]}); } if (p.answer?.text) lines.push({step:p.steps.length-1,say:p.answer.text,head:zh?'答案':'Answer',board:[],do:[],end:true}); return {lines,by:'ai',wrong}; }
const of=(p,v)=>p.film?.lines?.length?p.film:auto(p,v);

/* ---------- time ---------- */
const DUR=a=>a==='fold'?2.6:.9, ease=x=>{ x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
const plan=l=>{ let t=.25; return l.do.map(d=>{ const s=t; t+=DUR(d.a)*(d.a==='show'?.3:.85); return s; }); };
const moving=l=>{ const T=plan(l); return Math.max(1,...l.do.map((d,i)=>T[i]+DUR(d.a)))+.1; };
const need=(l,n)=>Math.max(2.6,n/(zh?5:14)+.9,moving(l)+.6);
function pose(B,F,i,t) { const l=F.lines[i], T=plan(l), at=F.lines.findIndex(q=>q.do.some(d=>d.a==='fold')), key=m=>m.a+[...m.pts].sort().join(','), M=new Map(); F.lines.slice(0,i).forEach(q=>q.do.forEach(d=>{ if (/^(show|point|fold)$/.test(d.a)||(d.a==='fill'&&q.step!==l.step)) return; const old=M.get(key(d)); M.set(key(d),{...d,label:d.label||old?.label,k:1}); }));
  l.do.forEach((d,j)=>{ const k=ease((t-T[j])/DUR(d.a)), old=M.get(key(d)); M.set(key(d),{...d,label:d.label||old?.label,k:old?1:k}); }); /* a length says the same as a coloured line, so one of them is enough */ for (const m of [...M.values()]) if (m.a==='length') M.delete('seg'+[...m.pts].sort().join(','));
  B.quiet=true; B.step=l.step; B.prev=i?F.lines[i-1].step:-1; B.grow=ease(t/1.1); B.marks=[...M.values()]; B.fold=at<0||i>at?1:i<at?0:ease((t-T[l.do.findIndex(d=>d.a==='fold')])/2.6); }

/* ---------- words and blackboard ---------- */
const line=(x,b)=>Rich.html(`$$${G.fill(x,b)}$$`), words=(s,b)=>Rich.html(G.fill(s,b));
const board=(F,i,b)=>F.lines.slice(0,i+1).map((l,k)=>`${l.head?`<h4>${words(l.head,b)}</h4>`:''}${l.board.map(x=>`<div class="ch${k===i?' now':''}">${line(x,b)}</div>`).join('')}${l.end?`<div class="ch end${k===i?' now':''}">${words(l.say,b)}</div>`:''}`).join('');
const caption=(l,b)=>`<p>${l.end?`<b>${zh?'答案':'Answer'}:</b> `:''}${words(l.say,b)}</p>`;
/* a problem without a useful picture: its solution grows on a blackboard */
const steps=(p,at,b)=>`<h3>${Rich.esc(p.title)}</h3><p class="q">${words(p.text,b)}</p>${(p.steps||[]).slice(0,at+1).map((s,k)=>{ const C=[].concat(s.board||chalk(s.h)); return `<div class="st${k===at?' now':''}"><h4>${k+1}. ${words(s.t,b)}</h4>${C.length?C.map(x=>`<div class="ch">${line(x,b)}</div>`).join(''):`<p>${words(s.h,b)}</p>`}</div>`; }).join('')}${at===p.steps.length-1&&p.answer?.text?`<div class="ch end">${words(p.answer.text,b)}</div>`:''}`;
return {sentences,chalk,auto,tidy,of,need,moving,pose,board,caption,words,steps,slate,flat,acts};
})();
