/* QingTai browser prototype. Original canvas rendering; local play and authoritative friend rooms. */
(() => {
  'use strict';
  const P=window.Pool,A=window.PoolAI,$=id=>document.getElementById(id),canvas=$('table'),ctx=canvas.getContext('2d');
  const rooms=window.FriendRooms,net=rooms.net;
  let localReturn=null,syncMotion=false;
  const roomTurn=()=>!net.connecting&&(!net.active||(net.connected&&net.players.every(Boolean)&&net.seat===state.turn&&!net.moving&&!net.pending));
  const O=62,COLORS=['#f6f2dc','#e4b43b','#3475b4','#cc5347','#8063a1','#dd8b3f','#3f8566','#963f49','#252e29','#e4b43b','#3475b4','#cc5347','#8063a1','#dd8b3f','#3f8566','#963f49'];
  let state=P.newState('ai'),angle=0,power=76,spin=0,side=0,locked=false,running=false,replaying=false;
  let aiThinking=false,aiPaused=false,aiJob=0,aiTimer=null,aiMessage='',lastHumanShot=null;
  let shotEvents=null,before=null,lastShot=null,replayReturn=null,predicted=null,predictTimer=null;
  let elapsed=0,accumulator=0,lastTime=0,stepCount=0,toastTimer,placementValid=true,draggingTable=false;
  let touchChargeId=null,suppressTouchClickUntil=0;
  let stroke=null,pocketDrops=[],aimPoint=null,tableCache=null,charge=null,centerTap=null,smartTarget=null,smartJob=0,smartBusy=false,smartReady=false;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const pullDistance=p=>Math.pow(Math.max(0,(p-5)/95),2/3)*80;
  const effects=window.ShotEffects.create(document.querySelector('.table-shell'));
  const SAVE='qingtai-v1';
  try{const raw=localStorage.getItem(SAVE);if(raw){const saved=JSON.parse(raw);if(saved.version===1&&saved.state?.balls?.length&&saved.state.balls.every(b=>Number.isFinite(b.x)&&Number.isFinite(b.y))){state=saved.state;angle=saved.angle||0;power=saved.power||76;spin=saved.spin||0;side=saved.side||0;}}}catch(_){}
  if(!A.LEVELS[state.difficulty])state.difficulty='normal';
  function save(){if(net.active)return;try{localStorage.setItem(SAVE,JSON.stringify({version:1,state,angle,power,spin,side}));}catch(_){}}
  function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),2800);}
  const cue=()=>state.balls.find(b=>b.n===0);
  const isAiTurn=()=>state.mode==='ai'&&state.turn===1&&state.winner===null;
  const canAim=()=>roomTurn()&&!running&&!aiThinking&&!isAiTurn()&&!state.placement&&state.winner===null;
  const modeName=()=>net.active?'好友房 '+net.code:state.mode==='ai'?'人机 · '+A.LEVELS[state.difficulty].label:state.mode==='match'?'同屏双人':'自由练习';
  const playerName=i=>net.active?(i===net.seat?'你':'好友'):state.mode==='ai'?(i===0?'你':'电脑'):state.mode==='practice'?(i===0?'练习者':'目标球'):(i===0?'玩家一':'玩家二');
  function update(){
    document.body.classList.toggle('charging',!!charge);
    document.querySelector('.table-shell').classList.toggle('free-placement',!!state.placement&&!running&&!replaying);
    $('power').value=power;$('powerValue').textContent=Math.round(power)+'%';$('angleValue').textContent=((angle*180/Math.PI+360)%360).toFixed(2)+'°';
    $('spin').value=spin*100;$('spinDot').style.top=(50-spin*50)+'%';$('spinDot').style.left=(50+side*50)+'%';$('aimRuler').setAttribute('aria-valuenow',((angle*180/Math.PI+360)%360).toFixed(2));
    $('spinName').textContent=spin>.08?'高杆 · 跟进':spin<-.08?'低杆 · 拉回':'中杆';
    $('spinName').textContent+=(Math.abs(side)>.03?(side>0?' · 右塞':' · 左塞')+' '+Math.round(Math.abs(side)*100)+'%':'');
    $('spinHelp').textContent=Math.abs(side)>.03?'侧旋改变碰库后的反弹；拖动击点可组合高低杆。':spin>.08?'前旋帮助白球碰撞后继续前进。':spin<-.08?'保留倒旋，碰撞后产生回拉。':'从中心击球，先观察自然走位。';
    $('lockBtn').textContent=locked?'解锁方向':'锁定方向';$('lockBtn').classList.toggle('locked',locked);
    $('lockBtn').setAttribute('aria-pressed',String(locked));
    for(const id of ['shootBtn','lockBtn','fineLeft','fineRight','power','spin','spinPad','resetSpin','precision'])$(id).disabled=!canAim()||(!!charge&&!(id==='shootBtn'&&touchChargeId!==null));
    for(const id of ['newGame','focusReset','matchMode','aiMode','practiceMode','drill','opponent'])$(id).disabled=running||net.active||net.connecting;
    $('retryBtn').disabled=net.active||!(state.mode==='ai'?lastHumanShot:lastShot)||running||aiThinking;$('replayBtn').disabled=net.active||!lastShot||running||aiThinking;
    $('retryBtn').textContent=state.mode==='ai'?'↺ 重打':'↺ 重练';
    for(const mode of ['ai','match','practice']){$(mode+'Mode').classList.toggle('selected',state.mode===mode);$(mode+'Mode').setAttribute('aria-pressed',String(state.mode===mode));}
    $('opponent').value=net.active?'online':state.mode==='ai'?'ai-'+state.difficulty:state.mode;
    $('pauseAI').hidden=state.mode!=='ai';$('pauseAI').textContent=aiPaused?'继续 AI':'暂停 AI';$('pauseAI').setAttribute('aria-pressed',String(aiPaused));
    $('shotCount').textContent=state.winner!==null?`共 ${state.shot} 杆`:`第 ${String(state.shot+1).padStart(2,'0')} 杆`;
    $('phaseLabel').textContent=replaying?'上一杆回放':state.mode==='practice'?'自由练习':state.winner!==null?'本局结束':state.placement?'自由球 · 摆放白球':state.groups[0]?'球组已确定':'开放球局';
    const names=[playerName(0),playerName(1)];
    for(let i=0;i<2;i++){
      const g=state.groups[i];$('player'+i).classList.toggle('active',state.turn===i&&state.winner===null);
      $('player'+i).querySelector('strong').textContent=names[i];
      $('player'+i).querySelector('.turn-tag').textContent=running?'击球中':aiThinking?'思考中':'待出杆';
      $('group'+i).textContent=state.mode==='practice'?(i===0?'训练中':'不计胜负'):g==='solid'?'全色球':g==='stripe'?'花色球':'未定组';
      const ids=g?(g==='solid'?[1,2,3,4,5,6,7]:[9,10,11,12,13,14,15]):(i===0?[1,2,3,4,5,6,7]:[9,10,11,12,13,14,15]);
      const allGone=g&&ids.every(n=>!state.balls.some(b=>b.n===n&&!b.potted));
      $('balls'+i).innerHTML=(allGone?[8]:ids).map(n=>`<span class="mini-ball ${n>8?'striped':''} ${state.balls.find(b=>b.n===n)?.potted?'potted':''}" style="--ball:${COLORS[n]}" title="${n} 号球"><span>${n}</span></span>`).join('');
    }
    let title,description,badge;
    if(replaying){title='再看一次，这一杆';description='按原参数重播。回放结束后自动返回当前球局。';badge='回放中';}
    else if(running){title=(state.mode==='ai'?names[before?.turn??state.turn]+'已出杆':'让球再走一会儿');description='球完全停止后，才会结算这一杆。';badge='击球中';}
    else if(state.winner!==null){title=names[state.winner]+'获胜';description=state.lastMessage;badge='本局结束';}
    else if(isAiTurn()){title=aiPaused?'电脑已暂停':aiThinking?'电脑正在思考':'轮到电脑了';description=aiPaused?'点击「继续 AI」恢复。也可以重打自己上一杆，重新选择线路。':aiMessage||'正在比较进球线路、白球落点和犯规风险。';badge=aiPaused?'已暂停':'电脑回合';}
    else if(state.placement){title=names[state.turn]+'，请摆白球';description=(state.placement==='kitchen'?'白球须摆在开球线左侧，首碰线外目标球。':'点击球台摆放白球，不能与其他球重叠。')+' 双击白球中心确认位置。';badge='自由球';}
    else if(state.mode==='practice'){title=state.shot?'换一种杆法，再来一次':'这一杆，慢慢练';description=state.lastMessage||'进球之外，试着观察白球停在哪里。重练按钮可以恢复上一杆球形。';badge='练习中';}
    else{title=names[state.turn]+(state.break?'，请开球':'，轮到你了');description=state.lastMessage||(state.break?'打进一颗目标球，或让至少四颗不同的目标球碰库。':'先碰己方球，进球后继续出杆。');badge=state.groups[state.turn]?'已定组':'未定组';}
    
    if(net.active&&!running){title=net.connected&&net.players.every(Boolean)?state.winner!==null?names[state.winner]+'获胜':state.turn===net.seat?'轮到你了':'好友回合':rooms.status();description='房间 '+net.code+' · '+rooms.status();}
    $('statusTitle').textContent=title;$('statusDescription').textContent=description;$('statusBadge').textContent=badge;$('modeLabel').textContent=modeName();
    if(state.placement){placementValid=P.validPosition(state.balls,cue().x,cue().y,state.placement==='kitchen');}
    $('tableNotice').textContent=charge?(touchChargeId!==null?'蓄力中 · 松手出杆 · 滑出按钮取消':'蓄力中 · 松开空格出杆 · Esc 取消'):replaying?'回放中 · 即将回到当前球局':running?'观察白球的最终落点':state.winner!==null?'本局结束 · 可重新摆台':isAiTurn()?(aiPaused?'电脑已暂停':'电脑回合 · 正在选择杆路'):state.placement?'摆好白球 · 双击球心确认':aimPoint?'方向键移动瞄点 · Shift 更细':locked?'方向已锁定 · 用微调修正':matchMedia('(pointer: coarse)').matches?'拖动瞄准 · 松手锁定方向':'移动瞄准 · 单击锁定方向';
    if(net.active&&!running&&(!roomTurn()||syncMotion))$('tableNotice').textContent=net.moving?'正在同步球局':net.connected&&net.players.every(Boolean)&&!net.pending?'好友回合':rooms.status();
    $('tableHint').textContent=state.placement?(state.placement==='kitchen'?'阴影区域内摆球 · 首碰线外目标球':'全台自由球 · 避开其他球'):state.mode==='practice'?'练习不计胜负 · 随时比较杆法':state.break?'开球进球不定组':state.groups[state.turn]?'清完本组，下一杆再打黑 8':'合法进球后确定球组';
    $('assistHelp').textContent=$('assist').value==='smart'?(smartBusy?'正在试算球路…':smartReady?'已校准：点击出杆或轻点空格。改动力度需重新选袋。':smartTarget?'已选 '+smartTarget+' 号，请点击目标球袋。':'先点目标球，再点球袋。自动设置方向与力度；无可行路线会提示。'):$('assist').value==='off'?'辅助已关闭，依靠自己的判断出杆。':$('assist').value==='predict'?'白色虚线：当前力度和杆法下的预测。':'显示首碰点及碰撞后的短线。';
    $('shotLog').innerHTML=state.log.length?state.log.map(l=>`<div class="log-entry ${l.foul?'foul':''}"><span class="number">#${String(l.shot).padStart(2,'0')}</span><strong>${state.mode==='practice'?'练习':names[l.player]}</strong><span class="detail">${l.detail}${Number.isFinite(l.power)?`<small class="shot-params">力度 ${Math.round(l.power)}% · ${l.spin>.08?'高杆':l.spin<-.08?'低杆':'中杆'}${Math.abs(l.side||0)>.03?(l.side>0?' · 右塞 ':' · 左塞 ')+Math.round(Math.abs(l.side)*100)+'%':''}</small>`:''}</span><span class="result">${l.result}</span></div>`).join(''):'<p class="empty-log">第一杆之后，这里会记录进球、首碰与判罚。</p>';
    render();
  }
  function requestPrediction(){
    predicted=null;clearTimeout(predictTimer);if(!canAim()||$('assist').value==='off'){render();return;}
    predictTimer=setTimeout(()=>{
      if(!canAim())return;const balls=P.clone(state.balls),e=P.events(),path=[],targetPath=[];P.launch(balls,angle,power,spin,side);let hitTime=null,hit=null,target=null;
      for(let i=0;i<960;i++){P.step(balls,e);const b=balls.find(b=>b.n===0);if(e.first!==null&&hitTime===null){hitTime=e.time;hit={x:b.x,y:b.y};target=e.first;}
        if(i%8===0){if(!b.potted)path.push({x:b.x,y:b.y});const t=balls.find(b=>b.n===target);if(t&&!t.potted)targetPath.push({x:t.x,y:t.y});}
        if($('assist').value==='basic'&&hitTime!==null&&e.time-hitTime>.25)break;
        if(!P.moving(balls))break;
      }
      const b=balls.find(b=>b.n===0);
      predicted={path,targetPath,hit,target,stopped:!P.moving(balls),scratched:b.potted};render();
    },80);
  }
  function changed(){smartJob++;smartBusy=false;smartReady=false;update();requestPrediction();}
  function cancelAI(){aiJob++;clearTimeout(aiTimer);aiThinking=false;aiMessage='';}
  function reset(mode,drill='rack',difficulty=state.difficulty){
    if(net.active)return;
    cancelCharge();centerTap=null;smartTarget=null;aimPoint=null;effects.clear();cancelAI();pocketDrops=[];aiPaused=false;state=P.newState(mode,drill);state.difficulty=A.LEVELS[difficulty]?difficulty:'normal';angle=drill==='straight'?-Math.PI/2:drill==='position'?Math.atan2(-210,170):0;power=drill==='rack'?82:35;spin=0;side=0;locked=false;lastShot=null;lastHumanShot=null;$('drill').value=drill==='rack'?'':drill;save();changed();scheduleAI();
  }
  let pendingReset=null;
  function askReset(mode,drill='rack',difficulty=state.difficulty){if(net.active)return;if(state.shot>0||state.winner!==null){cancelAI();pendingReset={mode,drill,difficulty};$('resetDialog').showModal();update();return;}reset(mode,drill,difficulty);}
  $('confirmReset').onclick=()=>{const p=pendingReset;pendingReset=null;$('resetDialog').close();if(p)reset(p.mode,p.drill,p.difficulty);};
  function cancelReset(){pendingReset=null;$('drill').value=state.drill==='rack'?'':state.drill;update();setTimeout(scheduleAI,0);}
  $('cancelReset').onclick=()=>{cancelReset();$('resetDialog').close();};$('resetDialog').addEventListener('cancel',cancelReset);
  function shoot(fromAI=false,fromRoom=false){
    if(net.active&&!fromRoom){if(canAim()&&!smartBusy)rooms.action('shot',{angle,power,spin,side});return;}
    if(smartBusy)return;
    if(!fromRoom&&(fromAI?(!isAiTurn()||running||state.placement||aiPaused):!canAim()))return;smartTarget=null;aimPoint=null;effects.clear();before=P.clone(state);shotEvents=P.events();elapsed=0;stepCount=0;accumulator=0;running=true;predicted=null;clearTimeout(predictTimer);
    lastShot={before:P.clone(before),angle,power,spin,side};if(state.mode==='ai'&&!fromAI)lastHumanShot=lastShot;stroke={t:.18,hit:false,angle,power,spin,side,x:cue().x,y:cue().y};update();
  }
  function finish(){
    running=false;stroke=null;
    if(net.active){changed();return;}
    if(replaying){state=replayReturn;replayReturn=null;replaying=false;toast('回放结束，已回到当前球局');}
    else{P.settle(state,before,shotEvents);state.log[0].power=lastShot.power;state.log[0].spin=lastShot.spin;state.log[0].side=lastShot.side||0;locked=false;save();effects.show(window.ShotEffects.describe(state,playerName));}
    changed();scheduleAI();
  }
  function retry(){if(net.active)return;cancelCharge();centerTap=null;const shot=state.mode==='ai'?lastHumanShot:lastShot;if(!shot||running)return;pocketDrops=[];aimPoint=null;effects.clear();cancelAI();state=P.clone(shot.before);angle=shot.angle;power=shot.power;spin=shot.spin;side=shot.side||0;lastShot=shot;locked=true;save();changed();toast('已恢复出杆前球形，可调整参数重试');scheduleAI();}
  function replay(){if(net.active)return;cancelCharge();centerTap=null;if(!lastShot||running||aiThinking)return;pocketDrops=[];aimPoint=null;effects.clear();cancelAI();replayReturn=P.clone(state);state=P.clone(lastShot.before);shotEvents=P.events();replaying=true;running=true;elapsed=0;stepCount=0;accumulator=0;predicted=null;stroke={t:.18,hit:false,angle:lastShot.angle,power:lastShot.power,spin:lastShot.spin,side:lastShot.side||0,x:cue().x,y:cue().y};update();}
  function scheduleAI(){
    if(net.connecting||!isAiTurn()||running||aiThinking||aiPaused||pendingReset||document.hidden||$('rulesDialog').open||$('toolsDialog').open)return;
    const job=++aiJob;aiThinking=true;aiMessage=state.placement?'电脑正在选择自由球位置。':'电脑正在比较可行球路。';update();
    aiTimer=setTimeout(async()=>{
      try{
        const shot=await A.chooseAsync(state,state.difficulty,{cancelled:()=>job!==aiJob||aiPaused||document.hidden});
        if(job!==aiJob||aiPaused)return;
        if(!shot){aiPaused=true;aiThinking=false;aiMessage='未找到可执行杆路，点击继续重试。';update();return;}
        if(shot.placement){if(!P.validPosition(state.balls,shot.placement.x,shot.placement.y,state.placement==='kitchen'))throw Error('Invalid AI placement');Object.assign(cue(),shot.placement);state.kitchenShot=state.placement==='kitchen';state.placement=null;}
        angle=shot.angle;power=shot.power;spin=shot.spin;side=shot.side||0;locked=true;aiMessage=shot.target?`电脑瞄准 ${shot.target} 号 · ${Math.round(power)}% 力度`:'电脑准备出杆';update();
        aiTimer=setTimeout(()=>{if(job!==aiJob||aiPaused)return;aiThinking=false;shoot(true);},650);
      }catch(error){if(job!==aiJob)return;aiThinking=false;aiPaused=true;update();toast('电脑计算暂时中断，可点击继续 AI 重试');console.error(error);}
    },600);
  }
  function beginCharge(){
    if(charge||smartBusy||!canAim())return;
    charge={start:performance.now(),power,locked,lastPredict:0};locked=true;update();
  }
  function cancelCharge(){
    if(!charge)return;
    power=charge.power;locked=charge.locked;charge=null;changed();
  }
  function releaseCharge(){
    if(!charge)return;
    if(document.hidden||document.querySelector('dialog[open]')||!canAim()){cancelCharge();return;}
    charge=null;shoot();
  }
  function confirmPlacement(){
    const b=cue();if(!roomTurn()||!state.placement||running||aiThinking||isAiTurn())return;
    if(!P.validPosition(state.balls,b.x,b.y,state.placement==='kitchen')){toast('当前位置不可摆球，请避开其他球并遵守摆球范围');return;}
    if(net.active){centerTap=null;rooms.action('place',{x:b.x,y:b.y});return;}
    effects.clear();centerTap=null;state.kitchenShot=state.placement==='kitchen';state.placement=null;locked=false;save();changed();
  }
  function frame(time){
    const delta=Math.min((time-lastTime)/1000||0,.08);lastTime=time;
    if(charge){
      const held=performance.now()-charge.start;
      if(held>180){const next=Math.min(100,5+(held-180)*.045);if(Math.round(next)!==Math.round(power)){power=next;update();}if(held-charge.lastPredict>160){charge.lastPredict=held;requestPrediction();}}
    }
    if(stroke){stroke.t+=delta*(replaying?.7:1);if(!stroke.hit&&stroke.t>=.30){P.launch(state.balls,stroke.angle,stroke.power,stroke.spin,stroke.side);stroke.hit=true;window.GameAudio.hit('cue',(80+stroke.power*13.5)/1430,state.balls.find(b=>b.n===0).x);accumulator=0;}if(stroke.t>.52)stroke=null;render();}
    if(pocketDrops.length){pocketDrops=pocketDrops.filter(d=>(d.t+=delta)<.35);render();}
    if(running&&(!stroke||stroke.hit)){accumulator+=delta*(replaying?.7:1);while(accumulator>=P.DT){const active=state.balls.filter(b=>!b.potted);P.step(state.balls,shotEvents,P.DT,window.GameAudio.hit);for(const b of active)if(b.potted){const hole=P.pockets.reduce((a,p)=>Math.hypot(b.x-p.x,b.y-p.y)<Math.hypot(b.x-a.x,b.y-a.y)?p:a);pocketDrops.push({b:P.clone(b),hole,t:0});}for(const ball of state.balls)window.BallRenderer.advance(ball,P.DT);accumulator-=P.DT;elapsed+=P.DT;stepCount++;if(!P.moving(state.balls)||elapsed>32){for(const b of state.balls)b.vx=b.vy=b.sx=b.sy=b.wz=0;finish();break;}}render();}
    requestAnimationFrame(frame);
  }
  function roundRect(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}}
  const texture=document.createElement('canvas');texture.width=240;texture.height=120;const tc=texture.getContext('2d');let seed=416;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<5500;i++){tc.fillStyle=rand()>.5?'rgba(225,245,202,.045)':'rgba(0,22,10,.045)';tc.fillRect(rand()*240,rand()*120,1,1);}const felt=ctx.createPattern(texture,'repeat');
  function path(points,color,dash,width=1.5){if(points.length<2)return;ctx.save();ctx.beginPath();ctx.setLineDash(dash);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.stroke();ctx.restore();}
  function render(){
    ctx.setTransform(canvas.width/1124,0,0,canvas.height/624,0,0);ctx.clearRect(0,0,1124,624);ctx.save();ctx.translate(O,O);
    if(tableCache){ctx.drawImage(tableCache,-O,-O,1124,624);}else{
    ctx.shadowColor='#000a';ctx.shadowBlur=19;ctx.shadowOffsetY=9;roundRect(-43,-29,1086,584,27,'#151510');ctx.shadowBlur=0;ctx.shadowOffsetY=0;const apron=ctx.createLinearGradient(0,500,0,555);apron.addColorStop(0,'#60452e');apron.addColorStop(.35,'#402b20');apron.addColorStop(1,'#1b1714');roundRect(-40,-25,1080,577,24,apron,'#9b74464d');roundRect(-40,-40,1080,580,26,'#714c31','#b79862');
    const wood=ctx.createLinearGradient(0,-37,0,535);wood.addColorStop(0,'#b58a58');wood.addColorStop(.12,'#71472e');wood.addColorStop(.5,'#503523');wood.addColorStop(.9,'#714a30');wood.addColorStop(1,'#bc9561');roundRect(-34,-34,1068,568,24,wood,'#ad966550');
    for(let k=0;k<5;k++){ctx.strokeStyle='#d9c3980b';ctx.strokeRect(-29+k*3,-29+k*3,1058-k*6,558-k*6);}
    roundRect(-13,-13,1026,526,12,'#123d2c');
    const cloth=ctx.createRadialGradient(450,210,40,500,250,650);cloth.addColorStop(0,'#408555');cloth.addColorStop(.65,'#2d7148');cloth.addColorStop(1,'#205438');ctx.fillStyle=cloth;ctx.fillRect(0,0,1000,500);ctx.fillStyle=felt;ctx.fillRect(0,0,1000,500);
    // Raised cushion faces terminate at the physics nose coordinates.
    for(const [x1,y1,x2,y2] of P.rails.slice(0,6)){
      const horizontal=y1===y2,outer=horizontal?(y1===0?-15:15):(x1===0?-15:15);
      const bevel=horizontal?ctx.createLinearGradient(0,y1+outer,0,y1):ctx.createLinearGradient(x1+outer,0,x1,0);
      bevel.addColorStop(0,'#5b9b64');bevel.addColorStop(.25,'#3e7d4e');bevel.addColorStop(1,'#153e2b');ctx.fillStyle=bevel;
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x2+(horizontal?0:outer),y2+(horizontal?outer:0));ctx.lineTo(x1+(horizontal?0:outer),y1+(horizontal?outer:0));ctx.closePath();ctx.fill();
    }
    for(const [x,y,w,h] of [[0,0,22,500],[978,0,22,500],[0,478,1000,22]]){
      const shade=w===22?ctx.createLinearGradient(x,0,x+w,0):ctx.createLinearGradient(0,y,0,y+h);
      shade.addColorStop(0,w===22&&x===0?'#061b1744':'#061b1700');shade.addColorStop(1,w===22&&x===0?'#061b1700':'#061b1744');ctx.fillStyle=shade;ctx.fillRect(x,y,w,h);
    }
    const edge=ctx.createLinearGradient(0,0,0,20);edge.addColorStop(0,'#071e1a66');edge.addColorStop(1,'#071e1a00');ctx.fillStyle=edge;ctx.fillRect(25,0,950,20);
    ctx.strokeStyle='#d1e5b618';ctx.setLineDash([4,7]);ctx.beginPath();ctx.moveTo(250,10);ctx.lineTo(250,490);ctx.stroke();ctx.setLineDash([]);
    for(const x of [250,500,735]){ctx.beginPath();ctx.arc(x,250,2,0,Math.PI*2);ctx.fillStyle='#d1e5b640';ctx.fill();}
    ctx.save();ctx.textAlign='center';ctx.fillStyle='#e7e4c40b';ctx.font='500 26px Georgia';ctx.fillText('Q I N G T A I',500,283);ctx.restore();
    for(const p of P.pockets){ctx.beginPath();ctx.arc(p.x,p.y,p.x===500?27:31,0,Math.PI*2);const rim=ctx.createLinearGradient(p.x-24,p.y-24,p.x+24,p.y+24);rim.addColorStop(0,'#d0b57c');rim.addColorStop(.4,'#8c754c');rim.addColorStop(1,'#453a29');ctx.fillStyle=rim;ctx.fill();ctx.beginPath();ctx.arc(p.x,p.y,p.x===500?24:28,0,Math.PI*2);const hole=ctx.createRadialGradient(p.x-3,p.y-3,1,p.x,p.y,28);hole.addColorStop(0,'#020605');hole.addColorStop(.6,'#060e0a');hole.addColorStop(.86,'#172019');hole.addColorStop(1,'#473e2b');ctx.fillStyle=hole;ctx.fill();ctx.beginPath();ctx.arc(p.x,p.y+2,p.x===500?21:25,.12,Math.PI-.12);ctx.strokeStyle='#c7ac7745';ctx.lineWidth=1.5;ctx.stroke();}
    ctx.lineCap='round';for(const rail of P.rails){ctx.lineWidth=2;ctx.strokeStyle='#123e29';ctx.beginPath();ctx.moveTo(rail[0],rail[1]);ctx.lineTo(rail[2],rail[3]);ctx.stroke();ctx.lineWidth=.7;ctx.strokeStyle='#92bd7b60';ctx.stroke();}
    for(const x of [125,250,375,625,750,875])for(const y of [-23,523]){ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle='#dfc895';ctx.fillRect(-2,-2,4,4);ctx.restore();}
    for(const y of [125,250,375])for(const x of [-23,1023]){ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle='#dfc895';ctx.fillRect(-2,-2,4,4);ctx.restore();}
    tableCache=document.createElement('canvas');tableCache.width=canvas.width;tableCache.height=canvas.height;tableCache.getContext('2d').drawImage(canvas,0,0);
    }
    if(state.placement){ctx.fillStyle='#cfe6ad18';ctx.fillRect(12,12,state.placement==='kitchen'?238:976,476);ctx.strokeStyle='#b6ce8a88';ctx.setLineDash([6,5]);ctx.strokeRect(12,12,state.placement==='kitchen'?238:976,476);ctx.setLineDash([]);}
    ctx.save();ctx.beginPath();ctx.rect(-15,-15,1030,530);ctx.clip();
    if(predicted&&!running&&!state.placement){path(predicted.path,'#f1f5de9c',[6,6]);path(predicted.targetPath,'#d7c18bb0',[4,6]);if(predicted.hit){ctx.beginPath();ctx.arc(predicted.hit.x,predicted.hit.y,P.R,0,Math.PI*2);ctx.strokeStyle='#f4f5d99e';ctx.lineWidth=1;ctx.stroke();}if($('assist').value==='predict'&&predicted.stopped&&!predicted.scratched&&predicted.path.length){const end=predicted.path[predicted.path.length-1];ctx.beginPath();ctx.arc(end.x,end.y,16,0,Math.PI*2);ctx.strokeStyle='#d8d49a';ctx.setLineDash([3,3]);ctx.stroke();ctx.setLineDash([]);}}
    ctx.restore();
    for(const drop of pocketDrops){ctx.save();ctx.beginPath();ctx.arc(drop.hole.x,drop.hole.y,drop.hole.r+2,0,Math.PI*2);ctx.clip();const f=reducedMotion.matches?1:Math.min(1,drop.t/.32);ctx.globalAlpha=1-f;const b={...drop.b,x:drop.b.x+(drop.hole.x-drop.b.x)*f,y:drop.b.y+(drop.hole.y-drop.b.y)*f};window.BallRenderer.draw(ctx,b,P.R*(1-.8*f),COLORS[b.n]);ctx.restore();}
    for(const drop of pocketDrops){
      const t=drop.t/.35,h=drop.hole,good=drop.b.n!==0;
      ctx.save();ctx.translate(h.x,h.y);ctx.globalAlpha=(1-t)*.85;
      const color=good?'#f8d888':'#f4a18e';ctx.strokeStyle=color;ctx.lineWidth=2*(1-t)+.5;
      const radius=reducedMotion.matches?29:24+25*t;
      ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke();
      if(!reducedMotion.matches&&good){
        ctx.strokeStyle='#fff5c7';ctx.lineWidth=1;
        for(let i=0;i<10;i++){const a=i*Math.PI/5+drop.b.n*.3,r=25+t*(20+(i%3)*8);ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(a)*(r+4*(1-t)),Math.sin(a)*(r+4*(1-t)));ctx.stroke();}
      }
      const inwardY=h.y<250?1:-1;
      ctx.font='600 12px "Segoe UI"';ctx.textAlign='center';ctx.fillStyle=color;
      ctx.fillText(good?drop.b.n+' 号入袋':'白球落袋',0,inwardY*(53+(reducedMotion.matches?0:t*6)));
      ctx.restore();
    }
    const c=cue();if(c&&!c.potted&&(stroke||canAim()||(aiThinking&&!state.placement))){
      ctx.save();ctx.translate(stroke?stroke.x:c.x,stroke?stroke.y:c.y);ctx.rotate(stroke?stroke.angle:angle);
      let pullback=stroke?(stroke.t<.18?(pullDistance(stroke.power))*Math.sin(stroke.t/.18*Math.PI/2):stroke.t<.30?(pullDistance(stroke.power))*(1-(stroke.t-.18)/.12)**2-8*((stroke.t-.18)/.12):-8+22*Math.min(1,(stroke.t-.30)/.22)):pullDistance(power);
      const origin=stroke||c,dir=stroke?stroke.angle:angle,dx=-Math.cos(dir),dy=-Math.sin(dir);
      const reach=Math.min(Math.abs(dx)<1e-6?Infinity:((dx>0?1050:-50)-origin.x)/dx,Math.abs(dy)<1e-6?Infinity:((dy>0?550:-50)-origin.y)/dy);
      pullback=Math.min(pullback,Math.max(0,reach-65));const length=Math.max(40,Math.min(300,reach-pullback-5));
      const grad=ctx.createLinearGradient(-length-pullback,0,-18-pullback,0);grad.addColorStop(0,'#35483d');grad.addColorStop(.25,'#927045');grad.addColorStop(.7,'#d7b77b');grad.addColorStop(1,'#f0dba9');
      ctx.beginPath();ctx.moveTo(-19-pullback,-3);ctx.lineTo(-length-pullback,-6);ctx.lineTo(-length-pullback,6);ctx.lineTo(-19-pullback,3);ctx.closePath();ctx.shadowColor='#0008';ctx.shadowBlur=4;ctx.shadowOffsetY=4;ctx.fillStyle=grad;ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.strokeStyle='#fff4ca77';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(-23-pullback,-1);ctx.lineTo(-length+8-pullback,-3);ctx.stroke();ctx.fillStyle='#87b9b3';ctx.fillRect(-21-pullback,-3,4,6);
      if($('assist').value!=='off'){ctx.strokeStyle='#e7edd360';ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(46,0);ctx.stroke();}ctx.restore();
    }
    if($('assist').value==='smart'&&canAim()){const t=state.balls.find(b=>b.n===smartTarget&&!b.potted);if(t){ctx.beginPath();ctx.arc(t.x,t.y,P.R+5,0,Math.PI*2);ctx.strokeStyle='#f4cf78';ctx.lineWidth=1.5;ctx.stroke();}}
    for(const b of state.balls.filter(b=>!b.potted).sort((a,b)=>a.n===0?1:b.n===0?-1:0))drawBall(b);
    if(aimPoint&&canAim()){
      ctx.save();ctx.translate(aimPoint.x,aimPoint.y);ctx.strokeStyle='#111e1b';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,5,0,Math.PI*2);ctx.moveTo(-11,0);ctx.lineTo(-7,0);ctx.moveTo(7,0);ctx.lineTo(11,0);ctx.moveTo(0,-11);ctx.lineTo(0,-7);ctx.moveTo(0,7);ctx.lineTo(0,11);ctx.stroke();ctx.strokeStyle='#f9dc8c';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();
    }
    if(state.placement&&c){ctx.beginPath();ctx.arc(c.x,c.y,18,0,Math.PI*2);ctx.strokeStyle=placementValid?'#e1d396':'#f3a08a';ctx.lineWidth=2;ctx.setLineDash([3,4]);ctx.stroke();ctx.setLineDash([]);}
    ctx.restore();
    const lens=$('aimLens'),lc=lens.getContext('2d'),focus=(!running&&predicted?.hit)||c||{x:500,y:250};
    lc.clearRect(0,0,lens.width,lens.height);const sx=Math.max(0,Math.min(1014,focus.x+O-55)),sy=Math.max(0,Math.min(564,focus.y+O-30));
    lc.drawImage(canvas,sx*canvas.width/1124,sy*canvas.height/624,110*canvas.width/1124,60*canvas.height/624,0,0,440,240);
    lc.strokeStyle='#e6d6aa60';lc.lineWidth=1;lc.beginPath();lc.moveTo(210,120);lc.lineTo(230,120);lc.moveTo(220,110);lc.lineTo(220,130);lc.stroke();
    const hint=$('aimFeedback');hint.classList.remove('warning');
    if(running)hint.textContent='观察白球运动与旋转后的走向。';
    else if(isAiTurn())hint.textContent=aiPaused?'电脑暂停中。':'电脑回合，等待选球与出杆。';
    else if(state.placement)hint.textContent='摆好白球后，双击白球中心确认。';
    else if(predicted?.target){const legal=state.mode==='practice'||A.targets(state).some(b=>b.n===predicted.target);hint.textContent=(legal?'预计首碰 ':'注意：首碰错误，')+predicted.target+' 号'+(predicted.scratched?' · 有白球落袋风险':$('assist').value==='predict'?(predicted.stopped?' · 圆圈为预计停位':' · 仅展示前 4 秒'):' · 放大观察碰撞位置');hint.classList.toggle('warning',!legal||predicted.scratched);}
    else hint.textContent=$('assist').value==='off'?'辅助已关闭，观察白球附近。':predicted?'预测范围内未碰球，试着调整方向。':'锁定方向后，用微调找准碰撞点。';
  }
  function drawBall(b){window.BallRenderer.draw(ctx,b,P.R,COLORS[b.n]);}
  function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*1124-O,y:(e.clientY-r.top)/r.height*624-O};}
  function setAim(e){const p=point(e),b=cue();if(b&&Math.hypot(p.x-b.x,p.y-b.y)>8){aimPoint=null;angle=Math.atan2(p.y-b.y,p.x-b.x);changed();}}
  canvas.addEventListener('pointermove',e=>{if(canAim()&&!charge&&!smartBusy&&$('assist').value!=='smart'&&!locked&&(e.pointerType==='mouse'||draggingTable))setAim(e);});
  canvas.addEventListener('pointerdown',e=>{if(!roomTurn()||running||charge||aiThinking||isAiTurn()||state.winner!==null||e.button>0)return;canvas.focus();if(state.placement){
      const p=point(e),b=cue(),tolerance=e.pointerType==='touch'?Math.max(P.R*.8,Math.min(30,12*1124/canvas.getBoundingClientRect().width)):P.R*.8;
      if(Math.hypot(p.x-b.x,p.y-b.y)<=tolerance){const now=performance.now();if(centerTap&&now-centerTap.time<420){centerTap=null;confirmPlacement();}else centerTap={time:now};return;}
      centerTap=null;b.x=Math.max(P.R,Math.min(P.W-P.R,p.x));b.y=Math.max(P.R,Math.min(P.H-P.R,p.y));changed();if(placementValid){clearTimeout(toastTimer);$('toast').classList.remove('visible');}return;
    }if($('assist').value==='smart'){smartClick(point(e));return;}if(e.pointerType!=='mouse'){locked=false;draggingTable=true;canvas.setPointerCapture(e.pointerId);setAim(e);}else{if(!locked)setAim(e);locked=!locked;changed();}});
  canvas.addEventListener('pointerup',e=>{if(draggingTable){draggingTable=false;locked=true;changed();}});
  canvas.addEventListener('pointercancel',()=>{draggingTable=false;});
  $('lockBtn').onclick=()=>{if(canAim()){locked=!locked;changed();}};
  function fine(d){if(canAim()&&!charge){aimPoint=null;angle+=d;locked=true;changed();}}
  function moveAimPoint(key,precise){
    if(!canAim()||charge)return;
    const b=cue(),dx=Math.cos(angle),dy=Math.sin(angle);
    if(!aimPoint){
      const candidates=state.balls.filter(t=>t.n&&!t.potted).map(t=>({distance:(t.x-b.x)*dx+(t.y-b.y)*dy,offset:Math.abs((t.x-b.x)*dy-(t.y-b.y)*dx)})).filter(t=>t.distance>2*P.R&&t.offset<2*P.R).sort((a,b)=>a.distance-b.distance);
      const edgeX=Math.abs(dx)<1e-8?Infinity:((dx>0?P.W:0)-b.x)/dx,edgeY=Math.abs(dy)<1e-8?Infinity:((dy>0?P.H:0)-b.y)/dy;
      const distance=Math.max(0,Math.min(candidates[0]?.distance??200,edgeX,edgeY));
      aimPoint={x:b.x+dx*distance,y:b.y+dy*distance};
    }
    const step=precise?.05:.5;
    const next={x:Math.max(0,Math.min(P.W,aimPoint.x+(key==='ArrowRight'?step:key==='ArrowLeft'?-step:0))),y:Math.max(0,Math.min(P.H,aimPoint.y+(key==='ArrowDown'?step:key==='ArrowUp'?-step:0)))};
    if(Math.hypot(next.x-b.x,next.y-b.y)<8)return;
    aimPoint=next;angle=Math.atan2(next.y-b.y,next.x-b.x);locked=true;changed();
  }
  const fineStep=()=>Number($('precision').value)*Math.PI/180;
  $('fineLeft').onclick=()=>fine(-fineStep());$('fineRight').onclick=()=>fine(fineStep());
  $('power').oninput=e=>{power=Number(e.target.value);changed();};$('spin').oninput=e=>{spin=Number(e.target.value)/100;side=Math.sign(side)*Math.min(Math.abs(side),Math.sqrt(Math.max(0,.64-spin*spin)));changed();};
  function setSpin(e){if(!canAim())return;const r=$('spinPad').getBoundingClientRect();side=((e.clientX-r.left)/r.width-.5)*2;spin=(.5-(e.clientY-r.top)/r.height)*2;const d=Math.hypot(side,spin);if(d>.8){side*=.8/d;spin*=.8/d;}changed();}
  let spinDrag=false;
  $('spinPad').onpointerdown=e=>{if(!canAim())return;spinDrag=true;e.currentTarget.setPointerCapture(e.pointerId);setSpin(e);};
  $('spinPad').onpointermove=e=>{if(spinDrag)setSpin(e);};
  $('spinPad').onpointerup=$('spinPad').onpointercancel=()=>{spinDrag=false;};
  $('spinPad').onkeydown=e=>{if(!canAim()||!e.key.startsWith('Arrow'))return;e.preventDefault();e.stopPropagation();side+=e.key==='ArrowLeft'?-.02:e.key==='ArrowRight'?.02:0;spin+=e.key==='ArrowUp'?.02:e.key==='ArrowDown'?-.02:0;const d=Math.hypot(side,spin);if(d>.8){side*=.8/d;spin*=.8/d;}changed();};
  $('resetSpin').onclick=$('spinPad').ondblclick=()=>{spin=0;side=0;changed();};
  let rulerX=null;
  $('aimRuler').onpointerdown=e=>{if(!canAim())return;rulerX=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);};
  $('aimRuler').onpointermove=e=>{if(rulerX===null)return;fine((e.clientX-rulerX)*fineStep());rulerX=e.clientX;};
  $('aimRuler').onpointerup=$('aimRuler').onpointercancel=()=>{rulerX=null;};
  async function smartClick(p){
    if(!canAim()||charge)return;
    const target=state.balls.find(b=>b.n&&!b.potted&&Math.hypot(b.x-p.x,b.y-p.y)<P.R*2);
    if(target){if(state.mode!=='practice'&&!A.targets(state).some(b=>b.n===target.n)){toast('请选择当前可合法击打的目标球');return;}smartTarget=target.n;locked=true;changed();return;}
    const pocket=P.pockets.findIndex(h=>Math.hypot(h.x-p.x,h.y-p.y)<38);
    if(pocket<0||!smartTarget){toast('先点目标球，再点目标袋口');return;}
    const job=++smartJob;smartBusy=true;update();
    const shot=await window.SmartAssist.plan(state,smartTarget,pocket,()=>job!==smartJob||!canAim());
    if(job!==smartJob)return;smartBusy=false;
    if(!shot){update();toast('未找到安全直进路线，请换球或换袋');return;}
    angle=shot.angle;power=shot.power;spin=side=0;locked=true;aimPoint=null;changed();smartReady=true;update();toast('球路已校准，点击出杆或轻点空格；改变力度会改变结果');
  }
  $('assist').onchange=()=>{smartTarget=null;changed();};

  const shootButton=$('shootBtn');
  shootButton.onpointerdown=e=>{
    if(e.pointerType==='mouse'||e.button>0||!canAim()||charge||smartBusy)return;
    e.preventDefault();touchChargeId=e.pointerId;suppressTouchClickUntil=performance.now()+1000;
    shootButton.setPointerCapture(e.pointerId);beginCharge();
  };
  shootButton.onpointerup=e=>{
    if(e.pointerId!==touchChargeId)return;e.preventDefault();
    const r=shootButton.getBoundingClientRect(),inside=e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
    suppressTouchClickUntil=performance.now()+1000;touchChargeId=null;
    if(inside)releaseCharge();else cancelCharge();
  };
  shootButton.onpointercancel=shootButton.onlostpointercapture=e=>{if(e.pointerId===touchChargeId){touchChargeId=null;cancelCharge();}};
  shootButton.oncontextmenu=e=>e.preventDefault();
  shootButton.onclick=()=>{if(performance.now()>=suppressTouchClickUntil)shoot();};
  $('retryBtn').onclick=retry;$('replayBtn').onclick=replay;
  $('newGame').onclick=$('focusReset').onclick=()=>askReset(state.mode,state.drill);$('matchMode').onclick=()=>{if(state.mode!=='match')askReset('match');};$('practiceMode').onclick=()=>{if(state.mode!=='practice')askReset('practice');};$('aiMode').onclick=()=>{if(state.mode!=='ai')askReset('ai');};
  $('opponent').onchange=e=>{const value=e.target.value;if(value.startsWith('ai-')){const difficulty=value.slice(3);if(state.mode==='ai'){cancelAI();state.difficulty=difficulty;save();changed();scheduleAI();toast('AI 难度已更新');}else askReset('ai','rack',difficulty);}else askReset(value);};
  $('pauseAI').onclick=()=>{aiPaused=!aiPaused;if(aiPaused)cancelAI();changed();if(!aiPaused)scheduleAI();else if(running)toast('本杆结束后暂停 AI');};
  $('drill').onchange=e=>{if(e.target.value)askReset('practice',e.target.value);};
  const toolsDialog=$('toolsDialog');$('toolsBtn').onclick=()=>{cancelAI();toolsDialog.showModal();update();};$('closeTools').onclick=()=>toolsDialog.close();toolsDialog.addEventListener('close',scheduleAI);
  const dialog=$('rulesDialog');$('rulesBtn').onclick=()=>{cancelAI();dialog.showModal();update();};$('closeRules').onclick=$('understood').onclick=()=>dialog.close();dialog.addEventListener('close',scheduleAI);dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||e.ctrlKey||e.altKey||e.metaKey||e.target.isContentEditable||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||e.target.id==='spinPad')return;if(e.code==='Space'&&(e.target.tagName!=='BUTTON'||e.target.id==='shootBtn')){e.preventDefault();if(!e.repeat)beginCharge();}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();moveAimPoint(e.key,e.shiftKey);}if(e.key==='Escape'){if(charge){e.preventDefault();cancelCharge();}else if(canAim()){aimPoint=null;locked=false;changed();}}});
  document.addEventListener('keyup',e=>{if(e.code==='Space'&&charge){e.preventDefault();releaseCharge();}});
  window.addEventListener('blur',cancelCharge);
  document.addEventListener('pointerdown',()=>{if(charge)cancelCharge();},true);
  document.addEventListener('visibilitychange',()=>{lastTime=performance.now();accumulator=0;if(document.hidden){cancelCharge();cancelAI();}else scheduleAI();});
  window.addEventListener('beforeunload',()=>{if(!running)save();});
  function fitCanvas(){
    if(innerWidth>820||matchMedia('(orientation: landscape) and (max-height: 600px)').matches){const wrap=canvas.parentElement;const w=Math.max(1,Math.min(wrap.clientWidth-4,wrap.clientHeight*1124/624));canvas.style.width=w+'px';canvas.style.height=(w*624/1124)+'px';}
    else{canvas.style.width='';canvas.style.height='';}
    const scale=Math.max(1,Math.min(2,canvas.getBoundingClientRect().width/1124*(devicePixelRatio||1)));
    const width=Math.round(1124*scale),height=Math.round(624*scale);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;tableCache=null;}
    render();
  }
  function setFocus(on){if(on&&innerWidth<=820){toast('横屏或电脑窗口可使用专注模式');return;}document.body.classList.toggle('focus',on);$('focusBtn').textContent=on?'退出专注 ⛶':'专注模式 ⛶';$('focusBtn').setAttribute('aria-pressed',String(on));window.scrollTo(0,0);requestAnimationFrame(fitCanvas);}
  $('focusBtn').onclick=()=>setFocus(!document.body.classList.contains('focus'));
  new ResizeObserver(fitCanvas).observe(canvas.parentElement);
  window.addEventListener('resize',()=>{if(innerWidth<=820&&document.body.classList.contains('focus'))setFocus(false);});
  function roomSnapshot(m){
    cancelAI();charge=null;touchChargeId=null;smartJob++;smartBusy=false;smartTarget=null;smartReady=false;
    clearTimeout(predictTimer);predicted=null;stroke=null;running=false;replaying=false;pocketDrops=[];aimPoint=null;centerTap=null;
    state=P.clone(m.state);locked=false;syncMotion=m.room.moving;lastShot=null;lastHumanShot=null;elapsed=accumulator=0;
    changed();
  }
  rooms.init({
    canEnter:()=>!running&&!charge&&!$('resetDialog').open,
    finished:()=>state.winner!==null,
    notify:toast,
    prepare(){cancelAI();},
    joinFailed(){update();scheduleAI();},
    welcome(m,first){if(first)localReturn={state:P.clone(state),angle,power,spin,side};roomSnapshot(m);effects.clear();},
    status(){if(net.active||net.connecting){if(!roomTurn()&&charge){power=charge.power;charge=null;touchChargeId=null;}update();}},
    disconnect(){charge=null;touchChargeId=null;predicted=null;update();},
    shot(m){roomSnapshot(m);syncMotion=false;({angle,power,spin,side}=m.shot);shoot(false,true);},
    state(m){roomSnapshot(m);if(m.type==='result')effects.show(window.ShotEffects.describe(state,playerName));else effects.clear();},
    frame(m){if(syncMotion&&m.revision===net.revision){state.balls=P.clone(m.balls);for(const b of state.balls)window.BallRenderer.advance(b,.15);render();}},
    leave(){charge=null;touchChargeId=null;running=false;replaying=false;stroke=null;syncMotion=false;effects.clear();pocketDrops=[];lastShot=lastHumanShot=null;smartJob++;smartBusy=false;smartTarget=null;smartReady=false;clearTimeout(predictTimer);predicted=null;aimPoint=null;centerTap=null;if(localReturn){({state,angle,power,spin,side}=localReturn);localReturn=null;}changed();scheduleAI();}
  });
  changed();scheduleAI();requestAnimationFrame(frame);
})();
