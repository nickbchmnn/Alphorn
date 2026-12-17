{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const LS={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const fmt=v=>(Math.round(v*100)/100).toString().replace('.',',');

/*DATA*/
const H={"c":[2,-9,""],"g":[3,-5,""],"c'":[4,-2,""],"e'":[5,0,""],"g'":[6,2,""],"b'":[7,4,"♭"],"c''":[8,5,""],"d''":[9,6,""],"e''":[10,7,""],"f''":[11,8,""],"fis''":[11,8,""],"g''":[12,9,""],"a''":[13,10,""],"b''":[14,11,"♭"],"h''":[15,11,""],"c'''":[16,12,""]};
const HN={2:"c",3:"g",4:"c'",5:"e'",6:"g'",7:"b'",8:"c''",9:"d''",10:"e''",11:"f''",12:"g''",13:"a''",14:"b''",15:"h''",16:"c'''"};
const FERM=1.8,VOLTA=/^(?:\[([12])\.?\]?|([12])\.)$/;
function tokenize(txt){return String(txt||'').replace(/[’´`‘]/g,"'").replace(/:\|/g,' \u0001 ').replace(/\|:/g,' \u0002 ').replace(/\|/g,' | ').replace(/\u0001/g,':|').replace(/\u0002/g,'|:').split(/\s+/).filter(Boolean)}
function annotate(toks){let r=0,note=false;return toks.map(t=>{if(t==='|'||t==='|:'||t===':|'){if(note){r++;note=false}return {t,r}}if(!VOLTA.test(t)&&!/^\[\d/.test(t)&&!/^\{/.test(t)&&t!==',')note=true;return {t,r}})}
function expand(toks){
  const out=[];let i=0,start=0,pass=1,g=0;
  while(i<toks.length&&g++<60000){
    const t=toks[i].t;
    if(t==='|:'){out.push({t:'|'});start=i+1;pass=1;i++;continue}
    if(t===':|'){out.push({t:'|'});if(pass===1){pass=2;i=start}else{pass=1;i++;start=i}continue}
    const v=t.match(VOLTA);
    if(v){if((v[1]||v[2])==='1'&&pass===2){let j=i+1;while(j<toks.length&&toks[j].t!==':|')j++;i=j+1;pass=1;start=i;out.push({t:'|'});continue}i++;continue}
    out.push(toks[i]);i++;
  }
  return out;
}
function vis(len){const B=[4,2,1,.5,.25];for(const b of B){if(Math.abs(len-b)<1e-6)return {L:b,dot:false};if(Math.abs(len-b*1.5)<1e-6)return {L:b,dot:true}}for(const b of B)if(len>=b-1e-6)return {L:b,dot:false};return {L:.25,dot:false}}
function parse(txt){
  const notes=[],errs=[],marks=[],meters=[];let d=1,beat=0,pend='',hpend='';
  for(const o of expand(annotate(tokenize(txt)))){const tok=o.t;
    const dm=tok.match(/^\{(pp|p|mp|mf|f|ff)\}$/i);if(dm){pend=dm[1].toLowerCase();continue}
    if(tok==='{<}'||tok==='{>}'){hpend=tok[1];continue}
    if(tok==='{x}'){const q=notes[notes.length-1];if(q)q.he=true;continue}
    if(tok==='|'){marks.push(beat);continue}
    if(tok===','){const p=notes[notes.length-1];if(p)p.breath=true;continue}
    const mt=tok.match(/^\[(\d{1,2})\/(\d{1,2})\]$/);
    if(mt){const n=+mt[1],dd=+mt[2];if(n<1||n>12||![2,4,8].includes(dd)){errs.push(`«${tok}»: diese Taktart kenne ich nicht`);continue}meters.push({beat,n,d:dd});continue}
    const m=tok.toLowerCase().match(/^([a-z]+)('*)(\d*)([.^~,_!]*)$/);
    if(!m){errs.push(`«${tok}» verstehe ich nicht`);continue}
    if(m[3]){const v=+m[3];if(![1,2,4,8,16].includes(v)){errs.push(`«${tok}»: Notenwert ${v} gibt es nicht (1, 2, 4, 8, 16)`);continue}d=4/v}
    const f=m[4],dot=f.includes('.'),ferm=f.includes('^'),tie=f.includes('~'),breath=f.includes(','),slur=f.includes('_'),nb=f.includes('!'),len=d*(dot?1.5:1);
    if(m[1]==='r'||m[1]==='p'){if(m[2]){errs.push(`«${tok}»: eine Pause hat keine Striche`);continue}notes.push({rest:true,len,ferm,breath,r:o.r,dy:pend||undefined,hs:hpend||undefined});pend='';hpend='';beat+=len;continue}
    const h=H[m[1]+m[2]];
    if(!h){errs.push(`«${tok}» ist kein Naturton`);continue}
    notes.push({h:h[0],step:h[1],acc:h[2],name:HN[h[0]],len,ferm,tie,breath,slur,nb,r:o.r,dy:pend||undefined,hs:hpend||undefined});pend='';hpend='';beat+=len;
  }
  const out=[];
  for(const n of notes){
    const p=out[out.length-1];
    if(p&&p.tie&&!p.rest&&!n.rest){
      if(p.h===n.h){p.len+=n.len;p.tie=n.tie;p.ferm=p.ferm||n.ferm;p.breath=n.breath;p.slur=n.slur;p.he=p.he||n.he;p.tied=true;continue}
      errs.push(`Haltebogen von ${p.name} zu ${n.name}: er verbindet nur gleiche Töne`);
    }
    out.push(Object.assign({},n));
  }
  return {notes:out,errs,marks,meters};
}
function prep(song,v){
  const p=parse(((song.voices||[])[v])||''),[n0,d0]=String(song.ts||'4/4').split('/').map(Number),pk=+song.pick||0,warn=[];
  let beat=0,t=0,minD=4;
  const ev=p.notes.map(x=>{const e=Object.assign({},x,{beat,t,tl:x.len*(x.ferm?FERM:1)});beat+=x.len;t+=e.tl;if(!x.tied&&x.len<minD)minD=x.len;return e});
  const mets=[{beat:0,n:n0,d:d0}];for(const m of p.meters){if(m.beat<1e-6)mets[0]=m;else mets.push(m)}
  const ml=m=>m.n*4/m.d,metAt=b=>{let r=mets[0];for(const m of mets)if(m.beat<=b+1e-6)r=m;return r};
  const bars=[];let b=0,g=0;
  if(pk>0){b=pk;if(pk<beat-1e-6)bars.push(pk)}
  while(b<beat-1e-6&&g++<5000){let nx=b+ml(metAt(b));const ch=mets.find(x=>x.beat>b+1e-6&&x.beat<nx-1e-6);if(ch){warn.push(`Taktwechsel ${ch.n}/${ch.d} steht mitten in einem Takt`);nx=ch.beat}if(nx<beat-1e-6)bars.push(nx);b=nx}
  const meas=x=>{const i=bars.filter(y=>y<=x+1e-6).length;return pk>0?(i?'Takt '+i:'Auftakt'):'Takt '+(i+1)};
  let prev=0;
  for(const m of p.marks){if(m-prev<1e-6)continue;const exp=(prev<1e-6&&pk>0)?pk:ml(metAt(prev)),len=m-prev;
    if(Math.abs(len-exp)>1e-6&&!(m>=beat-1e-6&&len<exp))warn.push(`${meas(prev)}: ${fmt(len)} statt ${fmt(exp)} Viertel`);prev=m}
  let cross=0;
  ev.forEach(e=>{if(e.tied)return;for(const x of bars)if(e.beat<x-1e-6&&e.beat+e.len>x+1e-6){if(cross++<3)warn.push(`${meas(e.beat)}: ${e.rest?'Pause':e.name} geht über den Taktstrich – Haltebogen «~» verwenden`);break}});
  let prevL=0;const hasBar=p.marks.length>0,mlab=[0,...bars].map((s,k)=>{if(k===0&&pk>0)return {b:s,l:''};let l=pk>0?k:k+1;if(hasBar){const e=ev.find(x=>x.beat>=s-1e-6&&x.beat<s+1e-6);if(e&&e.r!=null)l=pk>0?e.r:e.r+1;else l=prevL+1}prevL=l;return {b:s,l:String(l)}});
  const wmax=Math.max(1,...mlab.map(m=>+m.l||0));
  const ppb=clamp(36/minD,76,120);
  return {ev,beats:beat,tt:t,pk,mets,bars,mlab,wmax,n:mets[0].n,d:mets[0].d,ppb,ppb0:ppb,errs:p.errs,warn};
}
/*END*/

const TUNE={fis:[30,'Fis/Ges (Standard CH)'],f:[29,'F'],g:[31,'G'],e:[28,'E'],es:[27,'Es']};
const LVN=['','Einstieg','Leicht','Mittel','Schwer'];
const DEF={tune:'fis',fine:0,last:'',lf:'all',sort:'new',tog:{met:false,mel:true,oth:false},pct:{},voice:{},prog:{},fav:{}};
const cfg=LS.get('alph.cfg2',null),old=LS.get('alph.cfg',null)||{};
const set=Object.assign({},DEF,cfg||{},{tog:Object.assign({},DEF.tog,(cfg||{}).tog||{}),pct:Object.assign({},(cfg||{}).pct||{}),voice:Object.assign({},(cfg||{}).voice||{}),prog:Object.assign({},(cfg||{}).prog||{}),fav:Object.assign({},(cfg||{}).fav||{})});
if(!cfg){if(TUNE[old.tune])set.tune=old.tune;set.fine=+old.fine||0}
if(!TUNE[set.tune])set.tune='fis';set.fine=clamp(+set.fine||0,-50,50);
const saveCfg=()=>LS.set('alph.cfg2',set);
const TS=['2/2','2/4','3/4','4/4','3/8','6/8'];
const clean=s=>{const vs=Array.isArray(s.voices)?s.voices:[s.notes||''];return {id:String(s.id).replace(/[^A-Za-z0-9-]/g,'').slice(0,40)||('u'+Date.now().toString(36)),own:true,title:String(s.title||'Ohne Titel').slice(0,80),src:String(s.src||'').slice(0,80),lvl:clamp(Math.round(+s.lvl||2),1,4),ts:TS.includes(s.ts)?s.ts:'4/4',bpm:clamp(Math.round(+s.bpm||72),30,220),pick:clamp(+s.pick||0,0,6),voices:[0,1,2,3].map(i=>String(vs[i]||'').slice(0,12000)),up:+s.up||0,ad:+s.ad||+s.up||0,nv:clamp(Math.round(+s.nv||([0,1,2,3].filter(i=>String(vs[i]||'').trim()).pop()+1)||1),1,4)}};
let MINE=(LS.get('alph.mine',[])||[]).filter(s=>s&&s.id).map(clean);
const BUILTIN=(Array.isArray(window.ALPHORN_LIEDER)?window.ALPHORN_LIEDER:[]).filter(s=>s&&s.id).map(s=>Object.assign(clean(s),{ph:true,bi:true}));
const PH=[...BUILTIN,...[{id:'baenklialp',title:'Uf de Bänklialp',src:'Johann Aregger'}].filter(p=>!BUILTIN.some(b=>b.id===p.id)).map(p=>Object.assign(clean(Object.assign({lvl:2,ts:'4/4',bpm:72},p)),{ph:true}))];
const allSongs=()=>[...PH.map(p=>{const m=MINE.find(m=>m.id===p.id);return m&&(voicesOf(m).length||!voicesOf(p).length)?m:p}),...MINE.filter(m=>!PH.some(p=>p.id===m.id))];
const getSong=id=>allSongs().find(s=>s.id===id)||null;
const hasV=(s,v)=>!!String(s.voices[v]||'').trim();
const voicesOf=s=>[0,1,2,3].filter(v=>hasV(s,v));
const f1=()=>440*2**((TUNE[set.tune][0]-69)/12)*2**(set.fine/1200);
const QN='<svg class="qn" viewBox="0 0 10 18" aria-label="Viertel"><ellipse cx="4.2" cy="14.2" rx="3.9" ry="2.8" transform="rotate(-22 4.2 14.2)"/><rect x="6.7" y="1" width="1.5" height="13"/></svg>';
/* ---------- Bewertung ---------- */
const SC_TOL=25,SC_HIT=.35,SC_FULL=.85;
const scCol=n=>n>=9?'#0b7a33':n>=7?'#34c759':n>=5?'#ffcc00':'#ff3b30';
const scInk=n=>n>=5&&n<7?'#000':'#fff';
const progOf=s=>set.prog[s.id]||(set.prog[s.id]={b:[0,0,0,0],w:[[],[],[],[]],p:[0,0,0,0]});
const pctOf=s=>{const p=set.prog[s.id];if(!p)return 0;let t=0;for(let v=0;v<s.nv;v++)t+=Math.min(10,p.b[v]||0);return Math.round(t/(s.nv*10)*100)};
const ring=(n,sz,col,txt,sub)=>{const r=sz/2-sz*.07,c=2*Math.PI*r,f=Math.max(0,Math.min(1,n));return `<svg class="ring" viewBox="0 0 ${sz} ${sz}" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="${sz/2}" cy="${sz/2}" r="${r}" fill="none" stroke="var(--fill2)" stroke-width="${sz*.09}"/><circle cx="${sz/2}" cy="${sz/2}" r="${r}" fill="none" stroke="${col}" stroke-width="${sz*.09}" stroke-linecap="round" stroke-dasharray="${(c*f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${sz/2} ${sz/2})"/><text x="50%" y="${sub?'47%':'53%'}" text-anchor="middle" dominant-baseline="middle" class="rn" style="font-size:${sz*.34}px">${txt}</text>${sub?`<text x="50%" y="70%" text-anchor="middle" class="rs2" style="font-size:${sz*.12}px">${sub}</text>`:''}</svg>`};
/* ---------- Automatisch zurück & Pro-Tempo ---------- */
let missRun=0,ons=[],onN=0,onSil=0,onCand=null;
function chkMiss(k){
  if(!st.playing||pro||!mic||micState!=='on'||set.tog.back!==true||st.T<0)return false;
  const e=cur.ev[k];if(!e||e.rest)return false;const s=stats[k];if(!s||s.n<=4)return false;
  if(s.g/s.n>=SC_HIT){missRun=0;return false}
  if(++missRun<2)return false;
  let j=k,c=0;while(j>0&&c<3){j--;if(!cur.ev[j].rest)c++}
  document.getElementById('n'+k)?.classList.remove('on');paintDot(k);
  halt();st.T=cur.ev[j].t;curIdx=-2;lastT=null;startPlay(true);updPlayBtn();
  toast('↺ 3 Töne zurück')
  return true;
}
function trackOn(res){
  if(!pro||!st.playing)return;const t=ctx.currentTime;
  if(!res){if(++onSil>4){onN=0;onCand=null}return}
  onSil=0;
  if(res.n===onN){onCand=null;return}
  if(onCand&&onCand.n===res.n){if(++onCand.k>=3){ons.push({n:res.n,t:onCand.t});onN=res.n;onCand=null}}
  else onCand={n:res.n,t,k:1};
}
function tempoScore(){
  const sp=spb(),ev=cur.ev.filter(e=>!e.rest),pairs=[];let lt=null,le=null,oi=0;
  for(const e of ev){
    const te=lt==null?st.A+(e.t-st.T0)*sp:lt+(e.t-le)*sp,w=lt==null?.5:Math.max(.22,Math.min(.9,(e.t-le)*sp*.3));let best=-1,bd=1e9;
    for(let i=oi;i<ons.length;i++){const o=ons[i];if(o.t>te+w)break;if(o.n!==e.h)continue;const d=Math.abs(o.t-te);if(d<=w&&d<bd){bd=d;best=i}}
    if(best>=0){pairs.push([st.A+(e.t-st.T0)*sp,ons[best].t]);lt=ons[best].t;le=e.t;oi=best+1}
  }
  if(pairs.length<Math.max(4,ev.length*.4))return null;
  const n=pairs.length,mx=pairs.reduce((a,p)=>a+p[0],0)/n,my=pairs.reduce((a,p)=>a+p[1],0)/n;let sxx=0,sxy=0;
  for(const [x,y] of pairs){sxx+=(x-mx)**2;sxy+=(x-mx)*(y-my)}
  const k=sxx>0?sxy/sxx:1,c0=my-k*mx;
  const jit=pairs.map(([x,y])=>Math.abs(y-(k*x+c0))).sort((a,b)=>a-b)[n>>1]/sp,dev=Math.abs(k-1);
  const sc=clamp(Math.round(10-Math.max(0,jit-.08)/.04-Math.max(0,dev-.03)*50),1,10);
  return {sc,bpm:Math.round(bpmNow()/k),goal:bpmNow()};
}
/* ---------- Fingerschnippen: Start / Pause ---------- */
let snNf=.004,snLast=-9,snPrev=0;const SNW=512;
function snapFeat(b){
  const n=b.length;let pk=0,pi=1;for(let i=1;i<n;i++){const d=Math.abs(b[i]-b[i-1]);if(d>pk){pk=d;pi=i}}
  let s=Math.max(1,pi-128);if(s+SNW>n)s=n-SNW;const e=s+SNW;let E=0,H=0;
  for(let i=s;i<e;i++){E+=b[i]*b[i];const d=b[i]-b[i-1];H+=d*d}
  let P=0;const pe=Math.max(1,s-SNW);for(let i=pe;i<s;i++){const d=b[i]-b[i-1];P+=d*d}P=s>pe?P/(s-pe):H/SNW;
  let per=0,pos=false;for(let t=6;t<220;t++){let ac=0,m=0;for(let i=s;i<e-t;i++){ac+=b[i]*b[i+t];m+=b[i]*b[i]+b[i+t]*b[i+t]}const v=m>0?2*ac/m:0;if(v<0)pos=true;else if(pos&&v>per)per=v}
  return {pk,hr:H/SNW,rat:Math.sqrt(H/Math.max(E,1e-12)),per,pre:P};
}
let snCand=null,snPend=null,snBlock=-9;
function tailHp(b){let H=0;const n=b.length;for(let i=n-SNW;i<n;i++){const d=b[i]-b[i-1];H+=d*d}return H/SNW}
function snapTick(b){
  if(!cur||!cur.ev.length)return;
  const t=ctx.currentTime;
  if(snPend!=null&&t-snPend>=.7){snPend=null;snapAct(false)}
  if(snCand){if(t-snCand.t<.07)return;const ok=tailHp(b)<snCand.hr*.12;const c=snCand;snCand=null;if(ok)snapFire(c.t);return}
  const f=snapFeat(b),hr=Math.sqrt(f.hr);
  const hit=f.pk>Math.max(.06,14*snNf)&&f.rat>.3&&f.per<.6&&f.hr>10*Math.max(f.pre,snNf*snNf);
  if(!hit){snNf+=(Math.min(hr,snNf*4)-snNf)*.02;snNf=Math.max(.0015,snNf);return}
  if(t<snBlock||t-snLast<.15)return;
  if(st.playing&&st.ck&&st.ck.some(c=>t>c-.01&&t<c+.2))return;
  snCand={t,hr:f.hr};
}
function snapFire(t){if(view!=='song')return;snLast=t;if(snPend!=null){snPend=null;snapAct(true)}else snPend=t}
function snapAct(dbl){
  if(view!=='song'||!cur||!cur.ev.length)return;snBlock=ctx.currentTime+.45;
  if(dbl){restartSong();toast('↻ Von vorne');return}
  const was=st.playing;togglePlay();toast(was?'⏸ Pause':'▶ Start');
}
function toast(txt){const o=$('#backNote');if(!o)return;o.textContent=txt;o.classList.remove('show');void o.offsetWidth;o.classList.add('show')}
function restartSong(){if(!cur||!cur.ev.length)return;halt();st.T=0;curIdx=-2;lastT=null;startPlay(true);updPlayBtn()}
const lvBar=l=>`<span class="lv" role="img" aria-label="Stufe ${l} von 4">${[1,2,3,4].map(k=>`<i class="${k<=l?'f':''}"></i>`).join('')}</span>`;

/* ---------- Notenbild ---------- */
let SK=1;const Y0=150,SP=7,yOf=s=>Y0-s*SP,CLW=86,LP=24,HX=20,SH=262;
let CLEF=null;
function buildEw(){
  let s='';const L=[44,36,42,34,44,38,42,35,40];
  for(let i=0;i<9;i++){const l=L[i],a=i*40+8,p=(l*.42).toFixed(1),q=(l*.84).toFixed(1);s+=`<path transform="rotate(${a})" d="M0 -8C10 -${p} 8 -${q} 0 -${l}C-8 -${q} -10 -${p} 0 -8Z" fill="#fff" stroke="#000" stroke-width="3" stroke-linejoin="round"/>`}
  for(const [x,y] of [[0,0],[7,-4],[-7,-4],[0,8],[7,5],[-7,5],[0,-9]])s+=`<circle cx="${x}" cy="${y}" r="5.2" fill="#e0b52f" stroke="#000" stroke-width="2"/>`;
  $('#ewg').innerHTML=s;
}
function measureClef(){
  try{
    const cw=300,ch=420,ox=100,oy=290,fs=100,c=document.createElement('canvas');c.width=cw;c.height=ch;
    const g=c.getContext('2d');g.font=`${fs}px "Noto Music","Bravura","Apple Symbols","Segoe UI Symbol","Noto Sans Symbols 2",serif`;g.fillStyle='#000';g.fillText('\u{1D11E}',ox,oy);
    const d=g.getImageData(0,0,cw,ch).data;let x0=cw,x1=-1,y0=ch,y1=-1;
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)if(d[(y*cw+x)*4+3]>60){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    if(x1<0)return null;const w=x1-x0+1,h=y1-y0+1;if(h<50||w/h>.62)return null;
    const sc=(7.3*2*SP)/h,top=yOf(8)-1.65*2*SP;
    return {fs:fs*sc,x:10-(x0-ox)*sc,y:top-(y0-oy)*sc};
  }catch(e){return null}
}
const linesSVG=w=>{let s='<g class="sl">';for(let k=0;k<=8;k+=2)s+=`<line x1="0" x2="${w}" y1="${yOf(k)}" y2="${yOf(k)}"/>`;return s+'</g>'};
function bandSVG(c){
  let s=`<defs><linearGradient id="fd"><stop offset="0" class="gs"/><stop offset="1" class="gs" stop-opacity="0"/></linearGradient></defs><rect class="bg" x="0" y="0" width="${CLW}" height="${SH}"/><rect x="${CLW}" y="0" width="22" height="${SH}" fill="url(#fd)"/>`+linesSVG(CLW);
  if(CLEF)s+=`<text class="clef" x="${CLEF.x.toFixed(1)}" y="${CLEF.y.toFixed(1)}" style="font-size:${CLEF.fs.toFixed(1)}px">\u{1D11E}</text>`;
  return s+`<text class="ts" x="${CLW-17}" y="${yOf(6)}">${c.n}</text><text class="ts" x="${CLW-17}" y="${yOf(2)}">${c.d}</text>`;
}
const ferm=(x,y)=>`<path class="fm" d="M${x-10} ${y}a10 10 0 0 1 20 0"/><circle class="ink" cx="${x}" cy="${y-3}" r="2.2"/>`;
function glyph(e,x,bm){
  let s='';const {L,dot}=vis(e.len);
  if(e.rest){
    const ym=yOf(4);
    if(L>=4)s+=`<rect class="ink" x="${x-7}" y="${yOf(6)}" width="14" height="6"/>`;
    else if(L>=2)s+=`<rect class="ink" x="${x-7}" y="${ym-6}" width="14" height="6"/>`;
    else if(L>=1)s+=`<path class="rs" d="M${x-3} ${ym-15}l7 8-6 7 7 8c-6-3-9 1-4 8"/>`;
    else s+=`<circle class="ink" cx="${x-2}" cy="${ym-5}" r="3"/><path class="rs" style="stroke-width:2.2" d="M${x-3} ${ym-3}q5 1 8-4l-5 17"/>`;
    if(dot)s+=`<circle class="ink" cx="${x+11}" cy="${ym-3.5}" r="2.2"/>`;
    if(e.ferm)s+=ferm(x,yOf(8)-14);
    return s;
  }
  const y=yOf(e.step),up=bm?bm.up:e.step<4,open=L>=2,whole=L>=4;
  for(let k=-2;k>=e.step;k-=2)s+=`<line class="lg" x1="${x-12}" x2="${x+12}" y1="${yOf(k)}" y2="${yOf(k)}"/>`;
  for(let k=10;k<=e.step;k+=2)s+=`<line class="lg" x1="${x-12}" x2="${x+12}" y1="${yOf(k)}" y2="${yOf(k)}"/>`;
  if(e.acc)s+=`<text class="ac" x="${x-15}" y="${y+5}">${e.acc}</text>`;
  s+=`<ellipse class="hd${open?' o':''}" cx="${x}" cy="${y}" rx="${whole?8.4:7.2}" ry="${whole?5.6:5.3}" transform="rotate(${whole?-12:-20} ${x} ${y})"/>`;
  let top=y-8;
  if(!whole){
    const sx=up?x+6.4:x-6.4,y2=bm?bm.y2:(up?y-46:y+46),fl=bm?0:L<.5-1e-6?2:L<1-1e-6?1:0;
    s+=`<line class="st" x1="${sx}" x2="${sx}" y1="${y+(up?-2:2)}" y2="${y2}"/>`;
    for(let f=0;f<fl;f++){const fy=y2+(up?f*9:-f*9);s+=`<path class="fl" d="M${sx} ${fy}c0 ${up?9:-9} 13 ${up?12:-12} 11 ${up?26:-26}"/>`}
    if(up)top=y2;
  }
  if(dot)s+=`<circle class="ink" cx="${x+13}" cy="${y-(e.step%2===0?3.5:0)}" r="2.3"/>`;
  if(e.ferm)s+=ferm(x,Math.min(top,yOf(8))-14);
  return s;
}
const bunit=m=>m.d===8?[1.5,1.5]:(m.d===2||m.n%2===0)?[2,4/m.d]:[4/m.d,4/m.d];
function beamGroups(list){
  const gs=[];let g=[],w=null;
  for(const n of list){const ok=!n.rest&&!n.nb&&vis(n.len).L<=.5+1e-6,win=n.mk+':'+Math.floor((n.pos+1e-6)/n.unit);
    if(ok&&g.length&&win===w&&!g[g.length-1].br)g.push(n);else{if(g.length>1)gs.push(g);g=ok?[n]:[];w=win}}
  if(g.length>1)gs.push(g);
  const out=[];
  for(const q of gs){
    if(q[0].unit>q[0].fu+1e-6&&q.some(n=>{const v=vis(n.len);return v.L<.5-1e-6||v.dot})){let h=[],ww=null;for(const n of q){const k=Math.floor((n.pos+1e-6)/n.fu);if(h.length&&k===ww)h.push(n);else{if(h.length>1)out.push(h);h=[n];ww=k}}if(h.length>1)out.push(h)}
    else out.push(q);
  }
  return out;
}
function beamSVG(g){
  const up=g.reduce((s,n)=>s+n.step,0)/g.length<4,sx=n=>n.x+(up?6.4:-6.4),ys=g.map(n=>yOf(n.step)),x0=sx(g[0]),x1=sx(g[g.length-1]);
  const sl=clamp((ys[ys.length-1]-ys[0])/Math.max(1,x1-x0),-.25,.25)*.5;
  const off=up?Math.min(...g.map((n,k)=>ys[k]-34-sl*(sx(n)-x0))):Math.max(...g.map((n,k)=>ys[k]+34-sl*(sx(n)-x0)));
  const Y=x=>off+sl*(x-x0),d=up?1:-1,T=5,P=(a,b,o)=>`<path class="beam" d="M${a.toFixed(1)} ${(Y(a)+d*o).toFixed(1)}L${b.toFixed(1)} ${(Y(b)+d*o).toFixed(1)}L${b.toFixed(1)} ${(Y(b)+d*(o+T)).toFixed(1)}L${a.toFixed(1)} ${(Y(a)+d*(o+T)).toFixed(1)}Z"/>`;
  g.forEach(n=>{n.bm={up,y2:Y(sx(n))}});
  let s=P(x0,x1,0);const is16=n=>n&&vis(n.len).L<=.25+1e-6;
  g.forEach((n,k)=>{if(!is16(n))return;const a=sx(n);if(is16(g[k+1]))s+=P(a,sx(g[k+1]),8);else if(!is16(g[k-1]))s+=k>0?P(a-11,a,8):P(a,a+11,8)});
  return s;
}
const wedge=(xa,xb,yc,k)=>`<path class="hpn" d="${k==='<'?`M${xb.toFixed(1)} ${yc-6}L${xa.toFixed(1)} ${yc}L${xb.toFixed(1)} ${yc+6}`:`M${xa.toFixed(1)} ${yc-6}L${xb.toFixed(1)} ${yc}L${xa.toFixed(1)} ${yc+6}`}"/>`;
const slurP=(x1,y1,x2,y2,ab)=>{const dx=Math.max(8,x2-x1),b=(ab?-1:1)*(7+Math.min(16,dx*.06)),o=ab?-11:11;return `<path class="slur" d="M${(x1+2).toFixed(1)} ${y1+o}C${(x1+dx*.25).toFixed(1)} ${y1+o+b} ${(x2-dx*.25).toFixed(1)} ${y2+o+b} ${(x2-2).toFixed(1)} ${y2+o}"/>`};
function notesSVG(c,pre){
  const X=b=>LP+b*c.ppb;let s='';
  for(const b of c.bars)s+=`<line class="bl" x1="${X(b)}" x2="${X(b)}" y1="${yOf(8)}" y2="${yOf(0)}"/>`;
  for(const m of c.mlab)if(m.l)s+=`<text class="mn mnc" x="${X(m.b)}" y="${yOf(8)-10}">${m.l}</text>`;
  for(const m of c.mets.slice(1))s+=`<text class="mc" x="${X(m.beat)+4}" y="${yOf(8)-28}">${m.n}/${m.d}</text>`;
  const xe=X(c.beats);s+=`<line class="bl" x1="${xe-8}" x2="${xe-8}" y1="${yOf(8)}" y2="${yOf(0)}"/><rect class="ink" x="${xe-4}" y="${yOf(8)}" width="4.5" height="${SP*8}"/>`;
  const st0=c.pk>0?[c.pk-mlOf(c.mets[0]),...c.bars]:[0,...c.bars],bmap={};let beams='',slurs='';
  const lst=c.ev.map((e,i)=>{let ms=st0[0];for(const b of st0)if(b<=e.beat+1e-6)ms=b;const m=metAt(c,Math.max(0,ms));const [u,fu]=bunit(m);return {i,x:X(e.beat)+HX,pos:e.beat-ms,mk:ms,unit:u,fu,len:e.len,rest:e.rest,step:e.step,nb:!!e.nb,br:!!e.breath}});
  for(const g of beamGroups(lst)){beams+=beamSVG(g);for(const n of g)bmap[n.i]=n.bm}
  c.ev.forEach((e,i)=>{if(e.rest||!e.slur||(i>0&&c.ev[i-1].slur&&!c.ev[i-1].rest))return;let j=i;while(c.ev[j].slur&&c.ev[j+1]&&!c.ev[j+1].rest)j++;if(j>i){const ab=(bmap[i]?!bmap[i].up:e.step>=4);slurs+=slurP(lst[i].x,yOf(e.step),lst[j].x,yOf(c.ev[j].step),ab)}});
  let hps='';c.ev.forEach((e,i)=>{if(!e.hs)return;let j=i;while(j<c.ev.length&&!c.ev[j].he)j++;if(j>=c.ev.length)j=i;
    const xa=X(e.beat)+HX-8+(e.dy?26:0),xb=Math.max(xa+18,X(c.ev[j].beat+c.ev[j].len)+HX-26);let lo=yOf(0);
    for(let k=i;k<=j;k++){const q=c.ev[k];if(!q.rest)lo=Math.max(lo,bmap[k]?(bmap[k].up?yOf(q.step)+8:bmap[k].y2):(q.step>=4&&vis(q.len).L<4?yOf(q.step)+46:yOf(q.step)+8))}
    hps+=wedge(xa,xb,Math.min(224,Math.max(yOf(0)+32,lo+16)),e.hs)});
  c.ev.forEach((e,i)=>{const x=X(e.beat)+HX;s+=`<g class="ev" id="${pre}${i}">${glyph(e,x,bmap[i])}${e.rest?'':`<text class="nm" x="${x}" y="236">${e.name}</text>`}${e.breath?`<text class="br" x="${X(e.beat+e.len)-12}" y="${yOf(8)-4}">,</text>`:''}${e.dy?`<text class="dyn" x="${x-8}" y="${Math.min(224,Math.max(yOf(0)+38,(e.rest?yOf(0):(e.step>=4&&vis(e.len).L<4?yOf(e.step)+46:yOf(e.step)+8))+20))}">${e.dy}</text>`:''}<circle class="ad" id="${pre}a${i}" cx="${x}" cy="250" r="4"/></g>`});
  return s+beams+slurs+hps;
}

/* ---------- Zustand ---------- */
let view='',song=null,vSel=0,cur=null,oth=[],stats=[],curIdx=-1,mv=null,lastT=null,W=0,PX=0;
const st={playing:false,T:0,T0:0,A:0,cLen:0,bus:null,full:false};let pro=false;
const BF=.8,bpmNow=()=>Math.round(song.bpm*BF*(set.pct[song.id]||100)/100),spb=()=>60/bpmNow();
const metAt=(c,b)=>{let r=c.mets[0];for(const m of c.mets)if(m.beat<=b+1e-6)r=m;return r};
const stepOf=m=>m.d===8?1.5:4/m.d,mlOf=m=>m.n*4/m.d;
function idxAt(T){const ev=cur.ev;if(!ev.length||T<0||T>=cur.tt)return -1;let lo=0,hi=ev.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(ev[m].t<=T)lo=m;else hi=m-1}return lo}
function beatAt(T){if(T<=0)return T;if(T>=cur.tt)return cur.beats+(T-cur.tt);const e=cur.ev[idxAt(T)];return e.beat+(T-e.t)/e.tl*e.len}
function timeAt(b){if(b<=0)return b;if(b>=cur.beats)return cur.tt+(b-cur.beats);const ev=cur.ev;let lo=0,hi=ev.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(ev[m].beat<=b)lo=m;else hi=m-1}const e=ev[lo];return e.t+(b-e.beat)/e.len*e.tl}
const posX=T=>LP+beatAt(T)*cur.ppb+HX;
const nMeas=c=>c.pk>0?Math.max(1,c.bars.length):c.bars.length+1;
function barLabel(T){const b=beatAt(clamp(T,0,cur.tt-1e-6));let l='';for(const m of cur.mlab)if(m.b<=b+1e-9)l=m.l;return l?'Takt '+l:'Auftakt'}
function clickBeats(c){
  const out=[],starts=[0,...c.bars];
  starts.forEach((s,i)=>{const e=i+1<starts.length?starts[i+1]:c.beats,m=metAt(c,s),step=stepOf(m);
    if(i===0&&c.pk>0){for(let b=c.pk-step;b>-1e-6;b-=step)out.push({b,acc:false});return}
    for(let b=s,k=0;b<e-1e-6;b+=step,k++)out.push({b,acc:k===0})});
  return out.sort((a,b)=>a.b-b.b);
}

function renderStaff(){
  const box=$('#staff'),svg=$('#ssvg');{const cw=box.clientWidth||600,ch=box.clientHeight||SH;SK=Math.max(1,Math.min(1.45,ch/SH,cw/520));W=cw/SK}
  PX=CLW+Math.max(40,Math.round((W-CLW)*.24));cur.ppb=cur.ppb0*clamp(W/760,.7,1);
  svg.setAttribute('viewBox',`0 0 ${W} ${SH}`);
  const has=cur.ev.length>0;$('#empty').hidden=has;
  svg.innerHTML=linesSVG(W)+(has?`<g id="mv">${notesSVG(cur,'n')}</g>`:'')+bandSVG(cur)+(has?`<line class="ph" x1="${PX}" x2="${PX}" y1="46" y2="${yOf(0)+22}"/><use href="#ew" x="${PX-17}" y="10" width="34" height="34"/>`:'');
  mv=has?$('#mv'):null;curIdx=-2;drawPos(true);
  stats.forEach((s,i)=>paintDot(i));
}
function drawPos(force){
  const cnt=$('#count');
  if(!mv){cnt.hidden=true;$('#pos').textContent='';$('#hz').textContent='';return}
  const T=st.T;if(!force&&T===lastT)return;lastT=T;
  mv.setAttribute('transform',`translate(${(PX-posX(T)).toFixed(1)} 0)`);
  const i=idxAt(T);
  if(i!==curIdx){
    if(curIdx>=0&&chkMiss(curIdx))return;
    if(curIdx>=0){document.getElementById('n'+curIdx)?.classList.remove('on');paintDot(curIdx)}
    if(i>=0)document.getElementById('n'+i)?.classList.add('on');curIdx=i;
    const e=cur.ev[i<0?(T>=cur.tt?cur.ev.length-1:0):i];
    $('#hz').innerHTML=(e.rest?'Pause':`${esc(e.name)} · ${(e.h*f1()).toFixed(1).replace('.',',')} Hz`)+` · ${QN} ${bpmNow()}`;
  }
  if(st.playing&&T<0){cnt.textContent=Math.max(1,Math.floor((T+st.cLen)/stepOf(cur.mets[0])+1e-6)+1);cnt.hidden=false}else cnt.hidden=true;
  $('#pos').textContent=!st.playing&&T>=cur.tt-1e-6?`Fertig${score()?` · ${score()} getroffen`:''}`:(barLabel(T)==='Auftakt'?'Auftakt':`${barLabel(T)} von ${cur.wmax}`);
}
function paintDot(i){const s=stats[i],el=document.getElementById('na'+i);if(!el)return;el.style.fill=s&&s.n>4?rcol((1-s.g/s.n)*45):''}
function score(){let n=0,g=0;stats.forEach(s=>{if(s&&s.n>4){n+=s.n;g+=s.g}});return n?Math.round(100*g/n)+' %':''}

/* ---------- Klang ---------- */
let ctx=null,master=null,wave=null;
function ensureCtx(){
  if(!ctx){
    const AC=window.AudioContext||window.webkitAudioContext;ctx=new AC();
    master=ctx.createGain();master.gain.value=.9;master.connect(ctx.destination);
    const amps=[0,1,.62,.38,.24,.15,.09,.055,.03,.018];wave=ctx.createPeriodicWave(new Float32Array(amps.length),new Float32Array(amps));
  }
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
}
function voice(out,f,at,dur,vel,soft,vel2){
  const o=ctx.createOscillator(),lp=ctx.createBiquadFilter(),g=ctx.createGain();
  o.setPeriodicWave(wave);o.frequency.setValueAtTime(f,at);if(!soft){o.detune.setValueAtTime(-28,at);o.detune.linearRampToValueAtTime(0,at+.08)}
  lp.type='lowpass';lp.frequency.value=Math.min(5000,f*5.5);lp.Q.value=.4;
  dur=Math.max(.06,dur);const att=soft?.025:Math.min(.07,dur*.4),rel=Math.min(.1,dur*.3),end=at+dur;
  g.gain.setValueAtTime(soft?vel*.6:.0001,at);g.gain.exponentialRampToValueAtTime(vel,at+att);if(vel2!=null&&Math.abs(vel2-vel)>.005)g.gain.linearRampToValueAtTime(vel2*.85,Math.max(at+att+.01,end-rel));else g.gain.setTargetAtTime(vel*.78,at+att,.3);g.gain.setTargetAtTime(.0001,Math.max(at+att+.01,end-rel),rel/2.5);
  o.connect(lp);lp.connect(g);g.connect(out);o.start(at);o.stop(end+.4);
}
function click(out,at,acc){
  const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=acc?1760:1180;
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(acc?.5:.3,at+.002);g.gain.exponentialRampToValueAtTime(.0001,at+.05);
  o.connect(g);g.connect(out);o.start(at);o.stop(at+.06);if(st.ck)st.ck.push(at);
}
function vols(ev){
  const n=ev.length,vs=new Array(n),ve=new Array(n);let v=VOL.mf;
  for(let i=0;i<n;i++){if(ev[i].dy)v=VOL[ev[i].dy];vs[i]=ve[i]=v}
  for(let i=0;i<n;i++){const e=ev[i];if(!e.hs)continue;let j=i;while(j<n&&!ev[j].he)j++;if(j>=n)j=i;
    const v0=vs[i],nx=ev[j+1],v1=nx&&nx.dy?VOL[nx.dy]:clamp(v0+(e.hs==='<'?.1:-.1),.07,.5),b0=e.beat,L=Math.max(1e-6,ev[j].beat+ev[j].len-b0);
    for(let k=i;k<=j;k++){vs[k]=v0+(v1-v0)*(ev[k].beat-b0)/L;ve[k]=v0+(v1-v0)*(ev[k].beat+ev[k].len-b0)/L}
    for(let k=j+1;k<n&&!ev[k].dy;k++)vs[k]=ve[k]=v1}
  return [vs,ve];
}
const curT=()=>st.playing?st.T0+(ctx.currentTime-st.A)/spb():st.T;
function startPlay(count){
  if(!cur.ev.length)return;ensureCtx();
  if(st.T>=cur.tt-1e-3||st.T<0)st.T=0;
  const sp=spb(),m0=cur.mets[0],cs=stepOf(m0),cLen=count?mlOf(m0):0;
  if(st.T<=1e-6){stats=[];st.full=true;document.querySelectorAll('#ssvg .ad').forEach(c=>c.style.fill='')}
  missRun=0;if(st.T<=1e-6){ons=[];onN=0;onCand=null}st.cLen=cLen;st.T0=st.T;st.A=ctx.currentTime+.12+cLen*sp;
  st.ck=[];const bus=ctx.createGain(),cb=ctx.createGain();bus.connect(master);cb.connect(master);st.bus=[bus,cb];
  const at=T=>st.A+(T-st.T0)*sp;
  for(let k=0;k<cLen/cs-1e-6;k++)click(cb,st.A-(cLen-k*cs)*sp,k===0);
  if(set.tog.mel&&!pro){const [vs,ve]=vols(cur.ev);let ps=false;cur.ev.forEach((e,i)=>{
    if(e.rest){ps=false;return}const soft=ps;ps=!!e.slur;const e1=e.t+e.tl;if(e1<=st.T0+1e-6)return;
    const s0=Math.max(e.t,st.T0);let dur=(e1-s0)*sp;dur=e.slur?dur+.03:dur-Math.min(.06,dur*.12);voice(bus,e.h*f1(),at(s0),dur,vs[i],soft&&s0===e.t,ve[i]);
  })}
  if(set.tog.oth&&!pro)for(const o of oth){const [vs,ve]=vols(o.ev);let ps=false;o.ev.forEach((e,i)=>{
    if(e.rest){ps=false;return}const soft=ps;ps=!!e.slur;const t0=timeAt(e.beat),t1=timeAt(e.beat+e.len);if(t1<=st.T0+1e-6)return;
    const s0=Math.max(t0,st.T0);let dur=(t1-s0)*sp;dur=e.slur?dur+.03:dur-Math.min(.06,dur*.12);voice(bus,e.h*f1(),at(s0),dur,vs[i]*.55,soft&&s0===t0,ve[i]*.55);
  })}
  if(set.tog.met||pro){const b0=beatAt(st.T0);for(const c of clickBeats(cur))if(c.b>=b0-1e-6)click(cb,at(timeAt(c.b)),c.acc)}
  st.playing=true;updPlayBtn();
}
function killBus(){
  if(!st.bus)return;const n=ctx.currentTime;
  for(const g of st.bus){g.gain.cancelScheduledValues(n);g.gain.setValueAtTime(g.gain.value,n);g.gain.linearRampToValueAtTime(0,n+.03);setTimeout(()=>g.disconnect(),150)}
  st.bus=null;
}
function halt(){if(st.playing){killBus();st.playing=false}}
function pause(){if(!st.playing)return;st.T=Math.max(0,curT());halt();updPlayBtn()}
function restart(){if(!st.playing)return;const T=Math.max(0,curT());halt();st.T=T;startPlay(false)}
function togglePlay(){if(!cur||!cur.ev.length)return;if(st.playing)pause();else startPlay(true)}
const IC={play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.2v13.6a1 1 0 0 0 1.53.85l10.6-6.8a1 1 0 0 0 0-1.7L10.03 4.35A1 1 0 0 0 8.5 5.2z" fill="currentColor"/></svg>',pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.6" fill="currentColor"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.6" fill="currentColor"/></svg>'};
function updPlayBtn(){const b=$('#playBtn');b.disabled=!cur||!cur.ev.length;b.innerHTML=st.playing?IC.pause:IC.play;b.setAttribute('aria-label',st.playing?'Pause':st.T>0&&st.T<cur.tt?'Weiter':'Abspielen')}

/* ---------- Stimmgerät (immer aktiv) ---------- */
let mic=null,micState='off',med=[],lastHit=0,oa=0,lab='';const oc=[140,140,140],NS=new Float32Array(2048);
const RS=[[0,[11,83,33]],[6,[24,120,48]],[14,[120,160,40]],[22,[222,170,34]],[32,[226,110,30]],[45,[196,32,32]]];
function rarr(a){a=Math.min(45,Math.abs(a));for(let i=1;i<RS.length;i++)if(a<=RS[i][0]){const [a0,c0]=RS[i-1],[a1,c1]=RS[i],k=(a-a0)/(a1-a0);return c0.map((v,j)=>v+(c1[j]-v)*k)}return [196,32,32]}
const rcol=a=>`rgb(${rarr(a).map(Math.round).join(',')})`;
function detect(b,sr){
  const n=b.length;let rms=0;for(let i=0;i<n;i++)rms+=b[i]*b[i];rms=Math.sqrt(rms/n);if(rms<.012)return null;
  const maxT=Math.min(n>>1,Math.floor(sr/60));
  for(let t=0;t<maxT;t++){let ac=0,m=0;const lim=n-t;for(let i=0;i<lim;i++){const x=b[i],y=b[i+t];ac+=x*y;m+=x*x+y*y}NS[t]=m>0?2*ac/m:0}
  let pos=1;while(pos<maxT-1&&NS[pos]>0)pos++;
  const pk=[];let best=-1,bi=-1,lobe=false;
  for(let t=pos;t<maxT-1;t++){if(NS[t]>0){lobe=true;if(NS[t]>best){best=NS[t];bi=t}}else if(lobe){pk.push(bi);lobe=false;best=-1;bi=-1}}
  if(lobe&&bi>0)pk.push(bi);if(!pk.length)return null;
  let gm=0;for(const p of pk)if(NS[p]>gm)gm=NS[p];
  const tp=pk.find(p=>NS[p]>=gm*.9),a=NS[tp-1],c=NS[tp],d=NS[tp+1],den=a-2*c+d,sh=den?.5*(a-d)/den:0;
  if(c<.8)return null;return {f:sr/(tp+sh),c};
}
async function startMic(){
  if(mic||micState==='starting')return;micState='starting';const m=$('#micMsg');
  try{
    ensureCtx();
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){const e=new Error('nomd');e.name='NoMedia';throw e}
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    if(view!=='song'){stream.getTracks().forEach(t=>t.stop());micState='off';return}
    const src=ctx.createMediaStreamSource(stream),an=ctx.createAnalyser();an.fftSize=2048;src.connect(an);
    mic={stream,an,src,buf:new Float32Array(2048)};micState='on';m.hidden=true;
  }catch(e){
    micState='blocked';
    m.textContent=(e.name==='NoMedia'||e.name==='SecurityError')?'Stimmgerät: Das Mikrofon ist hier nicht verfügbar. Öffne die App über ihre https-Adresse.':e.name==='NotAllowedError'?'Stimmgerät: Zugriff aufs Mikrofon verweigert. Erlaube es in den Einstellungen (iPhone: Einstellungen › Safari › Mikrofon; Android/Chrome: Schloss-Symbol › Berechtigungen) und tippe dann auf den Punkt.':e.name==='NotFoundError'?'Stimmgerät: Kein Mikrofon gefunden.':'Stimmgerät: Das Mikrofon lässt sich nicht starten ('+e.name+').';
    m.hidden=false;
  }
}
function stopMic(){if(mic){mic.stream.getTracks().forEach(t=>t.stop());try{mic.src.disconnect()}catch(_){}}mic=null;if(micState!=='blocked')micState='off'}
function tunerTick(now){
  let res=null,tg=0;
  if(mic&&ctx.state==='running'){
    mic.an.getFloatTimeDomainData(mic.buf);snapTick(mic.buf);
    const r=detect(mic.buf,ctx.sampleRate),ev=st.playing&&curIdx>=0?cur.ev[curIdx]:null;tg=ev&&!ev.rest?ev.h:0;
    if(r){
      med.push(r.f);if(med.length>3)med.shift();
      const fs=[...med].sort((a,b)=>a-b)[med.length>>1],hr=fs/f1();let n=Math.max(1,Math.floor(hr));
      if(Math.abs(Math.log(hr/(n+1)))<Math.abs(Math.log(hr/n)))n++;
      if(n>=2&&n<=16){res={n,c:1200*Math.log2(hr/n)};if(tg){res.ok=n===tg;res.d=1200*Math.log2(hr/tg)}else{res.ok=true;res.d=res.c}}
    }else med.length=0;
    if(tg){const s=stats[curIdx]||(stats[curIdx]={n:0,g:0});s.n++;if(res&&res.ok&&Math.abs(res.d)<=SC_TOL)s.g++}trackOn(res);
  }
  let tc=oc,ta=oa,txt=null;
  if(res){lastHit=now;const a=Math.round(Math.abs(res.d));tc=res.ok?rarr(a):rarr(45);ta=1;txt=!res.ok?(pro?HN[res.n]:`${HN[res.n]} statt ${HN[tg]}`):`${HN[res.n]} · ${a<=5?'sauber':a<=15?(res.d>0?'etwas hoch':'etwas tief'):(res.d>0?'zu hoch':'zu tief')}`}
  else if(now-lastHit>400){tc=[140,140,140];ta=micState==='on'?.3:.16;txt=micState==='on'?'hört zu':micState==='blocked'?'Mikrofon gesperrt':micState==='starting'?'startet …':'antippen'}
  for(let i=0;i<3;i++)oc[i]+=(tc[i]-oc[i])*.22;oa+=(ta-oa)*.18;
  const c=oc.map(Math.round).join(','),o=$('#orb');
  o.style.background=`radial-gradient(circle closest-side,rgba(${c},${oa.toFixed(3)}) 0%,rgba(${c},${(oa*.9).toFixed(3)}) 36%,rgba(${c},${(oa*.42).toFixed(3)}) 66%,rgba(${c},0) 100%)`;
  o.style.transform=`scale(${(.84+.16*oa).toFixed(3)})`;
  if(txt!==null&&txt!==lab){lab=txt;$('#orbL').textContent=txt}
}

/* ---------- Ansichten ---------- */
const isSaved=id=>MINE.some(m=>m.id===id);
const norm=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const fmtD=t=>t?new Date(t).toLocaleDateString('de-CH',{day:'numeric',month:'long',year:'numeric'}):'';
const isDone=s=>s.nv>0&&voicesOf(s).filter(v=>v<s.nv).length===s.nv;
const CHK='<span class="okm" role="img" aria-label="Alle Stimmen eingetragen"><svg viewBox="0 0 24 24"><path d="M6.5 12.5l3.6 3.6 7.4-8" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
function renderLib(){
  const q=norm($('#q').value),so=set.sort==='lvl'?'easy':(set.sort||'new');
  $('#sort').value=so;$('#qClr').hidden=!q;
  const list=allSongs().filter(s=>!q||norm(s.title+' '+s.src).includes(q));
  const A=s=>s.ad||0;
  list.sort(so==='az'?(a,b)=>a.title.localeCompare(b.title,'de'):so==='easy'?(a,b)=>a.lvl-b.lvl||a.title.localeCompare(b.title,'de'):so==='hard'?(a,b)=>b.lvl-a.lvl||a.title.localeCompare(b.title,'de'):so==='old'?(a,b)=>(A(a)||9e15)-(A(b)||9e15):(a,b)=>A(b)-A(a));
  {const F=s=>set.fav[s.id]?1:0,o=new Map(list.map((s,i)=>[s,i]));list.sort((a,b)=>F(b)-F(a)||o.get(a)-o.get(b))}
  $('#cards').innerHTML=list.map(s=>{const vs=voicesOf(s),done=isDone(s);return `<button class="card" data-id="${esc(s.id)}"><span class="fav${set.fav[s.id]?' on':''}" role="button" tabindex="0" data-fav="${esc(s.id)}" aria-label="${set.fav[s.id]?'Stern entfernen':'Mit Stern markieren'}" aria-pressed="${!!set.fav[s.id]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.5 6 .9-4.35 4.25 1 6L12 17l-5.35 2.85 1-6L3.3 9.6l6-.9z" stroke-linejoin="round"/></svg></span>${done?CHK:''}${s.id===set.last?`<svg class="ewm${done?' sh':''}" viewBox="0 0 30 30" aria-label="Zuletzt geübt"><use href="#ew" width="30" height="30"/></svg>`:''}<span class="ct">${esc(s.title)}</span><span class="cs">${esc(s.src)}</span><span class="cd"></span>${vs.length?(()=>{const pc=pctOf(s),col=pc>=100?'#0b7a33':pc>0?scCol(Math.max(1,Math.round(pc/10))):'var(--mut)';return `<span class="prg" role="button" tabindex="0" data-prog="${esc(s.id)}" aria-label="Lernfortschritt ${pc} Prozent" style="--pc:${col}">${ring(pc/100,26,col,'')}<b>${pc} %</b></span>`})():''}<span class="cm">${lvBar(s.lvl)}${vs.length?`<span class="inf" role="button" tabindex="0" data-info="${esc(s.id)}" aria-label="Infos zum Lied">i</span>`:'<span>Noten noch eintragen</span>'}</span></button>`}).join('')+(q?'':'<button class="card new" id="newBtn"><span class="plus">+</span><span>Neues Lied</span></button>');
  $('#noRes').hidden=list.length>0;
}
const proOK=()=>!!(song&&set.prog[song.id]&&(set.prog[song.id].b[vSel]||0)>=10);
const updHz=()=>{$('#hz').style.visibility=pro?'hidden':''};
function renderHead(){
  $('#sTitle').textContent=song.title;$('#sSrc').textContent=song.src||'';
  const vg=$('#voices');vg.hidden=song.nv<2;vg.classList.toggle('v4',song.nv>3);
  vg.innerHTML=[...Array(song.nv).keys()].map(v=>`<button data-v="${v}" aria-pressed="${v===vSel&&hasV(song,v)}"${hasV(song,v)?'':' disabled'} aria-label="Stimme ${v+1}"><span class="vw">Stimme </span>${v+1}</button>`).join('');
  const p=set.pct[song.id]||100;$('#tempo').value=p;paintR($('#tempo'));$('#pct').textContent=p+' %';
  renderTogs();
  const any=voicesOf(song).length>0;
  $('#emptyT').textContent=any?`Stimme ${vSel+1} hat noch keine Noten.`:`Für «${song.title}» sind noch keine Noten eingetragen.`;
  $('#sMeta').textContent=cur.ev.length?`${song.ts}-Takt · ${cur.wmax} ${cur.wmax===1?'Takt':'Takte'} · Stufe ${song.lvl} · ${LVN[song.lvl]}`:'';
}
const TGI={back:'<path d="M9 7H5V3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.6 6.6A8 8 0 1 1 4 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><text x="12.2" y="15.6" text-anchor="middle" font-size="9" font-weight="800" fill="currentColor">3</text>',met:'<path d="M9.2 3h5.6l3.7 18H5.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 16l5.5-9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7.3 16h9.4" stroke="currentColor" stroke-width="2"/>',
  mel:'<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  pro:'<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" fill="currentColor"/>',lock:'<rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" fill="currentColor"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/>',oth:'<circle cx="9" cy="8.5" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16.5" cy="9" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16.5 14c2.2 0 3.7 1.4 4.2 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'};
function renderTogs(){
  const T=[['met','Metronom'],['mel','Ton'],['back','Auto-Zurück']];if(oth.length)T.push(['oth','Andere Stimmen']);T.push(['pro','Pro']);
  const unl=proOK();if(pro&&!unl)pro=false;$('#staff').classList.toggle('pro',pro);
  $('#togs').innerHTML=T.map(([k,t])=>{if(k==='pro')return `<button class="tg tpro" data-k="pro" aria-pressed="${pro}" ${unl?'':'aria-disabled="true"'}><span class="ti"><svg viewBox="0 0 24 24" aria-hidden="true">${unl?TGI.pro:TGI.lock}</svg></span>${t}<span class="st">${unl?(pro?'an':'aus'):'ab 10/10'}</span></button>`;const on=k==='met'?(!!set.tog.met||pro):!!set.tog[k];const dim=pro&&k!=='met';return `<button class="tg${dim?' dim':''}" data-k="${k}" aria-pressed="${on&&!dim}"><span class="ti"><svg viewBox="0 0 24 24" aria-hidden="true">${TGI[k]}</svg></span>${t}<span class="st">${on?'an':'aus'}</span></button>`}).join('');
}
const paintR=el=>el.style.setProperty('--p',((el.value-el.min)/(el.max-el.min)*100)+'%');
function loadSong(id){
  const s=getSong(id);if(!s)return false;halt();
  song=s;const av=voicesOf(s).filter(v=>v<s.nv);let v=set.voice[s.id];if(!av.includes(v))v=av.length?av[0]:0;vSel=v;
  cur=prep(s,v);oth=av.filter(i=>i!==v).map(i=>prep(s,i));
  set.last=s.id;saveCfg();st.T=0;st.full=false;stats=[];lastT=null;if(!proOK())pro=false;updHz();
  renderHead();renderStaff();updPlayBtn();return true;
}
function showView(k){view=k;$('#vLib').hidden=k!=='lib';$('#vSong').hidden=k!=='song';$('#vEdit').hidden=k!=='edit'}
function showSong(id){
  if(!getSong(id)){go('');return}
  const same=view==='song'&&song&&song.id===id;
  showView('song');
  if(!same){loadSong(id);window.scrollTo(0,0)}
  document.title=song.title+' · Alphorn';startMic();
}
function showLib(){halt();stopMic();showView('lib');$('#micMsg').hidden=true;renderLib();document.title='Alphorn üben'}
function openSong(id){
  const s=getSong(id);if(!s)return;
  if(!voicesOf(s).length){if(isSaved(id))go('noten-'+id);else openWiz(s,'ph');return}
  ensureCtx();go('lied-'+id);
}
function route(h){
  h=h??location.hash.slice(1);let m;
  if((m=h.match(/^lied-([A-Za-z0-9-]+)$/))&&getSong(m[1]))showSong(m[1]);
  else if((m=h.match(/^noten-([A-Za-z0-9-]+)$/))&&isSaved(m[1]))showEdit(m[1]);
  else showLib();
}
function go(h){try{if(location.hash.slice(1)!==h)history.pushState(null,'',h?'#'+h:location.pathname+location.search)}catch(e){}route(h)}
window.addEventListener('hashchange',()=>route());
window.addEventListener('popstate',()=>route());

/* ---------- Speichern ---------- */
let dbRef=null,wq=Promise.resolve(),dbTimer=0;
function persistMine(now){
  LS.set('alph.mine',MINE);if(!dbRef)return;clearTimeout(dbTimer);
  const push=()=>{const j=JSON.stringify(MINE);wq=wq.then(()=>dbRef.set({json:j})).catch(()=>{})};
  if(now)push();else dbTimer=setTimeout(push,1500);
}
function upsert(s){const i=MINE.findIndex(x=>x.id===s.id);if(i>=0)MINE[i]=s;else MINE.push(s)}
async function initDb(){
  try{
    if(!window.claude||typeof window.claude.use!=='function')return;
    const db=await window.claude.use('db'),us=await window.claude.use('user');if(!db||!us)return;
    const uid=await us.id();if(!uid)return;
    const ref=db.doc('data/users/'+uid+'/lieder'),snap=await ref.get();let remote=[];
    if(snap.exists){try{const v=JSON.parse(String(snap.data().json||'[]'));if(Array.isArray(v))remote=v.filter(x=>x&&x.id).map(clean)}catch(e){}}
    const map=new Map();for(const s of [...remote,...MINE]){const o=map.get(s.id);if(!o||(s.up||0)>(o.up||0))map.set(s.id,s)}
    const merged=[...map.values()],changed=JSON.stringify(merged)!==JSON.stringify(remote);
    MINE=merged;dbRef=ref;LS.set('alph.mine',MINE);if(changed)persistMine(true);
    if(view==='song'&&song&&!st.playing)loadSong(song.id);else if(view==='lib')renderLib();else if(view==='edit'&&E.id&&!E.undo.length)showEdit(E.id);
  }catch(e){}
}

/* ---------- Angaben-Popup ---------- */
const PKO=[[0,'Kein Auftakt'],[.5,'1 Achtel'],[1,'1 Viertel'],[1.5,'1½ Viertel'],[2,'2 Viertel'],[3,'3 Viertel']];
const WZ={mode:'new',src:null,ts:'4/4',pk:0,nv:1,bpm:72,lvl:2};
function openModal(k){$('#modal').classList.add('open');$('#pWiz').hidden=k!=='wiz';$('#pXf').hidden=k!=='xf';$('#pSc').hidden=k!=='sc';$('#pPr').hidden=k!=='pr'}
function closeModal(){$('#modal').classList.remove('open')}
function renderWiz(){
  const ob=(arr,cur,attr)=>arr.map(([v,t])=>`<button data-${attr}="${v}" aria-pressed="${String(v)===String(cur)}">${t}</button>`).join('');
  $('#wTs').innerHTML=TS.map(t=>{const [a,b]=t.split('/');return `<button class="tsb" data-ts="${t}" aria-pressed="${t===WZ.ts}" aria-label="${t}-Takt"><span>${a}</span><span>${b}</span></button>`}).join('');
  $('#wPk').innerHTML=ob(PKO,WZ.pk,'pk');
  $('#wNv').innerHTML=ob([[1,'1 Stimme'],[2,'2 Stimmen'],[3,'3 Stimmen'],[4,'4 Stimmen']],WZ.nv,'nv');
  $('#wLvl').innerHTML=[1,2,3,4].map(l=>`<button data-lvl="${l}" aria-pressed="${l===WZ.lvl}">${lvBar(l)} ${LVN[l]}</button>`).join('');
  $('#wBpm').value=WZ.bpm;paintR($('#wBpm'));$('#wBpmL').innerHTML=`${QN} = ${WZ.bpm}`;
}
function openWiz(s,mode){
  WZ.mode=mode;WZ.src=s;const d=s||{title:'',src:'',ts:'4/4',pick:0,nv:1,bpm:72,lvl:2};
  WZ.ts=d.ts;WZ.pk=+d.pick||0;WZ.nv=d.nv||1;WZ.bpm=d.bpm;WZ.lvl=d.lvl;
  $('#wTitle').value=d.title;$('#wSrc').value=d.src||'';$('#wMsg').textContent='';
  $('#wT').textContent=mode==='set'?'Angaben ändern':mode==='ph'?'Bevor es losgeht: '+d.title:'Neues Lied';
  $('#wGo').textContent=mode==='set'?'Übernehmen':"Los geht's";
  $('#wTune').innerHTML=$('#tuneSel').innerHTML;$('#wTune').value=set.tune;
  renderWiz();openModal('wiz');if(!d.title)setTimeout(()=>$('#wTitle').focus(),50);
}
function wizGo(){
  const title=$('#wTitle').value.trim();if(!title){$('#wMsg').innerHTML='<span class="e">Bitte einen Titel eingeben.</span>';$('#wTitle').focus();return}
  const meta={title,src:$('#wSrc').value.trim(),ts:WZ.ts,pick:WZ.pk,nv:WZ.nv,bpm:WZ.bpm,lvl:WZ.lvl};
  set.tune=$('#wTune').value;saveCfg();$('#tuneSel').value=set.tune;
  closeModal();
  if(WZ.mode==='set'){Object.assign(E.meta,meta);E.v=Math.min(E.v,E.meta.nv-1);saveEdit(true);renderEdit();return}
  const id=WZ.mode==='ph'?WZ.src.id:'u'+Date.now().toString(36);
  upsert(clean(Object.assign({id,voices:['','',''],up:Date.now(),ad:Date.now()},meta)));persistMine(true);go('noten-'+id);
}

/* ---------- Noteneingabe mit Notenleiter ---------- */
const KEYS=["c","g","c'","e'","g'","b'","c''","d''","e''","f''","g''","a''","b''","h''","c'''"];
const DIG={4:'1',6:'1.',2:'2',3:'2.',1:'4',1.5:'4.',.5:'8',.75:'8.',.25:'16'};
const LENN={6:'punktierte Ganze',4:'Ganze',3:'punktierte Halbe',2:'Halbe',1.5:'punktierte Viertel',1:'Viertel',.75:'punktierte Achtel',.5:'Achtel',.25:'Sechzehntel'};
const PIECES=[4,3,2,1.5,1,.75,.5,.25];
const MKN={rs:'Wiederholung Anfang',re:'Wiederholung Ende',v1:'1. Haus',v2:'2. Haus',m:'Taktwechsel'};
const E={id:null,meta:null,v:0,items:[[],[],[],[]],sel:-1,dur:1,undo:[]};
const isNR=it=>it&&(it.k==='n'||it.k==='r');
function textToItems(txt){
  const items=[],errs=[];let d=1,pend='',hpend='';
  for(const tok of tokenize(txt)){
    if(tok==='|')continue;
    const dm=tok.match(/^\{(pp|p|mp|mf|f|ff)\}$/i);if(dm){pend=dm[1].toLowerCase();continue}
    if(tok==='{<}'||tok==='{>}'){hpend=tok[1];continue}
    if(tok==='{x}'){for(let i=items.length-1;i>=0;i--)if(isNR(items[i])){items[i].he=true;break}continue}
    if(tok==='|:'){items.push({k:'rs'});continue}
    if(tok===':|'){items.push({k:'re'});continue}
    const v=tok.match(VOLTA);if(v){items.push({k:'v'+(v[1]||v[2])});continue}
    if(tok===','){for(let i=items.length-1;i>=0;i--)if(isNR(items[i])){items[i].br=true;break}continue}
    const mt=tok.match(/^\[(\d{1,2})\/(\d{1,2})\]$/);if(mt){items.push({k:'m',n:+mt[1],d:+mt[2]});continue}
    const m=tok.toLowerCase().match(/^([a-z]+)('*)(\d*)([.^~,_!]*)$/);if(!m){errs.push(tok);continue}
    if(m[3]){const x=+m[3];if(![1,2,4,8,16].includes(x)){errs.push(tok);continue}d=4/x}
    const f=m[4],len=d*(f.includes('.')?1.5:1);
    if(m[1]==='r'||m[1]==='p'){items.push({k:'r',len,fe:f.includes('^'),br:f.includes(','),dy:pend||undefined,hs:hpend||undefined});pend='';hpend='';continue}
    let key=m[1]+m[2];if(key==="fis''")key="f''";if(!H[key]){errs.push(tok);continue}
    items.push({k:'n',key,len,fe:f.includes('^'),ti:f.includes('~'),sl:f.includes('_'),nb:f.includes('!'),br:f.includes(','),dy:pend||undefined,hs:hpend||undefined});pend='';hpend='';
  }
  return {items,errs};
}
function layout(arr,ts,pk){
  let [n,d]=String(ts||'4/4').split('/').map(Number),met={n,d};const ms=[];
  const mk=(cap,show)=>{const m={cap,met:{...met},notes:[],mk:[],rs:false,re:false,v:0,show,used:0,over:false};ms.push(m);return m};
  let m=mk(pk>0?pk:n*4/d,true);m.pick=pk>0;
  const full=()=>m.used>=m.cap-1e-6;
  arr.forEach((it,i)=>{
    if(it.k==='re'){m.re=true;m.mk.push(i);return}
    if(isNR(it)){if(full()||m.re)m=mk(met.n*4/met.d,false);m.notes.push(i);m.used+=it.len;if(m.used>m.cap+1e-6)m.over=true;return}
    if(it.k==='m')met={n:it.n,d:it.d};
    if(m.used>1e-6||m.re){if(!full())m.short=true;m=mk(met.n*4/met.d,it.k==='m')}
    else if(it.k==='m'){m.met={...met};if(!m.pick)m.cap=met.n*4/met.d;m.show=true}
    if(it.k==='rs')m.rs=true;if(it.k==='v1')m.v=1;if(it.k==='v2')m.v=2;m.mk.push(i);
  });
  return ms;
}
const tokOf=it=>(isNR(it)&&it.dy?`{${it.dy}} `:'')+(isNR(it)&&it.hs?`{${it.hs}} `:'')+tokOf0(it)+(isNR(it)&&it.he?' {x}':'');
const tokOf0=it=>it.k==='n'?it.key+(DIG[it.len]||'4')+(it.fe?'^':'')+(it.ti?'~':'')+(it.sl?'_':'')+(it.nb?'!':'')+(it.br?',':''):it.k==='r'?'r'+(DIG[it.len]||'4')+(it.fe?'^':'')+(it.br?',':''):it.k==='rs'?'|:':it.k==='re'?':|':it.k==='v1'?'[1':it.k==='v2'?'[2':`[${it.n}/${it.d}]`;
function itemsToText(arr,ts,pk){
  const ms=layout(arr,ts,pk),out=[];
  ms.forEach((m,k)=>{for(const i of m.mk)if(arr[i].k!=='re')out.push(tokOf(arr[i]));for(const i of m.notes)out.push(tokOf(arr[i]));if(m.re)out.push(':|');else if(m.notes.length&&k<ms.length-1)out.push('|')});
  return out.join(' ');
}
const measName=(ms,k)=>ms[0]&&ms[0].pick?(k===0?'Auftakt':'Takt '+k):'Takt '+(k+1);
function showEdit(id){
  const s=MINE.find(x=>x.id===id);if(!s){go('');return}
  halt();stopMic();showView('edit');window.scrollTo(0,0);document.title='Noten · '+s.title;
  if(E.id!==id){E.id=id;E.v=0;E.sel=-1;E.undo=[]}
  E.meta={title:s.title,src:s.src,ts:s.ts,pick:s.pick,nv:s.nv,bpm:s.bpm,lvl:s.lvl,ad:s.ad};
  E.items=s.voices.map(t=>textToItems(t).items);E.v=Math.min(E.v,s.nv-1);
  renderEdit();
}
function saveEdit(now){
  const s=clean(Object.assign({id:E.id,voices:E.items.map(a=>itemsToText(a,E.meta.ts,+E.meta.pick||0)),up:Date.now()},E.meta));
  upsert(s);persistMine(now);
}
function snap(){E.undo.push(JSON.stringify(E.items));if(E.undo.length>120)E.undo.shift()}
function commit(){E.hp=null;const a=E.items[E.v];if(E.sel>=a.length)E.sel=-1;saveEdit(false);renderEditAll(true)}
function decompose(x){const out=[];for(const p of PIECES)while(x>=p-1e-6){out.push(p);x-=p}return out}
function addNote(key){
  const a=E.items[E.v];snap();
  if(E.sel>=0&&isNR(a[E.sel])){const it=a[E.sel];if(key){it.k='n';it.key=key}else{it.k='r';delete it.key;it.ti=false;it.sl=false}commit();return}
  E.sel=-1;let left=E.dur,g=0;
  while(left>1e-6&&g++<40){
    const ms=layout(a,E.meta.ts,+E.meta.pick||0),m=ms[ms.length-1],nx=m.used>=m.cap-1e-6||m.re;
    const room=nx?m.met.n*4/m.met.d:m.cap-m.used,ps=decompose(Math.min(left,room));if(!ps.length)break;
    for(const p of ps){left-=p;a.push(key?{k:'n',key,len:p,ti:left>1e-6}:{k:'r',len:p})}
  }
  commit();
}
function tgtIdx(){const a=E.items[E.v];if(E.sel>=0)return E.sel;for(let i=a.length-1;i>=0;i--)if(isNR(a[i]))return i;return -1}
function modify(fn){const i=tgtIdx(),a=E.items[E.v];if(i<0||!isNR(a[i]))return;snap();fn(a[i]);commit()}
function setDur(l){if(E.sel>=0&&isNR(E.items[E.v][E.sel]))modify(it=>{it.len=l});else{E.dur=l;renderPal()}}
function toggleDot(){modify(it=>{if([6,3,1.5,.75].includes(it.len))it.len/=1.5;else if([4,2,1,.5].includes(it.len))it.len*=1.5})}
function delItem(){const a=E.items[E.v];if(!a.length)return;snap();if(E.sel>=0){a.splice(E.sel,1);if(E.sel>=a.length)E.sel=-1}else a.pop();commit()}
function undo(){if(!E.undo.length)return;E.items=JSON.parse(E.undo.pop());E.sel=-1;commit()}
function addMarker(it){const a=E.items[E.v];snap();if(E.sel>=0){a.splice(E.sel,0,it);E.sel++}else a.push(it);commit()}
function insertBefore(){const a=E.items[E.v];if(E.sel<0||!isNR(a[E.sel]))return;snap();a.splice(E.sel,0,Object.assign({},a[E.sel],{fe:false,br:false,ti:false}));commit()}
function durIcon(l){
  const open=l>=2,stem=l<4,fl=l<=.25?2:l<=.5?1:0;
  let s=`<svg viewBox="0 0 26 40" class="di" aria-hidden="true"><ellipse cx="10" cy="31" rx="6.6" ry="4.8" transform="rotate(-20 10 31)" ${open?'fill="none" stroke="currentColor" stroke-width="2.2"':'fill="currentColor"'}/>`;
  if(stem)s+='<rect x="15.2" y="4" width="2.2" height="27" fill="currentColor"/>';
  for(let f=0;f<fl;f++)s+=`<path d="M16.3 ${4+f*7}c0 7 9 8 7 18" fill="none" stroke="currentColor" stroke-width="2.2"/>`;
  return s+'</svg>';
}
const RESTI='<svg viewBox="0 0 26 40" class="di" aria-hidden="true"><path d="M10 6l7 8-6 7 7 8c-6-3-9 1-4 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>';
const DYN=['pp','p','mp','mf','f','ff'],DYNN={pp:'pianissimo – sehr leise',p:'piano – leise',mp:'mezzopiano – mittelleise',mf:'mezzoforte – mittellaut',f:'forte – laut',ff:'fortissimo – sehr laut'},VOL={pp:.12,p:.18,mp:.24,mf:.3,f:.38,ff:.46};
function renderPal(){
  const a=E.items[E.v],sel=E.sel>=0?a[E.sel]:null,ti=tgtIdx(),t=ti>=0?a[ti]:null;
  const base=sel&&isNR(sel)?([6,3,1.5,.75].includes(sel.len)?sel.len/1.5:sel.len):E.dur;
  const D=[[4,'Ganze'],[2,'Halbe'],[1,'Viertel'],[.5,'Achtel'],[.25,'16tel']];
  $('#pal').innerHTML=D.map(([l,n])=>`<button data-d="${l}" aria-pressed="${l===base}" title="${n}" aria-label="${n}">${durIcon(l)}<span class="tl">${n}</span></button>`).join('')+
    `<span class="sep"></span><button data-a="rest" title="Pause einfügen">${RESTI}<span class="tl">Pause</span></button>`+
    `<button data-a="dot" aria-pressed="${!!t&&[6,3,1.5,.75].includes(t.len)}" ${t?'':'disabled'}>Punkt</button>`+
    `<button data-a="fe" aria-pressed="${!!(t&&t.fe)}" ${t?'':'disabled'}>Fermate</button>`+
    `<button data-a="ti" aria-pressed="${!!(t&&t.ti)}" ${t&&t.k==='n'?'':'disabled'} title="Haltebogen: gleiche Note verlängern">Haltebogen</button>`+
    `<button data-a="sl" aria-pressed="${!!(t&&t.sl)}" ${t&&t.k==='n'?'':'disabled'} title="Bindebogen: zur nächsten Note gebunden spielen">Bindebogen</button>`+
    (()=>{const ok=t&&t.k==='n'&&vis(t.len).L<=.5+1e-6;return `<button data-a="nb" aria-pressed="${!!(ok&&!t.nb)}" ${ok?'':'disabled'} title="Achtel und Sechzehntel: an = mit Balken verbunden, aus = einzeln mit Fähnchen">Balken</button>`})()+
    `<button data-a="br" aria-pressed="${!!(t&&t.br)}" ${t?'':'disabled'} title="Atemzeichen">Atem ,</button>`;
  $('#pal2').innerHTML=`<button data-a="del" ${a.length?'':'disabled'}>Löschen</button><button data-a="undo" ${E.undo.length?'':'disabled'}>Rückgängig</button><span class="sep"></span>`+`<button data-a="more" class="morebtn" aria-expanded="${!!E.more}">${E.more?'Weniger':'Mehr …'}</button><select id="mSel" class="xtra" aria-label="Form oder Taktwechsel einfügen"><option value="">Form & Takt …</option><optgroup label="Wiederholung"><option value="rs">|: Wiederholung Anfang</option><option value="re">Wiederholung Ende :|</option><option value="v1">1. Haus</option><option value="v2">2. Haus</option></optgroup><optgroup label="Taktwechsel">${TS.map(x=>`<option value="m:${x}">${x}</option>`).join('')}</optgroup></select>`+
    `<span class="sep xtra"></span><span class="lab xtra">Lautstärke</span><button class="xtra" data-a="hc" aria-pressed="${!!(E.hp&&E.hp.k==='<')||!!(t&&t.hs==='<')}" ${t?'':'disabled'} title="Crescendo: allmählich lauter">&lt; lauter</button><button class="xtra" data-a="hd" aria-pressed="${!!(E.hp&&E.hp.k==='>')||!!(t&&t.hs==='>')}" ${t?'':'disabled'} title="Decrescendo: allmählich leiser">&gt; leiser</button>${DYN.map(d=>`<button class="dyb xtra" data-dy="${d}" aria-pressed="${!!t&&t.dy===d}" ${t?'':'disabled'} title="${DYNN[d]}">${d}</button>`).join('')}`+
    (sel?`<span class="sep"></span><button data-a="ins" ${isNR(sel)?'':'disabled'}>Davor einfügen</button><button data-a="desel">Abwählen</button>`:'');
}
function ladderRows(avail0){
  const sc=avail0<520?.8:1,avail=avail0/sc,x0=64,n=KEYS.length,cap=Math.max(4,Math.floor((avail-x0-6)/38)),rows=Math.ceil(n/cap),per=Math.ceil(n/rows);let h='';
  for(let r=0;r<rows;r++){
    const ks=KEYS.slice(r*per,(r+1)*per),cw=Math.min(72,(avail-x0-6)/ks.length),steps=ks.map(k=>H[k][1]);
    const top=Math.min(yOf(8)-26,yOf(Math.max(...steps))-20),bot=Math.max(yOf(0)+30,yOf(Math.min(...steps))+20)+26,lw=x0+ks.length*cw+4;
    let s=linesSVG(lw);
    if(CLEF)s+=`<text class="clef" x="${CLEF.x.toFixed(1)}" y="${CLEF.y.toFixed(1)}" style="font-size:${CLEF.fs.toFixed(1)}px">\u{1D11E}</text>`;
    ks.forEach((k,i)=>{
      const [h0,step,acc]=H[k],x=x0+i*cw+cw/2,y=yOf(step),lx=Math.min(13,cw/2-3);
      let g=`<rect class="hb" x="${(x-cw/2+2).toFixed(1)}" y="${top+4}" width="${(cw-4).toFixed(1)}" height="${bot-top-8}" rx="12"/>`;
      for(let q=-2;q>=step;q-=2)g+=`<line class="lg" x1="${x-lx}" x2="${x+lx}" y1="${yOf(q)}" y2="${yOf(q)}"/>`;
      for(let q=10;q<=step;q+=2)g+=`<line class="lg" x1="${x-lx}" x2="${x+lx}" y1="${yOf(q)}" y2="${yOf(q)}"/>`;
      if(acc)g+=`<text class="ac" x="${x-15}" y="${y+5}">${acc}</text>`;
      g+=`<ellipse class="gh" cx="${x}" cy="${y}" rx="8" ry="5.8" transform="rotate(-20 ${x} ${y})"/><text class="ln" x="${x}" y="${bot-10}">${k}</text>`;
      s+=`<g class="lc" data-k="${k}" role="button" tabindex="0" aria-label="Naturton ${k} eintragen">${g}</g>`;
    });
    h+=`<svg viewBox="0 ${top} ${avail} ${bot-top}" width="${avail0}" height="${Math.round((bot-top)*sc)}">${s}</svg>`;
  }
  return h;
}
let ladW=0;
function renderLadder(){const L=$('#ladder');ladW=L.clientWidth||900;L.innerHTML=ladderRows(ladW);markLadder()}
function markLadder(){const a=E.items[E.v],sel=E.sel>=0?a[E.sel]:null;document.querySelectorAll('#ladder .lc').forEach(g=>g.classList.toggle('on',!!(sel&&sel.k==='n'&&sel.key===g.dataset.k)))}
function toE(it){return it.k==='r'?{rest:true,len:it.len,ferm:it.fe}:{step:H[it.key][1],acc:H[it.key][2],len:it.len,ferm:it.fe}}
function renderScore(scroll){
  const a=E.items[E.v],pk=+E.meta.pick||0,ms=layout(a,E.meta.ts,pk),box=$('#score'),avail=Math.max(320,box.clientWidth||800);
  const L=ms[ms.length-1];if(a.length&&(L.used>=L.cap-1e-6||L.re))ms.push({cap:L.met.n*4/L.met.d,met:L.met,notes:[],mk:[],used:0,virt:true});
  const adv=l=>22+l*26,RC=58,curM=E.sel<0?ms.length-1:-1;
  for(const m of ms){m.cw=m.notes.length?m.notes.reduce((s,i)=>s+adv(a[i].len),0):60;m.lx=10+(m.rs?16:0)+(m.show?30:0);m.rx=(m.re?18:0)+8}
  ms.forEach((m,k)=>m.name=measName(ms,k));
  const rows=[];let row=[],w=RC;
  for(const m of ms){const need=m.lx+m.cw+m.rx;if(row.length&&w+need>avail){rows.push(row);row=[];w=RC}row.push(m);w+=need}
  if(row.length)rows.push(row);
  const pos={};let html='';
  rows.forEach((r,ri)=>{
    const fixed=RC+r.reduce((s,m)=>s+m.lx+m.rx,0),cws=r.reduce((s,m)=>s+m.cw,0),f=ri<rows.length-1?clamp((avail-fixed)/cws,1,2.4):1;
    let x=RC,top=yOf(8)-34,bot=yOf(0)+30,s='',inRow=new Set();
    for(const m of r){
      const x0=x,mw=m.lx+m.cw*f+m.rx,ix=k=>m.mk.find(i=>a[i].k===k);
      if(m.rs)s+=`<g class="mkg${E.sel===ix('rs')?' sel':''}" data-i="${ix('rs')}"><rect class="hit" x="${x0}" y="${yOf(8)}" width="18" height="${SP*8}"/><rect class="ink" x="${x0+1}" y="${yOf(8)}" width="4" height="${SP*8}"/><line class="bl" x1="${x0+9}" x2="${x0+9}" y1="${yOf(8)}" y2="${yOf(0)}"/><circle class="ink" cx="${x0+14}" cy="${yOf(5)}" r="2.3"/><circle class="ink" cx="${x0+14}" cy="${yOf(3)}" r="2.3"/></g>`;
      if(m.show){const mi=ix('m'),tx=x0+(m.rs?16:0)+20;s+=`<g class="mkg" ${mi!=null?`data-i="${mi}"`:''}><text class="ts" x="${tx}" y="${yOf(6)}">${m.met.n}</text><text class="ts" x="${tx}" y="${yOf(2)}">${m.met.d}</text></g>`}
      if(m.v){const vi=ix('v'+m.v);top=Math.min(top,yOf(8)-44);s+=`<g class="mkg" data-i="${vi}"><rect class="hit" x="${x0}" y="${yOf(8)-44}" width="${mw}" height="24"/><path class="vb" d="M${x0+4} ${yOf(8)-20}v-14h${mw-10}"/><text class="vl" x="${x0+9}" y="${yOf(8)-22}">${m.v}.</text></g>`}
      if(m.name!=='Auftakt')s+=`<text class="mn mnc" x="${x0+(m===r[0]?8:0)}" y="${yOf(8)-10}">${m.name.replace('Takt ','')}</text>`;
      let nx=x0+m.lx;
      const bmap={};let beams='';{let px=nx,off=0;const full=m.met.n*4/m.met.d,shift=m.pick?full-m.cap:0,[unit,fu]=bunit(m.met),lst=[];
        for(const i of m.notes){const it=a[i],e=toE(it);lst.push({i,x:px+12,pos:off+shift,mk:0,unit,fu,len:it.len,rest:!!e.rest,step:e.step,nb:!!it.nb,br:!!it.br});off+=it.len;px+=adv(it.len)*f}
        for(const g of beamGroups(lst)){beams+=beamSVG(g);for(const n of g)bmap[n.i]=n.bm}}
      for(const i of m.notes){
        const it=a[i],e=toE(it),xx=nx+12,y=e.rest?yOf(4):yOf(e.step),sel=E.sel===i,aw=adv(it.len)*f;
        s+=`<g class="ei${sel?' sel':''}" data-i="${i}">${sel?`<rect class="selbg" x="${xx-13}" y="${yOf(8)-12}" width="26" height="${SP*8+24}" rx="9"/>`:''}<rect class="hit" x="${xx-14}" y="${yOf(12)}" width="${Math.max(28,aw-2)}" height="${SP*21}"/>${glyph(e,xx,bmap[i])}${it.br?`<text class="br" x="${nx+aw-13}" y="${yOf(8)-4}">,</text>`:''}${it.dy?(()=>{const yb=Math.max(yOf(0)+26,(e.rest?yOf(0):(e.step>=4&&vis(it.len).L<4?y+46:y+8))+20);bot=Math.max(bot,yb+8);return `<text class="dyn" x="${xx-8}" y="${yb}">${it.dy}</text>`})():''}</g>`;
        pos[i]={x:xx,y,w:aw,bt:e.rest?yOf(0):bmap[i]?(bmap[i].up?y+8:bmap[i].y2):(e.step>=4&&vis(it.len).L<4?y+46:y+8),up:bmap[i]?bmap[i].up:!e.rest&&e.step<4,row:ri};inRow.add(i);
        if(!e.rest){const L2=vis(it.len).L;if(L2>=4){top=Math.min(top,y-10);bot=Math.max(bot,y+10)}else if(e.step<4){top=Math.min(top,y-50);bot=Math.max(bot,y+22)}else{top=Math.min(top,y-22);bot=Math.max(bot,y+50)}if(it.fe)top=Math.min(top,Math.min(y-50,yOf(8))-30)}
        else if(it.fe)top=Math.min(top,yOf(8)-30);
        nx+=aw;
      }
      s+=beams;
      if(m.over)s+=`<text class="zl" x="${x0+8}" y="${bot+2}">zu lang</text>`;
      if(curM>=0&&m===ms[curM])s+=`<rect class="cur" x="${(m.notes.length?nx:x0+m.lx)+2}" y="${yOf(8)-10}" width="4" height="${SP*8+20}"/>`;
      if(m.re){const ri2=ix('re'),xe=x0+mw;s+=`<g class="mkg${E.sel===ri2?' sel':''}" data-i="${ri2}"><rect class="hit" x="${xe-20}" y="${yOf(8)}" width="20" height="${SP*8}"/><circle class="ink" cx="${xe-15}" cy="${yOf(5)}" r="2.3"/><circle class="ink" cx="${xe-15}" cy="${yOf(3)}" r="2.3"/><line class="bl" x1="${xe-9}" x2="${xe-9}" y1="${yOf(8)}" y2="${yOf(0)}"/><rect class="ink" x="${xe-5}" y="${yOf(8)}" width="4" height="${SP*8}"/></g>`}
      else if(!m.virt)s+=`<line class="bl${m.over?' bad':''}" x1="${x0+mw}" x2="${x0+mw}" y1="${yOf(8)}" y2="${yOf(0)}"/>`;
      x+=mw;
    }
    let ties='';
    for(const i of inRow){const it=a[i];if(it.k!=='n'||!it.ti)continue;let j=i+1;while(j<a.length&&!isNR(a[j]))j++;
      const p=pos[i],q=a[j],ok=q&&q.k==='n'&&q.key===it.key,dy=p.up?10:-10,bend=p.up?9:-9,x2=q&&inRow.has(j)?pos[j].x-7:x+4;
      ties+=`<path class="tie${ok?'':' bad'}" d="M${p.x+7} ${p.y+dy}Q${(p.x+7+x2)/2} ${p.y+dy+bend} ${x2} ${p.y+dy}"/>`;
      if(p.up)bot=Math.max(bot,p.y+24);else top=Math.min(top,p.y-24)}
    {const nxt=i=>{let k=i+1;while(k<a.length&&!isNR(a[k]))k++;return k<a.length?k:-1},prv=i=>{let k=i-1;while(k>=0&&!isNR(a[k]))k--;return k};
      for(const i of inRow){const it=a[i];if(it.k!=='n')continue;const p0=prv(i),cont=p0>=0&&a[p0].k==='n'&&a[p0].sl;
        if(cont&&inRow.has(p0))continue;if(!it.sl&&!cont)continue;
        let j=i;while(a[j].sl){const k=nxt(j);if(k<0||a[k].k!=='n'||!inRow.has(k))break;j=k}
        const ab=!pos[i].up,y1=pos[i].y,x1=cont?RC+4:pos[i].x;let x2=pos[j].x,y2=pos[j].y;
        if(a[j].sl&&nxt(j)>=0&&a[nxt(j)].k==='n'&&!inRow.has(nxt(j)))x2=x+4;
        if(x2-x1>6)ties+=slurP(x1,y1,x2,y2,ab);if(ab)top=Math.min(top,Math.min(y1,y2)-30);else bot=Math.max(bot,Math.max(y1,y2)+30)}}
    {const ids=[...inRow];if(ids.length){const f0=ids[0],l0=ids[ids.length-1];
      a.forEach((it,i)=>{if(!isNR(it)||!it.hs)return;let j=i;while(j<a.length&&!(isNR(a[j])&&a[j].he))j++;if(j>=a.length)j=i;
        if(j<f0||i>l0)return;const xa=inRow.has(i)?pos[i].x-8+(it.dy?26:0):RC+4,xb=inRow.has(j)?Math.max(xa+18,pos[j].x+pos[j].w-26):x+4;
        let lo=yOf(0);for(const k of ids)if(k>=i&&k<=j)lo=Math.max(lo,pos[k].bt);const yc=Math.max(yOf(0)+26,lo+14);
        ties+=wedge(xa,xb,yc,it.hs);bot=Math.max(bot,yc+12)})}}
    const lw=ri<rows.length-1?avail:Math.max(x,RC+80);
    html+=`<svg class="srow" viewBox="0 ${top} ${avail} ${bot-top}" width="${avail}" height="${bot-top}">${linesSVG(lw)}${CLEF?`<text class="clef" x="${CLEF.x.toFixed(1)}" y="${CLEF.y.toFixed(1)}" style="font-size:${CLEF.fs.toFixed(1)}px">\u{1D11E}</text>`:''}${s}${ties}</svg>`;
  });
  box.innerHTML=html;
  if(scroll){const t=box.querySelector('.cur,.ei.sel,.mkg.sel');if(t){const r=t.ownerSVGElement.getBoundingClientRect(),pt=$('.ipanel').getBoundingClientRect().top;if(r.bottom>pt-8)window.scrollBy({top:r.bottom-pt+24,behavior:'smooth'});else if(r.top<60)window.scrollBy({top:r.top-80,behavior:'smooth'})}}
  return ms;
}
function renderStatus(ms){
  const a=E.items[E.v],el=$('#eStat');let t;
  if(E.hp){el.innerHTML=`<span class="w">Keil «${E.hp.k==='<'?'&lt; lauter':'&gt; leiser'}» beginnt bei der markierten Note. Tippe jetzt im Notenbild die letzte Note unter dem Keil an – oder nochmals dieselbe Note.</span>`;return}
  if(E.sel>=0){const it=a[E.sel],k=ms.findIndex(m=>m.notes.includes(E.sel)||m.mk.includes(E.sel)),where=k>=0?ms[k].name:'';
    t=it.k==='n'?`Ausgewählt: ${it.key} · ${LENN[it.len]||fmt(it.len)+' Viertel'} · ${where}. Tippe einen Naturton oder Notenwert, um sie zu ändern.`:it.k==='r'?`Ausgewählt: Pause · ${LENN[it.len]||''} · ${where}. Ein Naturton macht daraus eine Note.`:`Ausgewählt: ${MKN[it.k]}${it.k==='m'?' '+it.n+'/'+it.d:''} · ${where}. «Löschen» entfernt es.`;
  }else if(!a.length)t=`Stimme ${E.v+1} ist noch leer. Wähle oben den Notenwert und tippe dann auf die Notenleiter. Die erste Note kommt in ${+E.meta.pick?'den Auftakt':'Takt 1'}.`;
  else{const m=ms[ms.length-1],k=ms.length-1;
    t=m.virt?`${m.name} beginnt · ${fmt(m.cap)} Viertel frei`:`Weiter in ${m.name} · noch ${fmt(m.cap-m.used)} Viertel frei`;
    t+=` · nächste Note: ${LENN[E.dur]}`;
  }
  const bad=ms.filter(m=>m.over).map(m=>m.name);
  el.innerHTML=esc(t)+(bad.length?` <span class="w">· ${esc(bad.join(', '))} ${bad.length===1?'ist':'sind'} zu lang</span>`:'');
}
function renderTabs(){const nv=E.meta.nv;$('#eTabs').hidden=nv<2;$('#eTabs').innerHTML=[...Array(nv).keys()].map(v=>{const n=E.items[v].filter(x=>x.k==='n').length;return `<button data-v="${v}" aria-pressed="${v===E.v}">Stimme ${v+1}${n?` · ${n} Noten`:''}</button>`}).join('')}
function renderEditAll(scroll){const ms=renderScore(scroll);renderStatus(ms);renderPal();renderTabs();markLadder();const d=document.querySelector('.txt');if(!d.open)$('#eTxt').value=itemsToText(E.items[E.v],E.meta.ts,+E.meta.pick||0)}
function renderEdit(){$('#eTitle').textContent=E.meta.title;$('#eSrc').textContent=E.meta.src||'';$('#eDel').textContent='Lied löschen';delArm=false;renderLadder();renderEditAll(false);$('#eTxt').value=itemsToText(E.items[E.v],E.meta.ts,+E.meta.pick||0);$('#eTxtMsg').textContent=''}
let delArm=false;

/* ---------- Score & Fortschritt ---------- */
function finishRun(){
  const idx=cur.ev.map((e,i)=>e.rest?-1:i).filter(i=>i>=0),cnt=idx.filter(i=>stats[i]&&stats[i].n>4);
  let sc=0,miss=[];
  if(idx.length&&cnt.length>=idx.length*.5){
    let hit=0;for(const i of cnt){if(stats[i].g/stats[i].n>=SC_HIT)hit++;else miss.push(i)}
    const acc=hit/cnt.length;sc=clamp(Math.round(10*Math.min(1,acc/SC_FULL)),1,10);
  }
  const mc={};for(const i of miss){const l=barLabel(cur.ev[i].t).replace('Takt ','');mc[l]=(mc[l]||0)+1}
  const weak=Object.entries(mc).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]).sort((a,b)=>(+a||0)-(+b||0));
  let rec=false,unlock=false,tk=null,ton=sc;
  if(pro&&sc){tk=tempoScore();if(tk)sc=clamp(Math.round((ton+tk.sc)/2),1,10)}
  if(sc){const p=progOf(song);
    if(pro){if(sc>(p.p[vSel]||0)){p.p[vSel]=sc;rec=true}}
    else{const was=(p.b[vSel]||0)>=10;if(sc>(p.b[vSel]||0)){p.b[vSel]=sc;rec=true}p.w[vSel]=weak;unlock=!was&&sc>=10}
    saveCfg();renderTogs();
  }
  showScore(sc,weak,rec,unlock,tk,ton);
}
function showScore(sc,weak,rec,unlock,tk,ton){
  const col=sc?scCol(sc):'var(--mut)';
  $('#scBody').innerHTML=`<div class="scTop">${song.nv>1?`<span class="vchip">${vSel+1}</span>`:''}${pro?'<span class="pchip">PRO</span>':''}</div>`+
    `<div class="scRing">${ring(sc/10,190,col,sc?sc:'–',sc?'/ 10':'')}</div>`+
    (sc?`<div class="scBar">${[1,2,3,4,5,6,7,8,9,10].map(k=>`<i style="background:${k<=sc?scCol(sc):'var(--fill2)'}"></i>`).join('')}</div>`:`<p class="scNo">🎤 ?</p>`)+
    (pro&&sc?`<p class="scTk"><span style="background:${scCol(ton)};color:${scInk(ton)}">♪ ${ton}</span>${tk?`<span style="background:${scCol(tk.sc)};color:${scInk(tk.sc)}">${QN} ${tk.sc}</span><span class="scBpm">${QN} ${tk.bpm} <small>/ ${tk.goal}</small></span>`:`<span class="scBpm">${QN} ?</span>`}</p>`:'')+
    (rec&&sc?`<p class="scRec">★ ${pro?'Pro-':''}Rekord</p>`:'')+(unlock?`<p class="scRec">★ PRO</p>`:'')+
    (sc&&sc<10&&weak.length&&!pro?`<p class="scWk">${weak.map(w=>`<span>${esc(w)}</span>`).join('')}</p>`:'');
  openModal('sc');
}
function openProg(id){
  const s=getSong(id);if(!s)return;const p=set.prog[id]||{b:[0,0,0,0],w:[[],[],[],[]],p:[0,0,0,0]},pc=pctOf(s),col=pc>=100?'#0b7a33':pc>0?scCol(Math.max(1,Math.round(pc/10))):'var(--mut)';
  $('#prT').textContent=s.title;
  $('#prBody').innerHTML=`<div class="scRing">${ring(pc/100,150,col,pc+'<tspan style="font-size:.5em"> %</tspan>','')}</div>`+
    `<div class="pvs">${[...Array(s.nv).keys()].map(v=>{const b=p.b[v]||0,c=b?scCol(b):'var(--fill2)',w=(p.w[v]||[]);return `<div class="pv"><span class="vchip">${v+1}</span><div class="pvb"><div class="scBar">${[1,2,3,4,5,6,7,8,9,10].map(k=>`<i style="background:${k<=b?c:'var(--fill2)'}"></i>`).join('')}</div>${b&&b<10&&w.length?`<div class="scWk sm">${w.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`:''}</div><b class="pvn" style="color:${b?c:'var(--mut)'}">${b||'–'}</b>${b>=10?`<span class="pchip">PRO${p.p[v]?' '+p.p[v]:''}</span>`:''}</div>`}).join('')}</div>`;
  openModal('pr');
}
$('#scAgain').onclick=()=>{closeModal();halt();st.T=0;startPlay(true)};
$('#scHome').onclick=()=>{closeModal();go('')};
$('#prClose').onclick=closeModal;

/* ---------- Ereignisse ---------- */
$('#homeBtn').onclick=()=>go('');
$('#cards').addEventListener('keydown',e=>{const nf=e.target.closest('[data-info]');if(nf&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();openInfo(nf.dataset.info);return}const fv=e.target.closest('[data-fav]');if(fv&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();togFav(fv.dataset.fav);return}const pg=e.target.closest('[data-prog]');if(pg&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();openProg(pg.dataset.prog)}},true);
$('#q').oninput=renderLib;$('#qClr').onclick=()=>{$('#q').value='';renderLib();$('#q').focus()};
$('#sort').onchange=()=>{set.sort=$('#sort').value;saveCfg();renderLib()};
$('#backBtn').onclick=()=>go('');
const togFav=id=>{if(set.fav[id])delete set.fav[id];else set.fav[id]=1;saveCfg();renderLib()};
function openInfo(id){const s=getSong(id);if(!s)return;let p=null;try{p=prep(s,voicesOf(s)[0]||0)}catch(_){}
  const nn=p?p.ev.filter(e=>!e.rest).length:0,R=(ic,v)=>`<div class="ir"><span class="ii">${ic}</span><b>${v}</b></div>`;
  $('#prT').textContent=s.title;$('#prBody').innerHTML=`<div class="inf2">`+(s.src?R('✎',esc(s.src)):'')+(s.ad?R('📅',fmtD(s.ad)):'')+R('👥',`${s.nv} ${s.nv===1?'Stimme':'Stimmen'}`)+R(QN,Math.round(s.bpm*BF))+R('𝄞',s.ts+(+s.pick?' · Auftakt':''))+(p?R('▥',`${p.wmax} Takte`):'')+(nn?R('♪',`${nn} Noten`):'')+R('▮',LVN[s.lvl]||'')+`</div>`;openModal('pr')}
$('#cards').onclick=e=>{const nf=e.target.closest('[data-info]');if(nf){openInfo(nf.dataset.info);return}const fv=e.target.closest('[data-fav]');if(fv){togFav(fv.dataset.fav);return}const pg=e.target.closest('[data-prog]');if(pg){openProg(pg.dataset.prog);return}const b=e.target.closest('.card');if(!b)return;if(b.id==='newBtn'){openWiz(null,'new');return}openSong(b.dataset.id)};
$('#playBtn').onclick=togglePlay;$('#rstBtn').onclick=restartSong;
$('#rewBtn').onclick=()=>{halt();st.full=false;st.T=0;updPlayBtn();drawPos(true)};
$('#tempo').oninput=()=>{$('#pct').textContent=$('#tempo').value+' %';paintR($('#tempo'))};
const stepTempo=d=>{const t=$('#tempo');t.value=clamp(+t.value+d,40,150);paintR(t);t.onchange()};
$('#tMinus').onclick=()=>stepTempo(-5);$('#tPlus').onclick=()=>stepTempo(5);
$('#tempo').onchange=()=>{const T=st.playing?Math.max(0,curT()):st.T,v=+$('#tempo').value;if(v===100)delete set.pct[song.id];else set.pct[song.id]=v;saveCfg();$('#pct').textContent=v+' %';if(st.playing){halt();st.T=T;startPlay(false)}else{curIdx=-2;drawPos(true)}};
$('#voices').onclick=e=>{const b=e.target.closest('[data-v]');if(!b||b.disabled)return;set.voice[song.id]=+b.dataset.v;saveCfg();loadSong(song.id)};
$('#togs').onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;const k=b.dataset.k;if(k==='pro'){if(!proOK()){b.classList.remove('shake');void b.offsetWidth;b.classList.add('shake');return}pro=!pro;renderTogs();updHz();restart();return}if(pro)return;set.tog[k]=!set.tog[k];saveCfg();renderTogs();if(k!=='back')restart()};
$('#orbW').onclick=()=>{ensureCtx();if(micState!=='on'){micState='off';startMic()}};
$('#editBtn').onclick=()=>{E.v=vSel;if(!isSaved(song.id)){const c=clean(Object.assign({},song,{up:Date.now()}));upsert(c);persistMine(true)}go('noten-'+song.id)};
$('#emptyB').onclick=()=>openSong(song.id);
$('#tuneSel').onchange=()=>{set.tune=$('#tuneSel').value;saveCfg()};
$('#fine').oninput=()=>{set.fine=+$('#fine').value;paintR($('#fine'));$('#fineL').textContent=(set.fine>0?'+':set.fine<0?'−':'±')+Math.abs(set.fine)+' Cent'};
$('#fine').onchange=saveCfg;
$('#xferBtn').onclick=()=>{$('#xTxt').value=JSON.stringify(MINE.map(({id,title,src,lvl,ts,bpm,pick,nv,voices,up,ad})=>({id,title,src,lvl,ts,bpm,pick,nv,voices,up,ad})));$('#xMsg').textContent='';openModal('xf')};
$('#modal').onclick=e=>{if(e.target.id==='modal'||e.target.closest('[data-close]'))closeModal()};
$('#pWiz').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!b.dataset)return;const d=b.dataset;
  if(d.ts)WZ.ts=d.ts;else if(d.pk!=null)WZ.pk=+d.pk;else if(d.nv)WZ.nv=+d.nv;else if(d.lvl)WZ.lvl=+d.lvl;else return;renderWiz()});
$('#wBpm').oninput=()=>{WZ.bpm=+$('#wBpm').value;paintR($('#wBpm'));$('#wBpmL').innerHTML=`${QN} = ${WZ.bpm}`};
$('#wGo').onclick=wizGo;
$('#eBack').onclick=()=>{saveEdit(true);const s=getSong(E.id);go(s&&voicesOf(s).length?'lied-'+E.id:'')};
$('#eDone').onclick=()=>{saveEdit(true);const s=getSong(E.id);if(s&&voicesOf(s).length){set.voice[E.id]=E.v;saveCfg();ensureCtx();go('lied-'+E.id)}else{$('#eStat').innerHTML='<span class="w">Trag zuerst ein paar Noten ein.</span>'}};
$('#eSet').onclick=()=>openWiz(Object.assign({id:E.id},E.meta),'set');
$('#eTabs').onclick=e=>{const b=e.target.closest('[data-v]');if(!b)return;E.v=+b.dataset.v;E.sel=-1;document.querySelector('.txt').open=false;renderEditAll(false)};
$('#score').onclick=e=>{const g=e.target.closest('[data-i]');if(E.hp){const a=E.items[E.v];if(g&&isNR(a[+g.dataset.i])){let s0=E.hp.a,e0=+g.dataset.i;if(e0<s0)[s0,e0]=[e0,s0];snap();a[s0].hs=E.hp.k;a[e0].he=true;commit()}else{E.hp=null;renderEditAll(false)}return}E.sel=g?+g.dataset.i:-1;renderEditAll(false)};
$('#ladder').onclick=e=>{const g=e.target.closest('[data-k]');if(g)addNote(g.dataset.k)};
$('#ladder').onkeydown=e=>{const g=e.target.closest('[data-k]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();addNote(g.dataset.k)}};
$('#pal').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.d){setDur(+b.dataset.d);return}
  ({rest:()=>addNote(null),dot:toggleDot,fe:()=>modify(it=>{it.fe=!it.fe}),ti:()=>modify(it=>{if(it.k==='n'){it.ti=!it.ti;if(it.ti)it.sl=false}}),sl:()=>modify(it=>{if(it.k==='n'){it.sl=!it.sl;if(it.sl)it.ti=false}}),nb:()=>modify(it=>{if(it.k==='n')it.nb=!it.nb}),br:()=>modify(it=>{it.br=!it.br}),del:delItem,undo})[b.dataset.a]?.()};
$('#pal2').onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if(b.disabled)return;if(b.dataset.a==='hc'||b.dataset.a==='hd'){const k=b.dataset.a==='hc'?'<':'>',a=E.items[E.v],i=tgtIdx();if(i<0)return;if(E.hp&&E.hp.k===k){E.hp=null;renderEditAll(false);return}if(a[i].hs===k){snap();delete a[i].hs;let j=i;while(j<a.length&&!(isNR(a[j])&&a[j].he))j++;if(j<a.length)delete a[j].he;commit();return}E.hp={k,a:i};renderEditAll(false);return}if(b.dataset.a==='more'){E.more=!E.more;$('.ipanel').classList.toggle('more',E.more);renderPal();return}if(b.dataset.dy){const d=b.dataset.dy;modify(it=>{it.dy=it.dy===d?undefined:d});return}if(b.dataset.m)addMarker({k:b.dataset.m});else if(b.dataset.a==='del')delItem();else if(b.dataset.a==='undo')undo();else if(b.dataset.a==='ins')insertBefore();else if(b.dataset.a==='desel'){E.sel=-1;renderEditAll(true)}};
$('#pal2').onchange=e=>{const v=e.target.id==='mSel'&&e.target.value;if(!v)return;if(v.startsWith('m:')){const [n,d]=v.slice(2).split('/').map(Number);addMarker({k:'m',n,d})}else addMarker({k:v})};
$('#eTxtApply').onclick=()=>{const r=textToItems($('#eTxt').value);if(r.errs.length){$('#eTxtMsg').innerHTML=`<span class="e">Nicht verstanden: ${esc(r.errs.slice(0,6).join(', '))}</span>`;return}snap();E.items[E.v]=r.items;E.sel=-1;$('#eTxtMsg').innerHTML='<span class="ok">Übernommen.</span>';commit()};
$('#eDel').onclick=()=>{if(!delArm){delArm=true;$('#eDel').textContent='Wirklich löschen? Nochmals tippen.';return}MINE=MINE.filter(x=>x.id!==E.id);persistMine(true);E.id=null;go('')};
$('#xCopy').onclick=()=>{const t=$('#xTxt');navigator.clipboard.writeText(t.value).then(()=>{$('#xMsg').innerHTML='<span class="ok">Kopiert.</span>'}).catch(()=>{t.select();$('#xMsg').innerHTML='<span class="w">Text ist markiert – mit Ctrl+C bzw. Cmd+C kopieren.</span>'})};
$('#xIn').onclick=()=>{
  try{const v=JSON.parse($('#xTxt').value);if(!Array.isArray(v))throw 0;let n=0;
    for(const x of v){if(!x||!x.id)continue;const s=clean(x);s.up=Date.now();upsert(s);n++}
    persistMine(true);renderLib();$('#xMsg').innerHTML=`<span class="ok">${n} Lieder eingelesen.</span>`;
  }catch(e){$('#xMsg').innerHTML='<span class="e">Das ist kein gültiger Lieder-Text.</span>'}
};
const staff=$('#staff');let drag=null;
staff.addEventListener('pointerdown',e=>{if(!cur||!cur.ev.length||e.button||e.target.closest('button'))return;if(st.playing)pause();drag={x:e.clientX,b:beatAt(st.T),moved:false};try{staff.setPointerCapture(e.pointerId)}catch(_){}});
staff.addEventListener('pointermove',e=>{if(!drag)return;const dx=(e.clientX-drag.x)/SK;if(Math.abs(dx)>4)drag.moved=true;if(drag.moved){st.full=false;st.T=timeAt(clamp(drag.b-dx/cur.ppb,0,cur.beats-1e-6));updPlayBtn()}});
const endDrag=e=>{if(!drag)return;
  if(!drag.moved&&e.type==='pointerup'){const r=staff.getBoundingClientRect(),b=beatAt(st.T)+((e.clientX-r.left)/SK-PX)/cur.ppb;let best=0,bd=1e9;cur.ev.forEach((v,i)=>{const d=Math.abs(v.beat-b);if(!v.rest&&d<bd){bd=d;best=i}});st.full=false;st.T=cur.ev[best].t;updPlayBtn()}
  drag=null};
staff.addEventListener('pointerup',endDrag);staff.addEventListener('pointercancel',endDrag);
document.addEventListener('pointerdown',()=>{if(ctx&&ctx.state==='suspended')ctx.resume().catch(()=>{})},true);
document.addEventListener('keydown',e=>{
  if($('#modal').classList.contains('open')){if(e.key==='Escape')closeModal();return}
  const tag=e.target.tagName;
  if(view==='edit'){
    if(/INPUT|TEXTAREA|SELECT/.test(tag))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return}
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const a=E.items[E.v],K={'1':4,'2':2,'4':1,'8':.5,'6':.25};
    if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();delItem()}
    else if(e.key==='Escape'){E.sel=-1;E.hp=null;renderEditAll(false)}
    else if(e.key==='ArrowLeft'&&a.length){e.preventDefault();E.sel=E.sel<0?a.length-1:Math.max(0,E.sel-1);renderEditAll(true)}
    else if(e.key==='ArrowRight'&&E.sel>=0){e.preventDefault();E.sel=E.sel+1>=a.length?-1:E.sel+1;renderEditAll(true)}
    else if(K[e.key]&&tag!=='BUTTON'){setDur(K[e.key])}
    else if(e.key==='.'){toggleDot()}
    return;
  }
  if(view!=='song'||/INPUT|TEXTAREA|SELECT|BUTTON/.test(tag))return;
  if(e.code==='Space'){e.preventDefault();togglePlay()}
  else if((e.key==='ArrowRight'||e.key==='ArrowLeft')&&!st.playing&&cur.ev.length){e.preventDefault();let i=idxAt(st.T);if(i<0)i=st.T>=cur.tt?cur.ev.length:0;i=clamp(i+(e.key==='ArrowRight'?1:-1),0,cur.ev.length-1);st.full=false;st.T=cur.ev[i].t;updPlayBtn()}
});

/* ---------- Start ---------- */
function frame(now){
  if(view==='song'&&cur){
    if(st.playing){st.T=curT();if(st.T>=cur.tt){if(curIdx>=0)paintDot(curIdx);halt();st.T=cur.tt;updPlayBtn();lastT=null;if(st.full){st.full=false;finishRun()}}}
    drawPos(false);tunerTick(now);
  }
  requestAnimationFrame(frame);
}
buildEw();
$('#tuneSel').innerHTML=Object.entries(TUNE).map(([k,v])=>`<option value="${k}"${k===set.tune?' selected':''}>${v[1]}</option>`).join('');
$('#fine').value=set.fine;paintR($('#fine'));$('#fineL').textContent=(set.fine>0?'+':set.fine<0?'−':'±')+Math.abs(set.fine)+' Cent';
CLEF=measureClef();
route();
let scoreW=0;
let lastSH=0;new ResizeObserver(()=>{if(view==='song'&&cur&&(Math.abs(staff.clientWidth/SK-W)>1||Math.abs(staff.clientHeight-lastSH)>1)){lastSH=staff.clientHeight;renderStaff()}}).observe(staff);
new ResizeObserver(()=>{const w=$('#score').clientWidth;if(view==='edit'&&E.meta&&Math.abs(w-scoreW)>1){scoreW=w;renderEditAll(false)}}).observe($('#score'));
new ResizeObserver(()=>{const w=$('#ladder').clientWidth;if(view==='edit'&&w&&Math.abs(w-ladW)>1)renderLadder()}).observe($('#ladder'));
if(document.fonts&&document.fonts.load)document.fonts.load('100px "Noto Music"','\u{1D11E}').then(()=>{const c=measureClef();if(c){CLEF=c;if(view==='song')renderStaff();if(view==='edit'){renderLadder();renderEditAll(false)}}}).catch(()=>{});
requestAnimationFrame(frame);
initDb();

/* ---------- App: Offline & Hintergrund ---------- */
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(st.playing)pause();if(view==='song')stopMic()}else if(view==='song'&&micState!=='blocked'){micState='off';startMic()}});
if('serviceWorker' in navigator&&location.protocol!=='file:')window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
