const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],au=$('#au');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmt=s=>isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
let st={theme:'oled',accent:'#06b6d4',fx:!/iP(hone|ad)/.test(navigator.userAgent),eq:[0,0,0],fav:[],hist:[],pl:{},lyr:{}};
try{Object.assign(st,JSON.parse(localStorage.turq||'{}'))}catch{}
const save=()=>{try{localStorage.turq=JSON.stringify(st)}catch{}};
let db,songs=[],queue=[],cur=null,url,art,shuf=false,loop=0,timer,ctx,an,bands=[];
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('turquesa',1);r.onupgradeneeded=()=>{r.result.createObjectStore('m',{keyPath:'id'});r.result.createObjectStore('f')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const req=(s,fn,mode='readonly')=>new Promise((ok,no)=>{const t=db.transaction(s,mode),r=fn(t.objectStore(s));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)});

async function id3(f){const o={};try{const h=new Uint8Array(await f.slice(0,10).arrayBuffer());if(String.fromCharCode(...h.slice(0,3))!='ID3'||h[3]<3)return o;
 const syn=a=>a.reduce((n,x)=>n*128+x,0),len=syn(h.slice(6,10)),b=new Uint8Array(await f.slice(10,10+len).arrayBuffer());
 for(let p=0;p+10<b.length;){const k=String.fromCharCode(...b.slice(p,p+4)),x=b.slice(p+4,p+8),n=h[3]==4?syn(x):x.reduce((a,c)=>a*256+c,0);if(!n||!/^\w{4}$/.test(k))break;const d=b.slice(p+10,p+10+n);p+=10+n;
  const name={TIT2:'title',TPE1:'artist',TALB:'album'}[k];
  if(name)o[name]=new TextDecoder(['latin1','utf-16','utf-16be','utf-8'][d[0]]).decode(d.slice(1)).replace(/\0/g,'');
  if(k=='APIC'){let i=d.indexOf(0,1);const type=new TextDecoder().decode(d.slice(1,i));i+=2;if(d[0]==1||d[0]==2){while(i+1<d.length&&(d[i]||d[i+1]))i+=2;i+=2}else i=d.indexOf(0,i)+1;o.pic=new Blob([d.slice(i)],{type})}
 }}catch{}return o}

async function add(list){const fs=[...list].filter(f=>/\.(mp3|m4a|ogg|wav|flac)$/i.test(f.name));let n=0,bad=0;
 for(const f of fs){const id=f.name+'|'+f.size,parts=f.name.replace(/\.\w+$/,'').split(' - '),t=await id3(f);
  const m={id,title:t.title||parts.pop(),artist:t.artist||parts[0]||'Artista desconocido',album:t.album||'Sin álbum',folder:(f.webkitRelativePath||'').split('/').slice(0,-1).join('/')||'Sueltas',pic:t.pic,added:Date.now()};
  try{await req('f',s=>s.put(f,id),'readwrite');await req('m',s=>s.put(m),'readwrite');songs=songs.filter(s=>s.id!=id).concat(m);$('#msg').textContent=`Guardando ${++n} de ${fs.length}`}catch{bad++}}
 $('#msg').textContent=`${n} canciones guardadas`+(bad?`. ${bad} no caben: libera espacio`:'');navigator.storage?.persist?.();draw()}

const row=(s,pl)=>`<div class="t" data-id="${esc(s.id)}"><button class="n ${s.id==cur?.id?'on':''}" data-a="play">${esc(s.title)}<small>${esc(s.artist)}</small></button><button data-a="fav" aria-label="Favorita">${st.fav.includes(s.id)?'★':'☆'}</button>${pl!=null?`<button data-a="out" data-p="${esc(pl)}" aria-label="Quitar de la lista">−</button>`:`<button data-a="add" aria-label="Añadir a lista">＋</button><button data-a="del" aria-label="Borrar">🗑</button>`}</div>`;
const byIds=ids=>ids.map(i=>songs.find(s=>s.id==i)).filter(Boolean);
function draw(){const q=$('#q').value.toLowerCase(),f=$('#filter').value,g=$('#group').value,open=new Set($$('main details[data-g][open]').map(d=>d.dataset.g));
 let l=songs.filter(s=>(s.title+s.artist+s.album).toLowerCase().includes(q));
 if(f=='fav')l=l.filter(s=>st.fav.includes(s.id));if(f=='rec')l=l.sort((a,b)=>b.added-a.added).slice(0,30);
 const gs={};l.forEach(s=>(gs[s[g]]??=[]).push(s));
 const box=(k,n,h)=>`<details data-g="${esc(k)}" ${open.has(k)||q?'open':''}><summary>${esc(n)}</summary>${h}</details>`;
 $('#lib').innerHTML=Object.keys(gs).sort().map(k=>box(k,`${k} (${gs[k].length})`,gs[k].map(s=>row(s)).join(''))).join('')||'<p>No hay canciones aquí. Añade música desde Inicio.</p>';
 $('#pls').innerHTML=Object.entries(st.pl).map(([n,ids])=>box('pl:'+n,`${n} (${ids.length})`,byIds(ids).map(s=>row(s,n)).join('')+`<button data-a="rmpl" data-p="${esc(n)}">Borrar lista</button>`)).join('');
 $('#hist').innerHTML=byIds(st.hist).map(s=>row(s)).join('')||'<p>Aún no has escuchado nada.</p>'}

