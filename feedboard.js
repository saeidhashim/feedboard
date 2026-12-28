'use strict';
if(self!==top) throw Error('Open Feedboard directly.');
const $=id=>document.getElementById(id), prefix='feedboard-v1-', text=new TextEncoder();
const ice={iceServers:[{urls:'stun:stun.l.google.com:19302'}],sdpSemantics:'unified-plan'};
let active=null, value=null, blobUrl=null, confirmed=false, tab='live', events=[];
const status=t=>$('status').textContent=t;
function db(){return new Promise((yes,no)=>{const ask=indexedDB.open('feedboard-v1',1);ask.onupgradeneeded=()=>ask.result.createObjectStore('profile');ask.onsuccess=()=>yes(ask.result);ask.onerror=()=>no(ask.error);});}
async function profile(mode, op){let d=await db(); try{return await new Promise((yes,no)=>{const t=d.transaction('profile',mode);const q=op(t.objectStore('profile'));t.oncomplete=()=>yes(q.result);t.onerror=t.onabort=()=>no(t.error);});}finally{d.close();}}
const get=()=>profile('readonly',o=>o.get('saved'));
const save=v=>profile('readwrite',o=>o.put(v,'saved'));
const del=()=>profile('readwrite',o=>o.delete('saved'));
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const fp=s=>{const v=[...s.matchAll(/^a=fingerprint:sha-256 ((?:[\da-f]{2}:){31}[\da-f]{2})\r?$/gmi)].map(m=>m[1].replace(/:/g,'').toLowerCase()); if(!v.length||v.some(n=>n!==v[0]))throw Error('fingerprint');return v[0];};
const binding=pc=>fp(pc.localDescription.sdp)+'/'+fp(pc.remoteDescription.sdp);
const mac=(key,side,bind,nonce)=>crypto.subtle.sign('HMAC',key,text.encode('feedboard/v1/'+side+'/'+bind+'/'+nonce));
const prove=(key,side,bind,nonce,proof)=>crypto.subtle.verify('HMAC',key,decode(proof),text.encode('feedboard/v1/'+side+'/'+bind+'/'+nonce));
async function compare(bind,nonce){const v=new Uint8Array(await crypto.subtle.digest('SHA-256',text.encode('feedboard/v1/confirm/'+bind+'/'+nonce)));return [...v.slice(0,4)].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();}
function show(t){if(t==='today'){const a=active;if(a&&a.phase==='authorized'&&a.connection){try{a.connection.send(JSON.stringify({type:'today'}));}catch(e){}}else if(value){status('Open live view first. The Today list comes from the Honor.');}}['live','today','settings'].forEach(n=>{const p=$('pane-'+n);if(p)p.hidden=n!==t;});document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===t));tab=t;}
function draw(){const saved=!!value;$('pair').hidden=saved;$('saved').hidden=!saved;$('tabs').hidden=!saved;$('request').disabled=!!active;$('watch').hidden=!!active;$('close').hidden=!active;if(!saved){$('pane-live').hidden=true;$('pane-today').hidden=true;$('pane-settings').hidden=true;}else show(tab);}
function clearFrame(){if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}$('frame').removeAttribute('src');$('livebadge').hidden=true;const f=$('frame').closest('figure');if(f)f.hidden=true;}
function finish(error=''){const token=active;active=null;if(token){clearTimeout(token.expiry);clearTimeout(token.frameExpiry);token.connection?.close();token.peer.destroy();}clearFrame();$('compare').hidden=true;$('matching').disabled=false;draw();status(error);}
function timer(t,ms,why){clearTimeout(t.expiry);t.expiry=setTimeout(()=>{if(active===t)finish(why);},ms);}
function frame(t,buf){
  if(t.phase!=='authorized'||buf.byteLength<4||buf.byteLength>62000)return;
  const a=new Uint8Array(buf); if(a[0]!==255||a[1]!==216)return;
  const url=URL.createObjectURL(new Blob([a],{type:'image/jpeg'}));
  if(t.snapId){const img=document.querySelector('[data-snap="'+t.snapId+'"]');if(img){img.src=url;img.classList.remove('no');}t.snapId=null;return;}
  if(blobUrl)URL.revokeObjectURL(blobUrl);
  blobUrl=url;$('frame').src=url;$('livebadge').hidden=false;const fg=$('frame').closest('figure');if(fg)fg.hidden=false;status('');
  clearTimeout(t.expiry);clearTimeout(t.frameExpiry);
  t.frameExpiry=setTimeout(()=>{if(active===t){clearFrame();status('Waiting for fresh video…');timer(t,11000,'No fresh video. Check the Honor and reopen the viewer.');}},4300);
}
function renderEvents(items){
  const box=$('events'); box.innerHTML=''; events=items||[];
  if(!events.length){$('todaycount').textContent='No openings yet today';$('todaysub').textContent='The Honor is watching 1:00 to 3:00 pm. Events appear here as they happen.';return;}
  $('todaycount').textContent=events.length+(events.length===1?' opening today':' openings today');
  $('todaysub').textContent=events.map(e=>e.t).join(' · ');
  events.forEach(e=>{
    const row=document.createElement('div'); row.className='ev';
    const img=document.createElement('img'); img.className='th no'; img.dataset.snap=e.id; img.alt='';
    const col=document.createElement('div'); col.innerHTML='<div class="t">'+e.t+'</div><div class="k">DOOR ZONE</div>';
    row.appendChild(img); row.appendChild(col); box.appendChild(row);
  });
}
async function data(t,message){
  if(active!==t)return;
  if(message instanceof ArrayBuffer){frame(t,message);return;}
  if(typeof message!=='string'||message.length>4000)return;
  try{const p=JSON.parse(message), conn=t.connection;
   if(p.type==='pair'&&t.pair&&t.phase==='init'&&/^[a-zA-Z0-9_-]{24}$/.test(p.nonce)){t.phase='compare';const code=await compare(binding(conn.peerConnection),p.nonce);if(active!==t)return;const parts=code.match(/.{1,4}/g);$('phrase').textContent=parts.join(' ');$('compare').hidden=false;conn.send(JSON.stringify({type:'pair-ask'}));status('Waiting for approval on the Honor.');timer(t,110000,'Pairing expired. Show a new code on the Honor.');return;}
   if(p.type==='denied'&&t.pair){finish('The Honor denied this request.');return;}
   if(p.type==='paired'&&t.pair&&t.phase==='compare'&&/^feedboard-v1-station-[A-Za-z0-9_-]{28}$/.test(p.station)&&/^[A-Za-z0-9_-]{43}$/.test(p.key)){t.grant=p;if(t.matched)await completePair(t);else status('Approved on the Honor. Compare the codes and confirm here.');return;}
   if(p.type==='challenge'&&!t.pair&&t.phase==='init'&&/^[a-zA-Z0-9_-]{24}$/.test(p.nonce)&&/^[A-Za-z0-9_-]{43}$/.test(p.proof)){
     t.phase='checking';const b=binding(conn.peerConnection);if(!await prove(value.key,'station',b,p.nonce,p.proof))throw Error('auth');const proof=encode(await mac(value.key,'viewer',b,p.nonce));if(active!==t)return;t.phase='auth';conn.send(JSON.stringify({type:'proof',proof}));return;}
   if(p.type==='authorized'&&t.phase==='auth'&&!t.pair){t.phase='authorized';status('Connected. Waiting for the first camera frame…');timer(t,14000,'No camera picture. Check the Honor for a camera error.');return;}
   if(p.type==='events'&&t.phase==='authorized'&&!t.pair){renderEvents(Array.isArray(p.items)?p.items.slice(0,12):[]);return;}
   if(p.type==='snap'&&t.phase==='authorized'&&!t.pair){t.snapId=String(p.id||'').replace(/[^0-9]/g,'');return;}
   if(p.type==='state'&&t.phase==='authorized'&&!t.pair){$('s-count').textContent=String(p.alerts||0);$('s-last').textContent=p.last||'—';$('s-state').textContent=p.alert||'—';return;}
   if(p.type==='camera-error'&&t.phase==='authorized'){finish('The Honor could not open its camera. Check it before retrying.');return;}
  }catch{if(active===t)finish('Could not verify this camera or save access. Check the Honor and try again.');}
}
async function completePair(t){if(active!==t||!t.matched||!t.grant||t.phase!=='compare')return;t.phase='save';try{const p=t.grant;t.grant=null;const k=await crypto.subtle.importKey('raw',decode(p.key),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);if(active!==t)return;const v={station:p.station,key:k};await save(v);value=v;finish('Browser paired. Start watching on the Honor, then open live view.');}catch{if(active===t)finish('Could not save browser access. Remove the browser on your Honor and retry.');}}
$('matching').addEventListener('click',()=>{const t=active;if(t?.phase==='compare'){t.matched=true;$('matching').disabled=true;if(t.grant)completePair(t);else status('Now approve the matching code on the Honor.');}});
$('cancel-pair').addEventListener('click',()=>finish('Pairing canceled. Deny any prompt still shown on the Honor.'));
function connect(id,pair){if(active)return;if(!window.Peer||!window.RTCPeerConnection||!self.crypto?.subtle){status('Open this HTTPS page in a current browser.');return;}const peer=new Peer({config:ice});const t={peer,pair,phase:'init'};active=t;draw();status('Connecting…');
 const unavailable=pair?'Could not reach that code. Open the station, show a fresh code, and check both connections.':'Could not reach the Honor. Check that it is online and watching. If you reinstalled the app, tap Pair again. Some networks block direct connections.';
 timer(t,19000,unavailable);
 peer.on('open',()=>{if(active!==t)return;const c=peer.connect(id,{label:'feedboard-v1',serialization:'raw',reliable:true});t.connection=c;c.on('data',x=>data(t,x));c.on('error',()=>{if(active===t)finish(unavailable);});c.on('close',()=>{if(active===t&&t.phase!=='save'&&!t.grant)finish(t.phase==='authorized'?'Feed disconnected. Reopen the viewer when the Honor is ready.':unavailable);});});
 peer.on('error',()=>{if(active===t)finish(unavailable);});peer.on('disconnected',()=>{if(active===t&&t.phase!=='authorized')finish(unavailable);});}
