/* The pages Home (#map), Lesson (#body) and Practice (#work). Content is in lessons.js, exercises in practice.js. */
(() => {
const $=i=>document.getElementById(i), h=Tex.html, {P,save}=Practice, by=id=>LESSONS.find(l=>l.id===id);
const total=l=>l.steps.length+1; /* steps and the proof */
const progress=l=>{ const s=(P.seen[l.id]||[]).filter(Boolean).length/total(l), p=Math.min(5,P.prac[l.id]?.[2]||0)/5; return Math.min(1,.6*Math.min(1,s)+.4*p); };
const next=()=>LESSONS.find(l=>progress(l)<1&&l.need.every(n=>(P.seen[n]||[]).filter(Boolean).length>0))||LESSONS.find(l=>progress(l)<1)||LESSONS[0];
const ring=v=>{ const c=2*Math.PI*14; return `<svg class="ring${v>=1?' full':''}" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="14"/>${v>0?`<circle class="p" cx="17" cy="17" r="14" stroke-dasharray="${c*v} ${c}"/>`:''}</svg>`; };

/* ---------- home ---------- */
if ($('map')) {
  const M=$('map'), n=next(); M.innerHTML='<svg class="lines" aria-hidden="true"></svg>'+LESSONS.map(l=>`<a class="node${l===n?' next':''}" id="n-${l.id}" href="lesson.html#${l.id}" style="grid-area:${l.at[1]+1}/${l.at[0]+1}"><b>${l.title}</b>${ring(progress(l))}<span>${l.why}<span class="vh">, ${Math.round(progress(l)*100)} % done</span></span></a>`).join('');
  const lines=()=>{ const o=M.getBoundingClientRect(); M.querySelector('svg').innerHTML=LESSONS.flatMap(l=>l.need.map(k=>{ const a=$('n-'+k).getBoundingClientRect(),b=$('n-'+l.id).getBoundingClientRect(),x1=a.right-o.left,y1=a.top+a.height/2-o.top,x2=b.left-o.left,y2=b.top+b.height/2-o.top,m=x2-Math.min(26,(x2-x1)/2); return `<path class="${progress(by(k))>=.6?'on':''}" d="M${x1},${y1}C${m},${y1} ${x2-(x2-x1)*.6},${y2} ${x2},${y2}"/>`; })).join(''); };
  new ResizeObserver(lines).observe(M); const st=$('start'); st.href='lesson.html#'+n.id; st.textContent=Object.keys(P.seen).length?`Continue: ${n.title}`:'Start with the derivative';
  const w=P.wrong.length; $('wrongs').textContent=w?`You have ${w} question${w>1?'s':''} to try again.`:'Questions you get wrong are kept here until you solve them.';
  /* the curve at the top */
  const cv=$('hero'), g=cv.getContext('2d'), F=x=>.9*Math.sin(x*1.1)+.32*Math.sin(2.7*x+.6), dF=x=>.99*Math.cos(x*1.1)+.864*Math.cos(2.7*x+.6); let x=-1, held=false, idle=!matchMedia('(prefers-reduced-motion:reduce)').matches, t0=null, W,H,X,Y; const mid=()=>W>820?.66:.5;
  function paint() { const d=Math.min(2,devicePixelRatio||1); W=cv.clientWidth; H=cv.clientHeight; if (cv.width!==Math.round(W*d)||cv.height!==Math.round(H*d)) { cv.width=Math.round(W*d); cv.height=Math.round(H*d); } g.setTransform(d,0,0,d,0,0); g.clearRect(0,0,W,H); const s=Math.max(W/9,H/6), cy=W>820?H*.38:H*.55; X=v=>W*mid()+v*s; Y=v=>cy-v*s; const r=Math.ceil(W/s);
    g.lineWidth=1; g.strokeStyle='#1b303a'; g.beginPath(); for (let i=-r;i<=r;i+=.5) { g.moveTo(X(i),0); g.lineTo(X(i),H); } for (let i=-6;i<=6;i+=.5) { g.moveTo(0,Y(i)); g.lineTo(W,Y(i)); } g.stroke(); g.strokeStyle='#3c5561'; g.beginPath(); g.moveTo(0,Y(0)); g.lineTo(W,Y(0)); g.moveTo(X(0),0); g.lineTo(X(0),H); g.stroke();
    const line=(f,c,w,da=[])=>{ g.strokeStyle=c; g.lineWidth=w; g.setLineDash(da); g.lineJoin='round'; g.beginPath(); for (let p=0;p<=W;p+=2) { const v=(p-W*mid())/s; p?g.lineTo(p,Y(f(v))):g.moveTo(p,Y(f(v))); } g.stroke(); g.setLineDash([]); };
    const fade=()=>{ if (W<=820) return; const q=g.createLinearGradient(0,0,W*.5,0); q.addColorStop(0,'#0d1b22'); q.addColorStop(.55,'#0d1b22e6'); q.addColorStop(1,'#0d1b2200'); g.fillStyle=q; g.fillRect(0,0,W*.5,H); };
    const m=dF(x),y=F(x),L=1.5/Math.hypot(1,m); line(dF,'#00a888',2,[6,6]); line(F,'#338ced',5); fade(); g.strokeStyle='#fff'; g.lineWidth=3.5; g.lineCap='round'; g.beginPath(); g.moveTo(X(x-L),Y(y-m*L)); g.lineTo(X(x+L),Y(y+m*L)); g.stroke(); g.setLineDash([3,5]); g.lineWidth=1.5; g.strokeStyle='#9db3bd'; g.beginPath(); g.moveTo(X(x),Y(y)); g.lineTo(X(x),Y(m)); g.stroke(); g.setLineDash([]); for (const [v,c,R] of [[m,'#00a888',7],[y,'#e76624',13]]) { g.beginPath(); g.arc(X(x),Y(v),R,0,7); g.fillStyle=c; g.fill(); g.lineWidth=3; g.strokeStyle='#0d1b22'; g.stroke(); }
    $('slope').innerHTML=`slope at this point<b>${m.toFixed(2).replace('-','−')}</b>${Math.abs(m)<.06?'flat: a top or a valley':m>0?'the curve is rising':'the curve is falling'}`; }
  const loop=t=>{ t0??=t; if (idle) { x=1.9*Math.sin((t-t0)/2600-.55); paint(); requestAnimationFrame(loop); } };
  const at=e=>{ const b=cv.getBoundingClientRect(), s=Math.max(W/9,H/6); x=Math.max(-W*mid()/s+.15,Math.min(W*(1-mid())/s-.15,(e.clientX-b.left-W*mid())/s)); paint(); };
  cv.onpointerdown=e=>{ idle=false; held=true; cv.setPointerCapture(e.pointerId); at(e); }; cv.onpointermove=e=>{ if (held) at(e); }; cv.onpointerup=cv.onpointercancel=()=>{ held=false; }; cv.onkeydown=e=>{ const d={ArrowLeft:-.08,ArrowRight:.08}[e.key]; if (d) { idle=false; x=Math.max(-4,Math.min(4,x+d)); paint(); e.preventDefault(); } };
  new ResizeObserver(paint).observe(cv); paint(); requestAnimationFrame(loop);
}

/* ---------- lesson ---------- */
if ($('body')) {
  let L,i=0;
  const mark=(k,v)=>{ const s=P.seen[L.id]??=[]; if ((s[k]||0)<v) { s[k]=v; save(); } };
  function dots() { const s=P.seen[L.id]||[]; $('dots').innerHTML=[...L.steps.map((x,k)=>[k+1,x.t]),['Proof','Proof'],['Practice','Practice']].map(([t,l],k)=>`<button data-i="${k}" aria-label="${k<L.steps.length?`Step ${t}: ${h(l).replace(/<[^>]+>/g,'')}`:l}" title="${k<L.steps.length?l:''}" class="${k===L.steps.length+1?(Practice.mastered(L.id)?'ok':P.prac[L.id]?'was':''):s[k]===2?'ok':s[k]?'was':''}" ${k===i?'aria-current="step"':''}>${t}</button>`).join(''); }
  function foot() { const n=L.steps.length, j=LESSONS.indexOf(L), nx=LESSONS[j+1]; return `<div class="nav2"><button id="prev" ${i?'':'disabled'}>Back</button>${i<=n?`<button id="fwd" class="go">${i===n-1?'See the proof':i===n?'Practise':'Next'}</button>`:nx?`<a class="btn go" href="lesson.html#${nx.id}">Next lesson: ${nx.title}</a>`:'<a class="btn go" href="index.html">Back to the map</a>'}</div>`; }
  function wire() { $('prev').onclick=()=>open(i-1); const f=$('fwd'); if (f) f.onclick=()=>open(i+1); }
  function open(k,focus=true) { const n=L.steps.length; i=Math.max(0,Math.min(n+1,k)); const s=L.steps[i], B=$('body'); Film.stop(); Lab.watch(null); if (i<=n) mark(i,1); history.replaceState(null,'',`#${L.id}/${i+1}`);
    if (s) { B.innerHTML=`<h2 tabindex="-1">${h(s.t)}</h2>${h(s.h)}${s.task?`<div class="do" id="do"><i aria-hidden="true">✓</i><div><b>Try it.</b> ${h(s.task[0])}<span id="dq" role="status"></span></div></div>`:''}${s.ask?'<div class="askbox" id="ask"></div>':''}${foot()}`; Lab.go(L.lab,s.lab,s.show); const F=document.querySelector('.fig #ctl'); F.hidden=!F.children.length;
      if (s.task) { const won=()=>{ $('do').classList.add('won'); $('dq').innerHTML=' <b>Done.</b>'; }; if (P.seen[L.id]?.[i]===2) won(); const at=i; Lab.watch(S=>{ if (at===i&&S.touched&&$('do')&&!$('do').classList.contains('won')&&s.task[1](S)) { mark(at,2); won(); dots(); } }); }
      if (s.ask) ask($('ask'),s.ask); }
    else if (i===n) { Lab.go(L.lab,L.steps.at(-1).lab,L.steps.at(-1).show); proof(B); }
    else { if (!Lab.state[L.lab]) Lab.go(L.lab,L.steps.at(-1).lab,L.steps.at(-1).show); practice(B); }
    wire(); dots(); if (focus) { B.querySelector('h2')?.focus({preventScroll:true}); if (innerWidth<1100) B.scrollIntoView({block:'start'}); else scrollTo(0,0); } }
  function ask(el,a) { el.innerHTML=`<p>${h(a.q)}</p>${a.o.map((o,k)=>`<label class="opt"><input type="radio" name="ask" value="${k}"><span>${h(o)}</span></label>`).join('')}<div role="status"></div>`; el.onchange=e=>{ const k=+e.target.value, ok=k===a.a; el.querySelectorAll('.opt').forEach((o,j)=>{ o.classList.toggle('yes',ok&&j===k); o.classList.toggle('no',!ok&&j===k); }); el.lastElementChild.innerHTML=`<p class="why ${ok?'good':'bad'}"><b>${ok?'Correct.':'Not quite.'}</b> ${h(a.w[k])}${ok?'':' Try another answer.'}</p>`; if (ok) { mark(i,2); dots(); } }; }
  function proof(B) { let c=1; const R=L.proof.r, draw=()=>{ B.innerHTML=`<h2 tabindex="-1">Why is it true?</h2><p><b>Claim.</b> ${h(L.proof.c)}</p><p class="m">Try to find each next line yourself before you show it.</p><ol class="proof">${R.slice(0,c).map(([f,w])=>`<li>${Tex(f,true)}<p>${h(w)}</p></li>`).join('')}</ol>${c<R.length?`<div class="row"><button id="line" class="go">Show the next line</button><button id="all">Show all</button></div>`:'<p class="good"><b>This completes the proof.</b></p>'}${foot()}`; if (c<R.length) { $('line').onclick=()=>{ c++; draw(); $('line')?.focus(); }; $('all').onclick=()=>{ c=R.length; draw(); }; } else { mark(i,2); dots(); } wire(); }; draw(); }
  function practice(B) { let x=Practice.fresh(L.id); const draw=()=>{ const s=P.prac[L.id]?.[2]||0; B.innerHTML=`<h2 tabindex="-1">Practice</h2><div class="streak" role="img" aria-label="${s} of 5">${[0,1,2,3,4].map(k=>`<i class="${k<s?'on':''}"></i>`).join('')}<span>${s>=5?'Mastered. Go on as long as you like.':'Fill the five bars. A wrong answer takes one away.'}</span></div><div id="ex"></div>${foot()}`; Practice.show($('ex'),x,{done:()=>{ const b=document.createElement('button'); b.className='go'; b.textContent='Next question'; b.style.marginTop='14px'; b.onclick=()=>{ x=Practice.fresh(L.id,x.k); draw(); }; $('ex').append(b); b.focus({preventScroll:true}); const n=P.prac[L.id][2]; B.querySelectorAll('.streak i').forEach((e,k)=>e.classList.toggle('on',k<n)); dots(); }}); wire(); }; draw(); }
  function load() { const [id,s]=location.hash.slice(1).split('/'); L=by(id)||LESSONS[0]; document.title=`${L.title} - Scene agents`; $('title').textContent=L.title; $('track').textContent=TRACKS[L.track]; open((+s||1)-1,false); }
  $('film').onclick=()=>Film.start(L,Math.min(i,L.steps.length),{enter:k=>{ const s=L.steps[k]||L.steps.at(-1); i=k; mark(k,1); Lab.watch(null); Lab.go(L.lab,s.lab,s.show); dots(); },close:k=>open(k,false)});
  $('dots').onclick=e=>{ const b=e.target.closest('button'); if (b) { open(+b.dataset.i,false); $('dots').querySelector('[aria-current]').focus(); } };
  addEventListener('hashchange',()=>{ load(); scrollTo(0,0); }); addEventListener('DOMContentLoaded',load);
}

/* ---------- practice ---------- */
if ($('work')) {
  let mode='one', id=by(location.hash.slice(1))?.id||next().id; const W=$('work'), side=$('side');
  const list=()=>{ side.hidden=mode!=='one'; side.innerHTML=LESSONS.map(l=>`<button data-id="${l.id}" aria-pressed="${l.id===id}">${l.title}<small>${P.prac[l.id]?.[2]||0}/5</small></button>`).join(''); document.querySelectorAll('.ways button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===mode)); $('nw').textContent=P.wrong.length?` (${P.wrong.length})`:''; };
  const btn=(t,f,cls='go')=>{ const b=document.createElement('button'); b.className=cls; b.textContent=t; b.style.marginTop='14px'; b.onclick=f; return b; };
  function one(x=Practice.fresh(id)) { W.innerHTML=`<h2 style="font-size:22px;margin-bottom:12px">${by(id).title}</h2><div id="ex"></div><p class="m" style="margin-top:18px">Stuck? <a href="lesson.html#${id}">Read the lesson again</a>.</p>`; Practice.show($('ex'),x,{done:()=>{ list(); const b=btn('Next question',()=>one(Practice.fresh(id,x.k))); $('ex').append(b); b.focus({preventScroll:true}); }}); }
  function wrong() { W.innerHTML=P.wrong.length?`<div class="miss">${P.wrong.map((w,k)=>`<div id="w${k}"></div>`).join('')}</div>`:'<p>No open questions. When you answer one wrongly, it waits here until you solve it.</p>';
    P.wrong.slice().forEach((w,k)=>{ const x=Practice.make(...w), el=$('w'+k); Practice.show(el,x,{done:ok=>{ list(); el.append(btn('Same kind, new numbers',()=>{ const y=Practice.make(x.id,x.k,1+Math.floor(Math.random()*1e6)); Practice.show(el,y,{done:list}); title(el,y); },'')); }}); title(el,x); }); }
  const title=(el,x)=>el.insertAdjacentHTML('afterbegin',`<p class="m" style="margin:0 0 6px">${by(x.id).title}</p>`);
  function test() { const ids=LESSONS.map(l=>l.id), started=ids.filter(k=>P.seen[k]); let pool=started.length>=4?started:ids; const Q=[], q=[...pool].sort(()=>Math.random()-.5); while (Q.length<10) Q.push(Practice.fresh(q[Q.length%q.length],Q.find(y=>y.id===q[Q.length%q.length])?.k)); const got=[], t0=Date.now(); let k=0;
    const step=()=>{ if (k===10) return end(); W.innerHTML=`<p class="m" style="margin:0 0 6px">Question ${k+1} of 10, ${by(Q[k].id).title}</p><div id="ex"></div>`; Practice.show($('ex'),Q[k],{silent:true,done:(ok,v)=>{ got.push([ok,v]); k++; step(); W.querySelector('input')?.focus({preventScroll:true}); }}); };
    const end=()=>{ const s=got.filter(a=>a[0]).length, m=Math.max(1,Math.round((Date.now()-t0)/60000)), bad=[...new Set(Q.filter((x,j)=>!got[j][0]).map(x=>x.id))]; Q.forEach((x,j)=>Practice.note(x,got[j][0])); list(); W.innerHTML=`<p class="score">${s} / 10</p><p style="margin:10px 0 4px">in about ${m} minute${m>1?'s':''}. ${bad.length?`Look again at: ${bad.map(b=>`<a href="lesson.html#${b}">${by(b).title}</a>`).join(', ')}.`:'Everything correct.'}</p><div class="miss" style="margin-top:20px">${Q.map((x,j)=>`<div class="ex"><p class="m" style="margin:0 0 6px">${by(x.id).title}</p><div class="exq">${h(x.q)}</div><p style="margin-top:8px">Your answer: ${x.o?h(x.o[got[j][1]]):+(+got[j][1]).toFixed(5)}</p>${Practice.answer(x,got[j][0])}</div>`).join('')}</div>`; W.append(btn('New test',test)); scrollTo(0,0); };
    step(); }
  const go=()=>{ list(); ({one,wrong,test})[mode](); };
  document.querySelector('.ways').onclick=e=>{ const b=e.target.closest('button'); if (b) { mode=b.dataset.m; go(); } }; side.onclick=e=>{ const b=e.target.closest('button'); if (b) { id=b.dataset.id; go(); } };
  if (location.hash==='#wrong') mode='wrong'; if (location.hash==='#test') mode='test'; go();
}
})();
