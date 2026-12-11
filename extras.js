/* =====================================================================
   ส่วนเสริมของสไลด์: data.json, คีย์ลัด, ป๊อปอัปเพลง/เอฟเฟกต์, หน้าบทลงโทษ, กล้องมือถือ
   โหลดก่อนสคริปต์หลักใน index.html
   ===================================================================== */

/* ---------- data.json ---------- */
const GROUPS=['2','3','4','5','6'];
const ACTIONS={next:'สไลด์ถัดไป',prev:'สไลด์ก่อนหน้า',fullscreen:'เต็มจอ',settings:'เปิดหน้าตั้งค่า',stop:'หยุดเพลงและเอฟเฟกต์ทั้งหมด',random:'สุ่มท่า (หน้าบทลงโทษ)',shoot:'ถ่ายรูป / ถ่ายใหม่ (หน้าบทลงโทษ)'};
const DEF_KEYS={next:'ArrowRight',prev:'ArrowLeft',fullscreen:'KeyF',settings:'KeyP',stop:'KeyX',random:'KeyR',shoot:'Space'};
const EFFECTS={'':'ไม่มี',confetti:'พลุกระดาษ',flash:'จอวาบ'};
const SAVE='gi-data';
let DATA=normData({}), baseText='';

function normData(d){
  d=d&&typeof d==='object'?d:{};
  const str=v=>typeof v==='string'?v:'', list=v=>(Array.isArray(v)?v:typeof v==='string'?[v]:[]);
  const keys={};for(const k in DEF_KEYS)keys[k]=d.keys&&typeof d.keys[k]==='string'?d.keys[k]:DEF_KEYS[k];
  const poses={};for(const g of GROUPS)poses[g]=list(d.poses&&d.poses[g]).filter(x=>typeof x==='string');
  return {keys,
    popups:list(d.popups).filter(p=>p&&typeof p==='object').map(p=>({name:str(p.name),key:str(p.key),sound:str(p.sound),image:str(p.image),effect:p.effect in EFFECTS?p.effect:'',
      volume:p.volume>=0&&p.volume<=1?+p.volume:1,seconds:p.seconds>=0?+p.seconds:4,loop:!!p.loop})),
    songs:list(d.songs).map(x=>typeof x==='string'?{name:x.split('/').pop(),file:x}:x).filter(x=>x&&typeof x.file==='string').map(x=>({name:str(x.name)||x.file,file:x.file})),
    images:list(d.images).filter(x=>typeof x==='string'),
    poses};
}
async function loadData(){
  let text=null,saved=null;
  try{const r=await fetch('data.json',{cache:'no-store'});if(r.ok)text=await r.text()}catch(e){}
  try{saved=JSON.parse(localStorage.getItem(SAVE)||'null')}catch(e){}
  baseText=text||'';
  // ค่าที่แก้ในเครื่องนี้ใช้ได้จนกว่าไฟล์ data.json จะเปลี่ยน แล้วไฟล์จะชนะเสมอ
  if(saved&&saved.data&&(text===null||saved.base===text))DATA=normData(saved.data);
  else if(text!==null){try{DATA=normData(JSON.parse(text))}catch(e){toast('ไฟล์ data.json เสีย ใช้ค่าเริ่มต้นแทน')}}
  tellKeys();
}
function saveData(){try{localStorage.setItem(SAVE,JSON.stringify({base:baseText,data:DATA}));return true}catch(e){return false}}
function filePath(p){p=p.trim().replace(/\\/g,'/');return /^(https?:|blob:|data:)/.test(p)?p:p.split('/').map(encodeURIComponent).join('/')}

