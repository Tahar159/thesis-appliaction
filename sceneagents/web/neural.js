/* The page "Neural network": controls, the picture of the network, the answer map, the mathematics of one neuron and the challenges.
   The calculation is in neural-net.js. The idea of a network you can play with comes from TensorFlow Playground (playground.tensorflow.org). */
(() => {
const $=i=>document.getElementById(i), t=(a,b)=>I18N.zh?b:a, el=(tag,cls,html='')=>{ const e=document.createElement(tag); if (cls) e.setAttribute('class',cls); e.innerHTML=html; return e; };
const num=(v,d=3)=>!Number.isFinite(v)?'–':(v!==0&&Math.abs(v)<10**-d/2?v.toExponential(1):v.toFixed(d)).replace(/-/g,'−'), TX=(s,b)=>Tex(s,b);
const ICON={play:'<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>',pause:'<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',step:'<svg viewBox="0 0 24 24"><path d="M5 4v16l10-8zM16 4h3v16h-3z"/></svg>',reset:'<svg viewBox="0 0 24 24"><path d="M12 5V1L6 6l6 5V7a5.5 5.5 0 1 1-5.5 5.5h-2A7.5 7.5 0 1 0 12 5z"/></svg>'};
const SETS={circle:t('Circle','圆形'),xor:t('Checkerboard','棋盘'),clouds:t('Two clouds','两团点'),spiral:t('Spiral','螺旋'),plane:t('Slope','斜面'),hills:t('Hills','山丘')};
const PICK={
 lr:[t('Learning rate','学习率'),[.00001,.0001,.001,.003,.01,.03,.1,.3,1,3,10].map(v=>[v,v===.00001?'0.00001':String(v)])],
 act:[t('Activation','激活函数'),[['relu','ReLU'],['tanh','Tanh'],['sigmoid','Sigmoid'],['linear',t('None (linear)','无（线性）')]]],
 reg:[t('Regularization','正则化'),[['none',t('None','无')],['L1','L1'],['L2','L2']]],
 rate:[t('Regularization rate','正则化强度'),[0,.001,.003,.01,.03,.1,.3,1].map(v=>[v,String(v)])],
 problem:[t('Problem type','问题类型'),[['classification',t('Two groups','分成两类')],['regression',t('Predict a number','预测数值')]]],
 speed:[t('Speed','速度'),[['slow',t('Slow','慢')],['normal',t('Normal','正常')],['fast',t('Fast','快')]]]};
const SLIDE={share:[t('Data used for training','训练数据比例'),10,90,10,'%'],noise:[t('Noise','噪声'),0,50,5,''],batch:[t('Batch size','批量大小'),1,30,1,'']};

$('app').innerHTML=`
<div class="head"><h1>${t('Neural network','神经网络')}</h1><p>${t('Press the play button and watch a small network learn to separate blue from orange.','按下播放键，看一个小型神经网络如何学会区分蓝色和橙色。')}</p><span><a href="lesson.html#neural">${t('Read the lesson','阅读课程')}</a> &nbsp; <a href="lab.html">${t('All topics of the Maths lab','数学实验室全部主题')}</a></span></div>
<section class="card topbar" aria-label="${t('Controls','控制')}"><div class="run"><button id="reset" title="${t('Start again with new weights','用新权重重新开始')}" aria-label="${t('Start again with new weights','用新权重重新开始')}">${ICON.reset}</button><button id="play"></button><button id="step" title="${t('One round','训练一轮')}" aria-label="${t('One round','训练一轮')}">${ICON.step}</button></div><div class="rounds">${t('Rounds (epochs)','训练轮数')}<b id="rounds">0</b></div>
<div class="picks2">${Object.entries(PICK).map(([k,[l,o]])=>`<label>${l}<select id="p-${k}">${o.map(([v,x])=>`<option value="${v}">${x}</option>`).join('')}</select></label>`).join('')}</div></section>
<p id="warn" role="alert" hidden>${t('The weights grew without limit, so the training stopped. Choose a smaller learning rate and press the round arrow to start again.','权重无限增大，训练已停止。请选择更小的学习率，然后按圆形箭头重新开始。')}</p>
<section class="card board">
<div class="data"><h2>${t('Data','数据')}</h2><p class="sub">${t('What should the network learn?','让网络学什么？')}</p><div class="sets" id="sets"></div>${Object.entries(SLIDE).map(([k,[l,a,b,s]])=>`<label class="sl"><span>${l}<output id="o-${k}"></output></span><input type="range" id="s-${k}" min="${a}" max="${b}" step="${s}"></label>`).join('')}<button id="fresh">${t('New data','换一组数据')}</button></div>
<div class="mid2"><div class="nethead"><h2>${t('Network','网络')}</h2><div class="layers"><button class="pm" id="less" aria-label="${t('Remove a hidden layer','减少一个隐藏层')}">−</button><button class="pm" id="add" aria-label="${t('Add a hidden layer','增加一个隐藏层')}">+</button><span id="count"></span></div></div>
<p class="sub">${t('Click an input to switch it on or off. Each square shows what that neuron answers at every place of the map.','点击输入可打开或关闭。每个方块显示该神经元在图中每个位置的输出。')}</p><div class="scroll"><div id="net"></div></div>
<p class="hint">${t('A thick line is a strong connection. Blue lines are positive and orange lines are negative. Click a neuron to see its mathematics, or a line to change its weight.','线越粗，连接越强。蓝线为正，橙线为负。点击神经元查看它的数学，点击连线可修改权重。')}</p></div>
<div class="out"><h2 id="outname"></h2><p class="sub" id="outsub"></p><div class="scores" id="scores"></div><canvas id="chart" role="img" aria-label="${t('Loss after each round','每轮的损失')}"></canvas><canvas id="out2" role="img" aria-label="${t('Answer of the network at every place','网络在每个位置的输出')}"></canvas><div class="scale" id="scale"></div>
<label class="chk"><input type="checkbox" id="c-test">${t('Show the test data','显示测试数据')}</label><label class="chk"><input type="checkbox" id="c-cut">${t('Show only two colours','只显示两种颜色')}</label></div></section>
<div class="more3"><section class="card"><h2>${t('Try these','试一试')}</h2><ul class="tries" id="tries"></ul></section><section class="card wide"><h2 id="mname"></h2><div id="maths"></div></section><section class="card"><h2>${t('Challenges','挑战')}</h2><ul class="goals" id="goals"></ul></section></div>`;

/* ---------- state; the address of the page keeps the settings, so a link opens the same settings ---------- */
const V={playing:false,speed:'normal',test:false,cut:false,sel:null,hover:null,wire:null,touched:false}; let S=Net.defaults();
const NUMS=['lr','rate','noise','batch','share','seed'];
function read() { const q=new URLSearchParams(location.hash.slice(1)), pick=(k,L)=>L.includes(q.get(k))?q.get(k):null; S.problem=pick('problem',Object.keys(Net.KIND))||S.problem; S.data=pick('data',Net.KIND[S.problem])||Net.KIND[S.problem][0]; S.act=pick('act',Object.keys(Net.ACT))||S.act; S.reg=pick('reg',['none','L1','L2'])||S.reg;
  for (const k of NUMS) { if (!q.has(k)) continue; const v=+q.get(k); if (!Number.isFinite(v)) continue; if (PICK[k]) { if (PICK[k][1].some(o=>o[0]===v)) S[k]=v; } else if (SLIDE[k]) S[k]=Math.max(SLIDE[k][1],Math.min(SLIDE[k][2],Math.round(v/SLIDE[k][3])*SLIDE[k][3])); else S[k]=Math.max(1,Math.min(1e6,Math.round(v))); }
  if (q.has('net')) S.hidden=q.get('net').split(',').filter(Boolean).slice(0,6).map(v=>Math.max(1,Math.min(8,Math.round(+v)||1))); if (/^[01]{7}$/.test(q.get('in')||'')&&q.get('in').includes('1')) S.on=[...q.get('in')].map(Number); }
function write() { const q=new URLSearchParams({problem:S.problem,data:S.data,act:S.act,net:S.hidden.join(','),in:S.on.join('')}); for (const k of ['reg',...NUMS]) q.set(k,S[k]); try { history.replaceState(null,'','#'+q.toString().replace(/%2C/g,',')); } catch {} }

/* ---------- colours: orange, a light neutral, blue ---------- */
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k), O=[231,102,36], B=[47,134,230], M=[238,242,244], table=soft=>Uint8Array.from(Array.from({length:201},(_,i)=>{ const k=(i-100)/100; return mix(mix(M,k>0?B:O,Math.abs(k)),[255,255,255],soft); }).flat()), HARD=table(0), SOFT=table(.42);
const css=v=>{ const k=Math.max(-1,Math.min(1,v)); return `rgb(${mix(M,k>0?B:O,Math.abs(k)).map(Math.round)})`; };
const GRID=60, buffer=document.createElement('canvas'); buffer.width=buffer.height=GRID; const bx=buffer.getContext('2d'), im=bx.createImageData(GRID,GRID);
function tint(v,f,lut) { for (let i=0;i<v.length;i++) { const k=3*Math.round(100+100*Math.max(-1,Math.min(1,f(v[i])||0))); im.data[4*i]=lut[k]; im.data[4*i+1]=lut[k+1]; im.data[4*i+2]=lut[k+2]; im.data[4*i+3]=255; } bx.putImageData(im,0,0); return buffer; }
const FULL=[6,6,36,36,36,1,1];
/* turns the number of a unit into a colour from -1 to 1 */
const toColour=(l,j)=>l<0?(v=>v/FULL[j]):l===0?(v=>v/FULL[S.used[j]]):l===S.size.length-1?(Net.classify(S)?v=>Math.tanh(v/2):v=>v):S.act==='sigmoid'?(v=>2*v-1):S.act==='tanh'?(v=>v):(v=>Math.tanh(v));
function canvas(c,wd,ht) { const d=Math.min(2,devicePixelRatio||1); if (c.width!==Math.round(wd*d)||c.height!==Math.round(ht*d)) { c.width=Math.round(wd*d); c.height=Math.round(ht*d); } const g=c.getContext('2d'); g.setTransform(d,0,0,d,0,0); g.clearRect(0,0,wd,ht); return g; }

/* ---------- data pictures ---------- */
function drawSets() { $('sets').innerHTML=''; for (const k of Net.KIND[S.problem]) { const b=el('button','',`<canvas></canvas><span>${SETS[k]}</span>`); b.setAttribute('aria-pressed',S.data===k); b.onclick=()=>{ S.data=k; fresh(); }; $('sets').append(b); const c=b.querySelector('canvas'), g=canvas(c,72,72), T={...S,data:k,noise:0,share:90,seed:3}; Net.makeData(T); g.fillStyle='#f4f7f8'; g.fillRect(0,0,72,72); T.train.slice(0,230).forEach(p=>{ g.fillStyle=css(Net.classify(S)?2*p[2]-1:p[2]*1.2); g.beginPath(); g.arc(36+p[0]*5.6,36-p[1]*5.6,1.9,0,7); g.fill(); }); } }

/* ---------- the network ---------- */
const NODE=42, GAP=50, TOP=62; let P=null, wires=[], units=[];
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1], outUnit=()=>[S.size.length-1,0];
function layout() { const box=$('net'), H=S.hidden.length, wd=Math.max(box.parentElement.clientWidth,60+NODE+H*66+92), rows=Math.max(7,...S.hidden), ht=TOP+rows*GAP+4, x0=60, x1=wd-NODE-26, X=l=>l===0?x0:x0+(x1-x0)*l/(H+1), mid=TOP+rows*GAP/2, Y=(n,j)=>mid+(j-(n-1)/2)*GAP-NODE/2; P={wd,ht,X,Y};
  box.style.width=wd+'px'; box.style.height=ht+'px'; box.innerHTML=`<svg width="${wd}" height="${ht}" aria-hidden="true"></svg><div id="pop" hidden></div>`; const svg=box.firstChild; wires=[]; units=[];
  const place=(l,j)=>l===0?[X(0),Y(7,S.used[j])]:[X(l),Y(S.size[l],j)], ns='http://www.w3.org/2000/svg';
  for (let l=1;l<S.size.length;l++) for (let j=0;j<S.size[l];j++) for (let i=0;i<S.size[l-1];i++) { const a=place(l-1,i), b=place(l,j), xa=a[0]+NODE, ya=a[1]+NODE/2, xb=b[0], yb=b[1]+NODE/2, m=(xa+xb)/2, d=`M${xa} ${ya}C${m} ${ya} ${m} ${yb} ${xb} ${yb}`, w=document.createElementNS(ns,'path'), h=document.createElementNS(ns,'path'); w.setAttribute('d',d); h.setAttribute('d',d); w.setAttribute('class','wire'); h.setAttribute('class','hit'); svg.append(w,h); const r={l,j,i,w,h}; wires.push(r);
    h.onpointermove=e=>{ if (!V.wire) showWire(r,e,false); }; h.onpointerleave=()=>{ if (!V.wire) $('pop').hidden=true; }; h.onclick=e=>showWire(r,e,true); }
  const head=(x,html)=>{ const d=el('div','lh',html); d.style.left=x+NODE/2-32+'px'; box.append(d); return d; }; head(X(0),`<div style="height:28px"></div>${t('Inputs','输入')}`); head(x1,`<div style="height:28px"></div>${t('Output','输出')}`);
  S.hidden.forEach((n,k)=>{ const d=head(X(k+1),`<div><button class="pm" aria-label="${t(`Remove a neuron from layer ${k+1}`,`第 ${k+1} 层减少一个神经元`)}" ${n<=1?'disabled':''}>−</button><button class="pm" aria-label="${t(`Add a neuron to layer ${k+1}`,`第 ${k+1} 层增加一个神经元`)}" ${n>=8?'disabled':''}>+</button></div>${t(`${n} neuron${n>1?'s':''}`,`${n} 个神经元`)}`), [a,b]=d.querySelectorAll('button'); const go=v=>{ S.hidden[k]+=v; rebuild(); $('net').querySelectorAll('.lh')[k+2]?.querySelectorAll('button')[v>0?1:0].focus(); }; a.onclick=()=>go(-1); b.onclick=()=>go(1); });
  const unit=(x,y,l,j,label)=>{ const b=el('button','unit','<canvas width="60" height="60"></canvas>'); b.style.left=x+'px'; b.style.top=y+'px'; b.setAttribute('aria-label',label); b.onpointerenter=()=>{ V.hover=[l,j]; mark(); drawOut(); }; b.onpointerleave=()=>{ V.hover=null; mark(); drawOut(); }; box.append(b); const u={l,j,b,g:b.firstChild.getContext('2d')}; units.push(u); return u; };
  Net.FEATURES.forEach((f,k)=>{ const y=Y(7,k), on=S.on[k], at=S.used.indexOf(k), lab=el('span','flab'+(on?'':' off'),f[0]); lab.style.left='0'; lab.style.top=y+'px'; box.append(lab); const u=unit(X(0),y,on?0:-1,on?at:k,t(`Input ${f[0]}`,`输入 ${f[0]}`)); u.b.setAttribute('aria-pressed',!!on); if (!on) u.b.classList.add('off'); u.b.onclick=()=>{ if (on&&S.used.length===1) return; S.on[k]=on?0:1; rebuild(); }; });
  for (let l=1;l<S.size.length;l++) for (let j=0;j<S.size[l];j++) { const last=l===S.size.length-1, [x,y]=place(l,j), u=unit(x,y,l,j,last?t('Output neuron','输出神经元'):t(`Neuron ${j+1} in layer ${l}`,`第 ${l} 层第 ${j+1} 个神经元`)); u.b.onclick=()=>{ V.sel=same(V.sel,[l,j])?null:[l,j]; mark(); drawOut(); maths(); }; }
  units.forEach(u=>{ if (u.l<0) u.g.drawImage(tint(Net.input(u.j,GRID),toColour(-1,u.j),HARD),0,0); });
  $('count').textContent=t(`${H} hidden layer${H===1?'':'s'}`,`${H} 个隐藏层`); $('less').disabled=H===0; $('add').disabled=H===6; V.wire=null; mark(); }