$('join').addEventListener('submit',e=>{e.preventDefault();const code=$('station-code').value.toUpperCase().replace(/[\s-]/g,'');if(!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/.test(code)){status('Enter the 10 letters/numbers shown on the Honor.');return;}connect(prefix+'pair-'+code.toLowerCase(),true);});
$('watch').addEventListener('click',()=>{if(value)connect(value.station,false);});
$('close').addEventListener('click',()=>finish('Viewer closed.'));
document.querySelectorAll('#tabs button').forEach(b=>b.addEventListener('click',()=>show(b.dataset.tab)));
$('repair').addEventListener('click',async()=>{try{await del();}catch(e){}value=null;finish('Enter a fresh code from the Honor.');});
$('forget').addEventListener('click',async()=>{if(!confirmed){confirmed=true;status('To confirm, tap Forget this camera again. To revoke it, also remove the browser on the Honor.');return;}try{await del();value=null;finish('Forgot this camera in this browser. To pair again, remove the old browser on the Honor.');}catch{status('Could not clear saved access. Clear the browser’s site data or revoke access on the Honor.');}confirmed=false;});
window.addEventListener('pagehide',()=>finish());
get().then(v=>{value=v||null;draw();}).catch(()=>{draw();status('Browser storage is unavailable. Use a normal, non-private tab.');$('request').disabled=true;});
