/* Agent network: replays recorded runs of the pipeline. Nothing here calls a language model. */
const Net = (() => {
const $=i=>document.getElementById(i), esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`), num=v=>Math.round(v).toLocaleString('en-US');
const C={box:'#17303b',line:'#3b5a67',ink:'#e8f1f4',mut:'#9db3bd',blue:'#338ced',orange:'#e76624',aqua:'#00a888',yellow:'#d28e05'};
const COND={single:'Single agent',multi:'Multi-agent, no feedback',loop:'Multi-agent with feedback',loop_adaptive:'Feedback and adaptive models'};
const SHORT={single:'Single agent',multi:'No feedback',loop:'Feedback',loop_adaptive:'Adaptive'};
const TASK={f1:'Tangent line',s1:'Bubble sort',c1:'Water molecule'};
const NODE={input:['Instruction',14,258,132],coordinator:['Coordinator',216,40,150],parser:['Parsing agent',216,258,150],geometry:['Geometry agent',424,166,150],style:['Visual agent',424,322,150],animation:['Animation agent',626,258,150],single:['Single agent',404,258,170],qa:['Quality checks',814,258,138]};
const CELL={semantic:['Semantic',236],geometric:['Geometric',376],visual:['Visual',516],timeline:['Timeline',656]}, H=86, SY=476;
const ABOUT={parser:'Reads the instruction and lists the objects and relations. It writes the semantic layer.',geometry:'Turns the plan into coordinates and equations. It writes the geometric layer.',style:'Chooses the theme, colours and line styles. It needs no coordinates, so it runs in parallel with the geometry agent.',animation:'Reads the finished layers and writes the timeline of events.',single:'The baseline: one agent writes all four layers in one reply.'};
let run,T=0,playing=false,pick='parser',last=0,st=0,shown=null,spd=20;
const end=()=>run.turns.at(-1).end, single=()=>run.condition==='single';
const done=()=>run.turns.filter(t=>t.end<=T+1e-6), act=()=>run.turns.filter(t=>t.start<=T&&t.end>T+1e-6);
const of=r=>run.turns.filter(t=>t.role===r);
const checks=()=>run.turns.filter(t=>t.issues);
/* position on a node's side */
const R=k=>[NODE[k][1]+NODE[k][3],NODE[k][2]+H/2], Lf=k=>[NODE[k][1],NODE[k][2]+H/2], B=(k,o=0)=>[NODE[k][1]+NODE[k][3]/2+o,NODE[k][2]+H], Tp=(k,o=0)=>[NODE[k][1]+NODE[k][3]/2+o,NODE[k][2]];
const bez=(a,b)=>{ const m=(b[0]-a[0])/2; return `M${a}C${a[0]+m},${a[1]} ${b[0]-m},${b[1]} ${b}`; }, vert=(a,b)=>{ const m=(b[1]-a[1])/2; return `M${a}C${a[0]},${a[1]+m} ${b[0]},${b[1]-m} ${b}`; };
const thick=k=>1.5+Math.min(11,k/900);
function edge(d,{w=1.5,col=C.line,on=false,flow=false,dash=''}) { return `<path d="${d}" fill="none" stroke="${on?col:C.line}" stroke-width="${on?w:1.5}" stroke-opacity="${on?.8:.7}" ${dash?`stroke-dasharray="${dash}"`:''}/>`+(flow?`<path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 15" stroke-dashoffset="${-(performance.now()/28)%16}"/>`:''); }
function graph() {
  const D=done(), A=act(), fin=r=>D.some(t=>t.role===r), work=r=>A.some(t=>t.role===r), tok=r=>D.filter(t=>t.role===r).reduce((s,t)=>s+t.out,0), over=T>=end()-1e-6; let e='',n='';
  const rep=A.find(t=>t.repair), reps=D.filter(t=>t.repair), layers=new Set(D.flatMap(t=>t.layer==='all'?Object.keys(CELL):[t.layer]));
  if (single()) { e+=edge(bez(R('input'),Lf('single')),{on:true,col:C.blue,w:2,flow:work('single')})+edge(bez(R('single'),Lf('qa')),{on:fin('single'),col:C.blue,w:thick(tok('single'))}); for (const k in CELL) e+=edge(vert(B('single'),[CELL[k][1]+62,SY]),{on:fin('single'),col:C.aqua,w:thick(tok('single')/4)}); }
  else {
    for (const k of ['parser','geometry','style','animation']) e+=edge(k==='parser'?`M${B('coordinator')}L${Tp('parser')}`:bez(R('coordinator'),Tp(k)),{dash:'4 5',on:work(k),col:C.yellow,w:2.5});
    e+=edge(bez(R('input'),Lf('parser')),{on:true,col:C.blue,w:2,flow:work('parser')});
    for (const k of ['geometry','style']) { e+=edge(bez(R('parser'),Lf(k)),{on:fin('parser'),col:C.blue,w:thick(tok('parser')),flow:A.some(t=>t.role===k&&!t.repair)}); e+=edge(bez(R(k),Lf('animation')),{on:fin(k),col:C.blue,w:thick(of(k)[0].out),flow:work('animation')&&fin(k)}); }
    e+=edge(bez(R('animation'),Lf('qa')),{on:fin('animation'),col:C.blue,w:thick(tok('animation'))});
    for (const [k,l] of [['parser','semantic'],['geometry','geometric'],['style','visual'],['animation','timeline']]) e+=edge(k==='geometry'?`M436,252C392,310 388,420 412,${SY}`:vert(B(k),[CELL[l][1]+62,SY]),{on:fin(k),col:C.aqua,w:thick(tok(k)/2)});
    if (run.condition.startsWith('loop')) { const q=Tp('qa'),t=Tp('geometry'); e+=edge(`M${q}C${q[0]},70 ${t[0]+60},70 ${t}`,{on:reps.length>0||!!rep,col:C.orange,w:3.5,dash:'9 5',flow:rep?.role==='geometry'}); n+=`<text x="702" y="88" text-anchor="middle" fill="${C.mut}" font-size="14">feedback: ${run.rounds?`${run.rounds} round${run.rounds>1?'s':''} in this run`:'not needed in this run'}</text>`; }
  }
  const c=checks().filter(t=>t.end<=T+1e-6).at(-1);
  for (const [k,[name,x,y,w]] of Object.entries(NODE)) {
    if (single()?!['input','single','qa'].includes(k):k==='single') continue;
    const tr=of(k), W=A.find(t=>t.role===k), F=D.filter(t=>t.role===k).at(-1), on=k==='input'||(k==='coordinator'&&T>0)||!!F||(k==='qa'&&c), col=W?C.yellow:on?C.blue:C.line;
    let a='',b='',p=0; if (tr.length) { const t=W||F||tr[0]; a=`${t.tier} model`; b=W?(W.repair?'repairing…':'working…'):F?`${num(tr.filter(z=>z.end<=T+1e-6).reduce((s,z)=>s+z.end-z.start,0))} s, ${num(tok(k))} tokens`:'waiting'; p=W?(T-W.start)/(W.end-W.start):F?1:0; }
    else if (k==='input') { a=TASK[run.task]; b='text only'; } else if (k==='coordinator') { a=`load L = ${fin('parser')?run.load[1]:run.load[0]}`; b=fin('parser')?`${run.n} objects found`:'first estimate'; } else { a=c?(c.issues.length?`${c.issues.length} problem${c.issues.length>1?'s':''}`:'no problems'):'waiting'; b=over?'final scene':''; p=c?1:0; }
    n+=`<g class="node" data-k="${k}" tabindex="0" role="button" aria-label="${name}: ${a}, ${b}"><rect class="box" x="${x}" y="${y}" width="${w}" height="${H}" rx="10" fill="${C.box}" stroke="${pick===k?'#fff':col}" stroke-width="${pick===k?3:2}"/><text x="${x+12}" y="${y+25}" fill="${C.ink}" font-size="16" font-weight="600">${name}</text><text x="${x+12}" y="${y+46}" fill="${C.mut}" font-size="13.5">${a}</text><text x="${x+12}" y="${y+64}" fill="${C.ink}" font-size="13.5">${b}</text>${tr.length||k==='qa'?`<rect x="${x+12}" y="${y+73}" width="${w-24}" height="4" rx="2" fill="${C.line}"/><rect x="${x+12}" y="${y+73}" width="${(w-24)*p}" height="4" rx="2" fill="${col}"/>`:''}</g>`; }
  n+=`<text x="222" y="${SY+36}" text-anchor="end" fill="${C.ink}" font-size="15" font-weight="600">Shared scene (SIR)</text>`;
  for (const [k,[l,x]] of Object.entries(CELL)) { const on=layers.has(k), W=A.some(t=>t.layer===k||t.layer==='all'); n+=`<rect x="${x}" y="${SY}" width="124" height="56" rx="8" fill="${on?'#0a5a4d':C.box}" stroke="${W?C.yellow:on?C.aqua:C.line}" stroke-width="2"/><text x="${x+62}" y="${SY+25}" text-anchor="middle" fill="${C.ink}" font-size="15" font-weight="600">${l}</text><text x="${x+62}" y="${SY+44}" text-anchor="middle" fill="${C.mut}" font-size="13">${W?'being written':on?'written':'empty'}</text>`; }
  const f=document.activeElement?.dataset?.k; $('graph').innerHTML=e+n; if (f) $('graph').querySelector(`[data-k="${f}"]`)?.focus({preventScroll:true});
}
/* The scene at this moment. Objects without geometry cannot be drawn yet, so they are listed instead. */
function snapshot() { const over=T>=end()-1e-6, D=done().sort((a,b)=>a.end-b.end), t=D.at(-1); if (over) return [run.sir,`Final scene. ${run.issues.length?`${run.issues.length} problem${run.issues.length>1?'s':''} left.`:'All quality checks passed.'} Task correctness ${+(run.score*100).toFixed(0)} %${run.failed?`: missing or wrong: ${run.failed}`:''}.`]; if (!t) return [null,'The canvas is empty until the agents write the shared scene.'];
  const G=D.findLast(q=>q.role==='geometry'||q.role==='single'); if (!G) { const p=D.find(q=>q.role==='parser'); const v=D.find(q=>q.role==='style'); return [{plan:p.scene.semantic.objects,styles:v?.scene.visual.styles},'The parsing agent has listed the objects. They have no coordinates yet.']; }
  const last=run.turns.filter(q=>q.end<=T+1e-6).at(-1), full=D.reduce((a,b)=>run.turns.indexOf(a)>run.turns.indexOf(b)?a:b), s=structuredClone(full.scene); if (!D.some(q=>q.role==='style')&&!single()) s.visual={theme:'board',grid:false,styles:{}}; if (!Object.keys(s.geometric).length) s.geometric=G.scene.geometric; return [s,D.some(q=>q.role==='animation'||q.role==='single')?'The timeline is written, so the scene moves.':`Coordinates are ready${D.some(q=>q.role==='style')?' and colours are applied':''}. There is no timeline yet, so nothing moves.`]; }
const ctx=$('out').getContext('2d');
function scene(dt) { const [s,msg]=snapshot(), key=msg+done().length+run.condition+run.task; if (key!==shown) { shown=key; st=0; $('when').textContent=msg; } st+=dt;
  if (s?.semantic) { if (st>Engine.duration(s)) st=0; Engine.render(ctx,s,st,{}); return; }
  ctx.setTransform(1,0,0,1,0,0); ctx.globalAlpha=1; ctx.fillStyle='#0d1b22'; ctx.fillRect(0,0,960,540); if (!s) return; ctx.textAlign='left'; ctx.textBaseline='middle'; s.plan.slice(0,11).forEach((o,i)=>{ const y=50+i*44; ctx.fillStyle=s.styles?.[o.id]?.color||'#5d7884'; ctx.fillRect(40,y-8,16,16); ctx.fillStyle=C.ink; ctx.font='600 22px system-ui'; ctx.fillText(o.type,72,y); ctx.fillStyle=C.mut; ctx.font='20px system-ui'; ctx.fillText(o.label.slice(0,70),190,y); }); }
const pretty=v=>JSON.stringify(v,null,1).replace(/\{[^{}[\]]*\}|\[[^{}[\]]*\]/g,m=>m.replace(/\s*\n\s*/g,' '));
let detailKey='';
function detail() { const D=done(), key=[pick,D.length,run.task,run.condition].join(); if (key===detailKey) return; detailKey=key; $('dn').textContent=NODE[pick][0]; let h='';
  if (pick==='input') h=`<p>“${esc(run.instruction)}”</p><p class="m">Benchmark task ${run.task}, domain ${run.domain}. The answer key is hidden from the agents.</p>`;
  else if (pick==='coordinator') h=`<p>This part is a rule, not a language model. It scores the task load and gives each agent a model size.</p><div class="eq">L = n + 2m + 2v</div><div class="vals"><span>first estimate, from text length</span><b>${run.load[0]}</b><span>n, objects found by the parser</span><b>${run.n}</b><span>2m, contains mathematics</span><b>${run.load[1]-run.n}</b><span>2v, has a reference image</span><b>0</b><span>final load L</span><b>${run.load[1]}</b></div><p>${run.condition==='loop_adaptive'?'Parsing uses the light model when the first estimate is 4 or less. Geometry and animation move to the strong model when L is above 16. The visual agent always uses the light model.':'In this method every agent gets the standard model, so differences come from the method and not from the model.'}</p>`;
  else if (pick==='qa') { const c=checks().filter(t=>t.end<=T+1e-6), q=run.quality, over=T>=end()-1e-6; h=`<p>Also a rule-based program. It checks positions, overlaps and relations, and ${run.condition.startsWith('loop')?'sends each problem back to the agent that caused it, for at most 2 rounds.':'in this method it only measures.'}</p>`+(c.length?c.map((t,i)=>`<h3 style="margin-top:12px">${i?`After repair ${i}`:'First draft'}: ${t.issues.length?`${t.issues.length} problem${t.issues.length>1?'s':''}`:'no problems'}</h3>${t.issues.length?`<ul class="issues">${t.issues.slice(0,8).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}`).join(''):'<p class="m">Nothing to check yet.</p>')+(over?`<div class="vals">${[['localization','loc'],['layout','lay'],['semantics','sem']].map(([l,k])=>`<span>${l}</span><b>${q.ok[k]} of ${q.tot[k]} checks</b>`).join('')}</div>`:''); }
  else { const all=of(pick), F=D.filter(t=>t.role===pick); h=`<p>${ABOUT[pick]}</p>`+(all.length?`<div class="vals"><span>model size</span><b>${all[0].tier}</b><span>calls in this run</span><b>${all.length}</b></div>`:'')+(F.length?F.map(t=>`<h3 style="margin-top:12px">${t.repair?'Repair':'Reply'}: ${num(t.end-t.start)} s, ${num(t.prompt)} tokens in, ${num(t.out)} out</h3><pre tabindex="0">${esc(pretty(t.reply))}</pre>`).join(''):'<p class="m">Its recorded reply appears here when it finishes.</p>'); }
  $('dd').innerHTML=h; }
function compare() { const rs=Object.keys(COND).map(c=>RUNS.find(r=>r.task===run.task&&r.condition===c)).filter(Boolean); const bar=(t,f,l,mx)=>`<div><h3>${t}</h3>${rs.map(r=>`<div class="hb ${r===run?'now':''}" title="${COND[r.condition]}: ${l(r)}"><span>${SHORT[r.condition]}</span><div><i style="width:${f(r)/mx*100}%"></i></div><b>${l(r)}</b></div>`).join('')}</div>`;
  const max=f=>Math.max(...rs.map(f)), tk=r=>r.prompt+r.out; $('cmp').innerHTML=bar('Task correctness',r=>r.score,r=>`${Math.round(r.score*100)} %`,1)+bar('Time',r=>r.seconds,r=>`${num(r.seconds)} s`,max(r=>r.seconds))+bar('Tokens',tk,r=>num(tk(r)),max(tk));
  $('note').textContent='One recorded run per method. Three tasks with one repeat are too few to say which method is better; the full experiment needs 360 runs.'; }
function frame(now) { const dt=Math.min(.1,(now-last)/1000); last=now; if (playing) { T=Math.min(end(),T+dt*spd); if (T>=end()) setPlay(false); } draw(dt); requestAnimationFrame(frame); }
let gk=''; function draw(dt=0) { const k=[T,pick,run.task,run.condition].join(); if (k!==gk) { gk=k; graph(); detail(); $('time').max=end(); $('time').value=T; $('clock').textContent=`${num(T)} of ${num(end())} s`; } scene(dt); }
function setPlay(p) { playing=p; $('play').textContent=p?'Pause':T>=end()-1e-6?'Play again':'Play'; }
function choose(task,cond) { run=RUNS.find(r=>r.task===task&&r.condition===cond)||RUNS[0]; T=0; pick=single()?'single':'parser'; gk=detailKey=''; $('task').value=run.task; $('cond').value=run.condition; $('src').textContent=`Replay of a real run recorded on 19 December 2026 (${run.calls} model call${run.calls>1?'s':''}, ${num(run.prompt+run.out)} tokens). Replaying costs nothing. Line thickness shows how many tokens an agent wrote. Click any box to inspect it.`; compare(); setPlay(false); draw(); }
$('task').innerHTML=[...new Set(RUNS.map(r=>r.task))].map(t=>`<option value="${t}">${esc(TASK[t]||t)}</option>`).join(''); $('cond').innerHTML=Object.entries(COND).map(([k,l])=>`<option value="${k}">${l}</option>`).join('');
$('task').onchange=$('cond').onchange=()=>choose($('task').value,$('cond').value);
$('speed').onchange=e=>{ spd=+e.target.value; };
$('play').onclick=()=>{ if (!playing&&T>=end()-1e-6) T=0; setPlay(!playing); };
$('next').onclick=()=>{ setPlay(false); const t=[...new Set(run.turns.map(t=>t.end))].sort((a,b)=>a-b).find(e=>e>T+1e-6); if (t===undefined) { T=0; setPlay(false); return; } T=t; pick=run.turns.find(q=>q.end===t).role; setPlay(false); };
$('time').oninput=e=>{ T=+e.target.value; setPlay(false); };
const sel=e=>{ const n=e.target.closest?.('.node'); if (n) { pick=n.dataset.k; draw(); } };
$('graph').onpointerdown=sel; $('graph').onkeydown=e=>{ if (e.key==='Enter'||e.key===' ') { e.preventDefault(); sel(e); } };
choose('f1','loop'); requestAnimationFrame(t=>{ last=t; frame(t); });
return {choose,seek:v=>{T=v;draw();},get run(){return run;}};
})();