function mark() { const f=V.hover||V.sel; units.forEach(u=>u.b.classList.toggle('on',same(V.sel||outUnit(),[u.l,u.j]))); wires.forEach(r=>r.w.classList.toggle('dim',!!f&&f[0]>0&&!same(f,[r.l,r.j]))); }
function showWire(r,e,edit) { const w=S.W[r.l-1][r.j], pop=$('pop'), q=$('net').getBoundingClientRect(); pop.hidden=false; pop.className=edit?'edit':''; pop.style.left=Math.max(80,Math.min(P.wd-90,e.clientX-q.left))+'px'; pop.style.top=Math.max(46,e.clientY-q.top)+'px'; if (!edit) { pop.textContent=t(`Weight ${num(w[r.i],2)}. Click to change it.`,`权重 ${num(w[r.i],2)}，点击修改。`); return; }
  setPlay(false); V.wire=r; pop.innerHTML=`<label>${t('Weight','权重')}<input type="number" step="0.1" value="${+w[r.i].toFixed(3)}"></label>`; const i=pop.querySelector('input'); i.focus(); i.select(); i.oninput=()=>{ if (i.value!==''&&Number.isFinite(+i.value)) { w[r.i]=Math.max(-100,Math.min(100,+i.value)); V.touched=true; S.history[S.history.length-1]=Net.score(S); paint(true); } }; i.onkeydown=k=>{ if (k.key==='Enter'||k.key==='Escape') closeWire(); }; }
