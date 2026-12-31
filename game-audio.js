/* Original synthesized impact sounds and a quiet ambient pad; no external audio. */
(()=>{
 let ctx,master,musicNodes=[],enabled=true,music=false,voices=[],buffers=new Map(),variant=0;
 try{enabled=localStorage.getItem('qingtai-sound')!=='off';}catch(_){}
 function start(){try{if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=.65;const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-12;limiter.knee.value=8;limiter.ratio.value=8;limiter.attack.value=.002;limiter.release.value=.09;master.connect(limiter);limiter.connect(ctx.destination);}if(ctx.state==='suspended')ctx.resume().catch(()=>{});}catch(_){} }
 // Short noise transients and inharmonic, rapidly damped material resonances.
 // These are original synthesized effects, not recorded samples or musical notes.
 function buffer(kind,hard,v){
  const key=kind+hard+v;if(buffers.has(key))return buffers.get(key);
  const profiles={collision:[.085,1950,3460,.009,.004],cue:[.09,880,2370,.012,.006],cushion:[.13,170,430,.025,.014],pocket:[.24,115,310,.04,.022]};
  const [duration,f1,f2,decay,noiseDecay]=profiles[kind]||profiles.collision;
  const out=ctx.createBuffer(1,Math.ceil(duration*ctx.sampleRate),ctx.sampleRate),data=out.getChannelData(0);
  let seed=731+v*131,low=0;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
  const pitch=1+(v-1)*.025,bright=.55+hard*.22;
  for(let i=0;i<data.length;i++){
   const t=i/ctx.sampleRate,n=random();low+=.15*(n-low);
   const noise=(kind==='cushion'||kind==='pocket')?low:n*.8+low*.2;
   let value=noise*bright*Math.exp(-t/noiseDecay)+.34*Math.sin(2*Math.PI*f1*pitch*t)*Math.exp(-t/decay)+.16*Math.sin(2*Math.PI*f2*pitch*t)*Math.exp(-t/(decay*.55));
   if(kind==='pocket')for(const delay of [.052,.091])if(t>delay)value+=.22*low*Math.exp(-(t-delay)/.019);
   data[i]=value*Math.min(1,t/.0003)*Math.min(1,(duration-t)/.006);
  }
  let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x));for(let i=0;i<data.length;i++)data[i]*=.9/Math.max(.9,peak);
  buffers.set(key,out);return out;
 }
 function hit(kind,strength=1,x=500){
  if(!enabled||document.hidden)return;start();if(!ctx||ctx.state!=='running')return;
  strength=Number.isFinite(strength)?Math.max(0,Math.min(1,strength)):0;if(strength<.012)return;
  const now=ctx.currentTime;
  // Preserve simultaneous rack collisions, while bounding peak load.
  voices=voices.filter(v=>v.end>now);if(voices.length>=24){const old=voices.shift();old.source.stop();}
  const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
  source.buffer=buffer(kind,Math.min(2,Math.floor(strength*3)),variant++%3);
  gain.gain.value=(kind==='pocket'?.45:.75)*Math.pow(strength,.65);
  pan.pan.value=Number.isFinite(x)?Math.max(-.75,Math.min(.75,(x/1000*2-1)*.75)):0;
  source.connect(gain);gain.connect(pan);pan.connect(master);source.start(now);
  voices.push({source,end:now+source.buffer.duration});source.onended=()=>{source.disconnect();gain.disconnect();pan.disconnect();};
 }
 function stopMusic(){for(const n of musicNodes){try{n.stop();}catch(_){}n.disconnect();}musicNodes=[];}
 function playMusic(){stopMusic();if(!music||!ctx||document.hidden)return;for(const freq of [130.81,196,261.63,329.63]){const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=freq;g.gain.value=.01;o.connect(g);g.connect(master);o.start();o.onended=()=>g.disconnect();musicNodes.push(o);}}
 const bar=document.createElement('div');bar.className='audio-controls';bar.innerHTML='<button id="soundToggle" type="button"></button><button id="musicToggle" type="button">音乐：关</button>';document.querySelector('.room-right').append(bar);
 const sound=document.getElementById('soundToggle'),bg=document.getElementById('musicToggle');function label(){sound.textContent='音效：'+(enabled?'开':'关');sound.setAttribute('aria-pressed',String(enabled));bg.textContent='音乐：'+(music?'开':'关');bg.setAttribute('aria-pressed',String(music));}label();
 sound.onclick=()=>{start();enabled=!enabled;try{localStorage.setItem('qingtai-sound',enabled?'on':'off');}catch(_){}label();};bg.onclick=()=>{start();music=!music;playMusic();label();};
 document.addEventListener('pointerdown',start,{once:true});document.addEventListener('keydown',start,{once:true});document.addEventListener('visibilitychange',()=>{if(document.hidden){stopMusic();if(ctx)ctx.suspend();}else if(ctx){ctx.resume().then(playMusic).catch(()=>{});}});
 window.GameAudio={hit};
})();