/* ---------- คีย์ลัด ---------- */
function comboOf(e){const c=e.code||e.key;return (e.ctrlKey||e.metaKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+c}
function comboLabel(k){
  if(!k)return 'ยังไม่ตั้ง';
  return k.split('+').map(x=>({ArrowRight:'→',ArrowLeft:'←',ArrowUp:'↑',ArrowDown:'↓',Space:'Space'}[x]||x.replace(/^Key|^Digit/,'').replace(/^Numpad/,'Num '))).join(' + ');
}
function tellKeys(){
  const K=DATA.keys, deckKeys=[K.next,K.prev,'PageDown','PageUp',K.fullscreen,K.settings,K.stop,...DATA.popups.map(p=>p.key)].filter(Boolean);
  for(const s of S)if(s.frame&&s.frame.contentWindow)s.frame.contentWindow.postMessage({deckKeys},'*');
}
// คืนค่า true ถ้าปุ่มนี้มีหน้าที่
function deckKey(k,repeat){
  const K=DATA.keys,s=S[cur];
  if(!k||setDlg.open)return false;
  if(k===K.next||k==='PageDown'){next();return true}
  if(k===K.prev||k==='PageUp'){prev();return true}
  if(s.c.punish){
    if(k===K.random){if(!repeat)drawPose();return true}
    if(k===K.shoot&&s.at===1){if(!repeat)shoot();return true}
  }
  const x=s.steps[s.at];
  if(k==='Space'&&x&&x.video){if(!repeat){if(x.el.paused)x.el.play().catch(()=>{});else x.el.pause()}return true}
  const todo=k===K.fullscreen?()=>fs(!document.fullscreenElement):k===K.settings?openSettings:k===K.stop?stopAll:null;
  if(todo){if(!repeat)todo();return true}
  const p=DATA.popups.find(p=>p.key===k);
  if(p){if(!repeat)playPopup(p);return true}
  return false;
}

/* ---------- ป๊อปอัป เพลงและเอฟเฟกต์ ---------- */
const popBox=document.createElement('div');popBox.id='pop';document.body.append(popBox);
const live=new Map();
const isVid=f=>/\.(mp4|webm|mov|m4v)$/i.test(f);
function playPopup(p){
  if(live.has(p)){stopPopup(p);return}   // กดซ้ำ = หยุด
  const x={parts:0};live.set(p,x);
  const done=()=>{if(--x.parts<=0&&live.get(p)===x)stopPopup(p)};
  const hide=()=>{if(x.el){x.el.remove();x.el=null;clearTimeout(x.t);done()}};
  if(p.sound){
    x.parts++;const a=x.audio=new Audio(filePath(p.sound));a.volume=p.volume;a.loop=p.loop;
    let over=false;const end=()=>{if(over||x.stopped)return;over=true;if(!p.seconds)hide();done()};
    const bad=()=>{if(!over&&!x.stopped)toast('เล่นเสียงไม่ได้: '+p.sound);end()};
    a.addEventListener('ended',end);a.addEventListener('error',bad);a.play().catch(bad);
  }
  if(p.image){
    x.parts++;const el=x.el=document.createElement(isVid(p.image)?'video':'img');el.src=filePath(p.image);
    if(el.tagName==='VIDEO'){el.playsInline=true;el.volume=p.volume;el.loop=p.loop;el.play().catch(()=>{});if(!p.seconds&&!p.loop)el.addEventListener('ended',hide)}
    el.addEventListener('error',()=>{if(!x.stopped)toast('เปิดรูปไม่ได้: '+p.image);hide()});
    popBox.append(el);
    if(p.seconds)x.t=setTimeout(hide,p.seconds*1000);
  }
  if(p.effect==='confetti')popConfetti();
  if(p.effect==='flash'){const f=document.createElement('i');f.className='flash';popBox.append(f);setTimeout(()=>f.remove(),700)}
  if(!x.parts)live.delete(p);
}
function stopPopup(p){const x=live.get(p);if(!x)return;x.stopped=true;live.delete(p);clearTimeout(x.t);if(x.audio)x.audio.pause();if(x.el)x.el.remove()}
function stopAll(){[...live.keys()].forEach(stopPopup);popBox.replaceChildren()}
function popConfetti(){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const c=document.createElement('canvas');popBox.append(c);const W=c.width=innerWidth,H=c.height=innerHeight,g=c.getContext('2d');
  const ps=Array.from({length:140},()=>({x:W*Math.random(),y:-H*Math.random()*.5,v:H*(.35+Math.random()*.4),d:(Math.random()-.5)*120,a:Math.random()*6,s:8+Math.random()*10,c:['#1450c8','#ffffff','#8fbcff','#ffd23f'][Math.random()*4|0]}));
  const t0=performance.now();
  (function run(now){const t=(now-t0)/1000;if(t>4||!c.isConnected){c.remove();return}
    g.clearRect(0,0,W,H);for(const p of ps){g.save();g.translate(p.x+p.d*t,p.y+p.v*t);g.rotate(p.a+t*3);g.fillStyle=p.c;g.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);g.restore()}requestAnimationFrame(run)})(t0);
}

