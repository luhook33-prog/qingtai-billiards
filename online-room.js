/* Friend-room transport and controls. The server owns turn order and results. */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id),endpoint=window.QINGTAI_ROOM_SERVER||'';
 const net={active:false,connecting:false,connected:false,seat:-1,code:'',revision:0,players:[false,false],seated:[false,false],moving:false,pending:false,votes:[false,false]};
 let bridge,ws,credentials=null,retryTimer,heartbeat,watchdog,attempt=0,manual=false,lastPacket=0,actionTimer;
 const storageKey='qingtai-room:'+endpoint;
 const button=document.createElement('button');button.id='friendRoomsBtn';button.className='text-button';button.textContent='好友房';document.querySelector('.header-actions').prepend(button);
 const onlineOption=document.createElement('option');onlineOption.value='online';onlineOption.textContent='好友对战';onlineOption.disabled=true;$('opponent').append(onlineOption);
 const dialog=document.createElement('dialog');dialog.id='friendRoomsDialog';
 dialog.innerHTML='<div class="dialog-heading"><h2>好友对战</h2><button id="closeFriendRooms" aria-label="关闭好友房">×</button></div><p id="roomStatus" role="status" aria-live="polite">创建房间，邀请一位好友。</p><div id="roomLobby"><button id="createRoom" class="room-primary">创建房间</button><label for="roomCode">输入 6 位房间号</label><div class="room-join"><input id="roomCode" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="房间号"><button id="joinRoom">加入</button></div></div><div id="roomInside" hidden><div class="room-number" id="roomNumber"></div><p id="roomSeats"></p><button id="copyRoomLink">复制邀请链接</button><button id="roomReconnect">重新连接</button><button id="rematchRoom">再来一局</button><p id="rematchStatus"></p><button id="leaveRoom">结束房间并返回单机</button></div><p class="room-tip">两人轮流出杆。断线保留座位，返回本页面后自动重连。</p>';
 document.body.append(dialog);
 function say(text){$('roomStatus').textContent=text;}
 function remember(){try{if(credentials)sessionStorage.setItem(storageKey,JSON.stringify(credentials));else sessionStorage.removeItem(storageKey);}catch(_){}}
 function roomInfo(r){Object.assign(net,{code:r.code,revision:r.revision,players:r.players,seated:r.seated,moving:r.moving,votes:r.votes});}
 function status(){return !net.connected?'连接中断 · 正在重连':!net.seated[1]?'等待好友加入':!net.players.every(Boolean)?'好友暂时离线 · 等待重连':net.moving?'击球中':net.pending?'等待服务器确认':'双方已连接';}
 function refresh(){
  button.textContent=net.active?'房间 '+net.code:'好友房';
  $('roomLobby').hidden=net.active;$('roomInside').hidden=!net.active;
  $('roomReconnect').hidden=net.connected;
  $('leaveRoom').textContent=net.connected?'结束房间并返回单机':'返回单机（房间暂保留）';
  $('roomNumber').textContent=net.code;
  $('roomSeats').textContent=net.active?`你是${net.seat===0?'房主':'好友'} · ${status()}`:'';
  $('rematchRoom').hidden=!bridge?.finished();
  $('rematchStatus').hidden=!net.votes.some(Boolean);
  $('rematchRoom').disabled=!net.connected||net.moving||!bridge?.finished();
  $('rematchStatus').textContent=net.votes.some(Boolean)?net.votes[net.seat]?'已请求再来一局，等待好友同意':'好友想再来一局，点击按钮同意':'';
  if(net.active)say(status());
  bridge?.status(net);
 }
 function clearAction(){net.pending=false;clearTimeout(actionTimer);}
 function send(data){if(ws?.readyState!==WebSocket.OPEN)return false;ws.send(JSON.stringify(data));return true;}
 function action(type,data={}){
  if(!net.active||!net.connected||net.pending)return false;
  net.pending=true;refresh();
  if(!send({type,revision:net.revision,...data})){clearAction();refresh();return false;}
  actionTimer=setTimeout(()=>{if(ws?.readyState===WebSocket.OPEN)ws.close();},8000);return true;
 }
 function stop(){manual=true;clearTimeout(retryTimer);clearInterval(heartbeat);clearInterval(watchdog);clearAction();if(ws){const old=ws;ws=null;old.close();}net.connected=false;net.connecting=false;}
 function exit(message){stop();credentials=null;remember();const active=net.active;net.active=false;net.code='';net.seat=-1;net.players=[false,false];net.seated=[false,false];net.moving=false;net.votes=[false,false];if(active)bridge.leave();refresh();say(message||'已返回单机');history.replaceState(null,'',location.pathname+location.search);}
 function reconnect(){if(!credentials)return;connect('resume',credentials);}
 function connect(type,data={}){
  if(!endpoint){say('好友房服务尚未上线，单机模式可正常游玩。');return;}
  if(!net.active&&!bridge.canEnter()){say('请等当前一杆结束后再进入好友房。');return;}
  if(!/^wss?:\/\//.test(endpoint)){say('房间服务地址无效');return;}
  stop();manual=false;net.connected=false;net.connecting=true;bridge.prepare();refresh();say('正在连接，免费服务器首次唤醒可能需要约一分钟…');
  $('createRoom').disabled=$('joinRoom').disabled=true;
  const socket=new WebSocket(endpoint);ws=socket;lastPacket=Date.now();
  const timeout=setTimeout(()=>socket.close(),90000);
  socket.onopen=()=>{lastPacket=Date.now();socket.send(JSON.stringify({type,protocol:1,...data}));heartbeat=setInterval(()=>send({type:'ping'}),10000);watchdog=setInterval(()=>{if(Date.now()-lastPacket>25000)socket.close();},5000);};
  socket.onmessage=e=>{
   if(ws!==socket)return;lastPacket=Date.now();let m;try{m=JSON.parse(e.data);}catch(_){return;}
   if(m.type==='pong')return;
   if(m.type==='welcome'){
    clearTimeout(timeout);attempt=0;clearAction();credentials={code:m.room.code,token:m.token};remember();net.connected=true;net.connecting=false;net.seat=m.seat;roomInfo(m.room);
    const first=!net.active;net.active=true;bridge.welcome(m,first);refresh();$('createRoom').disabled=$('joinRoom').disabled=false;return;
   }
   if(m.type==='error'){
    clearAction();refresh();say(m.message);bridge.notify(m.message);
    if(!net.connected){clearTimeout(timeout);stop();$('createRoom').disabled=$('joinRoom').disabled=false;if(type==='resume'){credentials=null;remember();$('roomReconnect').hidden=true;}bridge.joinFailed();refresh();say(m.message);}else send({type:'sync'});
    return;
   }
   if(m.type==='closed'||m.type==='replaced'){exit(m.message);bridge.notify(m.message);return;}
   if(!net.active)return;
   if(m.room)roomInfo(m.room);
   if(m.type==='presence'){refresh();return;}
   if(m.type==='shot'){clearAction();bridge.shot(m);refresh();return;}
   if(m.type==='result'||m.type==='state'){clearAction();bridge.state(m);refresh();return;}
   if(m.type==='frame')bridge.frame(m);
  };
  socket.onclose=()=>{
   clearTimeout(timeout);if(ws!==socket)return;clearInterval(heartbeat);clearInterval(watchdog);clearAction();net.connected=false;net.connecting=false;bridge.joinFailed();refresh();$('createRoom').disabled=$('joinRoom').disabled=false;
   if(net.active){bridge.disconnect();refresh();}else say('连接失败，请稍后重试。');
   if(!manual&&credentials)retryTimer=setTimeout(reconnect,Math.min(10000,1000*2**attempt++));
  };
  socket.onerror=()=>{};
 }
 button.onclick=()=>{if(!endpoint)say('好友房服务尚未上线，单机模式可正常游玩。');dialog.showModal();};
 $('closeFriendRooms').onclick=()=>dialog.close();
 $('createRoom').onclick=()=>connect('create');
 $('joinRoom').onclick=()=>{const code=$('roomCode').value.trim();if(!/^\d{6}$/.test(code)){say('请输入 6 位房间号');return;}connect('join',{code});};
 $('roomCode').onkeydown=e=>{if(e.key==='Enter')$('joinRoom').click();};
 $('roomReconnect').onclick=reconnect;
 $('leaveRoom').onclick=()=>{if(net.connected)send({type:'leave'});exit();dialog.close();};
 $('rematchRoom').onclick=()=>{send({type:'rematch'});};
 $('copyRoomLink').onclick=async()=>{const url=new URL(location.href);url.search='';url.hash='room='+net.code;try{await navigator.clipboard.writeText(url.href);say('邀请链接已复制，发给好友即可');}catch(_){say('复制下方链接发给好友');let input=$('roomInvite');if(!input){input=document.createElement('input');input.id='roomInvite';input.readOnly=true;$('roomInside').append(input);}input.value=url.href;input.focus();input.select();}};
 window.addEventListener('online',()=>{if(net.active&&!net.connected)reconnect();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&net.active){if(ws?.readyState===WebSocket.OPEN)send({type:'sync'});else reconnect();}});
 window.FriendRooms={net,action,status,init(callbacks){bridge=callbacks;try{credentials=JSON.parse(sessionStorage.getItem(storageKey)||'null');}catch(_){}const code=new URLSearchParams(location.hash.slice(1)).get('room');if(code&&/^\d{6}$/.test(code)){$('roomCode').value=code;dialog.showModal();say('点击加入，与好友开始对战');}if(endpoint&&credentials){reconnect();}else if(!endpoint&&code)say('好友房服务尚未上线');refresh();}};
})();
