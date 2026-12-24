{
const $=i=>document.getElementById(i), esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`), cv=$('cv'), ctx=cv.getContext('2d');
let sir, t=0, playing=true, last=0, sel=null, grid=false, hist=[], fut=[], tab='semantic', busy=null, model=false, img=null, recording=false, log=[];
const KEY='scene-agents-log'; try { log=JSON.parse(localStorage.getItem(KEY))||[]; } catch {}
const say=(m,bad)=>{ $('msg').textContent=m; $('msg').className=bad?'bad':'m'; };
const dirty=()=>{ if (!playing) paint(); };
function paint() { Engine.render(ctx,sir,t,{grid,selected:recording?null:sel}); const D=Engine.duration(sir); $('time').max=D; $('time').value=t; $('clock').textContent=`${t.toFixed(1)} / ${D.toFixed(1)} s`; }
function setPlay(p) { playing=p; $('play').textContent=p?'Pause':'Play'; }
function tick(now) { const d=Math.min(.1,(now-last)/1000); last=now; if (playing&&sir) { t+=d; const D=Engine.duration(sir); if (t>=D) { if (recording) { t=D; } else t=0; } paint(); } requestAnimationFrame(tick); }
function show(s,{keep,time}={}) { if (keep&&sir) { hist.push(JSON.stringify(sir)); if (hist.length>60) hist.shift(); fut=[]; } sir=s; if (time!==undefined) t=time; if (sel&&!sir.geometric[sel]) select(null); refresh(); }
function refresh() { $('undo').disabled=!hist.length; $('redo').disabled=!fut.length; report(); code(); dirty(); }
function report() {
  const q=Engine.evaluate(sir);
  $('sc').innerHTML=[['Element localization','loc'],['Layout coherence','lay'],['Semantic consistency','sem']].map(([n,k])=>`<div>${n}<b>${Math.floor(q[k]*100)}%</b><div class="bar"><div style="width:${q[k]*100}%"></div></div><small>${q.ok[k]} of ${q.tot[k]} checks passed</small></div>`).join('');
  $('iss').innerHTML=q.issues.slice(0,12).map(i=>`<li><b>${esc(i.id)}</b> ${esc(i.msg)}</li>`).join('')+(q.issues.length>12?`<li>and ${q.issues.length-12} more</li>`:'');
}
const LAYERS={semantic:'Semantic layer',geometric:'Geometric layer',visual:'Visual layer',timeline:'Timeline'};
const pretty=v=>JSON.stringify(v,null,1).replace(/\{[^{}[\]]*\}|\[[^{}[\]]*\]/g,m=>m.replace(/\s*\n\s*/g,' '));
function code() { $('tabs').innerHTML=Object.entries(LAYERS).map(([k,n])=>`<button role="tab" data-k="${k}" aria-selected="${k===tab}">${n}</button>`).join(''); $('code').value=pretty(sir[tab]); }
$('tabs').onclick=e=>{ const k=e.target.dataset.k; if (k) { tab=k; code(); } };
$('apply').onclick=()=>{ try { const v=JSON.parse($('code').value); show(Engine.normalize({...structuredClone(sir),[tab]:v}),{keep:true}); say(`${LAYERS[tab]} applied.`); } catch (e) { say('That layer is not valid JSON: '+e.message,true); $('msg').scrollIntoView({block:'center'}); } };

/* select, drag, inspect */
function select(id) { sel=id; const o=id&&sir.semantic.objects.find(v=>v.id===id); $('ins').hidden=!o; if (!o) return dirty(); const g=sir.geometric[id]||{}, c=sir.visual.styles[id]?.color;
  $('insn').textContent=`${o.label} (${o.type})`;
  $('insf').innerHTML=Object.entries(g).filter(([,v])=>typeof v!=='object').map(([k,v])=>`<label>${esc(k)}<input id="f-${esc(k)}" data-k="${esc(k)}" type="${typeof v==='number'?'number':'text'}" step="any" value="${esc(v)}"></label>`).join('')+(g.values?`<label>values<input id="f-values" data-k="values" type="text" value="${esc(g.values.join(', '))}"></label>`:'')+`<label>colour<input id="f-color" data-k="color" type="color" value="${c||'#006a94'}" style="height:44px;padding:2px"></label>`; dirty(); }
$('insf').onchange=e=>{ const k=e.target.dataset.k, s=structuredClone(sir); if (k==='color') s.visual.styles[sel]={...s.visual.styles[sel],color:e.target.value}; else s.geometric[sel][k]=k==='values'?e.target.value.split(/[,，\s]+/).filter(Boolean).map(Number):e.target.value; show(Engine.normalize(s),{keep:true}); };
$('insx').onclick=()=>select(null);
const pos=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)/r.width*Engine.W,(e.clientY-r.top)/r.height*Engine.H];};
let drag=null;
cv.onpointerdown=e=>{ if (recording) return; const [x,y]=pos(e), id=Engine.hit(Engine.stateAt(sir,t),x,y); select(id); if (id&&sir.geometric[id]) { drag={id,x,y,g:structuredClone(sir.geometric[id]),before:JSON.stringify(sir),moved:false}; cv.setPointerCapture(e.pointerId); } };
cv.onpointermove=e=>{ if (!drag) return; const [x,y]=pos(e); if (!drag.moved&&Math.hypot(x-drag.x,y-drag.y)<.3) return; if (!drag.moved) sir=structuredClone(sir); if (Engine.dragTo(sir,drag.id,drag.g,x-drag.x,y-drag.y)) drag.moved=true; dirty(); };
cv.onpointerup=cv.onpointercancel=()=>{ if (drag?.moved) { hist.push(drag.before); fut=[]; refresh(); select(drag.id); const ev=sir.timeline.some(v=>v.target===drag.id&&(v.action==='drive'||v.action==='tween')); say(ev?'Moved. The timeline also animates this element, so its motion may override the new position.':'Moved on the grid. Linked elements followed.'); } drag=null; };
cv.onkeydown=e=>{ const d={ArrowLeft:[-.25,0],ArrowRight:[.25,0],ArrowUp:[0,-.25],ArrowDown:[0,.25]}[e.key]; if (d&&sel) { e.preventDefault(); const s=structuredClone(sir); if (Engine.dragTo(s,sel,s.geometric[sel],...d)) { show(s,{keep:true}); select(sel); } } else if (e.key===' ') { e.preventDefault(); setPlay(!playing); } };
$('undo').onclick=()=>{ if (hist.length) { fut.push(JSON.stringify(sir)); sir=JSON.parse(hist.pop()); select(null); refresh(); } };
$('redo').onclick=()=>{ if (fut.length) { hist.push(JSON.stringify(sir)); sir=JSON.parse(fut.pop()); select(null); refresh(); } };
$('play').onclick=()=>setPlay(!playing);
$('time').oninput=e=>{ setPlay(false); t=+e.target.value; paint(); };
$('grid').onclick=()=>{ grid=!grid; $('grid').setAttribute('aria-pressed',grid); $('grid').textContent=grid?'Hide grid':'Show grid'; dirty(); };
$('ex').innerHTML='<option value="">Open an example…</option>'+EXAMPLES.map((e,i)=>`<option value="${i}">${e.name}</option>`).join('');
$('ex').onchange=e=>{ const x=EXAMPLES[e.target.value]; e.target.value=''; if (!x||busy) return; $('ask').value=x.prompt; show(Engine.normalize(x.sir),{keep:true,time:0}); setPlay(true); say(`Built-in example, written by hand: ${x.name}. Press Build to have the agents make their own version.`); };

/* agents */
const ROLES=[
  ['coordinator','Coordinator','Scores the task and assigns model capacity'],
  ['vision','Visual encoder','Reads the reference image'],
  ['parser','Instruction parsing','Builds the semantic layer'],
  ['geometry','Geometric fusion','Builds coordinates and equations'],
  ['style','Visual fusion','Builds colours and line styles'],
  ['animation','Scene animation','Builds the timeline'],
  ['single','Single agent','Baseline: one agent writes the whole scene'],
  ['qa','Quality assurance','Checks consistency and sends feedback']];
const steps={};
function agents() { const open=new Set([...document.querySelectorAll('#ag details[open]')].map(d=>d.dataset.r));
  $('ag').innerHTML=ROLES.map(([r,n,d])=>{ const s=steps[r]||{}; return `<li><details data-r="${r}" class="${s.state||''}" ${open.has(r)?'open':''}><summary><i></i><b>${n}</b><span class="m">${s.state==='done'&&s.secs?s.secs.toFixed(1)+' s':s.state==='working'?'Working':s.state==='failed'?'Failed':s.state==='skipped'?'Not used':''}</span><small>${esc(s.msg||d)}${s.tier?`, ${s.tier} model`:''}</small></summary>${s.out?`<pre>${esc(pretty(s.out).slice(0,12000))}</pre>`:'<p class="m" style="padding-bottom:10px">Its output appears here after a run.</p>'}</details></li>`; }).join(''); }
const why=e=>`The run stopped: ${e?.message||'unknown error'}`;
const post=(url,body,signal)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
const dataURL=f=>new Promise((ok,no)=>{ const r=new FileReader(); r.onload=()=>ok(r.result); r.onerror=()=>no(r.error); r.readAsDataURL(f); });
/* The server runs the AutoGen pipeline and streams one JSON object per line: start, step, scene, done or error. */
async function runAgents({instruction,image,mode,policy,signal,onStep,onScene}) {
  const res=await post('/api/build',{instruction,image:image?await dataURL(image):null,mode,policy},signal);
  if (!res.ok) throw Error((await res.json().catch(()=>({}))).error||`HTTP ${res.status}`);
  const rd=res.body.getReader(), dec=new TextDecoder(); let buf='', out=null;
  const stop=()=>busy?.id&&post('/api/stop',{id:busy.id}).catch(()=>{}); signal.addEventListener('abort',stop,{once:true});
  for (;;) { const {value,done}=await rd.read(); if (done) break; buf+=dec.decode(value,{stream:true}); let i;
    while ((i=buf.indexOf('\n'))>=0) { const line=buf.slice(0,i); buf=buf.slice(i+1); if (!line.trim()) continue; const m=JSON.parse(line);
      if (m.kind==='start') busy.id=m.id; else if (m.kind==='step') onStep(m.role,m); else if (m.kind==='scene') onScene(Engine.normalize(m.sir));
      else if (m.kind==='done') out=m; else if (m.kind==='error') throw Error(m.error); } }
  if (!out) throw Error(signal.aborted?'Stopped.':'The connection to the app closed early.');
  const r=out.record; return {sir:Engine.normalize(out.sir),first:out.first,final:out.final,rec:{calls:r.calls,retries:r.retries,rounds:r.rounds,secs:r.seconds,tokens:(r.prompt_tokens||0)+(r.completion_tokens||0)}};
}
function setBusy(c) { busy=c; $('build').disabled=!!c||!model; $('edgo').disabled=!!c||!model; $('stop').hidden=!c; if (model) $('build').textContent=c?'Working…':'Build scene'; }
$('stop').onclick=()=>busy?.abort();
$('build').onclick=async()=>{
  const instruction=$('ask').value.trim(); if (!instruction) { $('note').textContent='Write an instruction first.'; return $('ask').focus(); }
  const c=new AbortController(), mode=$('mode').value, policy=mode==='single'?'uniform':$('pol').value, hasImg=!!img, before=JSON.stringify(sir); setBusy(c); select(null); for (const k in steps) delete steps[k]; agents(); $('note').textContent='';
  try {
    const r=await runAgents({instruction,image:img,mode,policy,signal:c.signal,onStep:(k,v)=>{steps[k]={...steps[k],...v};agents();},onScene:s=>{ sir=s; t=Math.min(t,Engine.duration(s)); refresh(); }});
    hist.push(before); fut=[]; sir=r.sir; t=0; setPlay(true); refresh();
    const P=v=>+(v*100).toFixed(1), f=r.first, q=r.final;
    log.unshift({time:new Date().toLocaleString('sv-SE'),instruction,image:hasImg?'yes':'no',method:mode,capacity:policy,elements:r.sir.semantic.objects.length,calls:r.rec.calls,feedback_rounds:r.rec.rounds,retries:r.rec.retries,seconds:+r.rec.secs.toFixed(1),tokens:r.rec.tokens,draft_localization:P(f.loc),draft_layout:P(f.lay),draft_semantic:P(f.sem),final_localization:P(q.loc),final_layout:P(q.lay),final_semantic:P(q.sem),open_issues:q.issues.length}); saveLog();
    say(`Built by the agents in ${(+r.rec.secs).toFixed(0)} seconds with ${r.rec.calls} model calls and ${r.rec.tokens} tokens.`);
  } catch (e) { for (const k in steps) if (steps[k].state==='working') steps[k].state='failed'; agents(); sir=JSON.parse(before); refresh(); const m=c.signal.aborted?'Stopped. The previous scene is back.':why(e); $('note').textContent=m; say(m,!c.signal.aborted); }
  setBusy(null);
};
$('ed').onsubmit=async e=>{ e.preventDefault(); const v=$('say').value.trim(); if (!v||busy||!model) return; const c=new AbortController(); setBusy(c); say('Changing the scene…');
  try { const res=await post('/api/edit',{sir,instruction:v},c.signal), d=await res.json(); if (!res.ok) throw Error(d.error||`HTTP ${res.status}`); show(Engine.normalize(d.sir),{keep:true}); $('say').value=''; say('Changed. Use Undo to go back.'); } catch (x) { say(c.signal.aborted?'Stopped.':why(x),!c.signal.aborted); } setBusy(null); };
$('pick').onclick=()=>$('file').click();
$('file').onchange=e=>{ img=e.target.files[0]||null; if (img) { $('thumb').src=URL.createObjectURL(img); } $('thumb').hidden=$('unpick').hidden=!img; };
$('unpick').onclick=()=>{ img=null; $('file').value=''; $('thumb').hidden=$('unpick').hidden=true; };

/* log */
const COLS=[['time','Time'],['instruction','Instruction'],['method','Method'],['capacity','Capacity'],['elements','Elements'],['calls','Calls'],['feedback_rounds','Rounds'],['seconds','Seconds'],['final_localization','Localization %'],['final_layout','Layout %'],['final_semantic','Semantic %']];
const NAMES={loop:'Feedback loop',multi:'No feedback',single:'Single agent',adaptive:'Adaptive',uniform:'Uniform'};
function saveLog() { try { localStorage.setItem(KEY,JSON.stringify(log.slice(0,500))); } catch {} drawLog(); }
function drawLog() { $('csv').disabled=$('clr').disabled=!log.length; $('log').innerHTML=log.length?`<table><thead><tr>${COLS.map(c=>`<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${log.slice(0,50).map(r=>`<tr>${COLS.map(([k,n])=>`<td data-l="${n}">${esc(NAMES[r[k]]??r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`:'<p style="margin-top:12px">No runs yet. Build the same instruction with each of the three methods to compare them.</p>'; }
let armed=false; $('clr').onclick=()=>{ if (!armed) { armed=true; $('clr').textContent='Clear all rows?'; setTimeout(()=>{armed=false;$('clr').textContent='Clear log';},4000); return; } armed=false; $('clr').textContent='Clear log'; log=[]; saveLog(); };
const save=(filename,data)=>{ const a=document.createElement('a'), u=URL.createObjectURL(data); a.href=u; a.download=filename; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),5000); say(`${filename} saved to your downloads folder.`); };
$('csv').onclick=()=>{ const K=Object.keys(log[0]), q=v=>{ v=String(v??''); if (/^[=+\-@]/.test(v)&&isNaN(v)) v="'"+v; return `"${v.replace(/"/g,'""')}"`; }; const csv='\ufeff'+[K.join(),...log.map(r=>K.map(k=>q(r[k])).join())].join('\r\n'); save('scene-experiments.csv',new Blob([csv],{type:'text/csv'})); };
$('png').onclick=()=>{ Engine.render(ctx,sir,t,{}); cv.toBlob(b=>save('scene.png',b)); };
$('js').onclick=()=>save('scene.json',new Blob([JSON.stringify(sir,null,1)],{type:'application/json'}));
$('vid').onclick=()=>{ if (recording) return; const D=Engine.duration(sir), type=['video/mp4','video/webm;codecs=vp9','video/webm'].find(x=>MediaRecorder.isTypeSupported(x)); if (!type) return say('This browser cannot record video.',true);
  const r=new MediaRecorder(cv.captureStream(30),{mimeType:type,videoBitsPerSecond:6e6}), parts=[]; r.ondataavailable=e=>e.data.size&&parts.push(e.data); select(null); recording=true; $('vid').disabled=true; t=0; setPlay(true); r.start(); say(`Recording ${D.toFixed(0)} seconds. Keep this tab in front.`);
  const id=setInterval(()=>{ if (t>=D) { clearInterval(id); r.stop(); } else if (!playing) setPlay(true); },100); r.onstop=()=>{ recording=false; $('vid').disabled=false; const x=type.split(';')[0]; save('scene.'+x.split('/')[1],new Blob(parts,{type:x})); }; };

/* boot */
const boot=d=>{ d=d||{}; sir=Engine.normalize(d.sir||EXAMPLES[0].sir); t=d.sir?d.t||0:5.2; $('ask').value=d.ask??EXAMPLES[0].prompt; $('say').value=d.say||''; if (d.mode) $('mode').value=d.mode; if (d.pol) $('pol').value=d.pol; if (d.sir) say('Your scene was restored.'); if (matchMedia('(prefers-reduced-motion:reduce)').matches) setPlay(false); agents(); drawLog(); refresh(); paint(); requestAnimationFrame(n=>{last=n;tick(n);}); document.fonts?.ready.then(()=>{refresh();}); };
/* a scene handed over by the Maths lab */
let handed=null; try { handed=JSON.parse(sessionStorage.getItem('scene-open')); sessionStorage.removeItem('scene-open'); } catch {}
boot(handed); if (handed?.sir) say('Scene from the Maths lab. Every part is editable, and the quality checks below apply to it.');
$('edgo').disabled=true; $('png').hidden=$('js').hidden=$('vid').hidden=false;
fetch('/api/status').then(r=>r.json()).then(st=>{ model=!!st.model; $('note').textContent=st.note; $('imgrow').hidden=!st.vision;
  if (model) setBusy(busy); else $('build').textContent='Model not connected'; }).catch(()=>{ const local=/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
  $('build').textContent=local?'App server not reachable':'Agents run on your computer';
  $('note').innerHTML=local?'Start it with: <code>python -m sceneagents app</code>':'This online version plays, edits and saves scenes. To build new scenes with the AI agents, download the app and double-click its start file: see the <a href="https://github.com/Tahar159/thesis-appliaction#readme">instructions</a>.'; });
window.__app={get sir(){return sir;},get log(){return log;}};
}
