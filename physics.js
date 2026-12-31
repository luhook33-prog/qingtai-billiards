/* Independent, fixed-step pool simulation and practice rules. No third-party assets. */
(function (root) {
  'use strict';
  const W=1000,H=500,R=11.25,DT=1/240;
  const pockets=[{x:0,y:0,r:23},{x:500,y:-8,r:21},{x:1000,y:0,r:23},{x:0,y:500,r:23},{x:500,y:508,r:21},{x:1000,y:500,r:23}];
  const rails=[
    [30,0,474,0],[526,0,970,0],[30,500,474,500],[526,500,970,500],
    [0,30,0,470],[1000,30,1000,470],
    [30,0,14,-14],[0,30,-14,14],[970,0,986,-14],[1000,30,1014,14],
    [30,500,14,514],[0,470,-14,486],[970,500,986,514],[1000,470,1014,486],
    [474,0,479,-18],[526,0,521,-18],[474,500,479,518],[526,500,521,518]
  ];
  const clone=o=>JSON.parse(JSON.stringify(o));
  function ball(n,x,y){return {n,x,y,vx:0,vy:0,sx:0,sy:0,potted:false};}
  function rack(){const list=[ball(0,245,250)];const ids=[1,9,2,10,8,3,4,11,5,12,13,6,14,7,15];let i=0;for(let col=0;col<5;col++)for(let row=0;row<=col;row++)list.push(ball(ids[i++],735+col*(R*2+.25)*Math.sqrt(3)/2,250+(row-col/2)*(R*2+.25)));return list;}
  function newState(mode='match',drill='rack'){
    let balls=rack();
    if(drill==='straight')balls=[ball(0,500,360),ball(1,500,160)];
    if(drill==='spin')balls=[ball(0,300,250),ball(1,600,250),ball(9,850,390)];
    if(drill==='position')balls=[ball(0,330,360),ball(1,500,150),ball(2,780,300)];
    return {balls,mode,drill,turn:0,groups:[null,null],shot:0,break:drill==='rack',placement:null,kitchenShot:false,winner:null,log:[],lastMessage:'',foul:false};
  }
  function events(){return {first:null,pots:[],rails:[],railsAfter:false,time:0};}
  function launch(balls,angle,power,spin,side=0){const b=balls.find(b=>b.n===0);if(!b||b.potted)return;const v=80+power*13.5;b.vx=Math.cos(angle)*v;b.vy=Math.sin(angle)*v;b.sx=b.vx*spin*1.5;b.sy=b.vy*spin*1.5;b.wz=-side*v/R*.65;}
  function moving(balls){return balls.some(b=>!b.potted&&(Math.hypot(b.vx,b.vy)>1||Math.hypot(b.sx,b.sy)>2||Math.abs(b.wz||0)>.08));}
  function step(balls,e,dt=DT,onImpact=null){
    e.time+=dt;
    for(const b of balls){
      if(b.potted)continue;
      b.wz=Math.sign(b.wz||0)*Math.max(0,Math.abs(b.wz||0)-3*dt);
      const ux=b.vx-b.sx,uy=b.vy-b.sy,slip=Math.hypot(ux,uy);
      if(slip>1){const dv=Math.min(180*dt,slip/3.5),ax=-ux/slip*dv,ay=-uy/slip*dv;b.vx+=ax;b.vy+=ay;b.sx-=ax*2.5;b.sy-=ay*2.5;}
      else{const speed=Math.hypot(b.vx,b.vy);const f=speed>0?Math.max(0,speed-24*dt)/speed:0;b.vx*=f;b.vy*=f;b.sx=b.vx;b.sy=b.vy;}
      if(Math.hypot(b.vx,b.vy)<1&&Math.hypot(b.sx,b.sy)<2){b.vx=b.vy=b.sx=b.sy=0;}
      b.x+=b.vx*dt;b.y+=b.vy*dt;
      let p=pockets.find(p=>Math.hypot(b.x-p.x,b.y-p.y)<p.r);
      if(!p&&(b.x < -40||b.x>W+40||b.y < -40||b.y>H+40))p=pockets.reduce((a,p)=>Math.hypot(b.x-p.x,b.y-p.y)<Math.hypot(b.x-a.x,b.y-a.y)?p:a);
      if(p){if(onImpact)onImpact('pocket',Math.max(.18,Math.hypot(b.vx,b.vy)/1430),p.x);b.potted=true;b.vx=b.vy=b.sx=b.sy=b.wz=0;e.pots.push(b.n);continue;}
      for(const [x1,y1,x2,y2]of rails){const dx=x2-x1,dy=y2-y1,t=Math.max(0,Math.min(1,((b.x-x1)*dx+(b.y-y1)*dy)/(dx*dx+dy*dy)));const px=x1+t*dx,py=y1+t*dy;let nx=b.x-px,ny=b.y-py,d=Math.hypot(nx,ny);if(d<R&&d>0.0001){nx/=d;ny/=d;b.x+=nx*(R-d+.01);b.y+=ny*(R-d+.01);const vn=b.vx*nx+b.vy*ny;if(vn<0){if(onImpact)onImpact('cushion',-vn/1430,b.x);b.vx-=1.79*vn*nx;b.vy-=1.79*vn*ny;const tx=-ny,ty=nx,slipT=b.vx*tx+b.vy*ty-(b.wz||0)*R;
          const jt=Math.max(-.12*Math.abs(vn),Math.min(.12*Math.abs(vn),-slipT/3.5));
          b.vx+=jt*tx;b.vy+=jt*ty;b.wz=(b.wz||0)-2.5*jt/R;b.sx*=.72;b.sy*=.72;if(!e.rails.includes(b.n))e.rails.push(b.n);if(e.first!==null)e.railsAfter=true;}}}
    }
    for(let i=0;i<balls.length;i++){const a=balls[i];if(a.potted)continue;for(let j=i+1;j<balls.length;j++){const b=balls[j];if(b.potted)continue;let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>=R*2)continue;if(d<.00001){dx=1;dy=0;d=1;}
      const nx=dx/d,ny=dy/d,overlap=2*R-d;a.x-=nx*overlap*.5;b.x+=nx*overlap*.5;a.y-=ny*overlap*.5;b.y+=ny*overlap*.5;
      const rel=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;if(rel<=0)continue;if(onImpact)onImpact('collision',rel/1430,(a.x+b.x)/2);const impulse=rel*.985;a.vx-=impulse*nx;a.vy-=impulse*ny;b.vx+=impulse*nx;b.vy+=impulse*ny;
      if(e.first===null&&(a.n===0||b.n===0))e.first=a.n===0?b.n:a.n;
    }}
  }
  function group(n){return n>=1&&n<=7?'solid':n>=9?'stripe':null;}
  function validPosition(balls,x,y,kitchen=false){return x>=R&&x<=W-R&&y>=R&&y<=H-R&&(!kitchen||x<=250)&&!balls.some(b=>b.n!==0&&!b.potted&&Math.hypot(x-b.x,y-b.y)<2*R+.2)&&!pockets.some(p=>Math.hypot(x-p.x,y-p.y)<p.r+R);}
  function respot(balls,n,x=735,y=250){let b=balls.find(b=>b.n===n);if(!b){b=ball(n,x,y);balls.push(b);}for(let k=0;k<1000;k++){const xx=k===0?x:40+(k%40)*23,yy=k===0?y:40+Math.floor(k/40)*23;if(yy>H-R)continue;if(xx<W-R&&!balls.some(t=>t!==b&&!t.potted&&Math.hypot(xx-t.x,yy-t.y)<R*2+.2)){Object.assign(b,ball(n,xx,yy));return;}}}
  function settle(state,before,e){
    const player=before.turn,g=before.groups[player],wasBreak=before.break;
    const remaining=before.balls.filter(b=>!b.potted&&group(b.n)===g&&g!==null).length;
    const targetPots=e.pots.filter(n=>n!==0&&n!==8);let reason='';
    if(e.first===null)reason='未碰到目标球';
    else if(e.pots.includes(0))reason='白球落袋';
    else if(!wasBreak&&((g===null&&e.first===8)||(g!==null&&(remaining>0?group(e.first)!==g:e.first!==8))))reason='首碰目标球错误';
    else if(before.kitchenShot&&before.balls.find(b=>b.n===e.first)?.x<=250)reason='线后自由球须先碰线外目标球';
    else if(wasBreak&&targetPots.length===0&&!e.pots.includes(8)&&e.rails.filter(n=>n!==0).length<4)reason='开球未进球且不足四颗目标球碰库';
    else if(!wasBreak&&e.pots.length===0&&!e.railsAfter)reason='首碰后无进球、无球碰库';
    state.shot=before.shot+1;state.break=false;state.kitchenShot=false;state.foul=!!reason;
    let outcome='',detail='';
    if(state.mode==='practice'){
      if(e.pots.includes(0)){respot(state.balls,0,245,250);state.placement='any';}
      if(e.pots.includes(8))respot(state.balls,8);
      state.turn=0;state.foul=false;outcome='练习完成';detail=reason?`练习提示：${reason}`:'调整力度或杆法，再试一次。';
    }else if(!wasBreak&&e.pots.includes(8)){
      const win=g!==null&&remaining===0&&!reason;state.winner=win?player:1-player;outcome=win?'黑八获胜':'黑八判负';detail=win?'合法打进黑 8。':reason||'本杆出杆前尚未清完本组球。';
    }else{
      if(wasBreak&&e.pots.includes(8))respot(state.balls,8);
      if(reason){state.turn=1-player;state.placement=wasBreak?'kitchen':'any';if(e.pots.includes(0))respot(state.balls,0,245,250);outcome='犯规 · 自由球';detail=reason;}
      else{
        if(!wasBreak&&g===null&&targetPots.length){const assigned=group(targetPots[0]);state.groups[player]=assigned;state.groups[1-player]=assigned==='solid'?'stripe':'solid';}
        const own=wasBreak?targetPots.length>0:targetPots.some(n=>group(n)===state.groups[player]);
        if(!own)state.turn=1-player;outcome=own?'进球 · 继续':'合法 · 换手';detail=wasBreak?'开球不定组。':!g&&state.groups[player]?`玩家${player+1}获得${state.groups[player]==='solid'?'全色':'花色'}球。`:'';
      }
    }
    const first=e.first===null?'无首碰':`首碰 ${e.first} 号`;const pots=e.pots.length?`入袋 ${e.pots.map(n=>n===0?'白球':n+' 号').join('、')}`:'无进球';
    state.lastMessage=[detail,first,pots].filter(Boolean).join(' · ');
    state.log.unshift({shot:state.shot,player,first:e.first,pots:e.pots.slice(),result:outcome,detail:state.lastMessage,foul:state.foul||outcome==='黑八判负'});state.log=state.log.slice(0,30);
    return {outcome,detail:state.lastMessage};
  }
  const api={W,H,R,DT,pockets,rails,clone,ball,rack,newState,events,launch,moving,step,group,validPosition,respot,settle};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Pool=api;
})(typeof window!=='undefined'?window:globalThis);