/* ---------- หน้าตั้งค่า ---------- */
const setDlg=document.createElement('dialog');setDlg.id='settings';document.body.append(setDlg);
let draft=null, waitKey=null;
function mk(tag,props,...kids){const e=document.createElement(tag);Object.assign(e,props||{});e.append(...kids);return e}
function openSettings(){draft=JSON.parse(JSON.stringify(DATA));waitKey=null;drawSettings();if(!setDlg.open)setDlg.showModal()}
setDlg.addEventListener('close',()=>{waitKey=null;document.body.append(popBox);focusSlide()});
function keyBtn(get,set){
  const b=mk('button',{type:'button',className:'key',textContent:comboLabel(get())});
  b.addEventListener('click',()=>{if(waitKey)waitKey.cancel();b.textContent='กดปุ่มที่ต้องการ';b.classList.add('wait');
    waitKey={cancel(){b.textContent=comboLabel(get());b.classList.remove('wait')},set};});
  return b;
}
window.addEventListener('keydown',e=>{
  if(!setDlg.open||!waitKey)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(/^(Control|Shift|Alt|Meta)/.test(e.key))return;
  const w=waitKey;waitKey=null;
  if(e.key==='Escape'){w.cancel();return}
  w.set(e.key==='Backspace'||e.key==='Delete'?'':comboOf(e));drawSettings();
},true);
function keyProblem(d){
  const seen={PageDown:ACTIONS.next,PageUp:ACTIONS.prev};
  for(const [k,n] of [...Object.keys(ACTIONS).map(a=>[d.keys[a],ACTIONS[a]]),...d.popups.map((p,i)=>[p.key,p.name||'ป๊อปอัป '+(i+1)])]){
    if(!k)continue;if(seen[k])return `ปุ่ม ${comboLabel(k)} ซ้ำกัน: ${seen[k]} กับ ${n}`;seen[k]=n}
  return '';
}
function keyWarn(d){
  const jig={KeyA:1,KeyR:1,KeyZ:1,KeyH:1,KeyK:1,Space:1,Enter:1};
  const hit=d.popups.map(p=>p.key).filter(k=>jig[k]);
  return hit.length?`ปุ่ม ${hit.map(comboLabel).join(', ')} ใช้ในเกมอยู่ ถ้าใช้กับป๊อปอัป ปุ่มนั้นในเกมจะไม่ทำงาน`:'';
}
function drawSettings(){
  const d=draft, top=setDlg.scrollTop;
  const bind=(o,k,type,props)=>{const i=mk('input',{type,...props});if(type==='checkbox')i.checked=o[k];else i.value=o[k];
    i.addEventListener('input',()=>{o[k]=type==='checkbox'?i.checked:type==='number'||type==='range'?Math.max(0,+i.value||0):i.value});return i};
  const field=(t,el)=>mk('label',{},mk('span',{textContent:t}),el);
  const withList=(i,id)=>{i.setAttribute('list',id);return i};
  const msg=mk('p',{className:'msg',textContent:keyProblem(d)||keyWarn(d)});
  const commit=()=>{const bad=keyProblem(d);if(bad){msg.textContent=bad;return false}
    stopAll();DATA=normData(d);draft=JSON.parse(JSON.stringify(DATA));tellKeys();
    if(!saveData())toast('บันทึกในเครื่องนี้ไม่ได้ ให้ดาวน์โหลด data.json แทน');return true};
  const pops=d.popups.map((p,i)=>mk('div',{className:'popRow'},
    field('ชื่อ',bind(p,'name','text',{placeholder:'ป๊อปอัป '+(i+1)})),
    field('ปุ่ม',keyBtn(()=>p.key,k=>p.key=k)),
    field('ไฟล์เพลง',withList(bind(p,'sound','text',{placeholder:'media/sounds/...'}),'dlSongs')),
    field('รูปหรือวิดีโอ',withList(bind(p,'image','text',{placeholder:'media/images/...'}),'dlImages')),
    field('เอฟเฟกต์',(()=>{const s=mk('select');for(const k in EFFECTS)s.append(new Option(EFFECTS[k],k));s.value=p.effect;s.addEventListener('change',()=>p.effect=s.value);return s})()),
    field('แสดงรูปกี่วินาที (0 = จนเพลงจบ)',bind(p,'seconds','number',{min:0,step:.5})),
    field('ความดัง',bind(p,'volume','range',{min:0,max:1,step:.05})),
    field('เล่นวน',bind(p,'loop','checkbox')),
    mk('div',{className:'rowBtns'},
      mk('button',{type:'button',textContent:'ลองเล่น',onclick(){setDlg.append(popBox);playPopup(p)}}),
      mk('button',{type:'button',textContent:'ลบ',onclick(){stopPopup(p);d.popups.splice(i,1);drawSettings()}}))));
  const imp=mk('input',{type:'file',accept:'.json,application/json',hidden:true});
  imp.addEventListener('change',async()=>{try{draft=normData(JSON.parse(await imp.files[0].text()));drawSettings();toast('นำเข้าแล้ว กดบันทึกเพื่อใช้')}catch(e){toast('ไฟล์นี้ไม่ใช่ data.json ที่ใช้ได้')}});
  setDlg.replaceChildren(
    mk('h2',{textContent:'ตั้งค่า'}),
    mk('h3',{textContent:'คีย์ลัด'}),
    mk('p',{className:'note',textContent:'กดที่ปุ่มแล้วกดคีย์ใหม่ Backspace = ล้าง Esc = ยกเลิก'}),
    mk('div',{className:'keyGrid'},...Object.keys(ACTIONS).map(a=>mk('div',{},mk('span',{textContent:ACTIONS[a]}),keyBtn(()=>d.keys[a],k=>d.keys[a]=k)))),
    mk('h3',{textContent:'ป๊อปอัป เพลงและเอฟเฟกต์'}),
    ...(pops.length?pops:[mk('p',{className:'note',textContent:'ยังไม่มีป๊อปอัป'})]),
    mk('button',{type:'button',textContent:'เพิ่มป๊อปอัป',onclick(){d.popups.push(normData({popups:[{}]}).popups[0]);drawSettings()}}),
    mk('datalist',{id:'dlSongs'},...d.songs.map(s=>new Option(s.name,s.file))),
    mk('datalist',{id:'dlImages'},...d.images.map(s=>new Option(s,s))),
    msg,
    mk('div',{className:'foot'},
      mk('button',{type:'button',className:'main',textContent:'บันทึก',onclick(){if(commit()){setDlg.close();toast('บันทึกในเครื่องนี้แล้ว')}}}),
      mk('button',{type:'button',textContent:'บันทึกและดาวน์โหลด data.json',onclick(){if(!commit())return;
        const u=URL.createObjectURL(new Blob([JSON.stringify(DATA,null,2)+'\n'],{type:'application/json'}));
        mk('a',{href:u,download:'data.json'}).click();setTimeout(()=>URL.revokeObjectURL(u),5000);toast('เอาไฟล์นี้ไปวางทับ data.json ในโฟลเดอร์เว็บ')}}),
      mk('button',{type:'button',textContent:'นำเข้า data.json',onclick(){imp.click()}}),
      mk('button',{type:'button',textContent:'ปิดโดยไม่บันทึก',onclick(){stopAll();setDlg.close()}}),imp));
  setDlg.scrollTop=top;
}