function fx(){if(!st.fx)return;if(ctx)return ctx.resume();ctx=new AudioContext();let node=ctx.createMediaElementSource(au);
 bands=[['lowshelf',200],['peaking',1000],['highshelf',4000]].map(([type,fr],i)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=fr;b.gain.value=st.eq[i];node.connect(b);node=b;return b});
 an=ctx.createAnalyser();an.fftSize=64;node.connect(an);an.connect(ctx.destination)}
async function load(id){const s=songs.find(x=>x.id==id);if(!s)return;const file=await req('f',o=>o.get(id));cur=s;URL.revokeObjectURL(url);URL.revokeObjectURL(art);au.src=url=URL.createObjectURL(file);au.playbackRate=au.defaultPlaybackRate=+$('#rate').value;
 art=s.pic?URL.createObjectURL(s.pic):null;$('#cover').src=art||'icon.svg';$('#now').textContent=`${s.title}, de ${s.artist}`;$('#lyr').value=st.lyr[id]||'';
 st.hist=[id,...st.hist.filter(x=>x!=id)].slice(0,30);save();
 if('mediaSession'in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:s.title,artist:s.artist,album:s.album,artwork:[art?{src:art,type:s.pic.type}:{src:'icon-512.png',sizes:'512x512',type:'image/png'}]});
 play();draw()}
function play(){fx();au.play().catch(()=>$('#msg').textContent='Este navegador no puede reproducir ese archivo.')}
const toggle=()=>cur?(au.paused?play():au.pause()):songs[0]&&(queue=songs.map(s=>s.id),load(queue[0]));
function step(d,auto){if(!queue.length)return;let i=queue.indexOf(cur?.id);
 if(shuf&&queue.length>1){let j;do j=Math.random()*queue.length|0;while(j==i);i=j}else{i+=d;if(auto&&!loop&&i>=queue.length)return;i=(i+queue.length)%queue.length}load(queue[i])}
const pos=()=>{if(isFinite(au.duration))try{navigator.mediaSession?.setPositionState({duration:au.duration,position:au.currentTime,playbackRate:au.playbackRate})}catch{}};
au.onplay=au.onpause=()=>{$('#play').textContent=au.paused?'▶':'⏸';if(navigator.mediaSession)navigator.mediaSession.playbackState=au.paused?'paused':'playing';pos()};
au.onended=()=>loop==2?play():step(1,true);au.onloadedmetadata=au.onseeked=au.onratechange=pos;
au.ontimeupdate=()=>{$('#cur').textContent=fmt(au.currentTime);$('#dur').textContent=fmt(au.duration);$('#seek').value=au.currentTime/au.duration*100||0};
const acts={play,pause:()=>au.pause(),previoustrack:()=>step(-1),nexttrack:()=>step(1),stop:()=>au.pause(),seekto:e=>au.currentTime=e.seekTime,seekbackward:e=>au.currentTime-=e.seekOffset||10,seekforward:e=>au.currentTime+=e.seekOffset||10};
for(const[k,v]of Object.entries(acts))try{navigator.mediaSession.setActionHandler(k,v)}catch{}

