/* Direct-pot assistance uses the unchanged physical simulation. */
(function(root){
 const P=typeof module!=='undefined'&&module.exports?require('./physics.js'):root.Pool;
 const A=typeof module!=='undefined'&&module.exports?require('./ai.js'):root.PoolAI;
 async function plan(state,target,pocket,cancelled=()=>false){
  const s=P.clone(state);if(s.mode==='practice'){s.groups=[null,null];s.turn=0;}
  const route=A.routes(s,s.balls.find(b=>b.n===0)).find(r=>r.target===target&&r.pocket===pocket);
  if(!route)return null;
  for(const scale of [1,.8,1.2,.6,1.4])for(const offset of [0,-.002,.002,-.005,.005]){
   if(cancelled())return null;
   const shot={...route,angle:route.angle+offset,power:Math.max(5,Math.min(100,route.power*scale)),spin:0,side:0};
   const balls=P.clone(s.balls),e=P.events();P.launch(balls,shot.angle,shot.power,0);let ticks=0,actualPocket=-1;
   while(P.moving(balls)&&ticks++<7680){const was=balls.find(b=>b.n===target).potted;P.step(balls,e);const t=balls.find(b=>b.n===target);if(!was&&t.potted)actualPocket=P.pockets.reduce((best,p,i)=>Math.hypot(t.x-p.x,t.y-p.y)<Math.hypot(t.x-P.pockets[best].x,t.y-P.pockets[best].y)?i:best,0);if(ticks%480===0){await new Promise(r=>setTimeout(r,0));if(cancelled())return null;}}
   if(P.moving(balls)||actualPocket!==pocket||e.first!==target||e.pots.includes(0))continue;
   const after={...P.clone(s),balls};P.settle(after,s,e);if(after.foul||(after.winner!==null&&after.winner!==s.turn))continue;
   return shot;
  }
  return null;
 }
 const api={plan};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SmartAssist=api;
})(typeof window!=='undefined'?window:globalThis);