/* ---------- หน้าบทลงโทษ ---------- */
const pun={group:'2',bags:{},last:{},state:'live'};
function makePunish(s){
  pun.s=s;
  s.steps=[{el:document.createElement('i')},{el:document.createElement('i')}];   // 2 จังหวะ: ท่าตรงกลาง แล้วเลื่อนซ้าย + กล้อง
  s.el.classList.add('punish');
  s.el.innerHTML=`<div class="stage">
    <div class="pose"><img alt="ตัวอย่างท่า" hidden><div class="hint"><h1></h1><p></p></div></div>
    <div class="camBox"><video muted playsinline autoplay></video><img class="shot" alt="รูปที่ถ่าย" hidden>
      <div class="join"><div class="qr"></div><p class="camMsg"></p></div><div class="num" aria-live="assertive"></div></div>
  </div>
  <div class="ctl"><div class="groups" role="group" aria-label="จำนวนคน">${GROUPS.map(g=>`<button type="button" data-g="${g}">${g} คน</button>`).join('')}</div>
    <button type="button" class="main" data-do="random">สุ่มท่า</button>
    <button type="button" class="onlyCam" data-do="shoot" hidden>ถ่ายรูป</button>
    <button type="button" class="onlyCam" data-do="save" hidden>บันทึกรูป</button>
    <button type="button" class="onlyCam" data-do="drop" hidden>เปลี่ยนมือถือ</button></div>`;
  pun.q=x=>s.el.querySelector(x);
  pun.q('h1').textContent=s.c.title;
  pun.q('.ctl').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;b.blur();
    if(b.dataset.g){pun.group=b.dataset.g;punUI()}
    else ({random:drawPose,shoot,save:saveShot,drop:camDrop})[b.dataset.do]();
  });
  pun.q('.pose img').addEventListener('error',()=>{if(pun.q('.pose img').hasAttribute('src'))poseHint('เปิดรูปไม่ได้: '+pun.file)});
  s.onShow=()=>{s.el.classList.toggle('cam',s.at===1);if(S[cur]===s&&s.at===1)camStart();punUI()};
  poseHint('เลือกจำนวนคน แล้วกดสุ่มท่า');
  punUI();
}
function poseHint(t){pun.q('.pose img').hidden=true;pun.q('.hint').hidden=false;pun.q('.hint p').textContent=t}
function drawPose(){
  const all=DATA.poses[pun.group], g=pun.group;
  resetShot();
  if(!all.length){poseHint(`ยังไม่มีรูปท่า ${g} คน ใส่รูปในโฟลเดอร์ poses/${g} ก่อน`);return}
  // สุ่มไม่ซ้ำจนกว่าจะครบทั้งโฟลเดอร์
  let bag=(pun.bags[g]||[]).filter(f=>all.includes(f));
  if(!bag.length)bag=all.length>1?all.filter(f=>f!==pun.last[g]):[...all];
  const f=bag.splice(Math.random()*bag.length|0,1)[0];
  pun.bags[g]=bag;pun.last[g]=f;pun.file=f;
  const i=pun.q('.pose img');i.src=filePath(f);i.hidden=false;pun.q('.hint').hidden=true;
  i.style.animation='none';void i.offsetWidth;i.style.animation='';
}
function punUI(){
  if(!pun.s)return;
  const camOn=!!cam.stream, step=pun.s.at===1;
  pun.s.el.querySelectorAll('[data-g]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.g===pun.group));
  pun.q('[data-do=shoot]').hidden=!(step&&(camOn||pun.state==='photo'));
  pun.q('[data-do=shoot]').textContent=pun.state==='photo'?'ถ่ายใหม่':'ถ่ายรูป';
  pun.q('[data-do=save]').hidden=!(step&&pun.state==='photo');
  pun.q('[data-do=drop]').hidden=!(step&&cam.conn);
  pun.q('.join').hidden=camOn||pun.state==='photo';
  pun.q('.shot').hidden=pun.state!=='photo';
}
function resetShot(){clearInterval(pun.timer);pun.q('.num').textContent='';pun.state='live';punUI()}
function shoot(){
  if(pun.s.at!==1||S[cur]!==pun.s||pun.state==='count')return;
  if(pun.state==='photo'){resetShot();return}
  if(!cam.stream){toast('ยังไม่ได้เชื่อมต่อกล้องมือถือ');return}
  pun.state='count';let n=3;const num=pun.q('.num');num.textContent=n;
  pun.timer=setInterval(()=>{
    if(--n>0){num.textContent=n;return}
    clearInterval(pun.timer);num.textContent='';
    const v=pun.q('video');
    if(!v.videoWidth){resetShot();toast('ภาพจากกล้องยังไม่มา ลองอีกครั้ง');return}
    const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);
    pun.q('.shot').src=c.toDataURL('image/jpeg',.92);pun.state='photo';punUI();
  },1000);
}
function saveShot(){const t=new Date(),z=n=>String(n).padStart(2,'0');mk('a',{href:pun.q('.shot').src,download:`pose-${z(t.getHours())}${z(t.getMinutes())}${z(t.getSeconds())}.jpg`}).click()}

