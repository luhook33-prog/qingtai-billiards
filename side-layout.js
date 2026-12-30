/* Permanent side controls; reuse game controls, state and accessibility labels. */
(() => {
  const $=s=>document.querySelector(s);document.body.classList.add('side-room');
  const workspace=$('.workspace'),left=document.createElement('aside'),right=document.createElement('aside');
  left.className='room-left room-panel';right.className='room-right room-panel';
  left.append($('.status-card'),$('.aim-control'),$('.assist-card'));
  const keyHelp=document.createElement('p');keyHelp.className='aim-key-help';keyHelp.textContent='↑ ↓ ← → 移动瞄点\nShift + 方向键更细';left.querySelector('.aim-control').append(keyHelp);
  const scoreboard=$('.players');scoreboard.setAttribute('aria-label','双方剩余球');$('.game-column').append(scoreboard);
  const practice=$('.practice-card'),actions=practice.querySelector('.tool-row');left.append(practice);
  right.append($('.spin-card'));
  const power=$('.power-control');right.append(power);
  const chargeHelp=document.createElement('p');chargeHelp.className='charge-help';chargeHelp.textContent='按住空格蓄力\n松开出杆 · Esc 取消';right.append(chargeHelp);
  right.append($('#shootBtn'),actions);
  const records=document.createElement('button');records.id='toolsBtn';records.className='records-button';records.textContent='击球记录 / 观察窗';right.append(records);
  $('.shot-panel').remove();const oldAside=$('aside:not(.room-panel)');
  const dialog=document.createElement('dialog');dialog.id='toolsDialog';dialog.innerHTML='<div class="dialog-heading"><h3>击球记录与观察窗</h3><button id="closeTools" aria-label="关闭记录">×</button></div>';
  dialog.append($('.lens-card'),$('.journal'));document.body.append(dialog);oldAside.remove();
  workspace.prepend(left);workspace.append(right);
  $('.below-table').remove();const footer=document.createElement('div');footer.className='room-footer';footer.append($('#statusDescription'));const help=document.createElement('span');help.textContent='↑ ↓ ← → 移动瞄点 · Shift 更细 · 按住空格蓄力，松开出杆';footer.append(help);$('main').append(footer);
  $('#shootBtn').innerHTML='<span>点击出杆</span><small>按当前力度 / 空格蓄力</small>';
  $('.header-note').textContent='经典球房 · 中式八球';
  const full=document.createElement('button');full.className='text-button';full.id='fullscreenBtn';full.textContent='全屏 ⛶';$('.header-actions').prepend(full);
  full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(_){full.textContent='可按 F11 全屏';}};
  document.addEventListener('fullscreenchange',()=>full.textContent=document.fullscreenElement?'退出全屏 ⛶':'全屏 ⛶');
})();
