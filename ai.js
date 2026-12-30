/* Local billiards opponent. Searches with exactly the player's physics and rules. */
(function(root){
  'use strict';
  const P=typeof module!=='undefined'&&module.exports?require('./physics.js'):root.Pool;
  const LEVELS={easy:{label:'入门',routes:5,variants:2,error:.012,powerError:.06,placement:8},normal:{label:'熟练',routes:12,variants:3,error:.0025,powerError:.018,placement:16},hard:{label:'挑战',routes:18,variants:5,error:0,powerError:0,placement:24}};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function targets(s){const g=s.groups[s.turn],live=s.balls.filter(b=>!b.potted&&b.n);const own=live.filter(b=>P.group(b.n)===g&&g);return live.filter(b=>s.break?b.n!==8:g?(own.length?P.group(b.n)===g:b.n===8):b.n!==8).filter(b=>!(s.kitchenShot||s.placement==='kitchen')||b.x>250);}
  function clearPath(balls,a,b,exclude=[],margin=0){const dx=b.x-a.x,dy=b.y-a.y,length2=dx*dx+dy*dy;if(length2<.001)return false;return !balls.some(t=>{if(t.potted||exclude.includes(t.n))return false;const u=((t.x-a.x)*dx+(t.y-a.y)*dy)/length2;if(u<=0||u>=1)return false;return Math.hypot(t.x-a.x-u*dx,t.y-a.y-u*dy)<P.R*2+margin;});}
  function routes(s,origin){const out=[];for(const target of targets(s))for(let pocket=0;pocket<P.pockets.length;pocket++){
    const p=P.pockets[pocket],dx=p.x-target.x,dy=p.y-target.y,d=Math.hypot(dx,dy);if(d<1)continue;
    const ghost={x:target.x-dx/d*P.R*2,y:target.y-dy/d*P.R*2};if(ghost.x<P.R||ghost.x>P.W-P.R||ghost.y<P.R||ghost.y>P.H-P.R)continue;
    const distance=Math.hypot(ghost.x-origin.x,ghost.y-origin.y);if(distance<1)continue;
    const cut=((ghost.x-origin.x)*dx+(ghost.y-origin.y)*dy)/(distance*d);if(cut<.22)continue;
    if(!clearPath(s.balls,target,p,[0,target.n],1)||!clearPath(s.balls,origin,ghost,[0,target.n],.4))continue;
    const estimate=clamp(14+Math.sqrt(distance+d/cut)*.65,18,70);
    out.push({angle:Math.atan2(ghost.y-origin.y,ghost.x-origin.x),power:estimate,spin:0,target:target.n,pocket,rank:cut*320-distance*.1-d*.09,placement:s.placement?{x:origin.x,y:origin.y}:null});
  }return out.sort((a,b)=>b.rank-a.rank);}
  function placements(s,limit){
    const cue=s.balls.find(b=>b.n===0);if(!s.placement)return [{x:cue.x,y:cue.y}];
    const points=[];const add=(x,y)=>{if(P.validPosition(s.balls,x,y,s.placement==='kitchen')&&!points.some(p=>Math.hypot(p.x-x,p.y-y)<25))points.push({x,y});};
    for(const t of targets(s))for(const p of P.pockets){const dx=t.x-p.x,dy=t.y-p.y,d=Math.hypot(dx,dy);if(d>0)for(const length of [110,200])add(t.x+dx/d*length,t.y+dy/d*length);}
    for(const x of s.placement==='kitchen'?[70,155,235]:[100,250,400,550,700,850])for(const y of [80,190,310,420])add(x,y);
    add(cue.x,cue.y);
    return points.map(p=>({p,rank:routes(s,p)[0]?.rank??-1000})).sort((a,b)=>b.rank-a.rank).slice(0,limit).map(v=>v.p);
  }
  function candidates(s,level){
    const config=LEVELS[level]||LEVELS.normal,origins=placements(s,config.placement);let list=[];
    if(s.break)return [{angle:0,power:90,spin:0,target:1,pocket:null,placement:s.placement?origins[0]:null}];
    for(const origin of origins)list.push(...routes(s,origin));
    list.sort((a,b)=>b.rank-a.rank);list=list.slice(0,config.routes);
    const shots=[];const variants=[[1,0],[.75,0],[1.25,0],[.9,-.5],[.85,.5]];
    for(const r of list)for(const [scale,spin]of variants.slice(0,config.variants))shots.push({...r,power:clamp(r.power*scale,8,85),spin});
    // If a direct pot isn't available, test legal contacts and simple one-cushion escapes.
    const fallback=[];
    for(const origin of origins.slice(0,3))for(const t of targets(s)){
      const a=Math.atan2(t.y-origin.y,t.x-origin.x),distance=Math.hypot(t.x-origin.x,t.y-origin.y);
      const open=clearPath(s.balls,origin,t,[0,t.n]);
      fallback.push({angle:a,power:clamp(30+distance*.03,30,65),spin:0,target:t.n,pocket:null,placement:s.placement?origin:null,rank:(open?200:0)-distance*.1});
      if(!open)for(const mirror of [{x:t.x,y:-t.y},{x:t.x,y:1000-t.y},{x:-t.x,y:t.y},{x:2000-t.x,y:t.y}])fallback.push({angle:Math.atan2(mirror.y-origin.y,mirror.x-origin.x),power:65,spin:0,target:t.n,pocket:null,placement:s.placement?origin:null,rank:-100-distance*.1});
    }
    fallback.sort((a,b)=>b.rank-a.rank);shots.push(...fallback.slice(0,config.routes));
    if(!shots.length&&origins.length)shots.push({angle:0,power:55,spin:0,target:null,pocket:null,placement:s.placement?origins[0]:null});
    return shots;
  }
  function setup(s,shot){const before=P.clone(s);if(shot.placement){const b=before.balls.find(b=>b.n===0);b.x=shot.placement.x;b.y=shot.placement.y;before.kitchenShot=before.placement==='kitchen';before.placement=null;}return before;}
  function score(after,before,e){
    if(after.winner!==null)return after.winner===before.turn?100000:-100000;
    if(after.foul)return -10000-e.pots.filter(n=>n===0).length*500;
    const g=after.groups[before.turn];const own=e.pots.filter(n=>P.group(n)===g&&g).length;
    let value=100+own*1200;
    const c=after.balls.find(b=>b.n===0);
    if(own){const next=P.clone(after);next.turn=before.turn;const route=routes(next,c)[0];value+=route?80+route.rank*.15:0;}
    else{const opponent=P.clone(after);opponent.turn=1-before.turn;value-=Math.max(0,routes(opponent,c)[0]?.rank||0)*.12;}
    value+=Math.min(c.x,1000-c.x,c.y,500-c.y)*.015;
    return value;
  }
  function* evaluate(s,shot){
    const before=setup(s,shot),after=P.clone(before),e=P.events();P.launch(after.balls,shot.angle,shot.power,shot.spin);
    let ticks=0;while(P.moving(after.balls)&&ticks<7680){P.step(after.balls,e);if(++ticks%240===0)yield null;}
    for(const b of after.balls)b.vx=b.vy=b.sx=b.sy=0;
    P.settle(after,before,e);
    return {value:score(after,before,e)-(shot.target&&e.first!==shot.target?35:0),after,e};
  }
  function* search(s,level='normal',random=Math.random){
    if(s.winner!==null||s.mode==='practice')return null;
    const options=candidates(s,level),ranked=[];let best=null;
    for(let index=0;index<options.length;index++){
      const shot=options[index],{value,after,e}=yield*evaluate(s,shot);
      ranked.push({...shot,target:e.first??shot.target,score:value,expectedPots:e.pots.slice(),legal:!after.foul});
      yield {index:index+1,total:options.length};
    }
    ranked.sort((a,b)=>b.score-a.score);best=ranked[0];if(!best)return null;
    const config=LEVELS[level]||LEVELS.normal;
    // Prefer shots that remain safe across this opponent's execution error range.
    if(config.error){let robustBest=null;for(const candidate of ranked.slice(0,6)){
      const values=[candidate.score];
      for(const [da,dp] of [[-1,-1],[-1,1],[1,-1],[1,1]]){
        const result=yield*evaluate(s,{...candidate,angle:candidate.angle+da*config.error,power:clamp(candidate.power*(1+dp*config.powerError),5,100)});values.push(result.value);
      }
      const robustScore=Math.min(...values)*.7+values.reduce((a,b)=>a+b,0)/values.length*.3;
      if(!robustBest||robustScore>robustBest.robustScore)robustBest={...candidate,robustScore};
    }best=robustBest;}
    // Error affects the actual input, never the physics or the adjudication.
    best.angle+=(random()-.5)*2*config.error;best.power=clamp(best.power*(1+(random()-.5)*2*config.powerError),5,100);
    return best;
  }
  function choose(s,level,random){const it=search(s,level,random);let r;do{r=it.next();}while(!r.done);return r.value;}
  async function chooseAsync(s,level,{cancelled=()=>false,random=Math.random}={}){
    const it=search(P.clone(s),level,random);let start=Date.now();while(true){if(cancelled())return null;const r=it.next();if(r.done)return r.value;if(Date.now()-start>=8){await new Promise(resolve=>setTimeout(resolve,0));start=Date.now();}}
  }
  const api={LEVELS,targets,clearPath,routes,placements,candidates,setup,choose,chooseAsync};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PoolAI=api;
})(typeof window!=='undefined'?window:globalThis);
