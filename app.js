/* Hán Ngữ 1-2-3 — ứng dụng học tiếng Trung HSK 1–3 cho người Việt. Không cần máy chủ: mọi dữ liệu lưu trên máy. */
(function(){
"use strict";

/* ---------- Tiện ích ---------- */
const $=(s,el=document)=>el.querySelector(s), $$=(s,el=document)=>[...el.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const pick=(a,n)=>shuffle(a).slice(0,n);
const norm=s=>String(s||"").toLowerCase().replace(/đ/g,"d").replace(/ü|ǖ|ǘ|ǚ|ǜ/g,"u").normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[0-9'’·\s]/g,"");
const today=()=>Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5);
const PUNCT=/^[，。！？、：；「」“”…,.!?]+$/;
const ICON={spk:'<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  pen:'<svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  play:'<svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z"/></svg>'};
const TYPES={n:"danh từ",v:"động từ",a:"tính từ",adv:"phó từ",pron:"đại từ",num:"số từ",m:"lượng từ",part:"trợ từ",conj:"liên từ",int:"thán từ",phr:"cụm từ"};
const spk=(t,py)=>`<button class="spk" data-say="${esc(t)}"${py?` data-py="${esc(py)}"`:""} title="Nghe" aria-label="Nghe phát âm">${ICON.spk}</button>`;

/* ---------- Dữ liệu ---------- */
const LEVELS=window.LEVELS||{}, CHARS=window.CHARS||{}, CULTURE=window.CULTURE||[];
const WORDS=[], WMAP={}, LESSONS=[], LMAP={};
Object.keys(LEVELS).sort().forEach(lv=>{
  lv=+lv;
  LEVELS[lv].words.forEach(r=>{const w={hz:r[0],py:r[1],vi:r[2],type:r[3],lesson:r[4],ex:r[5]||"",exPy:r[6]||"",exVi:r[7]||"",note:r[8]||"",level:lv};
    w.lid=lv+"-"+w.lesson; w.key=WMAP[w.hz]?w.hz+"·"+w.py:w.hz; WORDS.push(w); WMAP[w.key]=w;});
  LEVELS[lv].lessons.forEach(l=>{l.level=lv; l.num=+l.id.split("-")[1]; l.words=WORDS.filter(w=>w.lid===l.id); LESSONS.push(l); LMAP[l.id]=l;});
});
const charInfo=c=>{const s=CHARS[c];if(!s)return null;const [hv,rad,expl]=s.split("|");return{hv,rad,expl}};
const hvOf=hz=>[...hz].map(c=>charInfo(c)?.hv||"").filter(Boolean).join(" ").toUpperCase();
const exPlain=w=>w.ex.replace(/ /g,"");
const isHan=c=>/\p{Script=Han}/u.test(c);
const levelChars=lv=>{const s=new Set();WORDS.filter(w=>!lv||w.level===lv).forEach(w=>[...w.hz].forEach(c=>isHan(c)&&s.add(c)));return [...s]};
const lessonChars=l=>{const s=new Set();l.words.forEach(w=>[...w.hz].forEach(c=>isHan(c)&&s.add(c)));return [...s]};

/* ---------- Lưu trữ ---------- */
const KEY="hanngu123-v1";
const DEF={lessons:{},srs:{},writing:{},tones:{r:0,t:0},settings:{py:true,speed:1,voice:""},created:Date.now()};
let S;
try{S=Object.assign(structuredClone(DEF),JSON.parse(localStorage.getItem(KEY)||"{}"));S.settings=Object.assign({},DEF.settings,S.settings);if(!(S.settings.speed>=.5))S.settings.speed=1}catch(e){S=structuredClone(DEF)}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){toast("Không lưu được tiến độ (bộ nhớ trình duyệt bị chặn?)")}updateBadge()};

/* ---------- Ôn tập ngắt quãng (SRS) ---------- */
const INTERVALS=[0,1,2,4,7,15,30,60,120];
const srsAdd=hz=>{if(!S.srs[hz])S.srs[hz]={b:1,d:today()+1,r:0,w:0}};
const srsGrade=(hz,ok)=>{const s=S.srs[hz]||(S.srs[hz]={b:0,d:today(),r:0,w:0});
  if(ok){s.b=Math.min(s.b+1,INTERVALS.length-1);s.r++}else{s.b=1;s.w++}
  s.d=today()+(ok?INTERVALS[s.b]:0)};
const dueWords=()=>Object.keys(S.srs).filter(h=>WMAP[h]&&S.srs[h].d<=today()).map(h=>WMAP[h]);
const learned=lv=>Object.keys(S.srs).filter(h=>WMAP[h]&&(!lv||WMAP[h].level===lv));
function updateBadge(){const n=dueWords().length,b=$("#due-badge");if(!b)return;b.hidden=!n;b.textContent=n>99?"99+":n}

/* ---------- Phát âm (Web Speech) ---------- */
const AUD=window.AUDIO||{};
const TTS={voice:null,voices:[],el:null,
  player(){if(!this.el){this.el=new Audio();this.el.preload="auto";this.el.preservesPitch=true}return this.el},
  init(){if(!("speechSynthesis" in window))return;const load=()=>{this.voices=speechSynthesis.getVoices().filter(v=>/^zh|cmn/i.test(v.lang));
    this.voice=this.voices.find(v=>v.voiceURI===S.settings.voice)||this.voices.find(v=>/zh[-_]CN/i.test(v.lang))||this.voices[0]||null};
    load();speechSynthesis.onvoiceschanged=load},
  has(t,py){return !!((py&&AUD[t+"|"+py])||AUD[t])},
  stop(){const p=this.el;if(p){p.onended=null;p.pause()}if("speechSynthesis" in window)speechSynthesis.cancel()},
  play(t,rate,py){const id=(py&&AUD[t+"|"+py])||AUD[t];if(!id)return null;this.stop();
    const p=this.player();p.src="audio/"+id+".mp3";p.playbackRate=rate||S.settings.speed||1;
    p.play().catch(err=>{if(err&&err.name==="AbortError")return;this.speak(t)});return p},
  playList(list){let i=0;const next=()=>{if(i>=list.length)return;const t=list[i++];const p=this.play(t);
    if(p)p.onended=()=>{p.onended=null;setTimeout(next,350)};else{this.speak(t);const w=setInterval(()=>{if(!speechSynthesis.speaking){clearInterval(w);next()}},300)}};this.stop();next()},
  ok(){return Object.keys(AUD).length>0||"speechSynthesis" in window},
  say(t,rate,py){if(this.play(t,rate,py))return;this.speak(t)},
  speak(t,rate){if(!("speechSynthesis" in window)){toast("Chưa có âm thanh cho câu này");return}
    speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang="zh-CN";if(this.voice)u.voice=this.voice;u.rate=.85*(S.settings.speed||1);speechSynthesis.speak(u)}};
TTS.init();

/* ---------- Hanzi Writer (thứ tự nét) ---------- */
const HW_URL="https://cdn.jsdelivr.net/npm/hanzi-writer@3.7.3/dist/hanzi-writer.min.js";
const DATA_URL=c=>`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/${encodeURIComponent(c)}.json`;
let hwPromise=null;
function loadHW(){if(window.HanziWriter)return Promise.resolve(window.HanziWriter);
  return hwPromise||(hwPromise=new Promise((res,rej)=>{const s=document.createElement("script");s.src=HW_URL;s.onload=()=>res(window.HanziWriter);s.onerror=()=>{hwPromise=null;rej(new Error("hw"))};document.head.appendChild(s)}))}
const charLoader=(c,ok,err)=>fetch(DATA_URL(c)).then(r=>{if(!r.ok)throw 0;return r.json()}).then(ok).catch(err);
const gridSvg='<svg class="grid" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 50H100M50 0V100M0 0L100 100M100 0L0 100"/></svg>';
function makeBox(el,size){el.innerHTML=`<div class="tzg" style="width:${size}px;height:${size}px">${gridSvg}<div class="hwt"></div></div>`;return $(".hwt",el)}
async function writer(el,ch,size,opts={}){
  const target=makeBox(el,size);
  const HW=await loadHW();
  const css=getComputedStyle(document.documentElement);
  return HW.create(target,ch,Object.assign({width:size,height:size,padding:size*.06,charDataLoader:charLoader,
    strokeColor:css.getPropertyValue("--ink").trim()||"#222",radicalColor:css.getPropertyValue("--red").trim()||"#c8102e",
    outlineColor:matchMedia("(prefers-color-scheme:dark)").matches?"#4a4239":"#e4ddd2",
    highlightColor:"#e9a23b",drawingColor:css.getPropertyValue("--blue").trim()||"#1f5fa8",
    showCharacter:false,strokeAnimationSpeed:1.1,delayBetweenStrokes:180,onLoadCharDataError:()=>{el.innerHTML='<p class="muted small center">Chưa tải được dữ liệu nét chữ. Hãy kết nối mạng một lần, hoặc vào Cài đặt → tải dữ liệu offline.</p>'}},opts));
}
function prefetchChars(chars,onProgress){let done=0;const n=chars.length;
  return chars.reduce((p,c,i)=>p.then(()=>fetch(DATA_URL(c)).catch(()=>{}).then(()=>{done++;onProgress&&onProgress(done,n)})),Promise.resolve())}

/* ---------- Giao diện chung ---------- */
const view=$("#view");
function toast(msg,ms=2600){const t=$("#toast");t.textContent=msg;t.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>t.hidden=true,ms)}
function modal(html,onOpen){$("#modal-body").innerHTML=html;$("#modal").hidden=false;onOpen&&onOpen($("#modal-body"))}
function closeModal(){$("#modal").hidden=true;$("#modal-body").innerHTML=""}
document.addEventListener("click",e=>{
  const s=e.target.closest("[data-say]");if(s){e.preventDefault();TTS.say(s.dataset.say,null,s.dataset.py)}
  if(e.target.closest("[data-close]")||e.target.id==="modal")closeModal();
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#modal").hidden)closeModal()});
function strokeModal(hz){
  const chars=[...new Set([...hz].filter(isHan))];
  modal(`<h3 class="center" style="margin-top:0">Thứ tự nét</h3><div class="tabs" style="justify-content:center">${chars.map((c,i)=>`<button class="tab ${i?"":"on"}" data-c="${c}"><span class="hz">${c}</span></button>`).join("")}</div>
  <div id="sm-box"></div><div class="row" style="justify-content:center;margin-top:.8rem"><button class="btn sm" id="sm-again">${ICON.play} Xem lại</button><a class="btn sm" id="sm-write" href="#/write/${encodeURIComponent(chars[0])}">${ICON.pen} Luyện viết</a></div>`,body=>{
    let w=null,cur=chars[0];
    const show=async c=>{cur=c;$("#sm-write").href="#/write/"+encodeURIComponent(c);
      try{w=await writer($("#sm-box",body),c,Math.min(260,innerWidth-90),{showOutline:true});w.loopCharacterAnimation()}catch(e){$("#sm-box",body).innerHTML='<p class="muted center">Cần kết nối mạng lần đầu để tải bộ vẽ nét.</p>'}};
    $$(".tab",body).forEach(b=>b.onclick=()=>{$$(".tab",body).forEach(x=>x.classList.toggle("on",x===b));show(b.dataset.c)});
    $("#sm-again",body).onclick=()=>w&&w.animateCharacter();
    $("#sm-write",body).onclick=closeModal;
    show(cur);
  });
}

/* ---------- Bộ định tuyến ---------- */
const routes=[
  [/^\/?$/,home],[/^\/level\/(\d)$/,home],[/^\/lesson\/([\d-]+)(?:\/(\w+))?$/,lesson],[/^\/practice\/([\d-]+)$/,practiceLesson],
  [/^\/review$/,review],[/^\/review\/go$/,reviewGo],[/^\/review\/free$/,reviewFree],[/^\/dict$/,dict],[/^\/word\/(.+)$/,wordPage],
  [/^\/write$/,writeHome],[/^\/write\/(.+)$/,writeChar],[/^\/print\/([\d-]+)$/,printSheet],[/^\/culture$/,cultureList],
  [/^\/culture\/(.+)$/,cultureItem],[/^\/tones$/,tones],[/^\/settings$/,settings]];
let cleanup=null;
function router(){
  if(cleanup){try{cleanup()}catch(e){}cleanup=null}
  closeModal();$(".feedback")?.remove();
  TTS.stop();
  const path=decodeURIComponent(location.hash.replace(/^#/,""))||"/";
  const section=path.split("/")[1]||"home";
  const navKey={"":"home",level:"home",lesson:"home",practice:"home",word:"dict",print:"write",tones:"",settings:""}[section]??section;
  $$("#nav a").forEach(a=>a.classList.toggle("on",a.dataset.nav===navKey));
  for(const [re,fn] of routes){const m=path.match(re);if(m){view.innerHTML="";fn(...m.slice(1));window.scrollTo(0,0);return}}
  view.innerHTML='<div class="empty">Không tìm thấy trang. <a href="#/">Về trang chủ</a></div>';
}
window.addEventListener("hashchange",router);

/* ---------- Trang chủ / lộ trình ---------- */
let curLevel=+(localStorage.getItem(KEY+"-lv")||1);
function home(lv){
  if(lv){curLevel=+lv;localStorage.setItem(KEY+"-lv",curLevel)}
  const L=LESSONS.filter(l=>l.level===curLevel), total=WORDS.filter(w=>w.level===curLevel).length;
  const nLearn=learned(curLevel).length, due=dueWords().length;
  const lastDone=L.reduce((m,l,k)=>S.lessons[l.id]?k:m,-1);
  const firstUndone=L.slice(lastDone+1).find(l=>!S.lessons[l.id])||L.find(l=>!S.lessons[l.id]);
  view.innerHTML=`
  <div class="tabs">${[1,2,3].map(n=>`<a class="tab ${n===curLevel?"on":""}" href="#/level/${n}">HSK ${n}${LEVELS[n]?"":" · sắp có"}</a>`).join("")}</div>
  ${!LEVELS[curLevel]?`<div class="card empty"><div class="hz" style="font-size:3rem">更上一层楼</div><p>Nội dung HSK ${curLevel} đang được soạn và sẽ có trong bản cập nhật tới.<br>Trong lúc chờ, hãy hoàn thành HSK 1 và ôn tập đều đặn nhé!</p><a class="btn" href="#/level/1">Về HSK 1</a></div>`:`
  <div class="card hero">
    <div class="stat"><b>${nLearn}<span class="muted small">/${total}</span></b><span class="muted small">từ đã học</span><div class="bar" style="margin-top:.4rem"><i style="width:${total?nLearn/total*100:0}%"></i></div></div>
    <div class="stat"><b>${due}</b><span class="muted small">từ cần ôn hôm nay</span></div>
    ${due?`<a class="btn primary" href="#/review/go">Ôn ngay</a>`:firstUndone?`<a class="btn primary" href="#/lesson/${firstUndone.id}">Học tiếp</a>`:""}
  </div>
  <div class="path">${L.map(l=>{const done=S.lessons[l.id],next=l===firstUndone;
    return `<a class="card lesson ${done?"done":""} ${next?"next":""}" href="#/lesson/${l.id}">
      <span class="num">${done?"✓":l.num||"拼"}</span>
      <span class="t"><b>${l.num?`Bài ${l.num}. `:""}${esc(l.title)}</b><span><span class="hz">${esc(l.zh)}</span>${l.words.length?` · ${l.words.length} từ`:" · thanh điệu, thanh mẫu, vận mẫu"}</span></span>
      ${next?'<span class="chip red">Tiếp theo</span>':""}</a>`}).join("")}
  </div>
  ${L.length&&L.every(l=>S.lessons[l.id])?`<div class="card center" style="margin-top:1rem"><b>Bạn đã học hết HSK ${curLevel}!</b><p class="muted">Tiếp tục ôn tập để chuyển các từ vào trí nhớ dài hạn.</p></div>`:""}`}`;
}

/* ---------- Bài học ---------- */
const LTABS=[["words","Từ mới"],["dialogue","Hội thoại"],["grammar","Ngữ pháp"],["culture","Bên lề"],["practice","Luyện tập"]];
function lesson(id,tab){
  const l=LMAP[id];if(!l){view.innerHTML='<div class="empty">Không có bài này.</div>';return}
  if(l.type==="pinyin")return pinyinLesson(l);
  tab=tab||"words";
  prefetchChars(lessonChars(l));
  const idx=LESSONS.indexOf(l), nextL=LESSONS[idx+1]&&LESSONS[idx+1].level===l.level?LESSONS[idx+1]:null;
  view.innerHTML=`<a href="#/level/${l.level}" class="btn ghost sm no-print">← HSK ${l.level}</a>
  <h1>Bài ${l.num}. ${esc(l.title)} <span class="hz muted">${esc(l.zh)}</span></h1>
  <div class="tabs">${LTABS.map(([k,t])=>`<a class="tab ${k===tab?"on":""}" href="#/lesson/${id}/${k}">${t}</a>`).join("")}</div><div id="lt"></div>`;
  const box=$("#lt");
  const nextTab=k=>{const i=LTABS.findIndex(t=>t[0]===k);return LTABS[i+1]};
  const footer=k=>{const n=nextTab(k);return n?`<div class="row" style="justify-content:flex-end;margin-top:1rem"><a class="btn primary" href="#/lesson/${id}/${n[0]}">Tiếp: ${n[1]} →</a></div>`:""};
  if(tab==="words"){
    let i=0;
    const draw=()=>{const w=l.words[i];
      box.innerHTML=`<div class="card wcard">
        <div class="muted small">${i+1} / ${l.words.length} · ${TYPES[w.type]||""}</div>
        <div class="big hz">${esc(w.hz)}</div>
        <div class="py">${esc(w.py)} ${spk(w.hz,w.py)}</div>
        <div class="vi">${esc(w.vi)}</div>
        <div class="hv">HÁN VIỆT: ${esc(hvOf(w.hz))}</div>
        <div class="row" style="justify-content:center;margin-top:.7rem"><button class="btn sm" id="w-stroke">${ICON.pen} Thứ tự nét</button><a class="btn sm" href="#/word/${encodeURIComponent(w.key)}">Chi tiết</a></div>
        ${w.ex?`<div class="ex"><div class="zh">${esc(exPlain(w))} ${spk(exPlain(w))}</div><div class="p">${esc(w.exPy)}</div><div class="v">${esc(w.exVi)}</div></div>`:""}
        ${w.note?`<div class="note" style="text-align:left">💡 ${esc(w.note)}</div>`:""}
        ${charBoxes(w.hz)}
      </div>
      <div class="carousel-nav"><button class="btn" id="w-prev" ${i?"":"disabled"}>← Trước</button>
      ${i<l.words.length-1?'<button class="btn primary" id="w-next">Tiếp →</button>':`<a class="btn primary" href="#/lesson/${id}/dialogue">Hội thoại →</a>`}</div>`;
      $("#w-stroke").onclick=()=>strokeModal(w.hz);
      $("#w-prev").onclick=()=>{i--;draw()};
      $("#w-next")&&($("#w-next").onclick=()=>{i++;draw()});
    };
    draw();
    const key=e=>{if(e.target.tagName==="INPUT"||!$("#modal").hidden)return;if(e.key==="ArrowRight"&&i<l.words.length-1){i++;draw()}if(e.key==="ArrowLeft"&&i>0){i--;draw()}};
    document.addEventListener("keydown",key);cleanup=()=>document.removeEventListener("keydown",key);
  }
  else if(tab==="dialogue"){
    box.innerHTML=`<div class="row" style="margin-bottom:.8rem"><label class="row small"><input type="checkbox" id="pyt" ${S.settings.py?"checked":""}> Hiện pinyin</label><span class="spacer"></span><button class="btn sm" id="playall">${ICON.play} Nghe cả bài</button></div>
    <div class="dlg ${S.settings.py?"":"hide-py"}" id="dlg">${l.dialogue.map(d=>`<div class="line ${d[0]}"><span class="who">${d[0]}</span><div class="bubble"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><div class="zh" style="flex:1">${esc(d[1])}</div>${spk(d[1])}</div><div class="p toggleable">${esc(d[2])}</div><div class="v">${esc(d[3])}</div></div></div>`).join("")}</div>
    <p class="muted small">Hội thoại do ứng dụng biên soạn, bám theo chủ đề và ngữ pháp của bài.</p>${footer(tab)}`;
    $("#pyt").onchange=e=>{S.settings.py=e.target.checked;save();$("#dlg").classList.toggle("hide-py",!S.settings.py)};
    $("#playall").onclick=()=>TTS.playList(l.dialogue.map(d=>d[1]));
  }
  else if(tab==="grammar"){
    box.innerHTML=l.grammar.map(g=>`<div class="card gram"><h3>${esc(g.t)}</h3><p>${esc(g.b)}</p>${(g.ex||[]).map(x=>`<div class="ex"><div class="zh">${esc(x[0])} ${spk(x[0])}</div><div class="p">${esc(x[1])}</div><div class="v">${esc(x[2])}</div></div>`).join("")}</div>`).join("")+footer(tab);
  }
  else if(tab==="culture"){
    const c=CULTURE.find(c=>c.id===l.culture);
    box.innerHTML=(c?cultureHtml(c):'<div class="empty">Chưa có mục bên lề.</div>')+footer(tab);
  }
  else if(tab==="practice"){
    box.innerHTML=`<div class="card center"><div class="hz" style="font-size:2.6rem">练习</div><p>Khoảng 15 câu: nhận mặt chữ, chọn nghĩa, chọn pinyin, điền từ, sắp xếp câu và viết chữ.<br>Câu sai sẽ được hỏi lại ở cuối lượt.</p>
    <a class="btn primary" href="#/practice/${id}">Bắt đầu luyện tập</a>
    ${S.lessons[id]?`<p class="small muted" style="margin-top:.8rem">✓ Đã hoàn thành bài này${S.lessons[id].acc!=null?` · độ chính xác lần gần nhất ${S.lessons[id].acc}%`:""}</p>`:""}
    <div class="row" style="justify-content:center;margin-top:.6rem"><a class="btn sm" href="#/print/${id}">🖨 In giấy luyện viết</a>${nextL?`<a class="btn sm" href="#/lesson/${nextL.id}">Bài tiếp →</a>`:""}</div></div>`;
  }
}
function charBoxes(hz){const cs=[...new Set([...hz].filter(isHan))];
  return `<div class="chars">${cs.map(c=>{const ci=charInfo(c);return `<div class="charbox"><a class="c" href="#/write/${encodeURIComponent(c)}" title="Luyện viết">${c}</a><div class="d">${ci?`<b>${esc(ci.hv.toUpperCase())}</b> · bộ ${esc(ci.rad)}<br><span class="muted">${esc(ci.expl)}</span>`:'<span class="muted">—</span>'}</div></div>`}).join("")}</div>`}

/* ---------- Bài nhập môn phát âm ---------- */
const INITIALS=[["b","爸","như 'p' Việt, không bật hơi"],["p","朋","'p' bật hơi mạnh"],["m","妈","như 'm'"],["f","飞","như 'ph'"],["d","大","như 't' Việt"],["t","他","như 'th' Việt"],["n","你","như 'n'"],["l","老","như 'l'"],["g","个","như 'c/k' Việt"],["k","看","'k' bật hơi mạnh"],["h","好","gần 'kh', ma sát nhẹ"],["j","几","gần 'ch' Việt"],["q","去","'ch' bật hơi"],["x","小","gần 'x' Việt, lưỡi dẹt"],["zh","中","'tr' uốn lưỡi, không bật hơi"],["ch","吃","'tr' uốn lưỡi, bật hơi"],["sh","是","'s' uốn lưỡi"],["r","人","gần 'r' nhẹ, uốn lưỡi"],["z","字","'ts' đầu lưỡi"],["c","菜","'ts' bật hơi"],["s","四","như 'x' Việt"],["y","一","như 'd' miền Nam / 'i'"],["w","我","như 'u' lướt"]];
const FINALS=[["a","八"],["o","我"],["e","喝"],["i","一"],["u","五"],["ü","女"],["ai","爱"],["ei","飞"],["ao","好"],["ou","狗"],["an","汉"],["en","人"],["ang","上"],["eng","能"],["ong","中"],["er","二"],["ia","下"],["ie","写"],["iao","小"],["iu","九"],["ian","前"],["in","今"],["iang","想"],["ing","星"],["ua","话"],["uo","坐"],["uai","块"],["ui","回"],["uan","关"],["uang","王"],["üe","学"],["üan","院"],["ün","云"]];
function pinyinLesson(l){
  const c=CULTURE.find(x=>x.id==="thanh-dieu");
  view.innerHTML=`<a href="#/level/${l.level}" class="btn ghost sm">← HSK ${l.level}</a>
  <h1>Nhập môn phát âm <span class="hz muted">拼音</span></h1>
  ${TTS.ok()?"":'<div class="note">Trình duyệt này không hỗ trợ đọc tiếng Trung, các nút 🔊 sẽ không hoạt động.</div>'}
  <div class="card"><h2 style="margin-top:0">Bốn thanh điệu + thanh nhẹ</h2>
   <p>Mỗi âm tiết gồm <b>thanh mẫu</b> (phụ âm đầu) + <b>vận mẫu</b> (vần) + <b>thanh điệu</b>. Bấm để nghe:</p>
   <div class="tone-btns big">${[["mā","妈","mẹ","Thanh 1: cao, đều"],["má","麻","tê, gai","Thanh 2: đi lên (≈ sắc)"],["mǎ","马","ngựa","Thanh 3: xuống rồi lên (≈ hỏi)"],["mà","骂","mắng","Thanh 4: rơi mạnh từ cao"]].map(t=>`<button class="opt" data-say="${t[1]}"><b>${t[0]}</b><br><span class="hz">${t[1]}</span><br><small class="muted">${t[2]}</small><br><small>${t[3]}</small></button>`).join("")}</div>
   <p class="small muted">Thanh nhẹ không có dấu, đọc ngắn và nhẹ: 吗 ma, 妈妈 māma.</p></div>
  <div class="card"><h2 style="margin-top:0">Quy tắc biến điệu cần nhớ</h2>
   <p><b>3 + 3 → 2 + 3:</b> 你好 nǐ hǎo đọc thành ní hǎo.<br><b>不 bù</b> trước thanh 4 → <b>bú</b>: 不是 bú shì.<br><b>一 yī</b> trước thanh 4 → <b>yí</b> (一个 yí ge); trước thanh 1, 2, 3 → <b>yì</b> (一本 yì běn).</p></div>
  <div class="card"><h2 style="margin-top:0">Thanh mẫu (21 + y, w)</h2><p class="small muted">So sánh với âm tiếng Việt gần nhất. Bấm để nghe chữ ví dụ.</p>
   <div class="ptable">${INITIALS.map(x=>`<button class="pcell" data-say="${x[1]}"><b>${x[0]}</b><span>${x[1]}</span><small>${x[2]}</small></button>`).join("")}</div></div>
  <div class="card"><h2 style="margin-top:0">Vận mẫu</h2><p class="small muted">Lưu ý: sau j, q, x, y thì ü viết thành u (ju, qu, xu, yu) nhưng vẫn đọc là ü.</p>
   <div class="ptable">${FINALS.map(x=>`<button class="pcell" data-say="${x[1]}"><b>${x[0]}</b><span>${x[1]}</span></button>`).join("")}</div></div>
  ${c?cultureHtml(c):""}
  <div class="card center" style="margin-top:1rem"><p>Luyện tai phân biệt thanh điệu trước khi vào bài 1:</p>
   <div class="row" style="justify-content:center"><a class="btn" href="#/tones">Luyện nghe thanh điệu</a><button class="btn primary" id="pdone">${S.lessons[l.id]?"✓ Đã xong":"Đánh dấu hoàn thành"}</button></div></div>`;
  $("#pdone").onclick=()=>{S.lessons[l.id]={t:Date.now()};save();location.hash="#/lesson/1-1"};
}

/* ---------- Bộ sinh bài tập ---------- */
function distractors(w,n,key,filter){
  let pool=WORDS.filter(x=>x.hz!==w.hz&&x[key]!==w[key]&&x.level<=Math.max(w.level,1));
  if(filter)pool=pool.filter(filter);
  const same=pool.filter(x=>x.type===w.type);
  const res=pick(same.length>=n?same:pool,n);
  const seen=new Set([w[key]]);let out=res.filter(x=>!seen.has(x[key])&&seen.add(x[key]));
  if(out.length<n)for(const x of shuffle(WORDS)){if(out.length>=n)break;if(!seen.has(x[key])){seen.add(x[key]);out.push(x)}}
  return out.slice(0,n);
}
function makeQ(w,type){
  if(type==="meaning")return{type,w,label:"Chọn nghĩa đúng",prompt:`<div class="q-big">${esc(w.hz)}</div><button class="reveal" data-rev="${esc(w.py)}">hiện pinyin</button>`,
    opts:shuffle([w,...distractors(w,3,"vi")]).map(x=>({t:esc(x.vi),ok:x===w})),long:true};
  if(type==="hanzi")return{type,w,label:"Chữ nào mang nghĩa này?",prompt:`<div class="q-mid">${esc(w.vi)}</div>`,
    opts:shuffle([w,...distractors(w,3,"hz",x=>x.hz.length===w.hz.length)]).map(x=>({t:esc(x.hz),ok:x===w,hz:true}))};
  if(type==="pinyin")return{type,w,label:"Chọn cách đọc đúng",prompt:`<div class="q-big">${esc(w.hz)}</div>`,
    opts:shuffle([w,...distractors(w,3,"py",x=>norm(x.py).length<=norm(w.py).length+3)]).map(x=>({t:esc(x.py),ok:x===w}))};
  if(type==="fill"){const toks=w.ex.split(" ");const i=toks.indexOf(w.hz);if(i<0)return null;
    const s=toks.map((t,j)=>j===i?'<u style="text-decoration-color:var(--red)">　　</u>':esc(t)).join("");
    return{type,w,label:"Điền từ thích hợp",prompt:`<div class="q-sent">${s}</div><div class="muted">${esc(w.exVi)}</div>`,
      opts:shuffle([w,...distractors(w,3,"hz")]).map(x=>({t:esc(x.hz),ok:x===w,hz:true}))}}
  if(type==="arrange"){const toks=w.ex.split(" ").filter(t=>t&&!PUNCT.test(t));if(toks.length<3||toks.length>8)return null;
    const tail=(w.ex.split(" ").filter(t=>PUNCT.test(t)).pop())||"";
    return{type,w,label:"Sắp xếp thành câu đúng",prompt:`<div class="q-mid">${esc(w.exVi)}</div>`,toks,tail}}
  if(type==="write"){const c=[...w.hz].filter(isHan);return{type,w,ch:c[Math.random()*c.length|0],label:"Viết chữ Hán",prompt:""}}
  return null;
}
function buildSession(words,mode){
  let out;
  if(mode==="lesson"){
    const base=words.map(w=>makeQ(w,["meaning","hanzi"][Math.random()*2|0]));
    const extra=shuffle(words).map(w=>makeQ(w,["pinyin","fill","arrange","arrange"][Math.random()*4|0])||makeQ(w,"pinyin")).slice(0,Math.max(4,14-base.length));
    out=shuffle(base.concat(extra));
  }else out=shuffle(words.map(w=>makeQ(w,["meaning","hanzi","pinyin","fill","arrange"][Math.random()*5|0])||makeQ(w,"meaning")));
  const singles=words.filter(w=>[...w.hz].filter(isHan).length===1);
  pick(singles.length?singles:words,mode==="lesson"?2:1).forEach(w=>out.splice(1+(Math.random()*out.length|0),0,makeQ(w,"write")));
  return out;
}

/* ---------- Trình chạy bài tập ---------- */
function runSession(qs,{title,onDone,back}){
  let i=0,right=0,total=qs.length,answered=0,skipped=0;const skip=()=>{queue.splice(i,1);total--;skipped++;show()};const wrongW=new Set(),queue=[...qs];
  const keyH=e=>{if(!$("#modal").hidden)return;
    const fb=$(".feedback");if(fb&&(e.key==="Enter"||e.key===" ")){e.preventDefault();$("#fb-next").click();return}
    if(!fb&&/^[1-4]$/.test(e.key)){const b=$$(".opt")[+e.key-1];b&&!b.disabled&&b.click()}};
  document.addEventListener("keydown",keyH);cleanup=()=>document.removeEventListener("keydown",keyH);
  const show=()=>{
    $(".feedback")?.remove();
    if(i>=queue.length)return finish();
    const q=queue[i];
    view.innerHTML=`<div class="quiz-top"><a href="${back}" class="icon-btn" aria-label="Thoát" title="Thoát">✕</a><div class="bar"><i style="width:${answered/Math.max(total,1)*100}%"></i></div><span class="small muted">${title}</span></div>
      <div class="q-label center">${q.label}</div><div class="q-prompt">${q.prompt}</div><div id="qa"></div>`;
    const rv=$("[data-rev]");rv&&(rv.onclick=()=>{rv.outerHTML=`<div style="color:var(--red);font-size:1.2rem">${rv.dataset.rev}</div>`});
    const qa=$("#qa");
    if(q.opts){
      qa.innerHTML=`<div class="opts ${q.long?"long":""}">${q.opts.map((o,k)=>`<button class="opt ${o.hz?"hzopt":""}" data-k="${k}"><span class="k">${k+1}</span>${o.t}</button>`).join("")}</div>`;
      $$(".opt",qa).forEach(b=>b.onclick=()=>{const o=q.opts[+b.dataset.k];$$(".opt",qa).forEach((x,k)=>{x.disabled=true;if(q.opts[k].ok)x.classList.add("right")});if(!o.ok)b.classList.add("wrong");grade(o.ok)});
    }else if(q.type==="arrange"){
      const bank=shuffle(q.toks.map((t,k)=>({t,k})));let ans=[];
      qa.innerHTML=`<div class="arr-ans" id="aa"></div><div class="arr-bank" id="ab">${bank.map(b=>`<button class="tok" data-k="${b.k}">${esc(b.t)}</button>`).join("")}</div><button class="btn primary block" id="chk" style="margin-top:1.2rem" disabled>Kiểm tra</button>`;
      const redraw=()=>{$("#aa").innerHTML=ans.map((b,j)=>`<button class="tok" data-j="${j}">${esc(b.t)}</button>`).join("");
        $$("#ab .tok").forEach(x=>x.classList.toggle("used",ans.some(a=>a.k==x.dataset.k)));
        $$("#aa .tok").forEach(x=>x.onclick=()=>{ans.splice(+x.dataset.j,1);redraw()});$("#chk").disabled=ans.length!==q.toks.length};
      $$("#ab .tok").forEach(x=>x.onclick=()=>{if(x.classList.contains("used"))return;ans.push({t:x.textContent,k:+x.dataset.k});redraw()});
      $("#chk").onclick=()=>{const ok=ans.map(a=>a.t).join("")===q.toks.join("");$$(".tok").forEach(x=>x.disabled=true);$("#chk").disabled=true;grade(ok,q.toks.join("")+q.tail)};
    }else if(q.type==="write"){
      const ci=charInfo(q.ch),w=q.w;
      $(".q-prompt").innerHTML=`<div class="q-mid">${esc(w.vi)}</div><div style="color:var(--red)">${esc(w.py)} ${w.hz.length>1?`· chữ <b>${[...w.hz].indexOf(q.ch)+1}</b> trong <span class="hz">${esc(w.hz.replace(q.ch,"＿"))}</span>`:""}</div>${ci?`<div class="small muted">Hán Việt: ${esc(ci.hv.toUpperCase())}</div>`:""}`;
      qa.innerHTML='<div id="wbox"></div><p class="center small muted">Viết theo nét mờ. Sai 2 lần sẽ có gợi ý. <button class="reveal" id="skipw">Bỏ qua</button></p>';
      const size=Math.min(280,innerWidth-48);
      writer($("#wbox"),q.ch,size,{showOutline:true,onLoadCharDataError:skip}).then(wr=>{
        wr.quiz({showHintAfterMisses:2,onComplete:s=>grade(s.totalMistakes<=2,q.ch,s.totalMistakes)});
      }).catch(skip);
      $("#skipw").onclick=skip;
    }
  };
  const grade=(ok,answerText,mist)=>{
    const q=queue[i],w=q.w;answered++;
    if(ok){if(!q.retry)right++}else{wrongW.add(w.key);if(!q.retry){queue.push(Object.assign({},q,{retry:true,opts:q.opts&&shuffle(q.opts)}));total++}}
    const ans=q.type==="arrange"?`<div class="hz" style="font-size:1.3rem">${esc(answerText)}</div>`:q.type==="write"?`<span class="hz" style="font-size:1.4rem">${esc(q.ch)}</span> ${mist?`· ${mist} lỗi`:""}`:"";
    const fb=document.createElement("div");fb.className="feedback "+(ok?"ok":"no");
    fb.innerHTML=`<div class="in"><div class="msg"><b>${ok?["Chính xác!","Tuyệt!","Đúng rồi!","Giỏi lắm!"][Math.random()*4|0]:"Chưa đúng"}</b>
      <div>${ans}<span class="hz" style="font-size:1.25rem">${esc(w.hz)}</span> <span style="color:var(--red)">${esc(w.py)}</span> · ${esc(w.vi)} ${spk(w.hz,w.py)}</div>
      ${!ok&&w.note?`<div class="small">💡 ${esc(w.note)}</div>`:""}</div>
      <button class="btn ${ok?"primary":""}" id="fb-next" style="${ok?"":"background:var(--red);color:#fff;border-color:var(--red)"}">Tiếp tục</button></div>`;
    document.body.appendChild(fb);$("#fb-next").focus({preventScroll:true});
    $("#fb-next").onclick=()=>{i++;show()};
  };
  const finish=()=>{
    const words=[...new Set(qs.map(q=>q.w.key))];
    const firstTotal=qs.length-skipped, acc=Math.round(right/Math.max(firstTotal,1)*100);
    onDone&&onDone({words,wrong:wrongW,acc});save();
    view.innerHTML=`<div class="card center" style="margin-top:1rem"><div class="hz" style="font-size:3.4rem;color:var(--red)">${acc>=90?"太棒了":acc>=70?"很好":"加油"}</div>
      <p class="muted">${acc>=90?"Tuyệt vời!":acc>=70?"Rất tốt!":"Cố lên!"}</p><h2>Độ chính xác lần đầu: ${acc}%</h2>
      ${wrongW.size?`<p>Từ cần chú ý: ${[...wrongW].map(h=>`<a class="hz" style="font-size:1.3rem" href="#/word/${encodeURIComponent(h)}">${esc(WMAP[h].hz)}</a>`).join(" · ")}</p>`:"<p>Không sai câu nào!</p>"}
      <p class="small muted">Các từ đã được đưa vào lịch ôn tập ngắt quãng.</p>
      <div class="row" style="justify-content:center"><a class="btn" href="${back}">Quay lại</a><a class="btn primary" href="#/review">Ôn tập</a></div></div>`;
  };
  show();
}
function practiceLesson(id){
  const l=LMAP[id];if(!l||!l.words.length){location.hash="#/";return}
  runSession(buildSession(l.words,"lesson"),{title:"Bài "+l.num,back:"#/lesson/"+id+"/practice",onDone:r=>{
    r.words.forEach(h=>{srsAdd(h);if(r.wrong.has(h))S.srs[h].d=today()});
    S.lessons[id]={t:Date.now(),acc:r.acc};}});
}

/* ---------- Ôn tập ---------- */
function review(){
  const due=dueWords(),all=learned(),boxes=[0,0,0,0];
  all.forEach(h=>{const b=S.srs[h].b;boxes[b<=1?0:b<=3?1:b<=5?2:3]++});
  const tomorrow=all.filter(h=>S.srs[h].d===today()+1).length;
  view.innerHTML=`<h1>Ôn tập</h1>
  <div class="card center"><div class="hz" style="font-size:2.4rem">温故而知新</div><p class="small muted">Ôn cái cũ mà biết thêm cái mới – Luận ngữ</p>
   ${due.length?`<h2>${due.length} từ đến hạn ôn hôm nay</h2><a class="btn primary" href="#/review/go">Bắt đầu ôn (${Math.min(due.length,20)} từ)</a>`:
     all.length?`<h2>Hôm nay bạn đã ôn xong 🎉</h2><p class="muted">Ngày mai có ${tomorrow} từ đến hạn.</p><a class="btn" href="#/review/free">Ôn tự do 10 từ ngẫu nhiên</a>`:
     `<p>Bạn chưa học từ nào. Hoàn thành phần luyện tập của một bài học để bắt đầu lịch ôn.</p><a class="btn primary" href="#/">Vào học</a>`}</div>
  ${all.length?`<h2>Mức ghi nhớ</h2><div class="card">${[["Mới học",boxes[0]],["Đang nhớ",boxes[1]],["Khá vững",boxes[2]],["Thuộc lòng",boxes[3]]].map(([t,n])=>`<div class="row" style="margin:.35rem 0"><span style="width:96px" class="small">${t}</span><div class="bar" style="flex:1"><i style="width:${n/all.length*100}%"></i></div><b style="width:36px;text-align:right">${n}</b></div>`).join("")}
   <p class="small muted">Mỗi lần trả lời đúng, khoảng cách ôn tăng dần: 1 → 2 → 4 → 7 → 15 → 30 → 60 → 120 ngày. Trả lời sai thì quay lại từ đầu.</p></div>`:""}
  <h2>Luyện thêm</h2><div class="cgrid"><a class="card ccard" href="#/tones"><b>Nghe thanh điệu</b><p class="small muted">Nghe một âm tiết, chọn thanh đúng. Đã luyện ${S.tones.t} lượt${S.tones.t?`, đúng ${Math.round(S.tones.r/S.tones.t*100)}%`:""}.</p></a>
  <a class="card ccard" href="#/write"><b>Luyện viết chữ</b><p class="small muted">Xem nét → tô theo mẫu → viết nhớ.</p></a></div>`;
}
function reviewGo(){const due=shuffle(dueWords()).slice(0,20);if(!due.length){location.hash="#/review";return}
  runSession(buildSession(due,"review"),{title:"Ôn tập",back:"#/review",onDone:r=>{r.words.forEach(h=>srsGrade(h,!r.wrong.has(h)))}})}
function reviewFree(){const pool=learned().map(h=>WMAP[h]);const ws=pick(pool.length?pool:WORDS.filter(w=>w.level===1),10);
  runSession(buildSession(ws,"review"),{title:"Ôn tự do",back:"#/review",onDone:r=>{r.wrong.forEach(h=>{if(S.srs[h])S.srs[h].d=today()})}})}

/* ---------- Từ điển ---------- */
let lastQ="";
function search(q){
  const n=norm(q);if(!q.trim())return[];
  const scored=[];
  for(const w of WORDS){let s=0;const pyn=norm(w.py),hv=norm(hvOf(w.hz)),vi=norm(w.vi);
    if(w.hz===q.trim())s=100;else if(w.hz.includes(q.trim()))s=80;
    else if(pyn===n)s=75;else if(pyn.startsWith(n))s=60;
    else if(hv===n)s=55;else if(hv.startsWith(n))s=45;
    else if(vi.split(/[,;()]/).some(p=>p===n))s=50;else if(vi.includes(n))s=30-Math.min(vi.length/10,10);
    else if([...q].some(c=>isHan(c)&&w.hz.includes(c)))s=20;
    if(s)scored.push([s,w])}
  let res=scored.sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
  if(!res.length&&/\s/.test(q.trim())){const seen=new Set();q.trim().split(/\s+/).forEach(p=>search(p).slice(0,3).forEach(w=>seen.add(w)));res=[...seen]}
  return res;
}
function dict(){
  view.innerHTML=`<h1>Từ điển Việt ⇄ Trung</h1>
  <input type="search" id="q" placeholder="Chữ Hán, pinyin, Hán Việt hoặc tiếng Việt…" value="${esc(lastQ)}" autocomplete="off">
  <div class="tabs" style="margin-top:.7rem" id="lvf">${["Tất cả",1,2,3].map((x,k)=>`<button class="tab ${k?"":"on"}" data-l="${k}">${k?"HSK "+x:x}</button>`).join("")}</div>
  <div class="card list" id="res"></div><p class="small muted">Từ điển gồm toàn bộ từ vựng HSK đã có trong ứng dụng (hiện có ${WORDS.length} từ). Tìm được bằng tiếng Việt không dấu.</p>`;
  let lv=0;
  const run=()=>{lastQ=$("#q").value;let r=lastQ.trim()?search(lastQ):WORDS;if(lv)r=r.filter(w=>w.level===lv);
    $("#res").innerHTML=r.length?r.slice(0,150).map(w=>`<a class="res" href="#/word/${encodeURIComponent(w.key)}"><span class="h">${esc(w.hz)}</span><span class="i"><span class="p">${esc(w.py)}</span> <span class="chip">HSK ${w.level}</span><br>${esc(w.vi)}</span></a>`).join(""):'<div class="empty">Không tìm thấy. Thử gõ không dấu hoặc từ ngắn hơn.</div>'};
  $("#q").oninput=run;$$("#lvf .tab").forEach(b=>b.onclick=()=>{lv=+b.dataset.l;$$("#lvf .tab").forEach(x=>x.classList.toggle("on",x===b));run()});
  run();if(matchMedia("(min-width:700px)").matches)$("#q").focus();
}
function wordPage(hz){
  const w=WMAP[hz];
  if(!w){if([...hz].length===1&&isHan(hz)){location.hash="#/write/"+encodeURIComponent(hz);return}view.innerHTML='<div class="empty">Không có từ này.</div>';return}
  const l=LMAP[w.lid];
  const related=WORDS.filter(x=>x!==w&&[...w.hz].some(c=>isHan(c)&&x.hz.includes(c))).slice(0,12);
  const poly=WORDS.filter(x=>x.hz===w.hz).length>1;
  const moreEx=poly?[]:WORDS.filter(x=>x!==w&&x.ex.split(" ").includes(w.hz)).slice(0,3);
  const dl=!poly&&l&&l.dialogue?l.dialogue.filter(d=>d[1].includes(w.hz)).slice(0,2):[];
  const inSrs=S.srs[w.key];hz=w.key;
  view.innerHTML=`<button class="btn ghost sm" onclick="history.back()">← Quay lại</button>
  <div class="card wcard"><div class="big hz">${esc(w.hz)}</div><div class="py">${esc(w.py)} ${spk(w.hz,w.py)}</div><div class="vi">${esc(w.vi)}</div>
   <div class="hv">HÁN VIỆT: ${esc(hvOf(w.hz))}</div>
   <div class="row" style="justify-content:center;margin-top:.5rem"><span class="chip red">HSK ${w.level}</span><span class="chip">${TYPES[w.type]||""}</span>${l?`<a class="chip gold" href="#/lesson/${l.id}">Bài ${l.num}: ${esc(l.title)}</a>`:""}${inSrs?`<span class="chip green">Đang ôn · mức ${inSrs.b}</span>`:""}</div>
   <div class="row" style="justify-content:center;margin-top:.8rem"><button class="btn sm" id="ws">${ICON.pen} Thứ tự nét</button>${inSrs?"":'<button class="btn sm" id="addsrs">+ Thêm vào ôn tập</button>'}</div>
   ${w.note?`<div class="note" style="text-align:left">💡 ${esc(w.note)}</div>`:""}
  </div>
  <h2>Ví dụ</h2>${[w,...moreEx].filter(x=>x.ex).map(x=>`<div class="ex card"><div class="zh">${esc(exPlain(x))} ${spk(exPlain(x))}</div><div class="p">${esc(x.exPy)}</div><div class="v">${esc(x.exVi)}</div></div>`).join("")}
  ${dl.map(d=>`<div class="ex card"><div class="zh">${esc(d[1])} ${spk(d[1])}</div><div class="p">${esc(d[2])}</div><div class="v">${esc(d[3])}</div></div>`).join("")}
  <h2>Phân tích chữ</h2>${charBoxes(w.hz)}
  ${related.length?`<h2>Từ liên quan</h2><div class="row">${related.map(x=>`<a class="btn sm" href="#/word/${encodeURIComponent(x.key)}"><span class="hz" style="font-size:1.15rem">${esc(x.hz)}</span> <span class="muted small">${esc(x.vi.split(/[,;]/)[0])}</span></a>`).join("")}</div>`:""}`;
  $("#ws").onclick=()=>strokeModal(w.hz);
  $("#addsrs")&&($("#addsrs").onclick=()=>{srsAdd(hz);S.srs[hz].d=today();save();toast("Đã thêm vào lịch ôn hôm nay");wordPage(hz)});
}

/* ---------- Luyện viết ---------- */
function writeHome(){
  const L=LESSONS.filter(l=>l.words.length);
  view.innerHTML=`<h1>Luyện viết chữ Hán</h1>
  <div class="card"><p style="margin-top:0">Mỗi chữ luyện theo 3 bước: <b>① Quan sát</b> thứ tự nét → <b>② Tô</b> theo nét mờ → <b>③ Viết nhớ</b> không có mẫu. Viết bằng ngón tay, bút cảm ứng hoặc chuột.</p>
  <p class="small muted" style="margin-bottom:0">Muốn tập trên giấy? Chọn một bài rồi bấm 🖨 để in lưới ô 田字格.</p></div>
  ${L.map(l=>{const cs=lessonChars(l);return `<h2 class="row">HSK ${l.level} · Bài ${l.num}. ${esc(l.title)} <span class="spacer"></span><a class="btn sm" href="#/print/${l.id}">🖨 In</a></h2>
   <div class="charsgrid">${cs.map(c=>`<a href="#/write/${encodeURIComponent(c)}" class="${S.writing[c]?"ok":""}" title="${esc(charInfo(c)?.hv||"")}">${c}</a>`).join("")}</div>`}).join("")}
  <h2>Chữ đặc biệt</h2><div class="charsgrid"><a href="#/write/永" title="Vĩnh tự bát pháp">永</a></div>`;
}
function writeChar(ch){
  ch=[...ch][0];const ci=charInfo(ch);
  const words=WORDS.filter(w=>w.hz.includes(ch)).slice(0,8);
  const all=levelChars(), idx=all.indexOf(ch);
  const prev=idx>0?all[idx-1]:null,next=idx>=0&&idx<all.length-1?all[idx+1]:null;
  let step=0;
  view.innerHTML=`<div class="row"><a class="btn ghost sm" href="#/write">← Luyện viết</a><span class="spacer"></span>${prev?`<a class="btn sm" href="#/write/${encodeURIComponent(prev)}">← <span class="hz">${prev}</span></a>`:""}${next?`<a class="btn sm" href="#/write/${encodeURIComponent(next)}"><span class="hz">${next}</span> →</a>`:""}</div>
  <div class="center"><span class="hz" style="font-size:2.2rem">${ch}</span> ${spk(ch)} ${ci?`<b>${esc(ci.hv.toUpperCase())}</b> <span class="muted small">· bộ ${esc(ci.rad)}</span>`:""}
   ${ci?`<div class="small muted" style="max-width:520px;margin:.2rem auto">${esc(ci.expl)}</div>`:ch==="永"?`<div class="small muted">VĨNH – mãi mãi. Chứa đủ 8 loại nét cơ bản (永字八法).</div>`:""}</div>
  <div class="steps"><span class="step" data-s="0">① Quan sát</span><span class="step" data-s="1">② Tô theo mẫu</span><span class="step" data-s="2">③ Viết nhớ</span></div>
  <div id="wb"></div><p class="center small" id="winfo"></p>
  <div class="row" style="justify-content:center" id="wbtn"></div>
  ${words.length?`<h2>Từ có chữ ${ch}</h2><div class="row">${words.map(w=>`<a class="btn sm" href="#/word/${encodeURIComponent(w.key)}"><span class="hz" style="font-size:1.15rem">${esc(w.hz)}</span> <span class="small muted">${esc(w.py)}</span></a>`).join("")}</div>`:""}`;
  const size=Math.min(320,innerWidth-40);
  const go=async s=>{step=s;
    $$(".step").forEach(x=>{const k=+x.dataset.s;x.className="step"+(k===s?" on":k<s?" done":"")});
    $("#winfo").textContent="";$("#wbtn").innerHTML="";
    let w;try{w=await writer($("#wb"),ch,size,{showOutline:s<2,showCharacter:false})}catch(e){$("#wb").innerHTML='<p class="center muted">Cần kết nối mạng lần đầu để tải bộ vẽ nét chữ.</p>';return}
    if(s===0){
      w.loopCharacterAnimation();
      $("#winfo").textContent="Quan sát thứ tự và hướng của từng nét.";
      $("#wbtn").innerHTML=`<button class="btn" id="b-slow">Chậm lại</button><button class="btn primary" id="b-n">Tô theo mẫu →</button>`;
      $("#b-slow").onclick=async()=>{const w2=await writer($("#wb"),ch,size,{showOutline:true,strokeAnimationSpeed:.5,delayBetweenStrokes:600});w2.animateCharacter()};
      $("#b-n").onclick=()=>go(1);
    }else{
      $("#winfo").textContent=s===1?"Viết đè lên nét mờ, đúng thứ tự. Sai 1 lần sẽ có gợi ý.":"Tự viết không có mẫu. Sai 3 lần mới có gợi ý.";
      $("#wbtn").innerHTML=`${s===2?'<button class="btn ghost" id="b-hint">Xem mẫu 1 giây</button>':""}<button class="btn" id="b-re">Viết lại</button>`;
      $("#b-re").onclick=()=>go(s);
      w.quiz({showHintAfterMisses:s===1?1:3,highlightOnComplete:true,onComplete:r=>{
        const m=r.totalMistakes;
        $("#winfo").innerHTML=m===0?"<b style='color:var(--green)'>Hoàn hảo – không sai nét nào!</b>":`Xong, sai <b>${m}</b> lần.`;
        if(s===1)$("#wbtn").innerHTML=`<button class="btn" id="b-re2">Tô lại</button><button class="btn primary" id="b-n2">Viết nhớ →</button>`;
        else{S.writing[ch]=Math.max(S.writing[ch]||0,m<=2?2:1);save();
          $("#wbtn").innerHTML=`<button class="btn" id="b-re2">Viết lại</button>${next?`<a class="btn primary" href="#/write/${encodeURIComponent(next)}">Chữ tiếp: <span class="hz">${next}</span> →</a>`:""}`}
        $("#b-re2").onclick=()=>go(s);$("#b-n2")&&($("#b-n2").onclick=()=>go(2));
      }});
      $("#b-hint")&&($("#b-hint").onclick=()=>{w.showOutline();setTimeout(()=>w.hideOutline(),1000)});
    }
  };
  $$(".step").forEach(x=>x.onclick=()=>go(+x.dataset.s));
  go(0);
}
function printSheet(id){
  const l=LMAP[id];if(!l){location.hash="#/write";return}
  const cs=lessonChars(l);
  view.innerHTML=`<div class="no-print row" style="margin-bottom:1rem"><button class="btn ghost sm" onclick="history.back()">← Quay lại</button><span class="spacer"></span><button class="btn primary" onclick="print()">🖨 In / Lưu PDF</button></div>
  <div class="sheet"><h1>Luyện viết · HSK ${l.level} · Bài ${l.num}: ${esc(l.title)} <span class="hz">${esc(l.zh)}</span></h1>
  ${cs.map(c=>{const ci=charInfo(c),w=WORDS.find(x=>x.hz===c)||WORDS.find(x=>x.hz.includes(c));
   return `<div class="srow"><div class="lab"><b>${c}</b> ${esc(w?pyOfChar(w,c):"")}<br>${esc(ci?ci.hv.toUpperCase():"")}</div><div class="cell">${c}</div>${`<div class="cell trace">${c}</div>`.repeat(4)}${'<div class="cell"></div>'.repeat(5)}</div>`}).join("")}
  <p class="small muted no-print">Mẹo: trong hộp thoại in, chọn “Lưu dưới dạng PDF” để lưu file; bật “Đồ họa nền” để in đường kẻ ô.</p></div>`;
}
const V="aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ";
const SYL=new RegExp(`(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?[${V}]+(?:ng(?![${V}])|n(?![${V}])|r(?![${V}]))?`,"gi");
const CPY={};
WORDS.forEach(w=>{const cs=[...w.hz],sy=w.py.match(SYL)||[];if(sy.length===cs.length)cs.forEach((c,i)=>{if(!CPY[c]||cs.length===1)CPY[c]=sy[i].toLowerCase()})});
function pyOfChar(w,c){return CPY[c]||""}

/* ---------- Bên lề ---------- */
function cultureHtml(c){
  return `<div class="card article"><div class="row"><span class="chip gold">${esc(CULTURE_CATS[c.cat]||"")}</span></div>
   <h2 style="margin:.5rem 0">${esc(c.title)} <span class="hz" style="color:var(--red)">${esc(c.zh||"")}</span></h2>
   ${c.poem?`<div class="poem card"><div class="small muted">${esc(c.poem.author)}</div>${c.poem.lines.map(x=>`<div class="pl"><div class="zh">${esc(x[0])}</div><div class="p">${esc(x[1])}</div><div class="hv">${esc(x[2])}</div></div>`).join("")}
     <button class="btn sm" data-say="${esc(c.poem.lines.map(x=>x[0]).join(""))}">${ICON.spk} Nghe đọc</button><p class="small" style="text-align:left"><b>Dịch nghĩa:</b> ${esc(c.poem.dich)}</p></div>`:""}
   ${c.body.map(p=>`<p>${p}</p>`).join("")}</div>`;
}
const CULTURE_CATS=window.CULTURE_CATS||{};
function cultureList(){
  let cat="";
  const draw=()=>{$("#cg").innerHTML=CULTURE.filter(c=>!cat||c.cat===cat).map(c=>{const l=LESSONS.find(x=>x.culture===c.id);
    return `<a class="card ccard" href="#/culture/${c.id}"><div class="zh">${esc(c.zh||"")}</div><b>${esc(c.title)}</b><div class="row small" style="margin-top:.4rem"><span class="chip gold">${esc(CULTURE_CATS[c.cat])}</span>${l?`<span class="chip">Bài ${l.num}</span>`:""}</div></a>`}).join("")};
  view.innerHTML=`<h1>Góc bên lề</h1><p class="muted">Thơ ca, lịch sử, ẩm thực, phim ảnh, âm nhạc, hội họa… những câu chuyện gắn với từ vựng bạn học.</p>
  <div class="tabs" id="cf"><button class="tab on" data-c="">Tất cả</button>${Object.entries(CULTURE_CATS).filter(([k])=>CULTURE.some(c=>c.cat===k)).map(([k,v])=>`<button class="tab" data-c="${k}">${v}</button>`).join("")}</div><div class="cgrid" id="cg"></div>`;
  $$("#cf .tab").forEach(b=>b.onclick=()=>{cat=b.dataset.c;$$("#cf .tab").forEach(x=>x.classList.toggle("on",x===b));draw()});draw();
}
function cultureItem(id){const c=CULTURE.find(x=>x.id===id);if(!c){location.hash="#/culture";return}
  const i=CULTURE.indexOf(c),nx=CULTURE[(i+1)%CULTURE.length];
  view.innerHTML=`<a class="btn ghost sm" href="#/culture">← Bên lề</a>${cultureHtml(c)}<div class="row" style="justify-content:flex-end;margin-top:.8rem"><a class="btn" href="#/culture/${nx.id}">${esc(nx.title)} →</a></div>`}

/* ---------- Luyện nghe thanh điệu ---------- */
const TONESETS=[["ma","妈麻马骂"],["ba","八拔把爸"],["yi","衣姨椅意"],["shi","诗十使是"],["wu","屋无五雾"],["tang","汤糖躺烫"],["guo","锅国果过"],["tong","通同桶痛"],["fu","夫福府父"],["qi","七骑起气"],["xi","西习洗细"],["shu","书熟鼠树"],["zhu","猪竹主住"],["ji","鸡急几记"],["mao","猫毛卯帽"],["di","低笛底弟"],["bi","逼鼻笔必"],["ying","英迎影硬"],["wan","弯完晚万"],["xian","先咸显现"],["tian","天田舔掭"],["hao","蒿豪好号"]];
function toneMark(s,t){const M={a:"āáǎà",o:"ōóǒò",e:"ēéěè",i:"īíǐì",u:"ūúǔù",ü:"ǖǘǚǜ"};s=s.replace("v","ü");let k=-1;
  if(s.includes("a"))k=s.indexOf("a");else if(s.includes("e"))k=s.indexOf("e");else if(s.includes("ou"))k=s.indexOf("o");
  else for(let j=s.length-1;j>=0;j--)if("aoeiuü".includes(s[j])){k=j;break}
  return k<0?s:s.slice(0,k)+M[s[k]][t-1]+s.slice(k+1)}
function tones(){
  let n=0,r=0,cur=null;const N=10;
  const next=()=>{
    if(n>=N){view.innerHTML=`<h1>Luyện nghe thanh điệu</h1><div class="card center"><h2>Kết quả: ${r}/${N}</h2><p class="muted">${r>=9?"Tai bạn rất thính!":r>=6?"Khá tốt, luyện thêm vài lượt nữa nhé.":"Thanh 2 và thanh 3 hay bị nhầm nhất – hãy nghe lại phần thanh điệu trong bài Nhập môn."}</p><div class="row" style="justify-content:center"><a class="btn" href="#/lesson/1-0">Bài phát âm</a><button class="btn primary" id="again">Luyện lượt mới</button></div></div>`;
      $("#again").onclick=tones;return}
    const set=TONESETS[Math.random()*TONESETS.length|0],t=1+(Math.random()*4|0);cur={syl:set[0],t,ch:[...set[1]][t-1],set};
    view.innerHTML=`<h1>Luyện nghe thanh điệu</h1>${TTS.ok()?"":'<div class="note">Trình duyệt không hỗ trợ phát âm. Hãy dùng Chrome, Edge hoặc Safari.</div>'}
    <div class="quiz-top"><div class="bar"><i style="width:${n/N*100}%"></i></div><span class="small muted">${n+1}/${N}</span></div>
    <div class="q-prompt"><button class="btn primary" id="play" style="font-size:1.2rem;padding:1rem 1.6rem">${ICON.spk} Nghe</button><div class="muted" style="margin-top:.8rem">Âm tiết <b style="font-size:1.3rem;color:var(--ink)">${cur.syl}</b> đọc với thanh nào?</div></div>
    <div class="tone-btns">${[1,2,3,4].map(t=>`<button class="opt" data-t="${t}">${toneMark(cur.syl,t)}<br><small class="muted">thanh ${t}</small></button>`).join("")}</div><p class="center small muted" id="tinfo"></p>`;
    $("#play").onclick=()=>TTS.say(cur.ch);TTS.say(cur.ch);
    $$(".tone-btns .opt").forEach(b=>b.onclick=()=>{const t=+b.dataset.t,ok=t===cur.t;n++;if(ok)r++;S.tones.t++;if(ok)S.tones.r++;save();
      $$(".tone-btns .opt").forEach(x=>{x.disabled=true;if(+x.dataset.t===cur.t)x.classList.add("right")});if(!ok)b.classList.add("wrong");
      $("#tinfo").innerHTML=`<span class="hz" style="font-size:1.6rem">${cur.ch}</span> ${toneMark(cur.syl,cur.t)} · so sánh: ${[...cur.set[1]].map((c,k)=>`<button class="btn sm" data-say="${c}">${toneMark(cur.syl,k+1)}</button>`).join(" ")}<br><button class="btn primary" id="tn" style="margin-top:.8rem">Tiếp →</button>`;
      $("#tn").onclick=next;$("#tn").focus()});
  };
  next();
}

/* ---------- Cài đặt ---------- */
let installEvt=null;window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvt=e});
function settings(){
  const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
  view.innerHTML=`<h1>Cài đặt</h1>
  <div class="card"><h3 style="margin-top:0">Cài ứng dụng lên thiết bị</h3>
   ${matchMedia("(display-mode: standalone)").matches?'<p class="muted">Bạn đang dùng bản đã cài. ✓</p>':installEvt?'<button class="btn primary" id="inst">Cài đặt ngay</button>':
   isIOS?'<p class="small">Trên iPhone/iPad (Safari): bấm nút Chia sẻ <b>⎙</b> → <b>Thêm vào MH chính</b>.</p>':'<p class="small">Trên Android/Chrome: menu ⋮ → <b>Cài đặt ứng dụng</b> (hoặc <b>Thêm vào màn hình chính</b>). Trên máy tính Chrome/Edge: biểu tượng cài đặt ở cuối thanh địa chỉ.</p>'}</div>
  <div class="card"><h3 style="margin-top:0">Dùng không cần mạng</h3><p class="small">Giao diện, từ điển, bài học đã tự lưu sẵn. Âm thanh (${Object.keys(AUD).length} câu, khoảng ${Math.round(Object.keys(AUD).length*7/1000)} MB) và dữ liệu nét chữ (${levelChars().length} chữ) được tải dần khi dùng; bấm nút dưới để tải trước tất cả.</p>
   <button class="btn" id="pref">Tải toàn bộ để dùng offline</button> <span class="small muted" id="prefi"></span></div>
  <div class="card"><h3 style="margin-top:0">Phát âm</h3><p class="small">Từ vựng và bài luyện thanh điệu dùng <b>giọng người thật</b>; câu ví dụ, hội thoại và thơ dùng giọng tổng hợp đã hiệu chỉnh theo pinyin. Âm thanh lưu trên web nên nghe giống nhau trên mọi thiết bị.</p>
   <label class="small" style="display:block">Tốc độ phát: <b id="ratev">${S.settings.speed}×</b></label><input type="range" min="0.6" max="1.2" step="0.1" value="${S.settings.speed}" id="rate" style="width:100%">
   <p class="small muted" style="margin:.2rem 0 .6rem">1× là tốc độ gốc. Chậm hơn giúp nghe kỹ, nhưng giọng có thể hơi méo.</p>
   <button class="btn sm" data-say="你好，我叫小明。认识你很高兴！">${ICON.spk} Nghe thử câu</button> <button class="btn sm" data-say="妈">${ICON.spk} Nghe thử từ</button></div>
  <div class="card"><h3 style="margin-top:0">Sao lưu & chuyển máy</h3><p class="small">Tiến độ chỉ lưu trên thiết bị này. Xuất file rồi nhập ở máy khác để chuyển tiến độ.</p>
   <div class="row"><button class="btn" id="exp">⬇ Xuất file sao lưu</button><label class="btn">⬆ Nhập file<input type="file" id="imp" accept=".json,application/json" hidden></label></div>
   <p class="small muted">Đã học ${learned().length} từ · ${Object.keys(S.lessons).length} bài · luyện viết ${Object.keys(S.writing).length} chữ.</p>
   <button class="btn ghost sm" id="reset" style="color:var(--red)">Xóa toàn bộ tiến độ</button></div>
  <div class="card small"><h3 style="margin-top:0">Giới thiệu</h3><p>Hán Ngữ 1-2-3 – ứng dụng học tiếng Trung HSK 1–3 (thang 6 cấp) cho người Việt: 602 từ, 49 bài, 54 mục bên lề. Từ vựng theo danh sách HSK chính thức (HSK 2 có thêm 4 từ xuất hiện trong một số phiên bản danh sách HSK 1); lộ trình bài kết hợp chủ đề của <i>HSK Standard Course</i> và phần phát âm của <i>Giáo trình Hán ngữ</i>. Hội thoại, giải thích và dịch nghĩa do ứng dụng tự biên soạn.</p>
   <p>Thứ tự nét: <a href="https://hanziwriter.org" target="_blank" rel="noopener">Hanzi Writer</a> (MIT) với dữ liệu từ dự án <a href="https://github.com/skishore/makemeahanzi" target="_blank" rel="noopener">Make Me a Hanzi</a> (Arphic Public License). Ghi âm người thật: dự án <a href="https://github.com/hugolpz/audio-cmn" target="_blank" rel="noopener">audio-cmn</a> (Hugo Lopez) – giọng Chen Wang (âm tiết) và Yue Tan (từ vựng, Shtooka), giấy phép CC BY-SA; các file đã được cắt khoảng lặng, chuẩn hóa âm lượng và phân phối lại theo CC BY-SA. Câu và hội thoại: giọng tổng hợp Kokoro (k2-fsa/sherpa-onnx), cách đọc hiệu chỉnh theo pinyin của từng câu.</p></div>`;
  $("#inst")&&($("#inst").onclick=async()=>{installEvt.prompt();await installEvt.userChoice;installEvt=null;settings()});
  $("#pref").onclick=async e=>{e.target.disabled=true;
    const urls=[...new Set(Object.values(AUD))].map(id=>"audio/"+id+".mp3").concat([...levelChars(),"永"].map(DATA_URL));let d=0,fail=0;
    try{await loadHW()}catch(x){}
    const worker=async()=>{while(urls.length){const u=urls.pop();try{const r=await fetch(u);if(!r.ok)fail++}catch(x){fail++}d++;if(d%20===0)$("#prefi").textContent=`${d} tệp…`}};
    await Promise.all([1,2,3,4,5,6].map(worker));
    $("#prefi").textContent=fail?`Xong, ${fail} tệp lỗi – hãy thử lại khi mạng ổn định.`:"Xong ✓ Đã sẵn sàng dùng offline.";e.target.disabled=false};
  $("#voice")&&($("#voice").onchange=e=>{S.settings.voice=e.target.value;save();TTS.init()});
  $("#rate")&&($("#rate").oninput=e=>{S.settings.speed=+e.target.value;$("#ratev").textContent=S.settings.speed+"×";save()});
  $("#exp").onclick=()=>{const b=new Blob([JSON.stringify(Object.assign({app:"hanngu123",exported:new Date().toISOString()},S))],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=`hanngu123-saoluu-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
  $("#imp").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!d.srs||!d.lessons)throw 0;
    if(!confirm("Thay tiến độ hiện tại bằng dữ liệu trong file?"))return;delete d.app;delete d.exported;S=Object.assign(structuredClone(DEF),d);save();toast("Đã nhập tiến độ ✓");settings()}catch(x){toast("File không hợp lệ")}};
  $("#reset").onclick=()=>{if(confirm("Xóa toàn bộ tiến độ học? Không thể hoàn tác.")){S=structuredClone(DEF);save();toast("Đã xóa");settings()}};
}

/* ---------- Khởi động ---------- */
updateBadge();router();
if("serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("sw.js").catch(()=>{});
window.__app={S,WORDS,LESSONS,search,buildSession,TTS};
})();