/* ---------- กล้องมือถือ ---------- */
const CAM_PREFIX='gi-cam-';
const cam={peer:null,ready:false,code:'',conn:null,call:null,tok:'',stream:null};
function camMsg(t){if(pun.q)pun.q('.camMsg').textContent=t}
function camStart(){
  if(cam.peer&&!cam.peer.destroyed)return;
  if(typeof Peer==='undefined'){camMsg('โหลดระบบเชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วรีเฟรช');return}
  const A='abcdefghjkmnpqrstuvwxyz23456789';
  cam.code=[...crypto.getRandomValues(new Uint8Array(8))].map(n=>A[n%A.length]).join('');
  cam.ready=false;camMsg('กำลังเตรียมกล้อง');
  const peer=cam.peer=new Peer(CAM_PREFIX+cam.code);
  peer.on('open',()=>{if(cam.peer!==peer)return;cam.ready=true;camQR()});
  peer.on('disconnected',()=>{if(!peer.destroyed)setTimeout(()=>{try{if(peer.disconnected&&!peer.destroyed)peer.reconnect()}catch(e){}},1500)});
  peer.on('error',e=>{if(cam.peer===peer&&!cam.ready){peer.destroy();cam.peer=null;camMsg('เชื่อมต่อไม่ได้ ('+e.type+') กดย้อนกลับแล้วกลับมาหน้านี้ใหม่')}});
  peer.on('connection',c=>{
    const tok=String(c.metadata&&c.metadata.tok||'').slice(0,40);
    c.on('open',()=>{
      if(cam.conn&&cam.conn.open&&cam.tok!==tok){c.send({t:'busy'});return}   // รับกล้องทีละเครื่อง
      const old=cam.conn;cam.conn=c;cam.tok=tok;if(old&&old!==c)old.close();
      c.send({t:'ok'});punUI();
    });
    c.on('data',d=>{if(c===cam.conn&&d&&d.t==='shoot')shoot()});
    c.on('close',()=>{if(c===cam.conn)camLost()});
  });
  peer.on('call',m=>{
    if(!cam.conn||m.peer!==cam.conn.peer){m.close();return}
    const old=cam.call;cam.call=m;if(old)old.close();
    m.on('stream',st=>{if(cam.call!==m)return;cam.stream=st;const v=pun.q('video');v.srcObject=st;v.play().catch(()=>{});punUI()});
    m.on('close',()=>{if(cam.call===m)camLost()});
    m.answer();
  });
}
function camQR(){
  const box=pun.q('.qr');box.replaceChildren();
  if(!/^https?:$/.test(location.protocol)){camMsg('ต้องเปิดจากลิงก์เว็บ มือถือถึงจะเชื่อมต่อได้');return}
  const url=new URL('camera.html',location.href);url.search='';url.hash=cam.code;
  try{new QRCode(box,{text:url.href,width:360,height:360,correctLevel:QRCode.CorrectLevel.M})}catch(e){box.textContent=url.href}
  camMsg('สแกนด้วยมือถือที่จะใช้ถ่าย');
}
function camLost(){
  const m=cam.call,c=cam.conn;cam.call=cam.conn=cam.stream=null;cam.tok='';
  try{m&&m.close()}catch(e){}try{c&&c.close()}catch(e){}
  if(pun.state==='count')resetShot();
  pun.q('video').srcObject=null;punUI();
}
function camDrop(){const c=cam.conn;try{c&&c.send({t:'bye'})}catch(e){}cam.conn=null;setTimeout(()=>{try{c&&c.close()}catch(e){}},400);camLost();
  if(cam.peer)cam.peer.destroy();cam.peer=null;resetShot();setTimeout(camStart,600)}   // รหัสใหม่ เครื่องเก่าต่อกลับมาไม่ได้
