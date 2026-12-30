/* Original visual feedback; outcomes come from the settled game, never prediction. */
(function(root){
  'use strict';
  function scoring(log,practice){
    return log&&!log.foul&&log.pots.some(n=>n>0&&n!==8)&&!log.pots.includes(0)&&
      (practice?!log.detail.startsWith('练习提示'):log.result==='进球 · 继续');
  }
  function describe(state,name){
    const last=state.log[0];if(!last)return null;
    const zone=state.placement==='kitchen'?'线后自由球':'全台自由球';
    if(state.winner!==null)return {kind:last.foul?'foul':'win',title:last.foul?'黑八判负':'清台获胜',detail:name(state.winner)+'获胜',note:last.detail.split(' · ')[0]};
    if(last.foul)return {kind:'foul',title:'犯规',detail:last.detail.split(' · ')[0],note:name(state.turn)+'获得 · '+zone};
    if(state.placement)return {kind:'free',title:zone,detail:'白球落袋 · 重新摆放',note:'摆好白球，双击白球中心确认'};
    if(!scoring(last,state.mode==='practice'))return null;
    let count=0;
    for(const entry of state.log){if(entry.player!==last.player||!scoring(entry,state.mode==='practice'))break;count++;}
    return {kind:count>1?'combo':'pot',title:count>1?count+' 连击':'好球入袋',detail:name(last.player)+' · '+(count>1?'连续 '+count+' 杆进球':'打进 '+last.pots.filter(n=>n>0&&n!==8).length+' 球'),note:state.mode==='practice'?'自由练习': '保持手感 · 继续出杆'};
  }
  function create(host){
    const el=document.createElement('div');el.className='shot-effect';el.hidden=true;
    el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.setAttribute('aria-atomic','true');
    el.innerHTML='<span class="effect-kicker">青台 · 球局时刻</span><strong class="effect-title"></strong><span class="effect-detail"></span><span class="effect-note"></span>';
    host.append(el);let timer;
    function clear(){clearTimeout(timer);el.hidden=true;el.classList.remove('visible');}
    return {clear,show(info){clear();if(!info)return;el.dataset.kind=info.kind;
      for(const key of ['title','detail','note'])el.querySelector('.effect-'+key).textContent=info[key];
      el.hidden=false;void el.offsetWidth;el.classList.add('visible');timer=setTimeout(clear,info.kind==='foul'||info.kind==='free'?3800:2600);
    }};
  }
  const api={describe,create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ShotEffects=api;
})(typeof window!=='undefined'?window:globalThis);