function closeWire() { if (V.wire) { V.wire=null; $('pop').hidden=true; } }
document.addEventListener('pointerdown',e=>{ if (V.wire&&!e.target.closest('#pop')&&!e.target.closest('.hit')) closeWire(); });

/* ---------- pictures that change while the network learns ---------- */
let maps=[];
function drawNet() { maps=Net.maps(S,GRID); units.forEach(u=>{ if (u.l>=0) u.g.drawImage(tint(maps[u.l][u.j],toColour(u.l,u.j),HARD),0,0); }); wires.forEach(r=>{ const v=S.W[r.l-1][r.j][r.i], a=Math.abs(v)||0; r.w.style.stroke=v>0?'var(--blue)':'var(--orange)'; r.w.style.strokeWidth=Math.min(10,.7+a*2.4); r.w.style.strokeOpacity=Math.min(1,.28+a*.7); }); }
function drawOut() { const c=$('out2'), wd=c.clientWidth, g=canvas(c,wd,wd), f=V.hover||V.sel||outUnit(), last=f[0]===S.size.length-1, v=f[0]<0?Net.input(f[1],GRID):maps[f[0]]?.[f[1]]; if (!v) return; const k=toColour(...f), m=26, z=wd-m-4, X=x=>m+(x+Net.R)/(2*Net.R)*z, Y=y=>4+(Net.R-y)/(2*Net.R)*z, ink=getComputedStyle(document.body).color;
  g.imageSmoothingEnabled=!V.cut; g.drawImage(tint(v,V.cut&&last?x=>Math.sign(x):k,SOFT),m,4,z,z); g.font='12px system-ui'; g.fillStyle=ink; for (const x of [-6,-3,0,3,6]) { g.textAlign=x===-6?'left':x===6?'right':'center'; g.textBaseline='bottom'; g.fillText(num(x,0),X(x),wd); g.textAlign='right'; g.textBaseline=x===6?'top':x===-6?'bottom':'middle'; g.fillText(num(x,0),m-5,Y(x)); }
  g.save(); g.beginPath(); g.rect(m,4,z,z); g.clip(); const dots=(D,test)=>D.forEach(p=>{ g.beginPath(); g.arc(X(p[0]),Y(p[1]),test?3.6:4,0,7); g.fillStyle=css(Net.classify(S)?2*p[2]-1:p[2]); g.fill(); g.lineWidth=test?1.6:1.3; g.strokeStyle=test?'#13232b':'#fff'; g.stroke(); }); dots(S.train,false); if (V.test) dots(S.test,true);
  const e=S.train[S.example]; if (e) { g.beginPath(); g.arc(X(e[0]),Y(e[1]),8,0,7); g.lineWidth=2.4; g.strokeStyle='#13232b'; g.stroke(); } g.restore(); c.view={X,Y};
  $('outname').textContent=last?t('Output','输出'):f[0]<=0?t(`Input ${Net.FEATURES[f[0]<0?f[1]:S.used[f[1]]][0]}`,`输入 ${Net.FEATURES[f[0]<0?f[1]:S.used[f[1]]][0]}`):t(`Neuron ${f[1]+1} in layer ${f[0]}`,`第 ${f[0]} 层第 ${f[1]+1} 个神经元`); $('outsub').textContent=last?Net.classify(S)?t('The background is the answer of the network. The dots are the true groups.','背景是网络的答案，圆点是真实类别。'):t('The background is the predicted number. The dots are the true numbers.','背景是预测值，圆点是真实值。'):t('This is what this one unit answers at every place.','这是这个单元在每个位置的输出。'); }
