'use strict';
const {randomInt,randomBytes}=require('node:crypto');
const P=require('../physics.js');
const VERSION=1,TTL=24*60*60*1000;
class Rooms {
  constructor({persist=()=>{},now=Date.now,maxRooms=200}={}){this.rooms=new Map();this.persist=persist;this.now=now;this.maxRooms=maxRooms;}
  send(ws,data){if(ws?.readyState===1){if(ws.bufferedAmount>262144){ws.close(1013,'Slow connection');return;}ws.send(JSON.stringify(data));}}
  public(r){return {code:r.code,revision:r.revision,players:r.players.map(p=>!!p?.ws),seated:r.players.map(Boolean),moving:!!r.motion,votes:r.votes};}
  broadcast(r,data){for(const p of r.players)this.send(p?.ws,data);}
  presence(r){this.broadcast(r,{type:'presence',room:this.public(r)});}
  snapshot(r,type='state'){return {type,room:this.public(r),state:P.clone(r.state)};}
  fail(ws,message){this.send(ws,{type:'error',message});}
  save(){this.persist(this.export());}
  export(){return [...this.rooms.values()].map(r=>({code:r.code,revision:r.revision,state:r.state,motion:r.motion,updated:r.updated,players:r.players.map(p=>p?{token:p.token}:null),votes:r.votes}));}
  restore(records){for(const r of records){if(!r||!/^[0-9]{6}$/.test(r.code)||!r.state?.balls||this.now()-r.updated>TTL)continue;r.players=r.players.map(p=>p?{token:p.token,ws:null}:null);r.votes=[false,false];this.rooms.set(r.code,r);if(r.motion){while(r.motion)this.advance(r,1/30,false);}}}
  welcome(ws,r,seat){const p=r.players[seat];if(p.ws&&p.ws!==ws){const old=p.ws;old.room=null;this.send(old,{type:'replaced',message:'此座位已在另一个页面恢复'});old.close(4001,'Session resumed elsewhere');}p.ws=ws;ws.room=r.code;ws.seat=seat;r.updated=this.now();this.send(ws,{...this.snapshot(r,'welcome'),seat,token:p.token,protocol:VERSION});this.presence(r);this.save();}
  handle(ws,m){
    if(!m||typeof m!=='object')return this.fail(ws,'请求格式错误');
    if(m.type==='ping'){this.send(ws,{type:'pong'});return;}
    if(m.type==='create'||m.type==='join'||m.type==='resume'){
      if(m.protocol!==VERSION)return this.fail(ws,'版本不同，请双方刷新网页');
      if(ws.room)return this.fail(ws,'请先退出当前房间');
      if(m.type==='create'){
        if(this.rooms.size>=this.maxRooms)return this.fail(ws,'房间已满，请稍后再试');
        let code;do{code=String(randomInt(100000,1000000));}while(this.rooms.has(code));
        const r={code,revision:0,state:P.newState('match'),players:[{token:randomBytes(24).toString('hex'),ws:null},null],motion:null,updated:this.now(),votes:[false,false]};
        this.rooms.set(code,r);this.welcome(ws,r,0);return;
      }
      const r=this.rooms.get(String(m.code));
      if(!r)return this.fail(ws,'房间不存在或已过期，请重新创建');
      if(m.type==='resume'){
        const seat=r.players.findIndex(p=>p&&typeof m.token==='string'&&p.token===m.token);
        if(seat<0)return this.fail(ws,'无法恢复座位，请使用原浏览器或重新创建房间');
        this.welcome(ws,r,seat);return;
      }
      if(r.players[1])return this.fail(ws,'房间已有两人，断线玩家的座位会保留');
      r.players[1]={token:randomBytes(24).toString('hex'),ws:null};this.welcome(ws,r,1);return;
    }
    const r=this.rooms.get(ws.room);if(!r||r.players[ws.seat]?.ws!==ws)return this.fail(ws,'请先加入房间');
    if(m.type==='sync'){this.send(ws,this.snapshot(r));return;}
    if(m.type==='leave'){this.broadcast(r,{type:'closed',message:'房间已结束，已返回单机球局'});for(const p of r.players)if(p?.ws)p.ws.room=null;this.rooms.delete(r.code);this.save();return;}
    if(m.type==='rematch'){
      if(r.motion||r.state.winner===null)return this.fail(ws,'本局结束后才能再来一局');
      r.votes[ws.seat]=true;
      if(r.votes.every(Boolean)&&r.players.every(p=>p?.ws)){r.state=P.newState('match');r.revision++;r.votes=[false,false];r.updated=this.now();this.broadcast(r,this.snapshot(r));this.save();}else this.presence(r);
      return;
    }
    if(!['shot','place'].includes(m.type))return this.fail(ws,'不支持的操作');
    if(r.motion||r.state.winner!==null)return this.fail(ws,'请等待本杆结束');
    if(!r.players.every(p=>p?.ws))return this.fail(ws,'等待好友连接后继续');
    if(r.state.turn!==ws.seat)return this.fail(ws,'还没轮到你');
    if(m.revision!==r.revision)return this.fail(ws,'球局已更新，请等待同步');
    if(m.type==='place'){
      if(!r.state.placement||!Number.isFinite(m.x)||!Number.isFinite(m.y)||!P.validPosition(r.state.balls,m.x,m.y,r.state.placement==='kitchen'))return this.fail(ws,'白球位置无效');
      Object.assign(r.state.balls.find(b=>b.n===0),P.ball(0,m.x,m.y));r.state.kitchenShot=r.state.placement==='kitchen';r.state.placement=null;r.revision++;r.updated=this.now();this.broadcast(r,this.snapshot(r));this.save();return;
    }
    if(r.state.placement)return this.fail(ws,'请先确认白球位置');
    if(!['angle','power','spin','side'].every(k=>Number.isFinite(m[k]))||Math.abs(m.angle)>Math.PI*100||m.power<5||m.power>100||Math.hypot(m.spin,m.side)>.800001)return this.fail(ws,'击球参数无效');
    const shot={angle:m.angle,power:m.power,spin:m.spin,side:m.side};
    r.revision++;r.motion={before:P.clone(r.state),events:P.events(),shot,elapsed:0,accumulator:0,frame:0,delay:.12};r.updated=this.now();
    this.broadcast(r,{type:'shot',room:this.public(r),state:P.clone(r.state),shot});
    P.launch(r.state.balls,shot.angle,shot.power,shot.spin,shot.side);this.save();
  }
  advance(r,dt,broadcast=true){
    const m=r.motion;if(!m)return;
    if(m.delay>0){m.delay-=dt;return;}
    m.accumulator+=dt;
    while(m.accumulator>=P.DT){P.step(r.state.balls,m.events);m.accumulator-=P.DT;m.elapsed+=P.DT;
      if(!P.moving(r.state.balls)||m.elapsed>32){for(const b of r.state.balls)b.vx=b.vy=b.sx=b.sy=b.wz=0;P.settle(r.state,m.before,m.events);Object.assign(r.state.log[0],{power:m.shot.power,spin:m.shot.spin,side:m.shot.side});r.motion=null;r.revision++;r.updated=this.now();if(broadcast){this.broadcast(r,this.snapshot(r,'result'));this.save();}return;}
    }
    m.frame+=dt;if(broadcast&&m.frame>=.15){m.frame=0;this.broadcast(r,{type:'frame',revision:r.revision,balls:r.state.balls});}
  }
  tick(dt){for(const r of this.rooms.values()){if(r.motion)this.advance(r,dt);else if(this.now()-r.updated>TTL){this.broadcast(r,{type:'closed',message:'房间已过期'});for(const p of r.players)if(p?.ws)p.ws.room=null;this.rooms.delete(r.code);this.save();}}}
  disconnect(ws){const r=this.rooms.get(ws.room);if(r&&r.players[ws.seat]?.ws===ws){r.players[ws.seat].ws=null;this.presence(r);}}
}
module.exports={Rooms,VERSION};
