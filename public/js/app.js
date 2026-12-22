/* CDS6314 study guide app: routing, progress, quizzes, mocks, flashcards, calculators */
(function(){
"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const KEY="cds6314_midterm_v1";
let S={done:{},ans:{},self:{},mocks:{}};
function load(){try{const v=JSON.parse(localStorage.getItem(KEY)||"null");if(v&&typeof v==="object")S=Object.assign(S,v);}catch(e){}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}}
load();
const BANK=window.BANK||[], MOCKS=window.MOCKS||[];
function ask(msg,okText="OK",cancel=true){return new Promise(res=>{const o=document.createElement("div");o.style.cssText="position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.4);display:grid;place-items:center;padding:20px";
o.innerHTML=`<div class="card" style="max-width:420px;width:100%"><p style="margin-top:0">${esc(msg)}</p><div class="btnrow" style="justify-content:flex-end">${cancel?'<button class="btn" data-x="0">Cancel</button>':''}<button class="btn primary" data-x="1">${esc(okText)}</button></div></div>`;
o.addEventListener("click",e=>{const b=e.target.closest("[data-x]");if(b){o.remove();res(b.dataset.x==="1");}});document.body.appendChild(o);});}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const TLABEL={"1":"Topic 1","2":"Topic 2","3":"Topic 3","4":"Topic 4","code":"Code-reading"};
const TYLABEL={mcq:"MCQ",short:"Short answer",calc:"Calculation (step-by-step)",disc:"Discussion"};

/* ---------- KaTeX (lazy per page) ---------- */
const rendered=new Set();
function math(el){
  if(!el||!window.renderMathInElement)return;
  try{renderMathInElement(el,{delimiters:[{left:"\\[",right:"\\]",display:true},{left:"\\(",right:"\\)",display:false}],throwOnError:false});}catch(e){}
}
function mathPage(id){ if(rendered.has(id))return; const el=document.getElementById("page-"+id); if(window.renderMathInElement){math(el);rendered.add(id);} }

/* ---------- Navigation ---------- */
const sidebar=$("#sidebar"), scrim=$("#scrim");
function closeMenu(){sidebar.classList.remove("open");scrim.classList.remove("show");}
$("#menuBtn").addEventListener("click",()=>{sidebar.classList.add("open");scrim.classList.add("show");});
scrim.addEventListener("click",closeMenu);
$("#topBtn").addEventListener("click",()=>window.scrollTo({top:0,behavior:"smooth"}));
let current=null;
function show(pageId,anchor){
  const page=document.getElementById("page-"+pageId)||document.getElementById("page-home");
  const id=page.id.slice(5);
  const changed=current!==id;
  if(changed){
    $$(".page").forEach(p=>p.classList.toggle("active",p===page));
    $$(".sidebar a.nav").forEach(a=>a.classList.toggle("active",a.dataset.page===id));
    current=id; onShow(id);
  }
  mathPage(id);
  closeMenu();
  if(anchor){const el=document.getElementById(anchor); if(el){
    setTimeout(()=>el.scrollIntoView({behavior:changed?"auto":"smooth",block:"start"}),30);
    if(changed){setTimeout(()=>el.scrollIntoView({block:"start"}),350);setTimeout(()=>el.scrollIntoView({block:"start"}),900);}
  }}
  else window.scrollTo(0,0);
}
function route(){
  const h=decodeURIComponent(location.hash.slice(1))||"home";
  if(document.getElementById("page-"+h)) return show(h);
  const el=document.getElementById(h);
  if(el){const p=el.closest(".page"); if(p) return show(p.id.slice(5),h);}
  show("home");
}
window.addEventListener("hashchange",route);
document.addEventListener("click",e=>{
  const a=e.target.closest("a[data-topic]");
  if(a){F.topic=a.dataset.topic;F.type="all";F.show="all";syncSeg();renderBank();}
});

/* ---------- Progress ---------- */
function updateProgress(){
  const n=["t1","t2","t3","t4"].filter(k=>S.done[k]).length;
  const pt=$("#progText"),pb=$("#progBar"),qt=$("#quizText");
  if(pt)pt.textContent=`${n} of 4 topics marked done`;
  if(pb)pb.style.width=(n/4*100)+"%";
  const ans=Object.keys(S.ans).length, ok=Object.values(S.ans).filter(v=>v.c).length;
  const selfn=Object.keys(S.self).length;
  if(qt)qt.textContent=ans||selfn?`MCQs: ${ok}/${ans} correct (${ans?Math.round(ok/ans*100):0}%) · ${selfn} written answers self-marked · ${BANK.length} questions in the bank`:`No questions answered yet. ${BANK.length} questions in the bank.`;
  ["t1","t2","t3","t4"].forEach(k=>{const a=$(`.sidebar a[data-page="${k}"] .tick`); if(a)a.textContent=S.done[k]?"✓":"";});
}
$$("input[data-done]").forEach(cb=>{cb.checked=!!S.done[cb.dataset.done];cb.addEventListener("change",()=>{S.done[cb.dataset.done]=cb.checked;save();updateProgress();});});

/* ---------- Question rendering ---------- */
const HINTS=window.HINTS||{};
function hintHTML(h){return h?`<details class="hint"><summary>💡 Hint</summary><div class="hintbody">${h}</div></details>`:"";}
function bindHint(wrap){const d=$("details.hint",wrap);if(d)d.addEventListener("toggle",()=>{if(d.open)math(d);});}
function renderMCQ(q,{instant=true,onPick=null,state=null}={}){
  const wrap=document.createElement("div");wrap.className="q";
  const order=shuffle(q.o.map((_,i)=>i));
  wrap.innerHTML=`<div class="qhead">${q.t?`<span class="pill t${q.t}">${TLABEL[q.t]}</span>`:""}<span>MCQ</span>${q.src?`<span class="srcchip">📖 ${q.src}</span>`:""}</div><div class="qtext">${q.q}</div>${hintHTML(q.hint||HINTS[q.id])}<div class="opts"></div><div class="fb"></div>`;
  bindHint(wrap);
  const opts=$(".opts",wrap), fb=$(".fb",wrap);
  const L="ABCDEFG";
  order.forEach((oi,pos)=>{
    const b=document.createElement("button");b.className="opt";b.type="button";b.dataset.oi=oi;
    b.innerHTML=`<span class="lt">${L[pos]}.</span><span>${q.o[oi]}</span>`;
    b.addEventListener("click",()=>{ if(b.disabled)return; if(instant)reveal(oi,true); else{ $$(".opt",opts).forEach(x=>x.classList.toggle("sel",x===b)); onPick&&onPick(oi);} });
    opts.appendChild(b);
  });
  function reveal(sel,record){
    $$(".opt",opts).forEach(x=>{const oi=+x.dataset.oi;x.disabled=true;x.classList.remove("sel");if(oi===q.a)x.classList.add("correct");else if(oi===sel)x.classList.add("wrong");});
    const ok=sel===q.a;
    const corrLetter=L[order.indexOf(q.a)];
    fb.innerHTML=`<div class="explain"><span class="verdict ${ok?"ok":"no"}">${sel==null?"Not answered.":ok?"Correct.":"Not quite."}</span> ${ok?"":`Answer: <b>${corrLetter}</b>. `}${q.e||""}</div>`;
    math(fb);
    if(record&&q.id){S.ans[q.id]={c:ok,s:sel};save();updateProgress();updateStats();}
  }
  wrap.reveal=reveal;
  if(state&&state.s!=null&&instant)reveal(state.s,false);
  if(instant&&state){const r=document.createElement("button");r.className="btn";r.style.cssText="min-height:36px;margin-top:8px;font-size:.85rem";r.textContent="Try again";r.onclick=()=>{delete S.ans[q.id];save();updateProgress();updateStats();const n=renderMCQ(q,{instant:true});wrap.replaceWith(n);math(n);};fb.appendChild(r);}
  return wrap;
}
function renderWritten(q,{bank=true,mock=null}={}){
  const wrap=document.createElement("div");wrap.className="q";
  const tl=q.type?TYLABEL[q.type]:"Written";
  wrap.innerHTML=`<div class="qhead">${q.t?`<span class="pill t${q.t}">${TLABEL[q.t]}</span>`:""}<span>${tl}</span>${q.marks?`<span style="margin-left:auto;font-weight:700">[${q.marks} marks]</span>`:""}</div>
  <div class="qtext">${q.q}</div>
  ${hintHTML(q.hint||HINTS[q.id])}
  <details class="reveal"><summary>Show model answer</summary><div class="body small">${q.ans}</div></details>
  ${bank?`<div class="selfmark"><span class="small muted" style="align-self:center">Did you get it?</span><button class="btn sm-ok" type="button">✓ Got it</button><button class="btn sm-part" type="button">≈ Partly</button><button class="btn sm-no" type="button">✗ Missed it</button></div>`:""}`;
  bindHint(wrap);const det=$("details.reveal",wrap); det.addEventListener("toggle",()=>{if(det.open)math(det);});
  if(bank){
    const set=v=>{S.self[q.id]=v;save();paint();updateProgress();updateStats();};
    const paint=()=>{const v=S.self[q.id];$(".sm-ok",wrap).classList.toggle("on",v==="ok");$(".sm-part",wrap).classList.toggle("on",v==="part");const n=$(".sm-no",wrap);n.classList.toggle("on",v==="no");n.classList.toggle("no",v==="no");};
    $(".sm-ok",wrap).onclick=()=>set("ok");$(".sm-part",wrap).onclick=()=>set("part");$(".sm-no",wrap).onclick=()=>set("no");paint();
  }
  return wrap;
}

/* ---------- Question bank page ---------- */
const F={topic:"all",type:"all",show:"all",seed:0,q:""};
function syncSeg(){
  [["#fTopic","topic"],["#fType","type"],["#fShow","show"]].forEach(([sel,k])=>$$(sel+" button").forEach(b=>b.classList.toggle("on",b.dataset.v===F[k])));
}
[["#fTopic","topic"],["#fType","type"],["#fShow","show"]].forEach(([sel,k])=>{
  $$(sel+" button").forEach(b=>b.addEventListener("click",()=>{F[k]=b.dataset.v;syncSeg();renderBank();}));
});
let bankOrder=BANK.map((_,i)=>i);
{let tmr=null;const bq=$("#bankQ");if(bq)bq.addEventListener("input",()=>{clearTimeout(tmr);tmr=setTimeout(()=>{F.q=bq.value.trim();renderBank();},250);});}
$("#shuffleBtn").addEventListener("click",()=>{bankOrder=shuffle(bankOrder);renderBank();});
$("#resetBank").addEventListener("click",async()=>{if(await ask("Clear all your saved question-bank answers on this device?","Clear")){S.ans={};S.self={};save();updateProgress();renderBank();}});
function filtered(){
  return bankOrder.map(i=>BANK[i]).filter(q=>{
    if(F.q){const hay=(q.q+" "+(q.o||[]).join(" ")+" "+(q.e||"")+" "+(q.ans||"")).replace(/<[^>]+>/g," ").toLowerCase();if(!F.q.toLowerCase().split(/\s+/).filter(Boolean).every(w=>hay.includes(w)))return false;}
    if(F.topic!=="all"&&q.t!==F.topic)return false;
    if(F.type!=="all"&&q.type!==F.type)return false;
    if(F.show==="new"){if(q.type==="mcq"?S.ans[q.id]:S.self[q.id])return false;}
    if(F.show==="wrong"){if(q.type==="mcq"?!(S.ans[q.id]&&!S.ans[q.id].c):S.self[q.id]!=="no"&&S.self[q.id]!=="part")return false;}
    return true;});
}
function updateStats(){
  const el=$("#bankStats");if(!el)return;
  const list=filtered();
  const m=list.filter(q=>q.type==="mcq"), ans=m.filter(q=>S.ans[q.id]), ok=ans.filter(q=>S.ans[q.id].c);
  const w=list.filter(q=>q.type!=="mcq"), wd=w.filter(q=>S.self[q.id]);
  el.textContent=`Showing ${list.length} questions · MCQ ${ok.length}/${ans.length} correct of ${m.length} · written ${wd.length}/${w.length} self-marked`;
}
function renderBank(){
  const box=$("#bank");if(!box)return;box.innerHTML="";
  const list=filtered();
  if(!list.length){box.innerHTML=`<div class="card muted">Nothing here with these filters${F.show==="wrong"?". Nothing wrong yet, nice.":"."}</div>`;}
  const frag=document.createDocumentFragment();
  list.forEach((q,i)=>{const el=q.type==="mcq"?renderMCQ(q,{instant:true,state:S.ans[q.id]}):renderWritten(q);
    const n=document.createElement("span");n.className="small muted";n.style.cssText="float:right;margin-left:8px";n.textContent="#"+(i+1);$(".qhead",el).appendChild(n);frag.appendChild(el);});
  box.appendChild(frag);math(box);updateStats();
}

/* ---------- Code page quiz ---------- */
function renderCodeQuiz(){const box=$("#codeQuiz");if(!box||box.dataset.done)return;box.dataset.done=1;
  BANK.filter(q=>q.t==="code").forEach(q=>box.appendChild(q.type==="mcq"?renderMCQ(q,{instant:true,state:S.ans[q.id]}):renderWritten(q)));}

/* ---------- Mock tests ---------- */
let timerId=null;
function fmt(s){s=Math.max(0,Math.round(s));const m=Math.floor(s/60),x=s%60;return `${m}:${String(x).padStart(2,"0")}`;}
function mockList(){
  const box=$("#mockList");if(!box)return;
  const run=$("#mockRun");if(run&&run.childElementCount)return;
  box.innerHTML="";
  let grp=null;
  MOCKS.forEach(m=>{const best=S.mocks[m.id];
    if(grp!==!!m.py){grp=!!m.py;const h=document.createElement("div");h.innerHTML=grp?`<h2>Past-year format papers</h2><p class="small muted">Same layout as the TRI 2530 test: 20 MCQs (0.5 mark each) + 1 structured question + 1 discussion question = 30 marks. The past-year paper doesn't show a time limit, so 90 minutes is only a suggestion.</p>`:`<h2>Slide-based sample tests</h2><p class="small muted">15 MCQs + 4 short questions + 1 discussion question = 50 marks.</p>`;box.appendChild(h);}
    const d=document.createElement("div");d.className="card";
    d.innerHTML=`<h3 style="margin-top:0">${m.title}</h3><p class="small muted" style="margin:.2em 0">${m.blurb} · ${m.time} min · ${m.py?30:50} marks</p>${best?`<p class="small">Last attempt: <b>${best.score}/${best.total}</b> (${best.date})</p>`:""}
    <div class="btnrow"><button class="btn primary" data-start="${m.id}">Start (timed)</button><button class="btn" data-start="${m.id}" data-untimed="1">Start untimed</button><button class="btn" data-view="${m.id}">View with answers</button></div>`;
    box.appendChild(d);});
  const r=document.createElement("div");r.className="card";
  r.innerHTML=`<h3 style="margin-top:0">Random test from the question bank</h3><p class="small muted" style="margin:.2em 0">15 random MCQs + 3 short/calculation + 1 discussion question, drawn from the topics you pick. New questions each time.</p>
  <div class="filterbar"><div class="seg" id="rtTopics"><button data-v="1" class="on">T1</button><button data-v="2" class="on">T2</button><button data-v="3" class="on">T3</button><button data-v="4" class="on">T4</button><button data-v="code" class="on">Code</button></div></div>
  <div class="btnrow"><button class="btn primary" id="rtStart">Generate random test</button></div>`;
  box.appendChild(r);
  $$("#rtTopics button").forEach(b=>b.onclick=()=>b.classList.toggle("on"));
  $("#rtStart").onclick=()=>{
    const tp=$$("#rtTopics button.on").map(b=>b.dataset.v);if(!tp.length)return ask("Pick at least one topic.","OK",false);
    const pool=BANK.filter(q=>tp.includes(q.t));
    const mc=shuffle(pool.filter(q=>q.type==="mcq")).slice(0,15), sh=shuffle(pool.filter(q=>q.type==="short"||q.type==="calc")).slice(0,3), di=shuffle(pool.filter(q=>q.type==="disc")).slice(0,1);
    const m={id:"rand",title:"Random test",time:60,sections:[{name:`Section A: MCQ (${mc.length} marks)`,instr:"1 mark each.",items:mc.map(q=>Object.assign({},q,{type:"mcq"}))},{name:"Section B: Short answer / calculation",instr:"Show working.",items:sh.map(q=>Object.assign({},q,{type:"written"}))},{name:"Section C: Discussion",instr:"",items:di.map(q=>Object.assign({},q,{type:"written"}))}]};
    startMock(m,false,false);
  };
  $$("[data-start]",box).forEach(b=>b.onclick=()=>startMock(MOCKS.find(x=>x.id===b.dataset.start),!b.dataset.untimed,false));
  $$("[data-view]",box).forEach(b=>b.onclick=()=>startMock(MOCKS.find(x=>x.id===b.dataset.view),false,true));
}
function startMock(m,timed,viewOnly){
  const box=$("#mockList"), run=$("#mockRun");
  box.innerHTML="";run.innerHTML="";clearInterval(timerId);
  const total=m.sections.reduce((t,s)=>t+s.items.reduce((u,it)=>u+(it.type==="mcq"?(s.pts||1):(it.marks||0)),0),0);
  const bar=document.createElement("div");bar.className="scorebar";
  bar.innerHTML=`<b>${m.title}</b><span class="sp"></span>${timed&&!viewOnly?`<span class="timer" id="mkTimer">${fmt(m.time*60)}</span>`:""}<button class="btn" id="mkQuit" style="min-height:38px">Exit</button>${viewOnly?"":`<button class="btn primary" id="mkSubmit" style="min-height:38px">Submit</button>`}`;
  run.appendChild(bar);
  const picks={}, mcqEls=[], writtenEls=[];
  let qn=0;
  m.sections.forEach((sec,si)=>{
    const h=document.createElement("h2");h.textContent=sec.name;run.appendChild(h);
    if(sec.instr){const p=document.createElement("p");p.className="small muted";p.textContent=sec.instr;run.appendChild(p);}
    sec.items.forEach((it,ii)=>{qn++;const key=si+"-"+ii;
      if(it.type==="mcq"){
        const el=renderMCQ({q:`<span class="muted">Q${qn}.</span> ${it.q}`,o:it.o,a:it.a,e:it.e,src:it.src,hint:it.hint||HINTS[it.id]||HINTS[m.id+"-"+si+"-"+ii]},{instant:false,onPick:v=>{picks[key]=v;}});
        mcqEls.push({el,key,it,pts:sec.pts||1});run.appendChild(el);
        if(viewOnly)el.reveal(null,false);
      }else{
        const el=document.createElement("div");el.className="q";
        el.innerHTML=`<div class="qhead"><span class="muted">Q${qn}</span>${it.src?`<span class="srcchip">📖 ${it.src}</span>`:""}<span style="margin-left:auto;font-weight:700">[${it.marks} marks]</span></div><div class="qtext">${it.q}</div>
        ${hintHTML(it.hint||HINTS[it.id]||HINTS[m.id+"-"+si+"-"+ii])}
        ${viewOnly?"":`<label class="small muted">Your answer (optional, you can also write on paper)</label><textarea style="width:100%;min-height:90px;font:15px var(--font);padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)"></textarea>`}
        <div class="ansbox" ${viewOnly?"":"hidden"}><details class="reveal" ${viewOnly?"":"open"}><summary>Model answer</summary><div class="body small">${it.ans}</div></details>
        ${viewOnly?"":`<div class="selfmark"><label class="small" style="align-self:center">Your mark:</label><input type="number" min="0" max="${it.marks}" step="0.5" value="0" style="width:90px;font:16px var(--font);padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)"> <span class="small muted" style="align-self:center">/ ${it.marks}</span></div>`}</div>`;
        bindHint(el);writtenEls.push({el,it});run.appendChild(el);
      }});
  });
  const res=document.createElement("div");run.appendChild(res);
  math(run);
  const quit=()=>{clearInterval(timerId);run.innerHTML="";mockList();window.scrollTo(0,0);};
  $("#mkQuit").onclick=async()=>{if(viewOnly||await ask("Exit this test? Your answers will be lost.","Exit"))quit();};
  if(!viewOnly){
    let left=m.time*60;
    if(timed){timerId=setInterval(()=>{left--;const t=$("#mkTimer");if(t)t.textContent=fmt(left);if(left<=0){clearInterval(timerId);submit();ask("Time's up! Your test has been submitted.","OK",false);}},1000);}
    const submit=()=>{
      clearInterval(timerId);
      let mc=0,right=0;mcqEls.forEach(({el,key,it,pts})=>{const v=picks[key];if(v===it.a){mc+=pts;right++;}el.reveal(v==null?null:v,false);});
      writtenEls.forEach(({el})=>{const a=$(".ansbox",el);a.hidden=false;math(a);});
      const mcTotal=mcqEls.reduce((t,x)=>t+x.pts,0), wTotal=writtenEls.reduce((t,w)=>t+w.it.marks,0);
      const recalc=()=>{let w=0;writtenEls.forEach(({el,it})=>{const i=$("input[type=number]",el);let v=parseFloat(i.value)||0;v=Math.min(Math.max(v,0),it.marks);w+=v;});
        const sc=mc+w;res.innerHTML=`<div class="result"><h3 style="margin-top:0">Your result: ${sc} / ${total} (${Math.round(sc/total*100)}%)</h3><p class="small" style="margin:.2em 0">MCQ: <b>${mc}/${mcTotal}</b> (${right} of ${mcqEls.length} correct, auto-marked) · Written: <b>${w}/${wTotal}</b> (self-marked: compare with each model answer and enter your marks above)</p><div class="btnrow"><button class="btn primary" id="mkSave">Save result</button><button class="btn" id="mkBack">Back to tests</button></div></div>`;
        $("#mkSave").onclick=()=>{if(m.id!=="rand"){S.mocks[m.id]={score:sc,total,date:new Date().toLocaleDateString()};save();}quit();};
        $("#mkBack").onclick=quit;return sc;};
      writtenEls.forEach(({el})=>$("input[type=number]",el).addEventListener("input",recalc));
      recalc();
      const sb=$("#mkSubmit");if(sb)sb.remove();
      const t=$("#mkTimer");if(t)t.textContent="Done";
      res.scrollIntoView({behavior:"smooth"});
    };
    $("#mkSubmit").onclick=async()=>{const un=mcqEls.filter(x=>picks[x.key]==null).length;if(!un||await ask(`${un} MCQ(s) unanswered. Submit anyway?`,"Submit"))submit();};
  }
  window.scrollTo(0,0);
}

/* ---------- Flashcards ---------- */
const FLASH=[
["1","Definition of data mining","Extraction of interesting (non-trivial, implicit, previously unknown, potentially useful) patterns from data in large databases."],
["1","Is data mining inductive or deductive?","Inductive (bottom-up): from observations to generalisations. Query processing is deductive."],
["1","KDD steps (short list)","Cleaning → integration → selection → transformation → data mining → pattern evaluation → knowledge presentation."],
["1","CRISP-DM phases","Business understanding, data understanding, data preparation, modeling, evaluation, deployment."],
["1","SEMMA","SAS Institute: Sample, Explore, Modify, Model, Assess."],
["1","Characterisation vs discrimination","Characterisation summarises one target class. Discrimination compares the target class with contrasting class(es)."],
["1","Classification vs prediction","Classification predicts a class label. Prediction predicts a numeric (missing/unknown) value."],
["1","Clustering principle","Maximise intra-class similarity, minimise inter-class similarity. No class labels."],
["1","Criteria for an interesting pattern","Easily understood, valid on new data, potentially useful, novel (or validates a hypothesis)."],
["1","Objective vs subjective interestingness","Objective: support, confidence (statistics + threshold). Subjective: unexpectedness, novelty, actionability."],
["1","Five groups of major DM issues","Mining methodology; user interaction; performance and scalability; diversity of data types; applications and social impacts."],
["1","Time-series vs sequence vs temporal","Time-series: regular time intervals. Sequence: ordered events. Temporal: relational data with a time attribute."],
["2","Nominal / ordinal / interval / ratio","Nominal: names. Ordinal: order, unknown gaps. Interval: differences, no true zero (°C, year). Ratio: true zero (K, RM, counts)."],
["2","Symmetric vs asymmetric binary","Symmetric: both states equally important (gender). Asymmetric: 1 = important/rare outcome (test positive)."],
["2","Weighted mean","Σwᵢxᵢ / Σwᵢ"],
["2","Grouped median formula","L₁ + ((n/2 − Σf before)/f_median) × width"],
["2","Empirical mean–median–mode relation","mean − mode ≈ 3 × (mean − median)"],
["2","Right (positive) skew order","mode < median < mean"],
["2","Population vs sample variance","σ² = Σ(x−μ)²/N; s² = Σ(x−x̄)²/(n−1). n−1 makes it unbiased."],
["2","IQR and the outlier rule","IQR = Q3 − Q1; outlier if < Q1 − 1.5·IQR or > Q3 + 1.5·IQR"],
["2","Quantile plot fᵢ","fᵢ = (i − 0.5)/N"],
["2","Minkowski special cases","p = 1 Manhattan, p = 2 Euclidean, p → ∞ supremum (max difference)"],
["2","Metric properties","Positivity, symmetry, triangle inequality."],
["2","Asymmetric binary dissimilarity","(r + s)/(q + r + s): ignore t (0–0 matches)"],
["2","Jaccard coefficient","q/(q + r + s) = 1 − asymmetric d"],
["2","Ordinal → numeric","z = (r − 1)/(M − 1), then Euclidean"],
["2","Ratio-scaled treatment","Apply log, then treat as interval (Euclidean)"],
["2","Cosine similarity","d1·d2/(‖d1‖‖d2‖): for term-frequency vectors; 0 = orthogonal, 1 = same direction; non-metric"],
["2","Hamming and edit distance","Hamming: # positions that differ. Edit: min # inserts/deletes (± mutates) to transform one string into another."],
["3","Six data quality dimensions","Accuracy, completeness, consistency, timeliness, believability, interpretability."],
["3","Four major preprocessing tasks","Cleaning, integration, reduction, transformation (and discretisation)."],
["3","Ways to fill missing values","Ignore tuple, manual, global constant, attribute mean, class-conditional mean, most probable value."],
["3","Equal-width vs equal-depth binning","Width: W = (max − min)/N, outliers dominate. Depth: same # of items per bin, good scaling."],
["3","Smoothing by bin boundaries","Replace each value with the closer of the bin's min or max."],
["3","χ² test","Σ(O−E)²/E; E = row×col/n; df = (r−1)(c−1); H₀ = independent; big χ² → correlated."],
["3","Covariance","E(AB) − ĀB̄. > 0 rise together; independent ⇒ 0 but not the reverse."],
["3","Pearson r","Cov/(σAσB), in [−1, 1], unit-less."],
["3","Parametric vs non-parametric reduction","Parametric: regression (store parameters). Non-parametric: histograms, clustering, sampling, cube aggregation."],
["3","Curse of dimensionality","Data gets sparse; distance/density less meaningful; subspaces grow exponentially."],
["3","PCA in one line","Orthogonal transform of correlated variables into uncorrelated PCs sorted by variance (eigenvectors of the covariance matrix); numeric only; normalise first."],
["3","Feature selection vs extraction","Selection: subset of original attributes. Extraction: new transformed attributes (PCA)."],
["3","Min-max / z-score / decimal scaling","(v−min)/(max−min)(nmax−nmin)+nmin; (v−μ)/σ; v/10^j."],
["3","When z-score over min-max","Unknown min/max, or outliers dominate."],
["3","Supervised discretisation methods","Decision tree (entropy, top-down split); ChiMerge (χ², bottom-up merge)."],
["3","Automatic concept hierarchy rule","Attribute with the most distinct values goes at the lowest level (exceptions: time attributes)."],
["3","SMOTE","Synthetic minority oversampling: new points between a minority sample and its k nearest minority neighbours; normalise first."],
["4","Support and confidence","sup = P(X∪Y); conf = sup(X∪Y)/sup(X) = P(Y|X)."],
["4","Apriori property","Every subset of a frequent itemset is frequent → prune supersets of infrequent itemsets."],
["4","Apriori join and prune","Join F(k) with itself when the first k−1 items match; prune candidates with any infrequent k-subset."],
["4","# itemsets from d items / # rules from a k-itemset","2^d − 1 ; 2^k − 2"],
["4","Ways to improve Apriori","Hash-based counting, transaction reduction, partitioning, sampling, dynamic itemset counting."],
["4","ECLAT","Vertical tid-lists, depth-first, support by intersection. Fast counting, but tid-lists may not fit in memory."],
["4","FP-growth key points","FP-tree (2 scans), F-list descending support, header table + node-links, conditional pattern bases, no candidate generation."],
["4","Lift","s(A∪B)/(s(A)s(B)) = conf/s(B). =1 independent, >1 positive, <1 negative."],
["4","Null transaction","A transaction containing neither of the items being examined."],
["4","Null-invariant measures","all_conf, max_conf, Kulczynski, cosine, Jaccard. NOT lift or χ²."],
["4","Kulczynski","½(P(A|B) + P(B|A)); 0.5 = neutral."],
["4","Imbalance Ratio","|s(A) − s(B)|/(s(A) + s(B) − s(A∪B)); 0 balanced → 1 very imbalanced."],
["4","Which measure when?","Lift/χ²/cosine if null transactions aren't predominant; Kulc + IR for big data with many nulls."]
];
let flList=FLASH.slice(), flI=0, flTopic="all";
function flRender(){const c=flList[flI];if(!c)return;$("#flashCard").classList.remove("flipped");
  $("#flLab").textContent="Topic "+c[0];$("#flFront").textContent=c[1];$("#flBack").textContent=c[2];$("#flCount").textContent=`${flI+1} / ${flList.length}`;}
function flFilter(){flList=FLASH.filter(c=>flTopic==="all"||c[0]===flTopic);flI=0;flRender();}
$("#flashCard").addEventListener("click",()=>$("#flashCard").classList.toggle("flipped"));
$("#flNext").onclick=()=>{flI=(flI+1)%flList.length;flRender();};
$("#flPrev").onclick=()=>{flI=(flI-1+flList.length)%flList.length;flRender();};
$("#flShuffle").onclick=()=>{flList=shuffle(flList);flI=0;flRender();};
$$("#flTopic button").forEach(b=>b.onclick=()=>{flTopic=b.dataset.v;$$("#flTopic button").forEach(x=>x.classList.toggle("on",x===b));flFilter();});
(function(){let x0=null;const el=$("#flashCard");el.addEventListener("touchstart",e=>{x0=e.touches[0].clientX;},{passive:true});
 el.addEventListener("touchend",e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>50){e.preventDefault();(dx<0?$("#flNext"):$("#flPrev")).click();}});})();

