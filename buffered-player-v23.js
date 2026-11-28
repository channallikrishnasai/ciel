// One fully downloaded movie, one decoder. Never fetch photographs per gesture.
const cache=new Map();let total=0;
const limit=16*1024*1024;
export function frameCacheStats(){return {compressedBytes:total,maxCompressedBytes:limit,compressedCount:cache.size};}
export function createFramePlayer(config,url){
 const node=document.createElement('div');node.dataset.framePlayer='true';node._frames=true;node._target=0;
 const abort=new AbortController();let video=null,objectUrl=null,disposed=false,rate=1,loop=false,watch=0,recovering=false;
 const stats=node._stats={bufferedVideo:false,decoded:0,maxDecoded:0,errors:0,requests:0};
 const emit=name=>node.dispatchEvent(new Event(name));
 const wait=(v,name)=>new Promise((resolve,reject)=>{
  const cleanup=()=>{clearTimeout(timer);v.removeEventListener(name,done);v.removeEventListener('error',bad);abort.signal.removeEventListener('abort',cancel);};
  const done=()=>{cleanup();resolve();},bad=()=>{cleanup();reject(new Error('Motion decoder unavailable'));},cancel=()=>{cleanup();reject(new DOMException('View changed','AbortError'));};
  const timer=setTimeout(()=>{cleanup();reject(new Error('Motion preparation timed out'));},12000);
  v.addEventListener(name,done,{once:true});v.addEventListener('error',bad,{once:true});abort.signal.addEventListener('abort',cancel,{once:true});
 });
 function releaseVideo(){if(video){video.pause();video.removeAttribute('src');video.load();video.remove();video=null;}if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}}
 async function prepare(blob,useBlob){
  const v=document.createElement('video');video=v;v.muted=true;v.defaultMuted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';v.style.cssText='display:block;width:100%;height:100%;object-fit:fill';node.append(v);
  const loaded=wait(v,'loadeddata');objectUrl=useBlob?URL.createObjectURL(blob):null;v.src=objectUrl||url;v.load();await loaded;
  await Promise.race([v.play(),new Promise(r=>setTimeout(r,200))]);await new Promise(r=>setTimeout(r,60));v.pause();
  if(v.currentTime>1/48){const aligned=wait(v,'seeked');v.currentTime=0;await aligned;}
  return v;
 }
 function recover(){clearTimeout(watch);watch=setTimeout(async()=>{
  if(disposed||!video?.seeking||recovering)return;recovering=true;
  try{await Promise.race([video.play(),new Promise(r=>setTimeout(r,150))]);await new Promise(r=>setTimeout(r,40));if(!disposed)video.pause();}catch{}finally{recovering=false;if(!disposed){if(video.seeking)recover();else emit('seeked');}}
 },160);}
 Object.defineProperties(node,{
  currentTime:{get:()=>video?.currentTime||0,set:t=>{if(video&&!disposed){video.currentTime=Math.max(0,Math.min(video.duration-1/24,t));recover();}}},
  duration:{get:()=>Number.isFinite(video?.duration)?video.duration:config.duration},
  paused:{get:()=>video?.paused??true},seeking:{get:()=>video?.seeking||false},ended:{get:()=>video?.ended||false},
  playbackRate:{get:()=>rate,set:x=>{rate=x;if(video)video.playbackRate=x;}},loop:{get:()=>loop,set:x=>{loop=x;if(video)video.loop=x;}}
 });
 node.pause=()=>video?.pause();node.play=()=>video?.play()||Promise.resolve();node.load=()=>{};
 node._dispose=()=>{disposed=true;node._disposed=true;clearTimeout(watch);abort.abort();releaseVideo();node.remove();};
 node._ready=(async()=>{
  let blob=cache.get(url);
  if(!blob){stats.requests++;const response=await fetch(url,{signal:abort.signal,priority:'high'});if(!response.ok)throw new Error('Motion download failed');blob=await response.blob();
   cache.set(url,blob);total+=blob.size;while(total>limit){const key=cache.keys().next().value;total-=cache.get(key).size;cache.delete(key);}}
  if(disposed)throw new DOMException('View changed','AbortError');
  try{await prepare(blob,true);stats.transport='blob';}catch(error){if(disposed)throw error;releaseVideo();await prepare(blob,false);stats.transport='http-cache';}
  if(disposed)throw new DOMException('View changed','AbortError');
  video.addEventListener('seeked',()=>{clearTimeout(watch);if(!disposed)emit('seeked');});
  video.addEventListener('timeupdate',()=>{if(!disposed){if(!video.paused&&!recovering)node._target=video.currentTime;emit('timeupdate');}});
  video.addEventListener('ended',()=>emit('ended'));stats.bufferedVideo=true;return node;
 })();return node;
}
