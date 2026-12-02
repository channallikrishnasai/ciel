import {createFramePlayer,frameCacheStats} from './buffered-player-v23.js';
const $=id=>document.getElementById(id),world=$('world');
const pieces=[{name:'Céleste',description:'Moons, ferns and light.',hotX:.57,hotY:.49},{name:'Ivoire',description:'Ivory, texture and quiet form.',hotX:.327,hotY:.49},{name:'Ardoise',description:'Mineral blue. A relaxed silhouette.',hotX:.259,hotY:.40}];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const state={mode:'rack',index:0,zoom:1,dx:0,dy:0,ready:false,videoReady:false,paused:true,busy:false,cartBusy:false};
let transitionShot=null;let transitionFrom=null;let productData=[];const selectedSizes=['M','M','M'];let activation=null;let gestureIndex=null;let gestureMoved=false;let pendingScrub=null;let lastTap=null;let pointerStart=null;let media={},activeVideo=null,ticket=0,view={x:0,y:0,s:1},goal={...view},last=0,drag=null,pinch=null;
const pointers=new Map(),videos=new Map();$('turn').remove();
let bag=[];
try{
 const current=localStorage.getItem('ciel-bag-v2');
 const raw=JSON.parse(current||localStorage.getItem('ciel-photo-selection')||'[]');
 bag=Array.isArray(raw)?raw.map(x=>typeof x==='number'?{index:x,size:'M',quantity:1}:x).filter(x=>x&&Number.isInteger(x.index)&&pieces[x.index]&&['S','M','L','XL'].includes(x.size)&&Number.isInteger(x.quantity)&&x.quantity>0).map(x=>({...x,quantity:Math.min(99,x.quantity)})):[];
}catch{}
const displayPhoto=src=>src?.replace(/\.jpg$/, '-display-v18.webp');
const isMobileLayout=()=>innerWidth<=1024;
const touchDevice=()=>matchMedia('(pointer:coarse)').matches;
let edgeBackgroundKey='';
function extendRoomEdges(rect){
 const photo=$('photograph');if(!photo.complete||!photo.naturalWidth||state.zoom!==1)return;
 const key=[photo.src,rect.width,rect.height,state.mode].join(':');if(key===edgeBackgroundKey)return;edgeBackgroundKey=key;
 const canvas=document.createElement('canvas');canvas.width=160;canvas.height=160;const ctx=canvas.getContext('2d');
 const sx=160/rect.width,sy=160/rect.height,x=goal.x*sx,y=goal.y*sy,w=5504*goal.s*sx,h=3072*goal.s*sy;
 const sample=document.createElement('canvas');sample.width=64;sample.height=36;const sc=sample.getContext('2d',{willReadFrequently:true});sc.drawImage(photo,0,0,64,36);
 function wallGradient(row){const data=sc.getImageData(0,row,64,1).data,g=ctx.createLinearGradient(0,0,160,0);for(let n=0;n<=4;n++){const px=Math.max(0,Math.min(63,Math.round(((n/4*160-x)/w)*64))),rgb=[0,0,0];let count=0;for(let j=Math.max(0,px-4);j<=Math.min(63,px+4);j++){for(let k=0;k<3;k++)rgb[k]+=data[j*4+k];count++;}g.addColorStop(n/4,`rgb(${rgb.map(c=>Math.round(c/count)).join(',')})`);}return g;}
 ctx.fillStyle=wallGradient(0);ctx.fillRect(0,0,160,160);
 if(y>0){ctx.fillStyle=wallGradient(0);ctx.fillRect(0,0,160,y+1);}
 if(y+h<160){ctx.fillStyle=wallGradient(35);ctx.fillRect(0,y+h-1,160,161-y-h);}
 ctx.drawImage(photo,x,y,w,h);world.style.backgroundImage=`url(${canvas.toDataURL('image/jpeg',.92)})`;
}
function fit(){
 const w=innerWidth,h=innerHeight,mobile=isMobileLayout(),rack=state.mode==='rack',worn=state.mode==='wear';
 if(mobile){
  const r=world.getBoundingClientRect(),bounds=rack?[.175,.065,.715,.93]:worn?[.335,.012,.675,.998]: [.325,.055,.725,.925];
  const usableH=Math.max(100,r.height-108),usableW=r.width-24;
  const s=Math.min(usableW/(5504*(bounds[2]-bounds[0])),usableH/(3072*(bounds[3]-bounds[1])))*state.zoom;
  goal={s,x:r.width/2-5504*(bounds[0]+bounds[2])/2*s+state.dx,y:48+usableH/2-3072*(bounds[1]+bounds[3])/2*s+state.dy};extendRoomEdges(r);scheduleFrame();return;
 }
 const scale=Math.max(w/5504,h/3072)*(rack?1:worn?1.02:1.20)*state.zoom;
 const x=rack?.5:worn?.515:.505,y=worn?.48:.49;
 goal={s:scale,x:w*(rack?.5:.45)-5504*x*scale+state.dx,y:h*(rack?.46:.47)-3072*y*scale+state.dy};
 goal.x=Math.min(0,Math.max(w-5504*scale,goal.x));goal.y=Math.min(0,Math.max(h-3072*scale,goal.y));scheduleFrame();
}
function hint(){const preparing=state.mode!=='rack'&&!state.videoReady;const label=$('instruction');label.style.cssText=preparing?'display:block;position:fixed;left:50%;bottom:calc(var(--sheet-height,168px) + 24px);transform:translateX(-50%);background:#edf1e9;padding:10px 16px;border-radius:20px;font-size:12px;white-space:nowrap;z-index:12':''; $('instruction').textContent=(state.busy||(!state.videoReady&&state.mode!=='rack'))&&state.mode!=='rack'?'Preparing the full turn…':state.mode==='rack'?'Touch a jacket · Drag to rotate':state.zoom>1?'Fabric detail · Drag to explore':state.mode==='wear'?'Drag the model to turn · Scroll to zoom':state.videoReady?'Drag to rotate · Touch another jacket':'Drag to explore · Scroll to zoom'; }
function updatePause(){ $('pause').textContent=state.paused?'Play motion':'Pause motion';$('pause').setAttribute('aria-pressed',state.paused); }
function update(){
 const p=pieces[state.index],rack=state.mode==='rack',worn=state.mode==='wear';document.body.dataset.mode=state.mode;if(rack){$('fit-preview-motion').hidden=true;$('wear').classList.remove('has-live-preview','is-exploring');}
 $('piece-name').textContent=p.name;$('piece-description').textContent=worn?'The fit. From every angle.':p.description;$('piece-number').textContent=`0${state.index+1} / 03`;
 for(const id of ['back','tools','save'])$(id).hidden=rack;
 $('back').textContent=worn?'← The jacket':'← The collection';$('inspect').hidden=!rack;$('hotspots').hidden=true;
 $('rotation').hidden=rack||!state.videoReady||state.zoom>1;$('pause').hidden=rack||!state.videoReady;
 $('wear').hidden=rack||!media.wear?.[state.index];$('wear-label').textContent=worn?'Back to the jacket':'See it on you';$('wear-label').dataset.primary=worn?'Back to the jacket':'See it on you';$('wear-label').dataset.hover=worn?'Explore the jacket':'Explore the fit';$('wear').setAttribute('aria-label',worn?'Back to the jacket':'See this jacket on the model');$('wear').setAttribute('aria-busy',String(state.busy));$('wear').classList.toggle('is-worn',worn);$('wear').querySelector('small').textContent=worn?'THE COLLECTION':'MOVE TO PREVIEW';if(worn)closeFitPreview();
 $('rotation-label').textContent=worn?'Rotate the look':'Rotate the jacket';$('rotation-caption').textContent=worn?'Front · Back':'Front · Back · Front';
 for(const id of ['wear','zoom-in','zoom-out'])$(id).disabled=state.busy;$('save').disabled=state.busy||state.cartBusy;
 $('product-info').hidden=rack;
 const info=productData[state.index]||{};
 $('product-reference').textContent=info.reference?`Ref. ${info.reference}`:'Reference pending';
 $('product-price').textContent=info.price!=null&&info.currency?new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(info.price):'Price pending';
 $('composition').textContent=info.composition||'Awaiting confirmed product specifications.';
 $('care').textContent=info.care||'';$('washing').textContent=info.washing||'';
 $('selected-size').textContent=selectedSizes[state.index];
 document.querySelectorAll('[data-size]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.size===selectedSizes[state.index])));
 $('fitting-note').hidden=rack;
 hint();updatePause();fit();placeControls();
}
function disposeVideo(v){
 if(v._frames){v._dispose();return;}
 clearTimeout(v._seekTimer);clearTimeout(v._seekWatch);clearTimeout(v._loadTimer);v._disposed=true;
 v._cancelLoad?.();if(v._blobUrl)URL.revokeObjectURL(v._blobUrl);v.pause();v.removeAttribute('src');v.load();v.remove();
}
function stopVideos(keepUrl=null){
 activeVideo=null;state.videoReady=false;$('photograph').style.visibility='visible';
 for(const [url,v] of videos){if(url!==keepUrl){disposeVideo(v);videos.delete(url);}}
}
function presentVideo(v){if(activeVideo!==v||v._disposed||!v._show)return;v.style.opacity='1';applyView(v);v.hidden=false;v.style.zIndex='2';$('photograph').style.visibility='visible';}

async function showPhoto(src,token){const image=new Image();image.src=src;await image.decode();if(token===ticket){$('photograph').src=src;$('photograph').style.filter=src===media.wear?.[state.index]?.back&&media.wear[state.index].backCorrection?.some(n=>Math.abs(n)>.0001)?`url(#back-grade-${state.index})`:'none';$('photograph').alt=state.mode==='wear'?`Male model wearing ${pieces[state.index].name} in the blue atelier`:state.mode==='rack'?'Three jackets on a curved rail in a blue atelier':`${pieces[state.index].name} jacket in close-up in the blue atelier`;}}
// phones get the 1280px short-GOP cut: each drag step decodes at most 2 small frames instead of up to 6 full-HD ones
function rotationFor(asset){return (isMobileLayout()||touchDevice())&&asset.mobileRotation||asset.rotation;}
function watchSeek(v){
 clearTimeout(v._seekWatch);
 v._seekWatch=setTimeout(async()=>{
  if(v!==activeVideo||v._disposed||!v.seeking||v._recovering)return;
  v._recovering=true;v._recoveries=(v._recoveries||0)+1;
  try{
   // Some WebKit decoders stop producing frames while paused. Resume just
   // long enough to finish that frame, retaining the latest finger position.
   await Promise.race([v.play(),new Promise(resolve=>setTimeout(resolve,250))]);
   await new Promise(resolve=>{const timer=setTimeout(resolve,100);if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve();});});
   if(v!==activeVideo||v._disposed)return;
   if(state.paused)v.pause();
  }catch{}finally{v._recovering=false;if(v===activeVideo&&!v._disposed){if(v.seeking)watchSeek(v);else queueSeek(v);}}
 },140);
}
function queueSeek(v){
 if(v!==activeVideo||v._disposed||v._recovering||!v.paused||v._seekTimer||v.seeking)return;
 const remaining=Math.max(0,42-(performance.now()-(v._lastSeek||0)));
 v._seekTimer=setTimeout(()=>{
  v._seekTimer=0;if(v!==activeVideo||v._disposed||v.seeking||!v.paused)return;
  const target=Math.min(v.duration-1/24,Math.round(v._target*24)/24);
  if(Math.abs(v.currentTime-target)<1/48){presentVideo(v);return;}
  v._lastSeek=performance.now();v._seekCount=(v._seekCount||0)+1;v.currentTime=target;if(!v._frames)watchSeek(v);
 },remaining);
}
async function getVideo(url){
 if(videos.has(url))return videos.get(url)._ready;
 for(const old of videos.values())disposeVideo(old);videos.clear();
 const asset=[...(media.products||[]),...(media.wear||[])].find(a=>rotationFor(a)===url);
 if((isMobileLayout()||touchDevice())&&asset?.frames&&window.createImageBitmap){
  const v=createFramePlayer(asset.frames,url);v.className='rotation-video';v.style.opacity='0';v.style.zIndex='2';v._target=0;
  applyView(v);world.append(v);videos.set(url,v);
  v.addEventListener('seeked',()=>{if(activeVideo===v&&!v._disposed){presentVideo(v);queueSeek(v);}});
  v.addEventListener('timeupdate',()=>{if(activeVideo===v&&!v.paused)$('angle').value=Math.round(v.currentTime/v.duration*1000);});
  v.addEventListener('ended',()=>{if(activeVideo===v){state.paused=true;updatePause();}});
  v.addEventListener('frameerror',()=>{if(activeVideo===v)notify('This angle could not load. Drag to retry.');});
  return v._ready;
 }
 const v=document.createElement('video');v.muted=true;v.defaultMuted=true;v.playsInline=true;
 v.setAttribute('playsinline','');v.preload='auto';v.hidden=false;v.style.opacity='0';v.style.zIndex='2';v._target=0;v.className='rotation-video';
 applyView(v);world.append(v);videos.set(url,v);
 v.addEventListener('seeked',()=>{if(activeVideo===v&&!v._disposed){clearTimeout(v._seekWatch);v._seekRetries=0;presentVideo(v);queueSeek(v);}});
 v.addEventListener('timeupdate',()=>{if(activeVideo===v&&!v.paused&&!v._recovering){v._target=v.currentTime;$('angle').value=Math.round(v.currentTime/v.duration*1000);}});
 v.addEventListener('playing',()=>presentVideo(v));
 v.addEventListener('ended',()=>{if(activeVideo===v){state.paused=true;updatePause();}});
 v._ready=new Promise((resolve,reject)=>{
  let done=false;
  const finish=(error)=>{if(done)return;done=true;clearTimeout(v._loadTimer);if(error)reject(error);else resolve(v);};
  v._cancelLoad=()=>finish(new DOMException('View changed','AbortError'));
  v.addEventListener('loadeddata',()=>finish(),{once:true});
  v.addEventListener('error',()=>finish(new Error('Video load failed')),{once:true});
  v._loadTimer=setTimeout(()=>finish(new Error('Video load timed out')),20000);
 });
 v.src=url;v.load();return v._ready;
}
const photoCache=new Map();
function preparePhoto(src){
 if(photoCache.has(src))return photoCache.get(src);
 const visible=$('photograph'),url=new URL(displayPhoto(src),location.href).href;const image=visible.src===url?visible:new Image();if(image!==visible)image.src=url;const ready=image.decode().then(()=>image);
 photoCache.set(src,ready);ready.catch(()=>photoCache.delete(src));
 if(photoCache.size>2)photoCache.delete(photoCache.keys().next().value);
 return ready;
}
let requestedView=null;
async function enter(mode,index=state.index){
 if(!state.ready){requestedView={mode,index};return;}
 if(state.busy&&requestedView?.mode===mode&&requestedView?.index===index)return;
 if(!state.busy&&mode===state.mode&&index===state.index&&state.zoom===1&&(mode==='rack'||state.videoReady))return;
 requestedView={mode,index};
 const started=performance.now(),token=++ticket,asset=mode==='rack'?{photo:'assets/atelier.jpg'}:mode==='wear'?media.wear?.[index]:media.products?.[index];
 const keepUrl=asset?.rotation?rotationFor(asset):null;state.busy=true;stopVideos(keepUrl);update();
 try{
  const motionReady=asset?.rotation?getVideo(rotationFor(asset)):null;motionReady?.catch(()=>{});
  const [photo]=await Promise.all([preparePhoto(asset?.photo||'assets/atelier.jpg'),mode==='wear'?Promise.resolve():loadHitMaps(mode==='rack'?0:index,mode!=='rack')]);if(token!==ticket)return;
  let previous=null;if(!reduced.matches&&!touchDevice()){previous=$('photograph').cloneNode();previous.removeAttribute('id');previous.className='transition-shot';previous.style.transform=$('photograph').style.transform;world.append(previous);}
  stopVideos(keepUrl);state.mode=mode;state.index=index;state.zoom=1;state.dx=state.dy=0;state.paused=true;
  if($('photograph').src!==photo.src)$('photograph').src=photo.src;$('photograph').style.filter='none';$('photograph').alt=mode==='wear'?`Male model wearing ${pieces[index].name}`:`${pieces[index].name} jacket in the blue atelier`;
  $('angle').value=0;state.selectionMs=performance.now()-started;state.busy=false;update();
  if(previous?.isConnected){const fade=previous.animate([{opacity:1},{opacity:0}],{duration:180,easing:'ease-out'});fade.finished.then(()=>previous.remove()).catch(()=>previous.remove());}
  if(asset?.rotation){
   motionReady.then(async v=>{
    if(token!==ticket||v._disposed)return;activeVideo=v;applyView(v);if(!v._frames){v.style.opacity='1';await v.play();await new Promise(resolve=>{const timer=setTimeout(resolve,80);if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve();});else requestAnimationFrame(()=>requestAnimationFrame(resolve));});}if(token!==ticket||v._disposed)return;v.pause();v._target=0;v.loop=mode!=='wear';v.playbackRate=mode==='wear'?1:.7;state.videoReady=true;v.hidden=false;if(mode==='wear'&&fittingSeed!==null){const seed=fittingSeed;fittingSeed=null;seek(seed*(v.duration-.04));}if(pendingScrub&&pendingScrub.index===index){const fraction=pendingScrub.fraction;pendingScrub=null;seek(fraction*(v.duration-.04));}update();
   }).catch(error=>{if(token===ticket&&error.name!=='AbortError'){stopVideos();notify('Motion could not load. Tap the jacket to retry.');update();}});
  }

 }catch{if(token===ticket){state.busy=false;notify('This view could not load. Please try again.');update();}}
}
const select=index=>enter('inspect',(index+pieces.length)%pieces.length),rack=()=>enter('rack',0);
function seek(t){
 if(!activeVideo||!Number.isFinite(t))return;const v=activeVideo;v._show=true;if(!v.paused&&!v._recovering)v.pause();
 if(!state.paused){state.paused=true;updatePause();}
 v._target=Math.max(0,Math.min(v.duration-1/24,t));
 $('angle').value=Math.round(v._target/(v.duration-1/24)*1000);queueSeek(v);
}
function zoom(factor){
 state.zoom=Math.max(1,Math.min(2.5,state.zoom*factor));
 if(activeVideo){activeVideo.pause();clearTimeout(activeVideo._seekTimer);activeVideo._seekTimer=0;state.paused=true;}
 // Resize the same photographic surface; never decode a 5K photo for each pinch event.
 update();
}
function notify(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('toast').classList.remove('visible'),2200);}
const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value);
function showBag(){
 $('count').textContent=bag.reduce((sum,item)=>sum+item.quantity,0);$('bag-items').replaceChildren();
 if(!bag.length){const p=document.createElement('p');p.textContent='Your bag is empty.';$('bag-items').append(p);}
 let total=0;
 bag.forEach((item,rowIndex)=>{
  const info=productData[item.index]||{},row=document.createElement('div');row.className='bag-row';
  const image=document.createElement('img');image.src=(media.products?.[item.index]?.photo||['assets/atelier.jpg','assets/ivory.jpg','assets/slate.jpg'][item.index]).replace('.jpg','-thumb-v20.webp');image.alt=pieces[item.index].name;
  const text=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('small'),price=document.createElement('span');
  name.textContent=pieces[item.index].name;detail.textContent=`Size ${item.size} / Qty ${item.quantity}`;price.textContent=info.price!=null?money(info.price*item.quantity):'Loading price';text.append(name,detail,price);
  total+=(info.price||0)*item.quantity;
  const remove=document.createElement('button');remove.textContent='Remove';remove.setAttribute('aria-label',`Remove ${pieces[item.index].name}, size ${item.size}`);remove.onclick=()=>{bag.splice(rowIndex,1);persist();};
  row.append(image,text,remove);$('bag-items').append(row);
 });
 $('bag-total').textContent=money(total);$('bag-open').setAttribute('aria-label',`Open bag, ${$('count').textContent} items`);
}
function persist(){try{localStorage.setItem('ciel-bag-v2',JSON.stringify(bag));}catch{}showBag();}
async function addToBag(){
 if(state.busy||state.cartBusy)return;
 const index=state.index,size=selectedSizes[index],found=bag.find(x=>x.index===index&&x.size===size);
 if(found&&found.quantity>=99){notify('Maximum quantity reached for this size.');return;}
 const previousCount=$('count').textContent;if(found)found.quantity++;else bag.push({index,size,quantity:1});persist();if(!reduced.matches)$('count').textContent=previousCount;
 state.cartBusy=true;$('save').disabled=true;$('cart-label').textContent='Added to bag';$('save').classList.add('is-added');
 const elements=[];
 try{
  if(!reduced.matches&&!touchDevice()){
   const target=$('bag-open').getBoundingClientRect(),stage=world.getBoundingClientRect(),button=$('save').getBoundingClientRect();
   const sx=innerWidth<761?stage.left+stage.width*.52:Math.min(innerWidth*.52,button.left-100),sy=stage.top+stage.height*.47;
   const tx=target.left+target.width/2,ty=target.top+target.height/2;
   const card=document.createElement('div');card.className='cart-flight';card.setAttribute('aria-hidden','true');
   const photo=document.createElement('img');photo.src=displayPhoto(state.mode==='wear'?media.wear[index].photo:media.products[index].photo);photo.alt='';
   const caption=document.createElement('span');caption.textContent=`${pieces[index].name} / ${size}`;card.append(photo,caption);document.body.append(card);elements.push(card);
   const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.classList.add('cart-thread');svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);svg.setAttribute('aria-hidden','true');
   path.setAttribute('d',`M${sx} ${sy}C${sx-70} ${sy-110},${tx-100} ${ty+80},${tx} ${ty}`);svg.append(path);document.body.append(svg);elements.push(svg);const length=path.getTotalLength();path.style.strokeDasharray=length;path.style.strokeDashoffset=length;
   path.animate([{strokeDashoffset:length,opacity:0},{strokeDashoffset:length*.5,opacity:.65,offset:.35},{strokeDashoffset:0,opacity:.4,offset:.8},{strokeDashoffset:-length,opacity:0}],{duration:1000,fill:'forwards',easing:'ease-in-out'});
   const frames=[];
   for(let i=0;i<=20;i++){const t=i/20,point=path.getPointAtLength(length*t),scale=t<.22?.78+t:1-(t-.22)/.78*.94;frames.push({transform:`translate(${point.x-52}px,${point.y-67}px) scale(${scale}) rotate(${t*18-8}deg)`,opacity:t<.12?t/.12:t>.9?(1-t)/.1:1,offset:t});}
   await card.animate(frames,{duration:950,easing:'cubic-bezier(.3,0,.2,1)',fill:'forwards'}).finished;
   showBag();$('bag-open').animate([{transform:'scale(1)'},{transform:'scale(1.12)',offset:.4},{transform:'scale(1)'}],{duration:360,easing:'ease-out'});
   $('count').animate([{transform:'translateY(6px)',opacity:.3},{transform:'translateY(0)',opacity:1}],{duration:300,easing:'ease-out'});
  }
  notify(`${pieces[index].name}, size ${size}, added to your bag`);
 }finally{
  elements.forEach(el=>el.remove());showBag();state.cartBusy=false;$('save').disabled=state.busy;
  setTimeout(()=>{if(!state.cartBusy){$('cart-label').textContent='Add to bag';$('save').classList.remove('is-added');}},1100);
 }
}