function drawScores() { const h=S.history.at(-1), c=$('chart'), wd=c.clientWidth, ht=64, g=canvas(c,wd,ht), ink=getComputedStyle(document.body).color, top=Math.max(.05,...S.history.flat().filter(Number.isFinite).slice(0,4000)), n=S.history.length;
  $('scores').innerHTML=`<span><i style="background:${ink}"></i>${t('Training loss','训练损失')}<b>${num(h[0])}</b></span><span><i style="background:#8fa3ad"></i>${t('Test loss','测试损失')}<b>${num(h[1])}</b></span><span style="grid-column:1/-1">${Net.classify(S)?t(`Test points in the right group: <b style="display:inline;font-size:16px">${num(Net.right(S)*100,0)} %</b>`,`测试点分类正确：<b style="display:inline;font-size:16px">${num(Net.right(S)*100,0)} %</b>`):t(`Average error on the test points: <b style="display:inline;font-size:16px">${num(Net.off(S))}</b>`,`测试点平均误差：<b style="display:inline;font-size:16px">${num(Net.off(S))}</b>`)}</span>`;
  g.strokeStyle='#8fa3ad66'; g.beginPath(); g.moveTo(0,ht-2); g.lineTo(wd,ht-2); g.stroke(); for (const [k,col] of [[1,'#8fa3ad'],[0,ink]]) { g.beginPath(); S.history.forEach((v,i)=>{ const x=n<2?0:i/(n-1)*wd, y=ht-2-Math.min(1,v[k]/top)*(ht-8); i?g.lineTo(x,y):g.moveTo(x,y); }); g.lineWidth=2.2; g.strokeStyle=col; g.stroke(); } $('rounds').textContent=String(S.epoch); }

