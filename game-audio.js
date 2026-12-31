/* Original synthesized impact sounds and a quiet ambient pad; no external audio. */
(()=>{
 let ctx,master,musicNodes=[],enabled=true,music=false,lastImpact=0;
 try{enabled=localStorage.getItem('qingtai-sound')!=='off';}catch(_){}
 function start(){try{if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=.18;master.connect(ctx.destination);}if(ctx.state==='suspended')ctx.resume().catch(()=>{});}catch(_){} }
 function hit(kind,strength=1){if(!enabled||document.hidden)return;start();if(!ctx||ctx.state!=='running')return;
  const now=ctx.currentTime;if(kind==='collision'&&now-lastImpact<.06)return;lastImpact=now;
  const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';const freq=kind==='pocket'?130:kind==='cue'?340:580;
  o.frequency.setValueAtTime(freq,now);o.frequency.exponentialRampToValueAtTime(freq*.35,now+.09);
  g.gain.setValueAtTime(Math.min(.7,.12+strength*.35),now);g.gain.exponentialRampToValueAtTime(.001,now+.12);o.connect(g);g.connect(master);o.start();o.stop(now+.13);o.onended=()=>{o.disconnect();g.disconnect();};
 }
 function stopMusic(){for(const n of musicNodes){try{n.stop();}catch(_){}n.disconnect();}musicNodes=[];}
 function playMusic(){stopMusic();if(!music||!ctx||document.hidden)return;for(const freq of [130.81,196,261.63,329.63]){const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=freq;g.gain.value=.035;o.connect(g);g.connect(master);o.start();o.onended=()=>g.disconnect();musicNodes.push(o);}}
 const bar=document.createElement('div');bar.className='audio-controls';bar.innerHTML='<button id="soundToggle" type="button"></button><button id="musicToggle" type="button">音乐：关</button>';document.querySelector('.room-right').append(bar);
 const sound=document.getElementById('soundToggle'),bg=document.getElementById('musicToggle');function label(){sound.textContent='音效：'+(enabled?'开':'关');sound.setAttribute('aria-pressed',String(enabled));bg.textContent='音乐：'+(music?'开':'关');bg.setAttribute('aria-pressed',String(music));}label();
 sound.onclick=()=>{start();enabled=!enabled;try{localStorage.setItem('qingtai-sound',enabled?'on':'off');}catch(_){}label();};bg.onclick=()=>{start();music=!music;playMusic();label();};
 document.addEventListener('pointerdown',start,{once:true});document.addEventListener('keydown',start,{once:true});document.addEventListener('visibilitychange',()=>{if(document.hidden){stopMusic();if(ctx)ctx.suspend();}else if(ctx){ctx.resume().then(playMusic).catch(()=>{});}});
 window.GameAudio={hit};
})();