document.querySelectorAll('[data-piece]').forEach(b=>b.onclick=()=>select(+b.dataset.piece));
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
document.querySelectorAll('[data-size]').forEach(b=>b.onclick=()=>{selectedSizes[state.index]=b.dataset.size;update();});
$('inspect').onclick=()=>select(state.index);$('back').onclick=()=>state.mode==='wear'?select(state.index):rack();$('home').onclick=e=>{e.preventDefault();rack();};
let fittingGesture=null,fittingSeed=null,suppressFitClick=false;
$('wear').onclick=()=>{if(suppressFitClick){suppressFitClick=false;return;}state.mode==='wear'?select(state.index):enter('wear',state.index);};
$('previous').onclick=()=>select(state.index-1);$('next').onclick=()=>select(state.index+1);
$('zoom-in').onclick=()=>zoom(1.2);$('zoom-out').onclick=()=>zoom(1/1.2);$('reset').onclick=()=>{state.zoom=1;state.dx=state.dy=0;if(activeVideo)activeVideo.hidden=false;update();};
$('save').onclick=addToBag;
$('bag-open').onclick=()=>$('bag').showModal();$('help').onclick=()=>$('guide').showModal();
world.addEventListener('pointerdown',e=>{gestureIndex=garmentAt(e.clientX,e.clientY);gestureMoved=false;pendingScrub=null;pointerStart={x:e.clientX,y:e.clientY};world.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});drag={x:e.clientX,y:e.clientY,turnSign:null};if(activeVideo){if(!activeVideo.paused)activeVideo.pause();activeVideo._target=activeVideo.currentTime;state.paused=true;updatePause();}if(pointers.size===2){lastTap=null;pointerStart=null;const a=[...pointers.values()];pinch=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);}});
world.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId)){if(e.pointerType==='mouse')world.style.cursor=garmentAt(e.clientX,e.clientY)!==null?'grab':state.mode==='wear'?'grab':'default';return;}
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===2&&state.mode!=='rack'){const a=[...pointers.values()],d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinch)zoom(d/pinch);pinch=d;return;}
 if(!drag)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(drag.turnSign===null&&Math.abs(dx)>.1){
  const time=activeVideo?._target||0,end=activeVideo?activeVideo.duration-1/24:1;
  drag.turnSign=time<.05?Math.sign(dx):time>end-.05?-Math.sign(dx):1;
 }
 const turnDx=dx*(drag.turnSign||1);if(isMobileLayout()&&state.mode==='rack'&&gestureIndex===null){drag.x=e.clientX;drag.y=e.clientY;return;}
 if(state.mode==='wear'&&!activeVideo&&state.zoom===1){pendingScrub={index:state.index,fraction:Math.max(0,Math.min(1,(pendingScrub?.fraction||0)+turnDx/innerWidth))};drag.x=e.clientX;drag.y=e.clientY;return;}if(pointerStart&&Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>7)gestureMoved=true;
 if(gestureMoved&&gestureIndex!==null&&state.zoom===1&&(state.mode==='rack'||state.index!==gestureIndex||state.busy||!activeVideo)){
  const first=!pendingScrub||pendingScrub.index!==gestureIndex;
  const fraction=Math.max(0,Math.min(1,(pendingScrub?.fraction||0)+turnDx/innerWidth));
  pendingScrub={index:gestureIndex,fraction};
  if(first&&(state.mode==='rack'||state.index!==gestureIndex))select(gestureIndex);
  drag.x=e.clientX;drag.y=e.clientY;return;
 }
 if(state.busy)return;
 if(!activeVideo&&state.mode!=='rack'&&state.zoom===1){pendingScrub={index:state.index,fraction:Math.max(0,Math.min(1,(pendingScrub?.fraction||0)+turnDx/innerWidth))};drag.x=e.clientX;drag.y=e.clientY;return;}
 if(activeVideo&&state.zoom===1){const duration=activeVideo.duration-.04,t=activeVideo._target+turnDx/innerWidth*duration;seek(t);}
 else{state.dx+=dx;if(state.mode!=='rack')state.dy+=dy;fit();}
 drag.x=e.clientX;drag.y=e.clientY;
});
function garmentOrder(mode=state.mode,index=state.index){return mode==='rack'?[2,1,0]:[[2,1,0],[2,0,1],[0,1,2]][index];}
function garmentAnchor(index,mode=state.mode,current=state.index){return [.259,.327,.535][garmentOrder(mode,current).indexOf(index)];}
const hitMaps=[];
async function readHitMap(url){const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(new Error('Selection map unavailable'));im.src=url;});const canvas=document.createElement('canvas');canvas.width=im.width;canvas.height=im.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);const rgba=ctx.getImageData(0,0,im.width,im.height).data,labels=new Uint8Array(im.width*im.height);for(let i=0;i<labels.length;i++)labels[i]=rgba[i*4];canvas.width=canvas.height=1;return {width:im.width,height:im.height,pixels:labels};}
async function loadHitMaps(index=0,moving=false){
 const names=['atelier','ivory','slate'],motion=['rotation_v1','ivory_turn','slate_turn'];
 await Promise.all(names.map(async(name,i)=>{if(i!==index)return;if(hitMaps[i]){if(moving&&!hitMaps[i].frames)hitMaps[i].frames=await fetch(`assets/hitmaps-v12/${motion[i]}-v21.json`).then(r=>r.json());return;}const [photo,background,frames]=await Promise.all([readHitMap(`assets/hitmaps-v12/${name}-v21.png`),readHitMap(`assets/hitmaps-v12/${name}-background-v21.png`),moving?fetch(`assets/hitmaps-v12/${motion[i]}-v21.json`).then(r=>r.json()):Promise.resolve(null)]);hitMaps[i]={photo,background,frames};}));
}
function inside(x,y,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
function garmentAtNormalized(x,y){
 if(state.mode==='wear'||x<0||x>=1||y<0||y>=1)return null;
 const index=state.mode==='rack'?0:state.index,map=hitMaps[index];if(!map)return null;
 let raster=map.photo;
 if(activeVideo&&activeVideo._show&&!activeVideo.hidden&&map.frames){
  const motion=map.frames,frame=Math.min(motion.frames.length-1,Math.max(0,Math.round(activeVideo.currentTime/(activeVideo.duration-.04)*(motion.frames.length-1))));
  if(motion.frames[frame]?.some(poly=>inside(x*motion.width,y*motion.height,poly)))return state.index;
  raster=map.background;
 }
 const px=Math.floor(x*raster.width),py=Math.floor(y*raster.height);
 const label=raster.pixels[py*raster.width+px];return label?label-1:null;
}
function garmentAt(clientX,clientY){const r=world.getBoundingClientRect();return garmentAtNormalized((clientX-r.left-view.x)/(5504*view.s),(clientY-r.top-view.y)/(3072*view.s));}
function release(e){
 const click=pointerStart&&!gestureMoved&&Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)<10&&pointers.size===1;
 const index=gestureIndex;pointerStart=null;pointers.delete(e.pointerId);pinch=null;drag=null;gestureIndex=null;gestureMoved=false;
 if(e.type==='pointerup'&&click&&index!==null){const now=performance.now();if(activation&&now-activation.time<550&&Math.hypot(e.clientX-activation.x,e.clientY-activation.y)<28)return;activation={time:now,x:e.clientX,y:e.clientY};pendingScrub=null;select(index);}
}
world.addEventListener('pointerup',release);world.addEventListener('pointercancel',release);
world.addEventListener('dblclick',e=>e.preventDefault());
world.addEventListener('wheel',e=>{if(state.mode==='rack')return;e.preventDefault();zoom(Math.exp(-e.deltaY*.001));},{passive:false});
window.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;if(e.key==='Escape')rack();if(e.key==='+'||e.key==='=')zoom(1.2);if(e.key==='-')zoom(1/1.2);if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const sign=e.key==='ArrowRight'?1:-1;if(activeVideo)seek(activeVideo._target+sign*.2);else select(state.index+sign);}});
window.addEventListener('resize',fit);
$('angle').oninput=()=>{if(activeVideo)seek(Number($('angle').value)/1000*(activeVideo.duration-.04));};
$('pause').onclick=()=>{if(!activeVideo)return;state.paused=!state.paused;const v=activeVideo;if(state.paused)v.pause();else{clearTimeout(v._seekTimer);v._seekTimer=0;state.zoom=1;state.dx=state.dy=0;if(v.ended||v.currentTime>=v.duration-.05){v._target=0;v.currentTime=0;}v._show=true;presentVideo(v);v.play().catch(()=>{state.paused=true;updatePause();});}update();};
var frameRequest;
function applyView(el){
 const width=`${5504*view.s}px`,height=`${3072*view.s}px`;
 const transform=`translate(${view.x.toFixed(3)}px,${view.y.toFixed(3)}px)`;
 if(el.style.width!==width)el.style.width=width;
 if(el.style.height!==height)el.style.height=height;
 if(el.style.transform!==transform)el.style.transform=transform;
}
function scheduleFrame(){if(!frameRequest)frameRequest=requestAnimationFrame(tick);}
function tick(time){
 frameRequest=0;const dt=Math.min(.05,(time-last)/1000||.016);last=time;
 const a=reduced.matches?1:1-Math.exp(-dt*14);let moving=false;
 for(const k of ['x','y','s']){const delta=goal[k]-view[k];if(Math.abs(delta)>(k==='s'?.00001:.05)){view[k]+=delta*a;moving=true;}else view[k]=goal[k];}
 applyView($('photograph'));const entry=$('entry-preview');if(entry)applyView(entry);if(activeVideo)applyView(activeVideo);
 if(moving)scheduleFrame();
}
showBag();update();view={...goal};scheduleFrame();
Promise.all([Promise.resolve(),fetch('media-v22.json?v=24').then(r=>{if(!r.ok)throw new Error('Media configuration unavailable');return r.json();}),loadHitMaps()]).then(([,m])=>{media=m;buildPhotoGrades();state.ready=true;update();const queued=requestedView;requestedView=null;if(queued)enter(queued.mode,queued.index);const warm=()=>setTimeout(()=>{if(state.mode==='rack'&&!state.busy)getVideo(rotationFor(media.products[0])).catch(()=>{});},300);if($('photograph').complete)warm();else $('photograph').addEventListener('load',warm,{once:true});}).catch(()=>notify('The atelier could not load. Please refresh.'));
fetch('products.json').then(r=>r.json()).then(data=>{productData=data;showBag();update();}).catch(()=>{});
window.__CIEL={version:'atelier-v23',frameCacheStats,hitTest:garmentAtNormalized,selectedSizes,state,select,rack,wear:()=>enter('wear',state.index),get video(){return activeVideo;}};