/* ---------- the mathematics of the chosen neuron ---------- */
function maths() { const [l,j]=V.sel||outUnit(), e=S.train[S.example], o=Net.forward(S,e[0],e[1]), D=Net.backward(S,o,e[2]), last=l===S.size.length-1, two=Net.classify(S), f=last?(two?'\\text{sigmoid}':''):S.act==='linear'?'':`\\text{${S.act==='relu'?'ReLU':S.act}}`, name=i=>l===1?Net.FEATURES[S.used[i]][0]:t(`neuron ${i+1}`,`神经元 ${i+1}`);
  $('mname').textContent=last?t('The mathematics of the output neuron','输出神经元的数学'):t(`The mathematics of neuron ${j+1} in layer ${l}`,`第 ${l} 层第 ${j+1} 个神经元的数学`);
  $('maths').innerHTML=`<p>${t('A neuron adds its inputs with weights'+(f?', then bends the sum:':':'),'神经元把输入加权求和'+(f?'，再用激活函数弯曲：':'：'))}</p>${TX(`z=\\sum_i w_i a_i+b,\\quad a=${f?f+'(z)':'z'}`,true)}<div class="vals"><span>${t('z for the circled dot','圈出的点的 z')}</span><b>${num(o.Z[l][j])}</b><span>a</span><b>${num(o.A[l][j])}</b><span>${t('true value y','真实值 y')}</span><b>${num(e[2],two?0:3)}</b><span>${t('bias b','偏置 b')}</span><b>${num(S.b[l-1][j])}</b><span>δ = ∂L/∂z</span><b>${num(D[l][j],4)}</b></div>
<p>${last?t('The error starts here and goes back through the network:','误差从这里开始，向后传过网络：'):t('It collects its share of the error from the next layer (the chain rule):','它从下一层收集自己那份误差（链式法则）：')}</p>${TX(last?'\\delta=a-y,\\quad\\frac{\\partial L}{\\partial w_i}=\\delta\\,a_i':"\\delta=\\varphi'(z)\\sum_k \\delta_k w_k,\\quad\\frac{\\partial L}{\\partial w_i}=\\delta\\,a_i",true)}
<div class="tablebox"><table class="grad"><tr><th>${t('from','来自')}</th><th>w</th><th>a</th><th>δ·a</th><th>${t('measured','实测')}</th></tr>${S.W[l-1][j].map((w,i)=>`<tr><td>${name(i)}</td><td>${num(w,2)}</td><td>${num(o.A[l-1][i],2)}</td><td>${num(D[l][j]*o.A[l-1][i],4)}</td><td>${num(Net.measure(S,l,j,i),4)}</td></tr>`).join('')}</table></div><p class="m">${t('“Measured” really changes each weight by 0.00001 and looks at the loss, so you can check the formula. Click the map to choose another dot.','“实测”会真的把每个权重改变 0.00001 并观察损失，可用来检验公式。点击图可选择另一个点。')}</p>`; }

