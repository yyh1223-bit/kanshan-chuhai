/* 回答者端接真实邀请（不改动 answer.html 的任何结构）
 * ---------------------------------------------------------------------
 * 由 server/index.js 在托管 answer.html 时注入。
 *   - 用 /api/asks?ask=ID（或最新一条邀请）填已有的 DOM 文案
 *   - 在原「提交回答」按钮上挂一个捕获阶段的提交，把回答写回服务端
 *   - 保持原有的按钮、进度条、完成页逻辑不变（原逻辑照常跑）
 */
(function () {
  'use strict';
  const T = window.KanshanTransport;
  if (!T || !T.isHttp() || window.KANSHAN_ENHANCE === 'off') return;

  const byId = function (id) { return document.getElementById(id); };
  let ask = null;

  function fill(a) {
    if (!a) return;
    ask = a;

    const q = byId('q');
    if (q && a.question) q.textContent = a.question;

    const claim = byId('claim');
    const claimText = byId('claimText');
    if (claim && claimText) {
      if (a.claimText) { claimText.textContent = a.claimText; claim.hidden = false; }
      else { claim.hidden = true; }
    }

    const pro = a.audience === 'pro';
    const badge = byId('badge');
    if (badge) {
      badge.classList.toggle('pro', pro);
      badge.textContent = pro ? '专业 · 国际物流' : '在地 · ' + ((byId('city') || {}).value || a.region || '当地');
    }
    const why = byId('whyText');
    if (why) why.textContent = pro ? '因为你有物流方向的认证和回答' : '因为你住在当地，回答过当地生活的问题';

    try { localStorage.setItem('kanshan.invite', JSON.stringify({ id: a.id, question: a.question, audience: a.audience, claimText: a.claimText })); } catch (e) {}
  }

  /* 1) 打开页面：优先 ?ask=ID，其次最新一条邀请 */
  const wanted = new URLSearchParams(location.search).get('ask');
  (wanted ? T.api.ask(wanted) : T.api.asks().then(function (list) { return (list || [])[0] || null; }))
    .then(function (a) { if (a) fill(a); })
    .catch(function () { /* 没有邀请就保持页面原有占位文案 */ });

  /* 2) 新邀请到达时同步文案 */
  try {
    const es = new EventSource('/api/events');
    es.addEventListener('ask:created', function (event) {
      try {
        const data = JSON.parse(event.data);
        if (data && data.ask) fill(data.ask);
      } catch (e) {}
    });
  } catch (e) {}

  /* 3) 提交：捕获阶段先写回服务端，原按钮逻辑（完成页、进度条）照常执行 */
  document.addEventListener('click', function (event) {
    const target = event.target;
    if (!target || !target.closest) return;
    const button = target.closest('#submit');
    if (!button || button.disabled || !ask || !ask.id) return;

    const no = byId('no');
    const body = {
      name: (byId('name') || {}).value || '知友',
      identity: ask.audience === 'pro' ? 'pro' : 'local',
      badge: ask.audience === 'pro' ? '国际物流' : (byId('city') || {}).value || '',
      verdict: no && no.classList.contains('on') ? 'disagree' : 'agree',
      text: (byId('text') || {}).value || ''
    };
    T.api.answer(ask.id, body).catch(function () { /* 网络失败时不影响页面原有流程 */ });
  }, true);
})();