document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.v){$$('main section').forEach(s=>s.hidden=s.id!=b.dataset.v);$$('nav button').forEach(x=>x.classList.toggle('on',x==b));return}
 const a=b.dataset.a,p=b.dataset.p,id=b.closest('.t')?.dataset.id;if(!a)return;
 if(a=='play'){queue=$$('.t').filter(t=>t.parentElement==b.closest('.t').parentElement).map(t=>t.dataset.id);if(b.closest('#lib'))queue=$$('#lib .t').map(t=>t.dataset.id);return load(id)}
 if(a=='fav')st.fav=st.fav.includes(id)?st.fav.filter(x=>x!=id):[...st.fav,id];
 if(a=='add'){const n=prompt('¿A qué lista? '+Object.keys(st.pl).join(', '))?.trim();if(n)st.pl[n]=[...new Set([...(Object.hasOwn(st.pl,n)?st.pl[n]:[]),id])]}
 if(a=='out')st.pl[p]=st.pl[p].filter(x=>x!=id);
 if(a=='rmpl'&&confirm('¿Borrar la lista?'))delete st.pl[p];
 if(a=='del'&&confirm('¿Borrar la canción de este dispositivo?')){await req('f',s=>s.delete(id),'readwrite');await req('m',s=>s.delete(id),'readwrite');songs=songs.filter(s=>s.id!=id);queue=queue.filter(x=>x!=id)}
 save();draw()});
$('#play').onclick=toggle;$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
$('#shuf').onclick=e=>e.target.classList.toggle('on',shuf=!shuf);
$('#loop').onclick=e=>{loop=(loop+1)%3;e.target.textContent='Bucle: '+['no','lista','una'][loop]};
$('#more').onclick=()=>$('#extra').hidden=!$('#extra').hidden;
$('#seek').oninput=e=>au.currentTime=e.target.value/100*au.duration||0;
$('#vol').oninput=e=>au.volume=e.target.value;$('#rate').onchange=e=>au.playbackRate=au.defaultPlaybackRate=+e.target.value;
$('#files').onchange=$('#dir').onchange=e=>add(e.target.files);
$('#q').oninput=$('#filter').onchange=$('#group').onchange=draw;
$('#nl').onclick=()=>{const n=$('#ln').value.trim();if(n&&!Object.hasOwn(st.pl,n))st.pl[n]=[];$('#ln').value='';save();draw()};
$('#lyr').oninput=e=>{if(cur){st.lyr[cur.id]=e.target.value;save()}};
function theme(){document.documentElement.dataset.t=$('#theme').value=st.theme;document.documentElement.style.setProperty('--ac',st.accent);const[r,g,b]=st.accent.slice(1).match(/../g).map(x=>(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)(parseInt(x,16)/255));document.documentElement.style.setProperty('--on',.2126*r+.7152*g+.0722*b>.18?'#000':'#fff');$('#accent').value=st.accent;$('meta[name=theme-color]').content=getComputedStyle(document.body).backgroundColor}
$('#theme').onchange=e=>{st.theme=e.target.value;save();theme()};$('#accent').oninput=e=>{st.accent=e.target.value;save();theme()};
$('#fx').checked=st.fx;$('#fx').onchange=e=>{st.fx=e.target.checked;save();location.reload()};
$$('.eq').forEach((r,i)=>{r.value=st.eq[i];r.oninput=()=>{st.eq[i]=+r.value;if(bands[i])bands[i].gain.value=r.value;save()}});
$('#sleep').onchange=e=>{clearTimeout(timer);const end=Date.now()+e.target.value*6e4;if(+e.target.value){const tick=()=>{if(Date.now()>=end){au.pause();e.target.value=0}else timer=setTimeout(tick,1000)};tick()}};
$('#exp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({...st,songs:songs.map(({pic,...s})=>s)})],{type:'application/json'}));a.download='reproductor-de-musica-biblioteca.json';a.click()};
$('#imp').onchange=async e=>{try{const d=JSON.parse(await e.target.files[0].text());for(const k of['fav','hist'])if(Array.isArray(d[k]))st[k]=[...new Set([...st[k],...d[k]])];for(const k of['pl','lyr'])Object.assign(st[k],d[k]);save();draw();$('#msg').textContent='Biblioteca importada';alert('Biblioteca importada')}catch{alert('Ese archivo no es una exportación válida.')}};
let hue=0;(function anim(t){const s=document.documentElement.style;if(!au.paused&&!matchMedia('(prefers-reduced-motion:reduce)').matches){let l=.25+Math.sin(t/900)*.15;if(an){const d=new Uint8Array(an.frequencyBinCount);an.getByteFrequencyData(d);l=d.reduce((a,b)=>a+b,0)/d.length/255}hue=Math.sin(t/4000)*40+l*40;s.setProperty('--h',hue);s.setProperty('--l',l)}requestAnimationFrame(anim)})(0);
let ip;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ip=e;$('#install').hidden=false});$('#install').onclick=()=>ip.prompt();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
theme();open().then(async d=>{db=d;songs=await req('m',s=>s.getAll());draw()}).catch(()=>$('#msg').textContent='No se pudo abrir el almacenamiento. Prueba fuera del modo privado.');