/* ---------- experiments and challenges ---------- */
const plain=()=>S.on.slice(2).every(v=>!v);
const TRY=[[t('One line is not enough','一条直线不够'),{hidden:[1]},t('One neuron can only draw a straight border, so it cannot close a ring around the blue dots.','一个神经元只能画一条直边界，无法把蓝点围起来。')],
 [t('Three lines make a shape','三条线围成一个形状'),{hidden:[3]},t('Three neurons give three borders. Together they close around the blue dots.','三个神经元给出三条边界，合起来就能围住蓝点。')],
 [t('A clever input','巧妙的输入'),{hidden:[],on:[0,0,1,1,0,0,0]},t('With x₁² and x₂² as inputs, the circle needs no hidden layer at all.','用 x₁² 和 x₂² 作输入，圆形完全不需要隐藏层。')],
 [t('The hard one: a spiral','难题：螺旋'),{data:'spiral',hidden:[8,8],on:[1,1,0,0,0,1,1],speed:'fast'},t('This needs two layers, more inputs and patience.','这需要两层、更多输入和一点耐心。')],
 [t('Learning by heart','死记硬背'),{data:'clouds',noise:50,share:10,hidden:[8,8],lr:.1,speed:'fast'},t('Few, noisy dots: the training loss falls but the test loss rises. This is called overfitting.','点少而且噪声大：训练损失下降，测试损失却上升，这叫过拟合。')]];
