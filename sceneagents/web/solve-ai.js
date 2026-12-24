/* The connection to a language model, and what it is asked. The visitor uses their own API key: it stays in this browser and is sent only to the
   service they choose. On the author's laptop the local server can answer instead, with the key it already has. */
const AI = (() => {
const KEY='scene-ai', zh=I18N.zh, t=(a,b)=>zh?b:a;
const SERVICES={
  laptop:{l:t('This computer (key already set)','本机（已设置密钥）'),laptop:true,note:t('Uses the key and model of this computer. Every request uses paid tokens.','使用本机的密钥和模型，每次请求都会消耗付费 token。')},
  modelscope:{l:t('ModelScope (free daily allowance)','魔搭 ModelScope（每天有免费额度）'),base:'https://api-inference.modelscope.cn/v1',model:'Qwen/Qwen3.5-122B-A10B',get:'https://modelscope.cn/my/myaccesstoken',note:t('Has a free number of calls each day. The account must be linked to Alibaba Cloud and verified with a real name.','每天有免费调用次数，需要绑定阿里云账号并完成实名认证。')},
  dashscope:{l:t('Alibaba Cloud Qwen (paid)','阿里云百炼 通义千问（付费）'),base:'https://dashscope.aliyuncs.com/compatible-mode/v1',model:'qwen3.7-plus',get:'https://bailian.console.aliyun.com/',note:t('Paid by use.','按用量付费。')},
  deepseek:{l:t('DeepSeek (paid)','DeepSeek（付费）'),base:'https://api.deepseek.com',model:'deepseek-chat',get:'https://platform.deepseek.com/api_keys',note:t('Paid by use. If the model cannot read pictures, type the problem instead.','按用量付费。如果模型不能识图，请直接输入题目。')},
  other:{l:t('Another service (OpenAI-compatible)','其他服务（兼容 OpenAI 接口）'),base:'',model:'',note:t('The service must allow calls from a web page.','该服务必须允许网页直接调用。')}};
let S={kind:'modelscope',keys:{},models:{},base:''}; try { const o=JSON.parse(localStorage.getItem(KEY)); if (o&&SERVICES[o.kind]) S={...S,...o}; } catch {}
const save=()=>{ try { localStorage.setItem(KEY,JSON.stringify(S)); } catch {} };
const conf=()=>{ const q=SERVICES[S.kind]; return {...q,base:(q.base||S.base||'').replace(/\/+$/,''),model:S.models[S.kind]||q.model,key:S.keys[S.kind]||''}; };
const ready=()=>{ const c=conf(); return !!(c.laptop||(c.key&&c.base&&c.model)); };
const said=(s,body)=>({400:t('The service refused the request. The model name may be wrong, or the model may not read pictures.','服务拒绝了请求。可能是模型名称有误，或该模型不能识图。'),401:t('The API key is not accepted. Check it in “AI connection”.','API 密钥无效，请在“AI 连接”中检查。'),402:t('The account has no credit left.','账户余额不足。'),403:t('The key has no access to this model.','该密钥无权使用此模型。'),404:t('The service does not know this model or address.','服务找不到该模型或地址。'),429:t('Too many requests, or the free allowance of today is used up. Wait a little or choose another model.','请求过多，或今天的免费额度已用完。请稍等或换一个模型。')}[s]||t(`The service answered with error ${s}.`,`服务返回错误 ${s}。`))+(body?` (${body.replace(/\s+/g,' ').slice(0,180)})`:'');

/* messages: [{role,content}]; image: a data address, added to the last message */
async function chat(messages,{image,signal,onText=()=>{}}={}) { const c=conf(); if (!ready()) throw Error(t('Add your API key first, under “AI connection”.','请先在“AI 连接”中填写 API 密钥。'));
  if (c.laptop) { const r=await fetch('api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages,image}),signal}), o=await r.json().catch(()=>({})); if (!r.ok) throw Error(o.error||said(r.status)); return o.text; }
  const M=messages.map(m=>({...m})); if (image) M.at(-1).content=[{type:'image_url',image_url:{url:image}},{type:'text',text:M.at(-1).content}];
  let r; try { r=await fetch(`${c.base}/chat/completions`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${c.key}`},body:JSON.stringify({model:c.model,messages:M,stream:true,...(/dashscope/.test(c.base)?{thinking_budget:4000}:{})}),signal}); } catch (e) { if (e.name==='AbortError') throw e; throw Error(t('The service cannot be reached. Check the internet connection, or the service does not allow calls from a web page.','无法连接该服务。请检查网络，或该服务不允许网页直接调用。')); }
  if (!r.ok) throw Error(said(r.status,await r.text().catch(()=>'')));
  if (!/event-stream/.test(r.headers.get('content-type')||'')) { const o=await r.json(); return o.choices?.[0]?.message?.content||''; }
  const rd=r.body.getReader(), dec=new TextDecoder(); let buf='',out='',think=0; const line=l=>{ if (!l.startsWith('data:')) return; const d=l.slice(5).trim(); if (!d||d==='[DONE]') return; let o; try { o=JSON.parse(d); } catch { return; } if (o.error) throw Error(o.error.message||t('The service reported an error.','服务报告了一个错误。')); const q=o.choices?.[0]?.delta||{}; if (q.reasoning_content) think+=q.reasoning_content.length; if (q.content) out+=q.content; onText(out,think); };
  for (;;) { const {done,value}=await rd.read(); buf+=dec.decode(value||new Uint8Array(),{stream:!done}); const L=buf.split('\n'); buf=done?'':L.pop(); L.forEach(line); if (done) break; }
  return out.replace(/<think>[\s\S]*?<\/think>/g,''); }
async function models() { const c=conf(); const r=await fetch(`${c.base}/models`,{headers:{Authorization:`Bearer ${c.key}`}}); if (!r.ok) throw Error(said(r.status)); return ((await r.json()).data||[]).map(m=>m.id).filter(Boolean); }

/* Models often forget to double the backslash of a formula inside JSON: \frac would become a form feed. */
function json(text) { let s=text.slice(text.indexOf('{'),text.lastIndexOf('}')+1); if (!s) throw Error('there is no JSON object in the reply'); const fix=q=>q.replace(/(\\\\)|\\(?!["\/\\]|u[0-9a-fA-F]{4})([a-zA-Z]*)/g,(m,two,w)=>two?m:w==='n'||(w[0]==='n'&&!/^(ne|neq|nabla|nu|not|ni)$/.test(w))?m:'\\\\'+w); let o; try { o=JSON.parse(fix(s)); } catch (e) { o=JSON.parse(fix(s).replace(/,\s*([}\]])/g,'$1')); } if (!o||typeof o!=='object') throw Error('the reply is not a JSON object'); return o; }

const LANG=zh?'Simplified Chinese':'English';
const FORMAT=`Reply with one JSON object and nothing else. Every text for the student is in ${LANG}. Formulas stand between $ signs in simple LaTeX (\\frac, \\sqrt, ^, _, \\cdot, \\pi, \\sin, \\le). Inside JSON write every backslash twice.
{
"title": "short title",
"text": "the full problem statement",
"dim": 2 or 3,
"axes": true to show the coordinate axes (false for pure geometry; 2D only),
"window": [xmin,xmax,ymin,ymax] (optional, 2D only),
"points": {"A":[0,0], "B":["3*sqrt(2)",0], "M":{"mid":["A","B"]}, "Q":{"on":["A","B","1/3"]}, "H":{"foot":["C","A","B"]}, "X":{"meet":["A","B","C","D"]}},
"objects": [ {"type":"seg","pts":["A","B"],"label":"5"} , ... ],
"checks": [["AB = 5","dist(A,B)","5"], ...],
"steps": [{"t":"what is done in this step","h":"explanation with the calculation","show":["A","AB"]}, ...],
"answer": {"e":"exact value as an expression, for example 2*sqrt(3)","m":"the same quantity measured in the drawing, for example dist(A,B)","text":"$2\\\\sqrt{3}$"},
"topics": ["2 to 4 short names of the knowledge used"]
}
Points: coordinates are numbers or expressions, three of them when dim is 3 (z points up). "foot" with three more points is the foot on a plane. Choose coordinates so that the figure satisfies the problem EXACTLY; use sqrt(3), never 1.732.
Object types: seg, line, ray, vec (pts: two points; label optional); poly (pts); circle (c: centre point, r); angle (pts: three points, the corner in the middle); curve (y: formula in x, from, to optional); area (y, from, to: region between the curve and the x-axis); label (on: point, text). Only when dim is 3: solid (faces: list of lists of points, for any convex solid), sphere (c, r), cylinder (pts: centres of the two ends, r), cone (pts: centre of the base, tip; r), cut (solid: id of a solid, pts: three points of the plane). Give an "id" to every object that you name elsewhere. Optional for each object: "color" (blue, green, orange, yellow, grey), "dash": true, and "at": n when it is a helper that appears first in step n.
Expressions: + - * / ^ ( ) sqrt sin cos tan (radians) sind cosd tand (degrees) ln exp pi, and measurements: dist(A,B), dist(P,A,B) from a point to a line, dist(P,A,B,C) from a point to a plane, ang(A,B,C) in degrees with corner B, lines(A,B,C,D) angle between two lines, lineplane(A,B,C,D,E) angle between line AB and plane CDE, planes(A,B,C,D,E,F), area(A,B,C), area(id), len(id), vol(A,B,C,D), vol(id), slope(A,B), x(A), y(A), z(A).
"checks" turn EVERY given fact of the problem into a comparison of a measurement in the drawing with its given value.
"answer.e" is a number written as an expression; for several values use a list and leave "m" out. If the answer is not a number (a proof, a formula), leave "e" and "m" out and give only "text".
"show" lists the points, object ids or segments (such as "AB") to highlight in that step. Write 3 to 7 steps. Each step says what is done AND why it is allowed. If a drawing makes no sense for the problem, leave "points" and "objects" empty.
If the statement is incomplete or contradicts itself, say so in the first step instead of inventing data.`;
const LETTERS=f=>typeof f==='string'?(f.includes(',')?f.split(','):f.match(/[A-Za-z][₀-₉\d]*['′]?/g)||[]):f;
/* anything a model writes becomes a problem of the expected shape, or an error */
function tidy(o) { const A=v=>Array.isArray(v)?v:[], str=(v,n=4000)=>typeof v==='string'||typeof v==='number'?String(v).slice(0,n):''; const p={title:str(o.title,120)||t('Problem','题目'),text:str(o.text),dim:+o.dim===3?3:2,axes:o.axes!==false,points:o.points&&typeof o.points==='object'&&!Array.isArray(o.points)?Object.fromEntries(Object.entries(o.points).slice(0,60)):{},
    objects:A(o.objects).filter(q=>q&&typeof q==='object').slice(0,80).map(q=>({...q,...(q.pts?{pts:A(LETTERS(q.pts)).map(String)}:{}),...(q.faces?{faces:A(q.faces).map(LETTERS)}:{})})),checks:A(o.checks).filter(c=>Array.isArray(c)&&c.length>=3).slice(0,30).map(c=>[str(c[0],200),c[1],c[2]]),params:A(o.params).filter(q=>q&&/^[A-Za-z]\w*$/.test(q.k)&&[q.a,q.b,q.v].every(v=>Number.isFinite(+v))).slice(0,6),
    steps:A(o.steps).filter(s=>s&&(s.t||s.h)).slice(0,14).map(s=>({t:str(s.t,300),h:str(s.h),show:A(s.show).map(String)})),topics:A(o.topics).map(x=>str(x,40).trim()).filter(Boolean).slice(0,6)};
  if (A(o.window).length===4) p.window=o.window.map(Number); if (o.hide) p.hide=A(o.hide).map(String); if (Number.isFinite(+o.yaw)&&o.yaw!==null) p.yaw=+o.yaw; const a=o.answer; p.answer=a&&typeof a==='object'&&!Array.isArray(a)?{text:str(a.text),...(a.e!==undefined&&a.e!==null&&a.e!==''?{e:Array.isArray(a.e)?a.e.slice(0,12):a.e}:{}),...(a.m?{m:str(a.m,200)}:{})}:{text:str(a)}; if (!p.steps.length) throw Error('the reply has no steps'); return p; }

const verify=p=>{ const c=Geo.check(p); if (p.answer.e===undefined&&!p.answer.text) c.issues.push('the answer is missing'); Rich.bad([p.text,...p.steps.flatMap(s=>[s.t,s.h]),p.answer.text]).forEach(f=>c.issues.push(`this formula cannot be read: ${f}`)); return c; };
/* solve, measure, send the errors back: the feedback loop of the thesis, applied to a problem. The best version is kept. */
async function solve(text,{signal,onText,onState=()=>{},rounds=2,extra=''}={}) { const M=[{role:'system',content:`You are a careful mathematics teacher. Solve the problem, and describe an exact drawing of it as data.\n${FORMAT}`},{role:'user',content:`${text}${extra}`}]; let best=null;
  for (let k=0;k<=rounds;k++) { onState(k,best); let reply; try { reply=await chat(M,{signal,onText}); } catch (e) { if (best&&e.name!=='AbortError') return best; throw e; } let issues,p=null; try { p=tidy(json(reply)); issues=verify(p).issues; } catch (e) { issues=[`the JSON could not be used: ${e.message}`]; } if (p&&(!best||issues.length<best.issues.length)) best={p,issues,rounds:k}; if (!issues.length) return best;
    M.push({role:'assistant',content:reply},{role:'user',content:`Your drawing was computed and measured. These problems were found:\n- ${issues.slice(0,12).join('\n- ')}\nFind out whether the drawing or the solution is wrong. Correct it and send the complete JSON object again. Do not change a check just to make it pass.`}); }
  if (!best) throw Error(t('The model did not give a usable solution. Try again, or choose a stronger model.','模型没有给出可用的解答。请重试，或换一个更强的模型。')); return best; }
const read=(image,o)=>chat([{role:'user',content:`Copy the mathematics problem in this picture exactly, in its original language. Write formulas between $ signs in LaTeX. If there is a figure, add one paragraph that begins with "${t('Figure:','图：')}" and describes everything in it that is needed to solve the problem: the points, which lines join them, right angles, equal marks, given lengths and angles. Do not solve it. If something cannot be read, write [?] there.`}],{...o,image});
const about=p=>JSON.stringify({text:p.text,steps:p.steps.map(s=>[s.t,s.h]),answer:p.answer});
const ask=(p,step,log,o)=>chat([{role:'system',content:`You are a patient mathematics teacher. Answer the student's questions about this problem in ${LANG}, briefly (at most 150 words) and exactly. Formulas between $ signs. If the solution below contains a mistake, say so.\n${about(p)}\nThe student is looking at ${step<0?'the problem statement':`step ${step+1}`}.`},...log.slice(-10)],o);
const recheck=async(p,given,o)=>json(await chat([{role:'user',content:`Solve this problem yourself, independently of the solution shown, then judge the student's answer.\n${about(p)}\nStudent's answer: ${given}\nReply with JSON only, texts in ${LANG}: {"right": true or false, "why": "two or three sentences; also say so if the shown solution is wrong"}`}],o));
const transcribe=(image,o)=>chat([{role:'user',content:'Copy this handwritten solution line by line exactly as it is written, with its mistakes. Write formulas between $ signs. One line of the student is one line of text. Do not correct or judge anything. Write [?] for what you cannot read.'}],{...o,image});
const grade=async(p,work,o)=>json(await chat([{role:'user',content:`Mark this student's working.\nProblem and model solution: ${about(p)}\nStudent's working:\n${work}\nOther correct methods are fully right. Find the FIRST line that is wrong, if any. Reply with JSON only, texts in ${LANG}: {"right": true or false, "lines": [{"line":"copy of the line","ok":true or false,"why":"empty if ok"}], "advice":"one or two sentences"}`}],o));
const similar=(p,k,o)=>solve(`Write a NEW problem of the same type with different numbers (variation number ${k}), chosen so that the answer is not ugly, and solve it. The original problem:\n${p.text}`,{...o,rounds:1});
return {SERVICES,S,save,conf,ready,chat,models,json,tidy,verify,solve,read,ask,recheck,transcribe,grade,similar};
})();