const fittingButton=$('wear');
function previewFit(u){}
function closeFitPreview(){fittingButton.style.setProperty('--fit-progress','0%');fittingButton.style.setProperty('--fit-reveal','100%');$('fit-overlay')?.style.setProperty('--fit-reveal','100%');$('fit-preview-motion').hidden=true;fittingButton.classList.remove('has-live-preview','is-exploring');}
fittingButton.addEventListener('pointermove',e=>{
 const r=fittingButton.getBoundingClientRect();
 if(e.pointerType==='touch'){
  if(!fittingGesture)return;
  const delta=e.clientX-fittingGesture.x;
  if(Math.abs(delta)>8)fittingGesture.moved=true;
  if(!fittingGesture.moved)return;
  fittingGesture.fraction=Math.max(0,Math.min(1,.5+delta/(r.width*.7)));
  fittingButton.classList.add('is-exploring');previewFit(fittingGesture.fraction);
 }else if(!reduced.matches)previewFit((e.clientX-r.left)/r.width);
});
fittingButton.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){fittingGesture={x:e.clientX,moved:false,fraction:.5};fittingButton.setPointerCapture(e.pointerId);}});
fittingButton.addEventListener('pointerup',e=>{
 if(!fittingGesture)return;const gesture=fittingGesture;fittingGesture=null;
 e.preventDefault();suppressFitClick=true;setTimeout(()=>suppressFitClick=false,600);if(gesture.moved&&state.mode!=='wear')fittingSeed=gesture.fraction;state.mode==='wear'?select(state.index):enter('wear',state.index);
 closeFitPreview();
});
fittingButton.addEventListener('pointercancel',()=>{fittingGesture=null;closeFitPreview();});
fittingButton.addEventListener('pointerleave',()=>{if(!fittingGesture)closeFitPreview();});
fittingButton.addEventListener('blur',closeFitPreview);
function preloadFittingMotion(){}
$('wear').addEventListener('pointerenter',preloadFittingMotion);
$('wear').addEventListener('focus',preloadFittingMotion);