$('tries').innerHTML=TRY.map((x,i)=>`<li><button data-i="${i}">${x[0]}</button>${x[2]}</li>`).join('');
$('tries').onclick=e=>{ const b=e.target.closest('button'); if (!b) return; const {speed,...o}=structuredClone(TRY[b.dataset.i][1]); S={...Net.defaults(),...o}; V.speed=speed||'normal'; V.sel=null; V.touched=true; fresh(); setPlay(true); $('app').querySelector('.topbar').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'}); };
/* the same store as the other challenges of the Maths lab */
const WON='scene-lab-goals'; let won={}; try { won=JSON.parse(localStorage.getItem(WON))||{}; } catch {}
const GOALS=[[t('Solve the checkerboard with no hidden layer at all (95 % correct).','完全不用隐藏层解决棋盘问题（正确率 95 %）。'),()=>S.data==='xor'&&!S.hidden.length&&S.epoch>0&&Net.right(S)>=.95,t('One extra input does the trick. What is the sign of x₁·x₂?','多加一个输入就行。x₁·x₂ 的符号是什么？')],
 [t('Show that a network without activation cannot solve the circle: only x₁ and x₂, 60 rounds, and still below 75 %.','证明没有激活函数的网络无法解决圆形：只用 x₁ 和 x₂，训练 60 轮，正确率仍低于 75 %。'),()=>S.data==='circle'&&S.act==='linear'&&S.hidden.length>0&&plain()&&S.epoch>=60&&Net.right(S)<.75,t('Choose the activation “None (linear)” and press play.','激活函数选择“无（线性）”，然后按播放。')],
 [t('Reach 90 % on the spiral.','在螺旋数据上达到 90 %。'),()=>S.data==='spiral'&&S.epoch>0&&Net.right(S)>=.9,t('Use two layers of 8 neurons, add the two sine inputs and give it time.','用两层、每层 8 个神经元，加上两个正弦输入，并给它时间。')]];
function goals() { $('goals').innerHTML=GOALS.map(([q,,h],i)=>`<li class="${won['neural'+i]?'won':''}"><i aria-hidden="true">${won['neural'+i]?'✓':i+1}</i><div>${q}${won['neural'+i]?` <b>${t('Solved','已完成')}</b>`:''}<details><summary>${t('Hint','提示')}</summary>${h}</details></div></li>`).join(''); }
function check() { if (!V.touched) return; let n=0; GOALS.forEach((q,i)=>{ if (!won['neural'+i]&&q[1]()) { won['neural'+i]=1; n=1; } }); if (n) { try { localStorage.setItem(WON,JSON.stringify(won)); } catch {} goals(); } }

/* ---------- running ---------- */
function paint(full) { drawNet(); drawOut(); drawScores(); if (full) maths(); $('warn').hidden=!S.broken; check(); }
function setPlay(p) { V.playing=p&&!S.broken; const n=V.playing?t('Pause','暂停'):t('Play','播放'); $('play').innerHTML=V.playing?ICON.pause:ICON.play; $('play').title=n; $('play').setAttribute('aria-label',n); $('app').classList.toggle('playing',V.playing); if (V.playing) closeWire(); else if (S.W) maths(); }
function controls() { for (const k in PICK) $('p-'+k).value=k==='speed'?V.speed:S[k]; $('p-rate').disabled=S.reg==='none'; for (const k in SLIDE) { $('s-'+k).value=S[k]; $('o-'+k).textContent=S[k]+(SLIDE[k][4]?' '+SLIDE[k][4]:''); } $('c-test').checked=V.test; $('c-cut').checked=V.cut; $('c-cut').parentElement.hidden=!Net.classify(S); $('scale').innerHTML=Net.classify(S)?`<span>${t('orange','橙色')}</span><i></i><span>${t('blue','蓝色')}</span>`:`<span>−1</span><i></i><span>1</span>`; }
/* new weights; the data stay */
function rebuild() { Net.makeWeights(S); if (V.sel&&(V.sel[0]>=S.size.length||V.sel[1]>=S.size[V.sel[0]])) V.sel=null; V.hover=null; if (V.playing&&S.broken) setPlay(false); controls(); layout(); paint(true); write(); }
function fresh() { Net.makeData(S); drawSets(); rebuild(); }
let last=0, wait=0, tick=0;
function frame(now) { const dt=Math.min(100,now-last); last=now; if (V.playing) { let k=V.speed==='fast'?4:1; if (V.speed==='slow') { wait+=dt; k=wait>180?1:0; if (k) wait=0; } const t0=performance.now(); while (k-->0&&performance.now()-t0<30) Net.epoch(S); if (S.broken) setPlay(false); paint(++tick%12===0); } requestAnimationFrame(frame); }

$('play').onclick=()=>{ V.touched=true; setPlay(!V.playing); };
$('step').onclick=()=>{ V.touched=true; setPlay(false); Net.epoch(S); paint(true); };
$('reset').onclick=()=>{ setPlay(false); S.seed++; rebuild(); };
$('fresh').onclick=()=>{ S.seed++; fresh(); };
$('less').onclick=()=>{ S.hidden.pop(); rebuild(); }; $('add').onclick=()=>{ S.hidden.push(S.hidden.at(-1)??4); rebuild(); };
for (const k in PICK) $('p-'+k).onchange=e=>{ const v=['lr','rate'].includes(k)?+e.target.value:e.target.value; if (k==='speed') { V.speed=v; return; } S[k]=v; if (k==='problem') { S.data=Net.KIND[v][0]; fresh(); } else if (k==='act') rebuild(); else { if (k==='reg'&&v!=='none'&&!S.rate) S.rate=.001; controls(); write(); } };
for (const k in SLIDE) $('s-'+k).oninput=e=>{ S[k]=+e.target.value; if (k==='batch') { controls(); write(); } else { Net.makeData(S); rebuild(); } };
$('c-test').onchange=e=>{ V.test=e.target.checked; drawOut(); }; $('c-cut').onchange=e=>{ V.cut=e.target.checked; drawOut(); };
$('out2').onclick=e=>{ const c=e.currentTarget, r=c.getBoundingClientRect(), x=e.clientX-r.left, y=e.clientY-r.top; let b=0, m=1e9; S.train.forEach((p,i)=>{ const d=Math.hypot(c.view.X(p[0])-x,c.view.Y(p[1])-y); if (d<m) { m=d; b=i; } }); S.example=b; drawOut(); maths(); };
addEventListener('hashchange',()=>{ setPlay(false); S=Net.defaults(); read(); fresh(); });
let was=0; new ResizeObserver(()=>{ const w=$('net').parentElement.clientWidth; if (Math.abs(w-was)>1) { was=w; layout(); paint(false); } }).observe($('net').parentElement);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>paint(false));

read(); setPlay(false); goals(); was=$('net').parentElement.clientWidth; fresh(); requestAnimationFrame(n=>{ last=n; frame(n); });
window.Neural={get S(){return S;},V,paint,fresh,rebuild,setPlay,GOALS,TRY};
})();