/* ---------- Calculators ---------- */
const nums=s=>String(s).split(/[\s,;]+/).map(Number).filter(v=>!isNaN(v)&&String(v)!=="");
const parseNums=s=>String(s).split(/[\s,;]+/).filter(x=>x.trim()!=="").map(Number).filter(v=>Number.isFinite(v));
const r=(v,d=4)=>Number.isFinite(v)?(+v.toFixed(d)).toString():"–";
function med(a){const n=a.length;if(!n)return NaN;return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2;}
function interp(a,p){const n=a.length;const h=(n-1)*p,lo=Math.floor(h);return a[lo]+(a[Math.min(lo+1,n-1)]-a[lo])*(h-lo);}
function boxSVG(a,q1,md,q3,lo,hi){
  const mn=a[0],mx=a[a.length-1],pad=(mx-mn)*0.05||1,A=mn-pad,B=mx+pad,X=v=>20+(v-A)/(B-A)*560;
  const inl=a.filter(v=>v>=lo&&v<=hi),wl=inl[0],wh=inl[inl.length-1],out=a.filter(v=>v<lo||v>hi);
  return `<svg viewBox="0 0 600 90" style="width:100%;height:auto"><path d="M${X(wl)} 45H${X(q1)}M${X(q3)} 45H${X(wh)}M${X(wl)} 32V58M${X(wh)} 32V58" style="stroke:var(--ink)" stroke-width="2"/><rect x="${X(q1)}" y="25" width="${Math.max(1,X(q3)-X(q1))}" height="40" style="fill:var(--t2);fill-opacity:.2;stroke:var(--t2)" stroke-width="2"/><path d="M${X(md)} 25V65" style="stroke:var(--ink)" stroke-width="3"/>${out.map(v=>`<circle cx="${X(v)}" cy="45" r="5" style="fill:var(--bad)"/>`).join("")}<g font-size="11" text-anchor="middle"><text x="${X(q1)}" y="18">${r(q1,2)}</text><text x="${X(md)}" y="82">${r(md,2)}</text><text x="${X(q3)}" y="18">${r(q3,2)}</text><text x="${X(wl)}" y="82">${r(wl,2)}</text><text x="${X(wh)}" y="82">${r(wh,2)}</text></g></svg>`;
}
function tStats(){
  const a=parseNums($("#stIn").value).sort((x,y)=>x-y),n=a.length,o=$("#stOut");if(n<2){o.innerHTML="<p class='small muted'>Enter at least 2 numbers.</p>";return;}
  const sum=a.reduce((s,v)=>s+v,0),mean=sum/n,ss=a.reduce((s,v)=>s+(v-mean)**2,0),sq=a.reduce((s,v)=>s+v*v,0);
  const freq={};a.forEach(v=>freq[v]=(freq[v]||0)+1);const mf=Math.max(...Object.values(freq));const modes=Object.keys(freq).filter(k=>freq[k]===mf).map(Number);
  const half=Math.floor(n/2),lower=a.slice(0,half),upper=a.slice(n%2?half+1:half);
  const q1=med(lower),q3=med(upper),md=med(a),iqr=q3-q1,lo=q1-1.5*iqr,hi=q3+1.5*iqr;
  const k=Math.max(0,parseInt($("#stTrim").value)||0);const tr=a.slice(k,n-k);const tm=tr.length?tr.reduce((s,v)=>s+v,0)/tr.length:NaN;
  const pv=ss/n,sv=ss/(n-1);
  o.innerHTML=`<div class="tablewrap"><table>
  <tr><td>Sorted</td><td>${a.join(", ")}</td></tr><tr><td>n, Σx, Σx²</td><td>${n}, ${r(sum)}, ${r(sq)}</td></tr>
  <tr><td>Mean</td><td><b>${r(mean)}</b></td></tr><tr><td>Median</td><td><b>${r(md)}</b></td></tr><tr><td>Mode</td><td>${mf>1?modes.join(", "):"none (all values unique)"}</td></tr>
  <tr><td>Trimmed mean (drop ${k} each end)</td><td>${r(tm)}</td></tr>
  <tr><td>Population variance σ² / SD σ</td><td><b>${r(pv)}</b> / <b>${r(Math.sqrt(pv))}</b></td></tr>
  <tr><td>Sample variance s² / SD s</td><td>${r(sv)} / ${r(Math.sqrt(sv))}</td></tr>
  <tr><td>Q1, Q3 (median-of-halves)</td><td><b>${r(q1)}</b>, <b>${r(q3)}</b> → IQR <b>${r(iqr)}</b></td></tr>
  <tr><td>Q1, Q3 (pandas interpolation)</td><td>${r(interp(a,.25))}, ${r(interp(a,.75))}</td></tr>
  <tr><td>Outlier fences</td><td>${r(lo)} and ${r(hi)} → outliers: <b>${a.filter(v=>v<lo||v>hi).join(", ")||"none"}</b></td></tr>
  <tr><td>Five-number summary</td><td>${a[0]}, ${r(q1)}, ${r(md)}, ${r(q3)}, ${a[n-1]}</td></tr>
  <tr><td>Skew hint</td><td>${mean>md+1e-9?"mean > median → likely right (positive) skew":mean<md-1e-9?"mean < median → likely left (negative) skew":"mean ≈ median → roughly symmetric"}</td></tr>
  </table></div>${boxSVG(a,q1,md,q3,lo,hi)}`;
}
function tDist(){
  const A=parseNums($("#dA").value),B=parseNums($("#dB").value),o=$("#dOut");
  if(!A.length||A.length!==B.length){o.innerHTML="<p class='small muted'>Vectors must have the same length.</p>";return;}
  const d=A.map((v,i)=>Math.abs(v-B[i])),p=Math.max(1,parseFloat($("#dP").value)||1);
  const dot=A.reduce((s,v,i)=>s+v*B[i],0),na=Math.sqrt(A.reduce((s,v)=>s+v*v,0)),nb=Math.sqrt(B.reduce((s,v)=>s+v*v,0));
  const ham=A.filter((v,i)=>v!==B[i]).length;
  o.innerHTML=`<div class="tablewrap"><table><tr><td>|differences|</td><td>${d.join(", ")}</td></tr>
  <tr><td>Manhattan (L₁)</td><td><b>${r(d.reduce((s,v)=>s+v,0))}</b></td></tr>
  <tr><td>Euclidean (L₂)</td><td><b>${r(Math.sqrt(d.reduce((s,v)=>s+v*v,0)))}</b></td></tr>
  <tr><td>Minkowski p=${p}</td><td>${r(Math.pow(d.reduce((s,v)=>s+Math.pow(v,p),0),1/p))}</td></tr>
  <tr><td>Supremum (L∞)</td><td><b>${r(Math.max(...d))}</b></td></tr>
  <tr><td>Cosine similarity</td><td>dot ${r(dot)} / (${r(na)} × ${r(nb)}) = <b>${na&&nb?r(dot/(na*nb)):"–"}</b></td></tr>
  <tr><td>Hamming (positions differing)</td><td>${ham}</td></tr></table></div>`;
}
function tBin(){
  const A=parseNums($("#bA").value),B=parseNums($("#bB").value),o=$("#bOut");
  if(!A.length||A.length!==B.length){o.innerHTML="<p class='small muted'>Enter two 0/1 vectors of equal length.</p>";return;}
  let q=0,rr=0,s=0,t=0;A.forEach((v,i)=>{const w=B[i];if(v&&w)q++;else if(v&&!w)rr++;else if(!v&&w)s++;else t++;});
  o.innerHTML=`<div class="tablewrap"><table><tr><td>q (1,1), r (1,0), s (0,1), t (0,0)</td><td>${q}, ${rr}, ${s}, ${t}</td></tr>
  <tr><td>Symmetric d = (r+s)/(q+r+s+t)</td><td><b>${r((rr+s)/(q+rr+s+t))}</b></td></tr>
  <tr><td>Asymmetric d = (r+s)/(q+r+s)</td><td><b>${q+rr+s?r((rr+s)/(q+rr+s)):"–"}</b></td></tr>
  <tr><td>Jaccard sim = q/(q+r+s)</td><td><b>${q+rr+s?r(q/(q+rr+s)):"–"}</b></td></tr>
  <tr><td>Simple matching sim = (q+t)/p</td><td>${r((q+t)/(q+rr+s+t))}</td></tr></table></div>`;
}
function tNorm(){
  const raw=parseNums($("#nIn").value),o=$("#nOut");if(raw.length<2){o.innerHTML="";return;}
  const a=raw.slice().sort((x,y)=>x-y),n=a.length,mn=a[0],mx=a[n-1],nm=parseFloat($("#nMin").value)||0,nx=parseFloat($("#nMax").value);const NX=Number.isFinite(nx)?nx:1;
  const mean=a.reduce((s,v)=>s+v,0)/n,ss=a.reduce((s,v)=>s+(v-mean)**2,0),sd=Math.sqrt($("#nSd").value==="pop"?ss/n:ss/(n-1));
  const mabs=Math.max(...a.map(Math.abs));let j=0;while(mabs/Math.pow(10,j)>=1)j++;
  const k=Math.max(1,parseInt($("#nBins").value)||1);
  const rows=raw.map(v=>`<tr><td class="num">${v}</td><td class="num">${r((v-mn)/(mx-mn||1)*(NX-nm)+nm)}</td><td class="num">${r((v-mean)/(sd||1))}</td><td class="num">${r(v/Math.pow(10,j))}</td></tr>`).join("");
  // equal-frequency bins (as even as possible)
  const bins=[];let idx=0;for(let b=0;b<k;b++){const size=Math.floor(n/k)+(b<n%k?1:0);bins.push(a.slice(idx,idx+size));idx+=size;}
  const bmean=bins.map(b=>b.length?b.map(()=>r(b.reduce((s,v)=>s+v,0)/b.length,2)).join(", "):"").join(" | ");
  const bmed=bins.map(b=>b.length?b.map(()=>r(med(b),2)).join(", "):"").join(" | ");
  let ties=false;const bbound=bins.map(b=>{if(!b.length)return"";const lo=b[0],hi=b[b.length-1];return b.map(v=>{if(v-lo===hi-v&&v!==lo&&v!==hi)ties=true;return v-lo<=hi-v?lo:hi;}).join(", ");}).join(" | ");
  const W=(mx-mn)/k;const ew=[];for(let b=0;b<k;b++){const L=mn+b*W,H=mn+(b+1)*W;ew.push(`[${r(L,2)}, ${r(H,2)}${b===k-1?"]":")"}: ${a.filter(v=>b===k-1?v>=L&&v<=H:v>=L&&v<H).join(", ")||"—"}`);}
  o.innerHTML=`<p class="small">min ${mn}, max ${mx}, mean ${r(mean)}, SD ${r(sd)} (${$("#nSd").value==="pop"?"population":"sample"}), decimal-scaling j = ${j}</p>
  <div class="tablewrap"><table><tr><th class="num">v</th><th class="num">min-max</th><th class="num">z-score</th><th class="num">decimal</th></tr>${rows}</table></div>
  <div class="tablewrap"><table><tr><th colspan="2">Equal-frequency bins (sorted data, ${k} bins)</th></tr><tr><td>Bins</td><td>${bins.map(b=>b.join(", ")).join(" | ")}</td></tr><tr><td>By means</td><td>${bmean}</td></tr><tr><td>By medians</td><td>${bmed}</td></tr><tr><td>By boundaries</td><td>${bbound}${ties?" <span class='muted'>(a tie went to the lower boundary)</span>":""}</td></tr>
  <tr><th colspan="2">Equal-width bins: W = (${mx} − ${mn})/${k} = ${r(W)}</th></tr><tr><td>Bins</td><td>${ew.join("<br>")}</td></tr></table></div>`;
}
const CHI_CRIT={1:[3.841,6.635,10.828],2:[5.991,9.210,13.816],3:[7.815,11.345,16.266],4:[9.488,13.277,18.467],5:[11.070,15.086,20.515],6:[12.592,16.812,22.458],8:[15.507,20.090,26.124],9:[16.919,21.666,27.877],10:[18.307,23.209,29.588],12:[21.026,26.217,32.909]};
function tChi(){
  const rows=$("#cIn").value.trim().split(/\n+/).map(l=>parseNums(l)).filter(x=>x.length),o=$("#cOut");
  if(rows.length<2||rows.some(x=>x.length!==rows[0].length)||rows[0].length<2){o.innerHTML="<p class='small muted'>Enter at least a 2×2 table with equal-length rows.</p>";return;}
  const R=rows.map(x=>x.reduce((s,v)=>s+v,0)),C=rows[0].map((_,j)=>rows.reduce((s,x)=>s+x[j],0)),N=R.reduce((s,v)=>s+v,0);
  let chi=0,cells="";rows.forEach((x,i)=>{cells+="<tr>"+x.map((v,j)=>{const E=R[i]*C[j]/N,c=(v-E)**2/E;chi+=c;return `<td class="num">${v} <span class="muted">(E ${r(E,2)})</span><br><span class="small">${r(c,3)}</span></td>`;}).join("")+`<td class="num">${R[i]}</td></tr>`;});
  const df=(rows.length-1)*(rows[0].length-1),cr=CHI_CRIT[df];
  o.innerHTML=`<div class="tablewrap"><table>${cells}<tr>${C.map(c=>`<td class="num"><b>${c}</b></td>`).join("")}<td class="num"><b>${N}</b></td></tr></table></div>
  <p>χ² = <b>${r(chi,3)}</b>, df = ${df}${cr?` · critical values: ${cr[0]} (α=0.05), ${cr[1]} (0.01), ${cr[2]} (0.001) → ${chi>cr[0]?"<b>reject H₀: correlated</b> at 0.05":"cannot reject H₀ (independent) at 0.05"}`:""}</p>`;
}
function tCorr(){
  const X=parseNums($("#rX").value),Y=parseNums($("#rY").value),o=$("#rOut");
  if(X.length<2||X.length!==Y.length){o.innerHTML="<p class='small muted'>X and Y need the same length.</p>";return;}
  const n=X.length,mx=X.reduce((s,v)=>s+v,0)/n,my=Y.reduce((s,v)=>s+v,0)/n,exy=X.reduce((s,v,i)=>s+v*Y[i],0)/n,cov=exy-mx*my;
  const sx=Math.sqrt(X.reduce((s,v)=>s+(v-mx)**2,0)/n),sy=Math.sqrt(Y.reduce((s,v)=>s+(v-my)**2,0)/n);
  o.innerHTML=`<div class="tablewrap"><table><tr><td>E(X), E(Y), E(XY)</td><td>${r(mx)}, ${r(my)}, ${r(exy)}</td></tr><tr><td>Cov(X,Y) = E(XY) − E(X)E(Y)</td><td><b>${r(cov)}</b></td></tr><tr><td>σX, σY (population)</td><td>${r(sx)}, ${r(sy)}</td></tr><tr><td>Pearson r</td><td><b>${sx&&sy?r(cov/(sx*sy)):"–"}</b></td></tr><tr><td>Sample covariance (pandas .cov())</td><td>${r(cov*n/(n-1))}</td></tr></table></div>`;
}
function tApriori(){
  const o=$("#aOut"),T=$("#aIn").value.split(/\n+/).map(l=>l.split(/[,;]+/).map(s=>s.trim()).filter(Boolean)).filter(t=>t.length).map(t=>Array.from(new Set(t)).sort());
  const N=T.length;if(!N){o.innerHTML="";return;}
  const sv=$("#aSup").value.trim();let ms=parseFloat(sv);if(sv.endsWith("%"))ms=Math.ceil(ms/100*N-1e-9);ms=Math.max(1,ms||1);
  const mc=(parseFloat($("#aConf").value)||0)/100;
  const key=a=>a.join(",");const count=c=>T.filter(t=>c.every(i=>t.includes(i))).length;
  const sup={};let html=`<p class="small">N = ${N} transactions · min_sup count = <b>${ms}</b>${sv.endsWith("%")?` (${sv} of ${N}, rounded up)`:""}</p>`;
  const items=Array.from(new Set(T.flat())).sort();
  let C=items.map(i=>[i]),k=1,Fk=[];const allF=[];
  while(C.length&&k<10){
    const cnt=C.map(c=>[c,count(c)]);cnt.forEach(([c,v])=>sup[key(c)]=v);
    Fk=cnt.filter(([c,v])=>v>=ms).map(([c])=>c);allF.push(...Fk);
    html+=`<p style="margin:.6em 0 .2em"><b>C${k}</b> (scan ${k}):</p><div class="lattice">${cnt.map(([c,v])=>`<span class="${v>=ms?"f":"x"}">{${c.join(",")}}: ${v}</span>`).join("")}</div><p class="small" style="margin:.2em 0">F${k} = ${Fk.length?Fk.map(c=>"{"+c.join(",")+"}").join(" "):"∅"}</p>`;
    const next=[],pruned=[];const Fset=new Set(Fk.map(key));
    for(let i=0;i<Fk.length;i++)for(let j=i+1;j<Fk.length;j++){const a=Fk[i],b=Fk[j];if(a.slice(0,k-1).join()===b.slice(0,k-1).join()&&a[k-1]<b[k-1]){const c=a.concat([b[k-1]]);
      const subs=c.map((_,x)=>c.filter((_,y)=>y!==x));const bad=subs.find(s=>!Fset.has(key(s)));if(bad)pruned.push(`{${c.join(",")}} (subset {${bad.join(",")}} infrequent)`);else next.push(c);}}
    if(pruned.length)html+=`<p class="small" style="margin:.2em 0;color:var(--bad)">Pruned before counting: ${pruned.join("; ")}</p>`;
    C=next;k++;
  }
  html+=`<p class="small">C${k} = ∅ → stop.</p>`;
  const rules=[];allF.filter(f=>f.length>1).forEach(f=>{const n=f.length;for(let m=1;m<(1<<n)-1;m++){const L=f.filter((_,i)=>m&(1<<i)),R=f.filter((_,i)=>!(m&(1<<i)));const sl=sup[key(L)]??count(L),sr=sup[key(R)]??count(R),sf=sup[key(f)];const c=sf/sl;rules.push({L,R,s:sf/N,c,lift:c/(sr/N)});}});
  rules.sort((a,b)=>b.c-a.c||b.lift-a.lift);
  html+=`<h4>Rules from frequent itemsets (min_conf ${Math.round(mc*100)}%)</h4>`+(rules.length?`<div class="tablewrap"><table><tr><th>Rule</th><th class="num">Support</th><th class="num">Confidence</th><th class="num">Lift</th><th>Strong?</th></tr>${rules.map(x=>`<tr><td>{${x.L.join(",")}} ⇒ {${x.R.join(",")}}</td><td class="num">${r(x.s*100,1)}%</td><td class="num">${r(x.c*100,1)}%</td><td class="num">${r(x.lift,3)}</td><td>${x.c>=mc-1e-9?"✔":"✘"}</td></tr>`).join("")}</table></div>`:"<p class='small muted'>No frequent itemsets with 2+ items.</p>");
  o.innerHTML=html;
}
function tMeas(){
  const ab=+$("#mAB").value||0,nab=+$("#mnAB").value||0,anb=+$("#mAnB").value||0,nn=+$("#mnn").value||0,o=$("#mOut");
  const sa=ab+anb,sb=ab+nab,N=ab+nab+anb+nn;if(!sa||!sb||!N){o.innerHTML="";return;}
  const pAgB=ab/sb,pBgA=ab/sa,lift=ab*N/(sa*sb);
  const E=[[sa*sb/N,(N-sa)*sb/N],[sa*(N-sb)/N,(N-sa)*(N-sb)/N]],O=[[ab,nab],[anb,nn]];let chi=0;for(let i=0;i<2;i++)for(let j=0;j<2;j++)chi+=E[i][j]?(O[i][j]-E[i][j])**2/E[i][j]:0;
  const kul=.5*(pAgB+pBgA),ir=Math.abs(sa-sb)/(sa+sb-ab);
  o.innerHTML=`<div class="tablewrap"><table><tr><td>N, sup(A), sup(B), sup(A∪B)</td><td>${N}, ${sa}, ${sb}, ${ab}</td></tr>
  <tr><td>support(A⇒B)</td><td>${r(ab/N*100,2)}%</td></tr><tr><td>confidence A⇒B / B⇒A</td><td>${r(pBgA*100,2)}% / ${r(pAgB*100,2)}%</td></tr>
  <tr><td>Lift <span class="muted">(not null-inv.)</span></td><td><b>${r(lift,3)}</b> → ${lift>1.0001?"positive":lift<0.9999?"negative":"independent"}</td></tr>
  <tr><td>χ² <span class="muted">(not null-inv.)</span></td><td>${r(chi,2)} (expected A∧B = ${r(E[0][0],2)}; observed ${ab} ${ab>E[0][0]?">":"<"} expected → ${ab>E[0][0]?"positive":"negative"})</td></tr>
  <tr><td>all_confidence</td><td>${r(ab/Math.max(sa,sb),3)}</td></tr><tr><td>max_confidence</td><td>${r(Math.max(pAgB,pBgA),3)}</td></tr>
  <tr><td>Kulczynski</td><td><b>${r(kul,3)}</b></td></tr><tr><td>Cosine</td><td>${r(ab/Math.sqrt(sa*sb),3)}</td></tr><tr><td>Jaccard</td><td>${r(ab/(sa+sb-ab),3)}</td></tr>
  <tr><td>Imbalance Ratio</td><td><b>${r(ir,3)}</b></td></tr></table></div><p class="small muted">Try changing only "neither": lift and χ² change; the last five don't (null-invariance).</p>`;
}
function bindTools(){
  [["#stIn",tStats],["#stTrim",tStats],["#dA",tDist],["#dB",tDist],["#dP",tDist],["#bA",tBin],["#bB",tBin],["#nIn",tNorm],["#nMin",tNorm],["#nMax",tNorm],["#nBins",tNorm],["#nSd",tNorm],["#cIn",tChi],["#rX",tCorr],["#rY",tCorr],["#mAB",tMeas],["#mnAB",tMeas],["#mAnB",tMeas],["#mnn",tMeas]].forEach(([s,f])=>{const el=$(s);if(el)el.addEventListener("input",f);});
  $("#aRun").addEventListener("click",tApriori);
  tStats();tDist();tBin();tNorm();tChi();tCorr();tMeas();tApriori();
}