function buildPhotoGrades(){const ns='http://www.w3.org/2000/svg';media.wear.forEach((asset,index)=>{const filter=document.createElementNS(ns,'filter');filter.id=`back-grade-${index}`;filter.setAttribute('color-interpolation-filters','sRGB');const transfer=document.createElementNS(ns,'feComponentTransfer');['R','G','B'].forEach((channel,i)=>{const fn=document.createElementNS(ns,'feFunc'+channel);fn.setAttribute('type','linear');fn.setAttribute('slope','1');fn.setAttribute('intercept',asset.backCorrection?.[i]||0);transfer.append(fn);});filter.append(transfer);$('photo-grades').append(filter);});}

$('fit-preview-motion').addEventListener('loadeddata',()=>{$('fit-preview-motion')._ready=true;});
$('fit-preview-motion').addEventListener('seeked',()=>{const clip=$('fit-preview-motion');if(!clip.hidden&&Math.abs(clip.currentTime-(clip._target||0))>.04)clip.currentTime=clip._target;});

// Keep the invitation next to the sheet without covering product controls.
function placeControls(){const box=$('piece').getBoundingClientRect();document.documentElement.style.setProperty('--sheet-top',`${box.top}px`);document.documentElement.style.setProperty('--sheet-height',`${box.height}px`);const b=$('wear').getBoundingClientRect(),overlay=$('fit-overlay');if(overlay){const mobile=isMobileLayout();overlay.style.setProperty('--preview-left',`${Math.max(12,Math.min(innerWidth-(mobile?138:178),mobile?b.left:b.left-186))}px`);overlay.style.setProperty('--preview-top',`${Math.max(76,Math.min(innerHeight-(mobile?222:282),b.top-(mobile?224:190)))}px`);}fit();}
new ResizeObserver(placeControls).observe($('piece'));
$('piece').querySelectorAll('details').forEach(el=>el.addEventListener('toggle',placeControls));
window.addEventListener('resize',placeControls);placeControls();

const fittingOverlay=fittingButton.querySelector('.fit-preview');fittingOverlay.id='fit-overlay';document.body.append(fittingOverlay);placeControls();

$('photograph').addEventListener('load',()=>{$('entry-preview')?.remove();edgeBackgroundKey='';fit();});if($('photograph').complete&&$('photograph').naturalWidth)$('entry-preview')?.remove();

window.visualViewport?.addEventListener('resize',placeControls);

$('mobile-details').addEventListener('click',()=>{
 $('detail-name').textContent=pieces[state.index].name;
 for(const kind of ['composition','care','washing'])$('detail-'+kind).textContent=$(kind).textContent;
 $('product-dialog').showModal();
});

document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&activeVideo){activeVideo.pause();clearTimeout(activeVideo._seekTimer);activeVideo._seekTimer=0;state.paused=true;updatePause();}
});
window.addEventListener('pagehide',()=>stopVideos());
window.addEventListener('pageshow',e=>{if(e.persisted&&state.mode!=='rack'){const mode=state.mode,index=state.index;state.mode='rack';enter(mode,index);}});
