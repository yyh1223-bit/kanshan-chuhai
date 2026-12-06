/* 在不改动原始页面的前提下，把「看山」接到真实后端
 * ---------------------------------------------------------------------
 * 由 server/index.js 在托管 HTML 时注入（位置：kanshan/skills.js 之前）。
 * 做的是纯运行时接管，不新增/不移动任何 DOM：
 *   - Kanshan.mount 时自动带上 transport，技能结果改由后端返回
 *   - 关闭 demo.js 的模拟回答（真实回答通过 SSE 回流）
 *   - 「发送邀请」把邀请状态写回服务端，回答者端可用 /answer.html?ask=ID 打开
 * 直接双击打开 index.html（file://）时不会注入本文件，看到的是最初的样子。
 */
(function () {
  'use strict';
  const T = window.KanshanTransport;
  if (!T || !T.isHttp() || window.KANSHAN_ENHANCE === 'off') return;
  if (!window.Kanshan) return;

  const K = window.Kanshan;
  const send = window.KanshanHostTransport?.fetch || ((...args) => fetch(...args));

  /* 1) mount 时挂上真实传输层；关掉演示用的自动模拟回答 */
  const mount = K.mount;
  K.mount = function (opts) {
    opts = Object.assign({}, opts || {});
    if (!opts.transport) opts.transport = T.http();
    opts.demoAutoAnswer = 0;
    return mount.call(K, opts);
  };

  /* 2) 事件流：回答回流 / 结论状态 / 热点推送（transport 内部已处理） */
  T.connect();

  /* 3) 邀请：写回服务端，回答者端才能拿到同一份邀请 */
  function absoluteInvite(path) {
    const base = (K.config && K.config.workbenchBase) || 'http://localhost:4173';
    if (!path) return '';
    if (String(path).indexOf('http') === 0) return path;
    return String(base).replace(/\/$/, '') + path;
  }

  if (typeof K.deliverAnswer !== 'function') {
    K.deliverAnswer = function (askId, answer) {
      if (!askId) return false;
      answer = Object.assign({ at: Date.now() }, answer || {});
      let claimRef = null;
      const ok = K.updateCard(askId, function (card) {
        card.answers = card.answers || [];
        card.answers.push(answer);
        claimRef = card.claimRef;
      });
      if (!ok) return false;
      if (claimRef) {
        K.updateCard(claimRef.card, function (card) {
          const item = (card.items || []).find(function (row) { return row.id === claimRef.item; });
          if (!item) return;
          item.local = item.local || [];
          item.local.push(answer);
          const agree = item.local.filter(function (row) { return row.verdict === 'agree'; }).length;
          const disagree = item.local.filter(function (row) { return row.verdict === 'disagree'; }).length;
          const need = K.config.verifyThreshold || 2;
          item.status = agree && disagree ? 'disputed' : (agree >= need ? 'verified' : 'pending');
          item.updated = new Date().toISOString().slice(0, 10);
          item.justUpdated = true;
        });
      }
      if (!K.getState().open) K.push({ tag: '回答回流', title: (answer.name || '知友') + ' 回答了你的問題', summary: answer.text || '', pack: 'export' });
      else K.snack('收到 1 則回答 · ' + (answer.name || '知友'));
      return true;
    };
  }

  K.on('ask:send', function (d) {
    const ask = d && d.ask;
    if (!ask || !ask.id || String(ask.id).indexOf('ask') !== 0) return;
    send('/api/asks/' + encodeURIComponent(ask.id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: 'link_ready', reportId: ask.reportId || null })
    }).then(function (r) { return r.json(); }).then(function (payload) {
      const data = payload && payload.data;
      if (!data) return;
      const path = (payload.meta && payload.meta.inviteURL) || data.inviteURL;
      K.updateCard(ask.id, {
        state: data.state || 'link_ready',
        invited: 0,
        delivered: data.delivered || 0,
        linkStatus: data.linkStatus || 'generated',
        deliveryStatus: data.deliveryStatus || 'not_delivered',
        inviteURL: absoluteInvite(path)
      });
    }).catch(function () { /* 離線時保留畫面上的連結狀態 */ });
  });

  K.on('draft:copy', function (event) {
    const text = event && event.action && event.action.data && event.action.data.text;
    if (!text) return;
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {});
  });
  K.on('publish:zhihu', function (event) {
    const text = event && event.action && event.action.data && event.action.data.text;
    if (text && navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {});
  });

  /* 4) 小宠物页面入口：面板里的「打开小宠物页面」按钮（新增功能，不改原页面） */
  K.on('pet:open', function () {
    if (K.config.workbenchBase) window.open(new URL('/pet', K.config.workbenchBase), '_blank', 'noopener');
    else location.href = '/pet.html';
  });

  /* 5) 便于排查：控制台可看到后端能力，不影响界面 */
  window.KanshanEnhance = {
    on: true,
    status: T.status,
    health: function () { return T.api.health(); }
  };
})();