/* ---------- Search ---------- */
const PAGE_NAME={home:"Home",videos:"Video lessons",t1:"Topic 1 · Concepts",t2:"Topic 2 · Know your data",t3:"Topic 3 · Preprocessing",t4:"Topic 4 · Association rules",formulas:"Formula sheet",solve:"Step-by-step solutions",code:"Code → concept",tools:"Calculators"};
let IDX=null;
const strip=h=>String(h).replace(/<[^>]+>/g," ").replace(/&[a-z]+;/g," ").replace(/\s+/g," ").trim();
function textOf(el){const out=[];const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:n=>{const p=n.parentElement;return p&&p.closest("svg,.katex,script,style")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT;}});while(tw.nextNode())out.push(tw.currentNode.nodeValue);return out.join(" ").replace(/\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/g," ");}
function buildIndex(){
  IDX=[];
  Object.keys(PAGE_NAME).forEach(pid=>{
    const page=document.getElementById("page-"+pid);if(!page)return;
    const heads=$$("h1,h2,h3",page);let n=0;
    heads.forEach(h=>{ if(!h.id)h.id=pid+"-s"+(++n);
      let txt="",el=h.nextElementSibling;
      while(el&&!/^H[123]$/.test(el.tagName)){ if(el.tagName!=="svg"&&!el.classList.contains("figure"))txt+=" "+textOf(el); else{const c=el.querySelector(".cap");if(c)txt+=" "+c.textContent;} el=el.nextElementSibling;}
      IDX.push({kind:"note",page:pid,id:h.id,title:h.textContent.trim(),text:txt.replace(/\s+/g," ").trim()});
    });
  });
  FLASH.forEach((c,i)=>IDX.push({kind:"flash",i,page:"flash",title:c[1],text:c[2],where:"Flashcard · Topic "+c[0]}));
  BANK.forEach(q=>IDX.push({kind:"q",page:"practice",qid:q.id,title:strip(q.q).slice(0,140),text:strip((q.o||[]).join(" ")+" "+(q.e||"")+" "+(q.ans||"")),where:`Question bank · ${TLABEL[q.t]} · ${TYLABEL[q.type]}`}));
}
const escRe=w=>w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
function snip(text,terms){
  const lo=text.toLowerCase();let i=-1;for(const t of terms){i=lo.indexOf(t);if(i>=0)break;}
  const st=Math.max(0,i-60),sn=(st>0?"…":"")+text.slice(st,st+180)+(text.length>st+180?"…":"");
  let h=esc(sn);terms.forEach(t=>{h=h.replace(new RegExp("("+escRe(esc(t))+")","ig"),"<mark>$1</mark>");});return h;
}
function doSearch(q){
  const box=$("#searchRes");const terms=q.toLowerCase().split(/\s+/).filter(w=>w.length>0);
  if(!terms.length){box.innerHTML='<div class="hint">Type a keyword. Results come from the notes, formula sheet, code page, flashcards and question bank.</div>';return;}
  if(!IDX)buildIndex();
  const res=[];
  IDX.forEach(e=>{const T=e.title.toLowerCase(),X=e.text.toLowerCase();
    if(!terms.every(t=>T.includes(t)||X.includes(t)))return;
    let sc=0;terms.forEach(t=>{if(T.includes(t))sc+=10;sc+=Math.min(5,X.split(t).length-1);});
    if(e.kind==="note")sc+=3; if(e.kind==="q")sc-=2;
    res.push([sc,e]);});
  res.sort((a,b)=>b[0]-a[0]);
  if(!res.length){box.innerHTML=`<div class="hint">No results for “${esc(q)}”. Try a shorter word (e.g. “norm” instead of “normalisation”).</div>`;return;}
  box.innerHTML=res.slice(0,40).map(([,e],k)=>{
    const where=e.where||PAGE_NAME[e.page];
    let t=esc(e.title);terms.forEach(w=>{t=t.replace(new RegExp("("+escRe(esc(w))+")","ig"),"<mark>$1</mark>");});
    return `<a class="sr" href="#" data-k="${k}"><div class="where">${esc(where)}</div><div class="t">${t}</div><div class="sn">${snip(e.text||e.title,terms)}</div></a>`;}).join("")+(res.length>40?`<div class="hint">${res.length-40} more results. Add another word to narrow down.</div>`:"");
  $$(".sr",box).forEach(a=>a.addEventListener("click",ev=>{ev.preventDefault();openResult(res[+a.dataset.k][1],terms);}));
}
function clearMarks(){$$("mark.sh").forEach(m=>{const t=document.createTextNode(m.textContent);m.replaceWith(t);t.parentNode&&t.parentNode.normalize();});}
function markIn(nodes,terms){
  const re=new RegExp("("+terms.map(escRe).join("|")+")","ig");
  nodes.forEach(root=>{if(!root||root.closest&&root.closest("svg"))return;
    const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>{const p=n.parentElement;if(!p||p.closest("svg,.katex,script,style,mark"))return NodeFilter.FILTER_REJECT;return re.test(n.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;}});
    const list=[];while(tw.nextNode())list.push(tw.currentNode);
    list.forEach(n=>{const f=document.createDocumentFragment();n.nodeValue.split(re).forEach((part,i)=>{if(i%2){const m=document.createElement("mark");m.className="sh";m.textContent=part;f.appendChild(m);}else if(part)f.appendChild(document.createTextNode(part));});n.replaceWith(f);});
  });
}
function openResult(e,terms){
  closeSearch();clearMarks();
  if(e.kind==="note"){
    if(document.body.classList.contains("quick"))setQuick(false);
    location.hash=e.id; if(decodeURIComponent(location.hash.slice(1))===e.id)route();
    setTimeout(()=>{const h=document.getElementById(e.id);if(!h)return;const nodes=[h];let el=h.nextElementSibling;while(el&&!/^H[123]$/.test(el.tagName)){nodes.push(el);el=el.nextElementSibling;}
      $$("details",h.parentElement).forEach(d=>{if(nodes.some(n=>n.contains(d)))d.open=true;});
      markIn(nodes,terms);h.classList.remove("flashsec");void h.offsetWidth;h.classList.add("flashsec");h.scrollIntoView({behavior:"smooth",block:"start"});},80);
  }else if(e.kind==="flash"){
    location.hash="flash";flTopic="all";$$("#flTopic button").forEach(x=>x.classList.toggle("on",x.dataset.v==="all"));flList=FLASH.slice();flI=e.i;setTimeout(flRender,50);
  }else{
    const q=BANK.find(x=>x.id===e.qid);F.topic="all";F.type="all";F.show="all";syncSeg();
    F.q=terms.join(" ");const bq=$("#bankQ");if(bq)bq.value=F.q;
    location.hash="practice";setTimeout(()=>{renderBank();banked=true;},30);
  }
}
const sw=$("#searchWrap"),si=$("#searchIn");
function openSearch(){closeMenu();sw.classList.add("open");si.focus();si.select();}
function closeSearch(){sw.classList.remove("open");}
$("#searchBtn").addEventListener("click",openSearch);$("#sideSearch").addEventListener("click",openSearch);
$("#searchClose").addEventListener("click",closeSearch);
sw.addEventListener("click",e=>{if(e.target===sw)closeSearch();});
{let tmr=null;si.addEventListener("input",()=>{clearTimeout(tmr);tmr=setTimeout(()=>doSearch(si.value.trim()),120);});}
si.addEventListener("keydown",e=>{if(e.key==="Enter"){const a=$("#searchRes .sr");if(a)a.click();}if(e.key==="Escape")closeSearch();});
document.addEventListener("keydown",e=>{if((e.key==="/"&&!/input|textarea/i.test(document.activeElement.tagName))||((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k")){e.preventDefault();openSearch();}});

/* ---------- Quick view ---------- */
const qv=$("#qvBtn");
function setQuick(on){document.body.classList.toggle("quick",on);qv.classList.toggle("on",on);S.quick=on;save();}
qv.addEventListener("click",()=>{setQuick(!document.body.classList.contains("quick"));window.scrollTo(0,0);});
if(S.quick)setQuick(true);

/* ---------- Videos ---------- */
function renderVideos(){
  const box=$("#videoList");if(!box||box.dataset.done)return;box.dataset.done=1;
  const V=window.VIDEOS||[];
  if(!V.length){box.innerHTML='<div class="card muted">Videos are being prepared.</div>';return;}
  if(!/vercel\.app$|localhost$/.test(location.hostname)){
    box.innerHTML='<div class="card"><p style="margin-top:0">Videos play on the website version of this guide.</p><a class="btn primary" href="https://cds6314-study-guide.vercel.app/#videos" target="_blank" rel="noopener">Open the video lessons ↗</a><p class="small muted">'+V.map(v=>"Topic "+v.topic+": "+esc(v.title)).join(" · ")+'</p></div>';return;}
  const fmtT=s=>{s=Math.round(s);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");};
  V.forEach(v=>{const d=document.createElement("div");d.className="card";
    d.innerHTML=`<span class="pill t${v.topic}">Topic ${v.topic} · ${fmtT(v.duration)}</span><h3 style="margin:.4em 0">${esc(v.title)}</h3>
    <video controls playsinline webkit-playsinline preload="none" poster="${v.src.replace(/\.mp4$/,".jpg")}" style="width:100%;border-radius:12px;background:#000;aspect-ratio:16/9"><source src="${v.src}" type="video/mp4"><track kind="captions" srclang="en" label="English" src="${v.vtt}"></video>
    <div class="vidfail small" hidden style="margin-top:6px;color:#b45309">This video didn't load here. <a href="${v.src}" target="_blank" rel="noopener">Open it directly ↗</a></div>
    <div class="small muted" style="margin-top:6px">Not playing? <a href="${v.src}" target="_blank" rel="noopener">Open the video on its own ↗</a> (uses your device's built-in player)</div>
    <div class="small muted" style="margin:8px 0 4px">Chapters</div><div class="toc">${v.chapters.map(c=>`<a href="#" data-t="${c.t}">${fmtT(c.t)} · ${esc(c.title)}</a>`).join("")}</div>
    <div class="btnrow"><a class="btn" href="${v.src}" download>Download video</a><a class="btn" href="${v.srt}" download>Subtitles (.srt)</a></div>`;
    const vid=$("video",d);const fail=()=>{$(".vidfail",d).hidden=false;};vid.addEventListener("error",fail);$("source",d).addEventListener("error",fail);$$("[data-t]",d).forEach(a=>a.addEventListener("click",e=>{e.preventDefault();vid.currentTime=+a.dataset.t;vid.play().catch(()=>{});}));
    box.appendChild(d);});
}


/* ---------- Supremum explorer ---------- */
function bindSup(){
  const A=$("#supA"),B=$("#supB"),P=$("#supP");if(!A||A.dataset.b)return;A.dataset.b=1;
  const nums=v=>v.split(/[,\s]+/).filter(Boolean).map(Number);
  const f=x=>Math.round(x*1000)/1000;
  function run(){
    const a=nums(A.value),b=nums(B.value),p=+P.value;$("#supPv").textContent=p;
    const out=$("#supOut"),bars=$("#supBars");
    if(!a.length||a.length!==b.length||a.some(isNaN)||b.some(isNaN)){out.innerHTML="Enter two points with the same number of values, e.g. 1, 2 and 3, 5.";bars.innerHTML="";return;}
    const d=a.map((x,i)=>Math.abs(x-b[i])),mx=Math.max(...d),sc=mx||1;
    bars.innerHTML=d.map((g,i)=>`<div style="display:flex;align-items:center;gap:8px;margin:4px 0"><span class="small" style="min-width:86px">attribute ${i+1}</span><div style="flex:1;background:var(--line);border-radius:6px;height:22px;overflow:hidden"><div style="width:${g/sc*100}%;height:100%;background:${g===mx?"var(--t4)":"var(--t2)"};opacity:${g===mx?1:.55}"></div></div><span class="small" style="min-width:150px">|${a[i]} − ${b[i]}| = <b>${f(g)}</b>${g===mx?" ← max":""}</span></div>`).join("");
    const L1=d.reduce((s,x)=>s+x,0),L2=Math.sqrt(d.reduce((s,x)=>s+x*x,0)),Lp=mx===0?0:mx*Math.pow(d.reduce((s,x)=>s+Math.pow(x/mx,p),0),1/p);
    out.innerHTML=`<div>Manhattan (p = 1): ${d.map(f).join(" + ")} = <b>${f(L1)}</b></div><div>Euclidean (p = 2): √(${d.map(x=>f(x)+"²").join(" + ")}) = <b>${f(L2)}</b></div><div>Minkowski with p = ${p}: <b>${f(Lp)}</b></div><div style="margin-top:6px;font-size:1.05em">Supremum (p → ∞) = max(${d.map(f).join(", ")}) = <b style="background:rgba(255,214,0,.35);padding:0 4px;border-radius:4px">${f(mx)}</b></div><div class="small muted" style="margin-top:4px">Drag p up: the Minkowski value falls towards ${f(mx)}, the biggest single gap.</div>`;
  }
  [A,B,P].forEach(e=>e.addEventListener("input",run));run();
}

/* ---------- Page hooks ---------- */
let banked=false,toolsBound=false;
function onShow(id){
  qv.classList.toggle("show",/^t[1-4]$/.test(id));
  if(id==="home")updateProgress();
  if(id==="practice"&&!banked){banked=true;renderBank();}
  if(id==="practice")updateStats();
  if(id==="code")renderCodeQuiz();
  if(id==="mock")mockList();
  if(id==="flash")flRender();
  if(id==="videos")renderVideos();
  if(id==="solve")bindSup();
  if(id==="tools"&&!toolsBound){toolsBound=true;bindTools();}
}
// data-topic links set the filter, then navigate
document.addEventListener("click",e=>{const a=e.target.closest("a[data-topic]");if(a&&banked){renderBank();}});

updateProgress();
route();
// KaTeX loads with defer before this file; re-render the visible page in case it wasn't ready
window.addEventListener("load",()=>{if(current){rendered.delete(current);mathPage(current);}});
})();
