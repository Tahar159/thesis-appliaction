/* Plays a lesson like a video: the text appears piece by piece, the picture moves by itself, and a voice of the browser can read along.
   Nothing is recorded or downloaded: each film is made from the same lesson data (lessons.js) while it runs. */
const Film = (() => {
/* What moves in each step. One object is one phase; all phases of a step share its time.
   name: target value, or [start, end]. _: 1 runs the lab as its Play button does. */
const MOVES={
 derivative:[[{h:.8},{x:1.5}],[{h:.01}],[{h:.01}],[{x:0},{x:2},{x:3}],[{x:2}]],
 integral:[[{n:60}],[{n:80}],[{n:30}],[{b:3}]],
 solid:[[{tilt:55},{turn:60},{pos:20}],[{pos:85}],[{tilt:55,turn:45},{pos:[20,50]}],[{pos:[0,100]}],[{pos:[0,100]},{tilt:70},{pos:[100,0]}],[{tilt:63},{tilt:85}]],
 taylor:[[{order:7}],[{order:11}],[{order:15}],[{order:14},{at:1}]],
 gradient:[[{x:-1.5},{th:90},{y:1.2}],[{x:1.55,y:0}],[{th:210}],[{x:.1,y:.1}],[{th:180}]],
 maps:[[{k:[0,1]},{k:[0,1]}],[{a:0,c:1},{b:-1,d:0}],[{a:1,c:-.5},{d:-1}],[{b:2,c:2}]],
 eigen:[[{vx:1,vy:1}],[{a:2.5,d:1.2}],[{a:0,b:-1,c:1,d:0}],[{vx:.3,vy:1.5}]],
 fourier:[[{_:1,N:[1,25]}],[{_:1,N:20}],[{_:1,N:3}],[{N:40}]],
 ode:[[{_:1}],[{_:1}],[{_:1}],[{_:1},{c:.4},{_:1}],[{_:1}]],
 clt:[[{_:1}],[{_:1},{n:16},{_:1}],[{_:1},{n:30},{_:1}],[{_:1}]],
 bayes:[[{prev:5},{prev:1}],[{prev:30}],[{spec:99.9}],[{_:1}],[{H:140,T:60}]],
 descent:[[{_:1}],[{lr:-.65},{_:1}],[{_:1}],[{_:1}],[{_:1}]],
 neural:[[{_:1}],[{_:1}],[{_:1}],[{_:1}],[{_:1}],[{_:1}]],
 attention:[[{_:1}],[{beta:16}],[{beta:20}],[{_:1}],[{_:1}]]};
const $=i=>document.getElementById(i), zh=I18N.zh, plain=s=>{ const d=document.createElement('div'); d.innerHTML=s; return d.textContent; };
const reading=(s,f)=>{ const t=plain(s.replace(/\$[^$]+\$/g,'xx')); return Math.max(f?3.6:2.2,(zh?t.length/5.2:t.length/15)+(f?3:.9)); };
let R=null;

/* the pieces of a film: {i: step, h: html, say: words for the voice or '', d: seconds} */
function script(L) { const out=[]; const add=(i,h,say=h,cls='')=>out.push({i,h,cls,say:I18N.say(say),d:reading(h,/\$\$/.test(h))});
  L.steps.forEach((s,i)=>{ out.push({i,title:s.t,h:'',say:I18N.say(s.t),d:1.6+s.t.length*(zh?.12:.04)});
    for (const m of s.h.match(/\$\$[^$]+\$\$|<p>[\s\S]*?<\/p>|<li>[\s\S]*?<\/li>/g)||[]) { if (m[0]==='$') add(i,m,''); else if (m.startsWith('<li>')) add(i,m.replace('<li>','<p class="li">').replace('</li>','</p>'),m); else add(i,m); }
    if (s.ask) { add(i,`<p><b>${s.ask.q}</b></p><p class="opts">${s.ask.o.join(' &nbsp;|&nbsp; ')}</p>`,s.ask.q,'q'); out.at(-1).d+=3; add(i,`<p><b class="yes">${s.ask.o[s.ask.a]}</b></p><p>${s.ask.w[s.ask.a]}</p>`,s.ask.w[s.ask.a],'a'); }
    if (s.task) add(i,`<p><b>Your turn after the film.</b> ${I18N.tr(s.task[0])}</p>`,s.task[0],'q'); });
  const n=L.steps.length; out.push({i:n,title:'Why is it true?',h:'',say:I18N.say(I18N.tr('Why is it true?')),d:2}); add(n,`<p><b>Claim.</b> ${L.proof.c}</p>`,L.proof.c); for (const [f,w] of L.proof.r) add(n,`$$${f}$$<p>${w}</p>`,w); return out; }

function start(L,i,api) { stop(); const P=script(L); let at=Math.max(0,P.findIndex(p=>p.i===i&&p.title)); R={L,P,at,api,step:-1,t:0,run:true,voice:R0.voice,speed:R0.speed,done:false};
  $('body').innerHTML=`<div class="film"><div class="fbar"><button id="fp" class="go">Pause</button><button id="fb">Back</button><button id="fn">Skip</button><button id="fv" aria-pressed="false">Voice</button><label>Speed <select id="fs"><option value=".75">0.75</option><option value="1">1</option><option value="1.5">1.5</option><option value="2">2</option></select></label><button id="fx">Close the film</button></div><div class="ftrack" id="ft" title="Click to jump"><i></i></div><h2 id="fh"></h2><div id="fl"></div><p class="m" id="fm" role="status"></p></div>`;
  $('fs').value=String(R.speed); $('fp').onclick=()=>{ if (R.done) { R.done=false; R.at=0; R.step=-1; enter(); set(true); } else set(!R.run); }; $('fb').onclick=()=>jump(R.at-1); $('fn').onclick=()=>jump(R.at+1); $('fx').onclick=close; $('fs').onchange=e=>{ R0.speed=R.speed=+e.target.value; if (R.voice) speak(); };
  $('fv').onclick=()=>{ R0.voice=R.voice=!R.voice; voiceState(); R.voice?speak():hush(); }; $('ft').onclick=e=>{ const b=$('ft').getBoundingClientRect(); jump(Math.floor((e.clientX-b.left)/b.width*R.P.length)); };
  voiceState(); enter(); R.timer=setInterval(tick,50); R.last=performance.now(); $('fp').focus({preventScroll:true}); if (innerWidth<=1100) document.querySelector('.fig').scrollIntoView(); }
const R0={voice:false,speed:1};
function set(on) { R.run=on; $('fp').textContent=R.done?'Play again':on?'Pause':'Play'; const s=window.speechSynthesis; if (s&&R.voice) on?(R.said===R.at?s.resume():speak()):s.pause(); }
function jump(k) { if (!R) return; R.done=false; R.at=Math.max(0,Math.min(R.P.length-1,k)); enter(); set(true); }
function close() { const {api,step}=R; stop(); api.close(Math.max(0,step)); }
function stop() { if (!R) return; clearInterval(R.timer); hush(); R=null; }
function enter() { const p=R.P[R.at]; R.t=0; R.wait=false;
  if (R.step!==p.i) { R.step=p.i; R.api.enter(p.i); if (innerWidth<=1100) document.querySelector('.fig').scrollIntoView(); R.S=Lab.state[R.L.lab]; R.from={...R.S}; R.ph=-1; const own=R.P.filter(q=>q.i===p.i); R.total=own.reduce((s,q)=>s+q.d,0); $('fl').innerHTML=own.filter(q=>!q.title).map(q=>`<div class="fpart ${q.cls||''}">${Tex.html(q.h)}</div>`).join(''); $('fh').innerHTML=Tex.html(own[0].title||''); }
  const own=R.P.map((q,k)=>[q,k]).filter(([q])=>q.i===p.i&&!q.title); [...$('fl').children].forEach((e,j)=>{ e.classList.toggle('in',own[j][1]<=R.at); e.classList.toggle('now',own[j][1]===R.at); });
  const now=$('fl').querySelector('.now'); if (now&&innerWidth>1100) { const b=now.getBoundingClientRect(); if (b.bottom>innerHeight-30||b.top<90) now.scrollIntoView({block:'center',behavior:'smooth'}); }
  if (R.voice) speak(); }
/* position inside the current step, 0 to 1 */
const part=()=>{ let s=0; for (let k=0;k<R.at;k++) if (R.P[k].i===R.step) s+=R.P[k].d; return Math.min(1,(s+Math.min(R.t,R.P[R.at].d))/R.total); };
function tick() { const now=performance.now(), dt=Math.min(.2,(now-R.last)/1000); R.last=now; if (!R.run||R.done) return; R.t+=dt*R.speed; motion(dt); $('ft').firstElementChild.style.width=`${100*(R.at+Math.min(1,R.t/R.P[R.at].d))/R.P.length}%`;
  if (R.t>=R.P[R.at].d&&(!R.wait||R.t>R.P[R.at].d*3+6)) { if (R.at+1<R.P.length) { R.at++; enter(); } else { R.done=true; set(false); hush(); $('fm').textContent='The end. Close the film to do the tasks and questions yourself.'; } } }
function motion(dt) { const M=MOVES[R.L.id]?.[R.step]; if (!M) return; const O=Lab.LABS[R.L.lab], S=R.S, x=Math.min(.9999,part()/.92)*M.length, k=Math.min(M.length-1,Math.floor(x)), m=M[k]; if (k!==R.ph) { R.ph=k; R.from={...S}; }
  const e=(u=>u*u*(3-2*u))(Math.min(1,(x-k)/.9)), C=O.ctl(S); for (const q in m) { if (q==='_') continue; const c=C.find(c=>c.k===q), [a,b]=Array.isArray(m[q])?m[q]:[R.from[q],m[q]]; let v=a+(b-a)*e; if (c?.s) v=+(c.a+Math.round((v-c.a)/c.s)*c.s).toFixed(6); if (v!==S[q]) { S[q]=v; O.set?.(S,q); } }
  if (m._) O.step(S,Math.min(.08,dt)*R.speed); Lab.paint(); }
/* the voice comes from the browser or the operating system, so it depends on the computer */
const voices=()=>window.speechSynthesis?speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().startsWith(zh?'zh':'en')):[];
function voiceState() { $('fv').setAttribute('aria-pressed',R.voice); $('fv').textContent=R.voice?'Voice on':'Voice off'; $('fm').textContent=R.voice&&!voices().length?'This browser has no voice for this language. The film goes on without sound.':''; }
function hush() { try { speechSynthesis.cancel(); } catch {} }
function speak() { hush(); const p=R.P[R.at]; R.said=R.at; R.wait=false; if (!p.say||!voices().length) return; const u=new SpeechSynthesisUtterance(p.say); u.lang=zh?'zh-CN':'en-US'; u.voice=voices().find(v=>v.lang.replace('_','-')===u.lang)||voices()[0]; u.rate=Math.min(1.8,R.speed); const run=R, at=R.at; R.wait=true; u.onend=u.onerror=()=>{ if (R===run&&R.at===at) R.wait=false; }; speechSynthesis.speak(u); }
if (window.speechSynthesis) speechSynthesis.getVoices();
document.addEventListener('visibilitychange',()=>{ if (document.hidden&&R&&R.run&&!R.done) set(false); });
return {start,stop,on:()=>!!R,script,MOVES,get state() { return R; }};
})();
