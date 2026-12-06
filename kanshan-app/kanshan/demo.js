/* =====================================================================
 * 演示用：回答回流（接入真实后端后删除本文件）
 * ---------------------------------------------------------------------
 * 卖家点「发送邀请」→ 本文件把邀请发给回答者端 answer.html，
 * 回答者提交后 → 本文件把回答写回「问人」卡片和调研报告里的对应结论。
 * 同一台电脑的两个标签页之间用 BroadcastChannel 通信；
 * 两台设备之间需要后端（如 WebSocket），收到回答后同样调用 deliver()。
 * ===================================================================== */
(function () {
  'use strict';
  const K = window.Kanshan;
  const ch = ('BroadcastChannel' in window) ? new BroadcastChannel('kanshan-demo') : null;
  let lastAsk = null;
  const timers = {};

  // 没有真人回答时，自动模拟的回答（演示数据）
  const SIM = {
    local: [
      { name: 'Amy', identity: 'local', badge: '西雅图', verdict: 'agree', text: '晚上很安静的时候能听到水泵嗡嗡声，后来换了一个。' },
      { name: 'Jason', identity: 'local', badge: '芝加哥', verdict: 'agree', text: '吵，尤其是水快喝完的时候。' }
    ],
    pro: [
      { name: '陈工', identity: 'pro', badge: '国际物流师', verdict: 'agree', text: '500 台、单价 30 美元以上，建议先放海外仓，退货在本地处理，体验好很多。' },
      { name: 'Grace', identity: 'exp', badge: '跨境运营 5 年', verdict: 'agree', text: '首批量不大的话可以选能做退货的第三方海外仓。' }
    ]
  };

  /** 判断结论状态：一致 ≥ 门槛且无分歧 → 已印证；有一致也有不同 → 存疑 */
  function judge(it) {
    const need = K.config.verifyThreshold || 2;
    const ag = it.local.filter(function (x) { return x.verdict === 'agree'; }).length;
    const dis = it.local.filter(function (x) { return x.verdict === 'disagree'; }).length;
    if (ag && dis) return 'disputed';
    if (ag >= need) return 'verified';
    return it.status === 'verified' ? 'verified' : 'pending';
  }

  /** 收到一条回答（后端推送时也调用这个） */
  function deliver(askId, answer) {
    askId = askId || (lastAsk && lastAsk.id);
    if (!askId) return false;
    answer = Object.assign({ at: Date.now() }, answer);
    let claimRef = null;
    const ok = K.updateCard(askId, function (c) { c.answers = c.answers || []; c.answers.push(answer); claimRef = c.claimRef; });
    if (!ok) return false;
    if (claimRef) {
      K.updateCard(claimRef.card, function (c) {
        const it = (c.items || []).find(function (x) { return x.id === claimRef.item; });
        if (!it) return;
        it.local = it.local || [];
        it.local.push(answer);
        it.status = judge(it);
        it.updated = new Date().toISOString().slice(0, 10);
        it.justUpdated = true;
      });
    }
    if (!K.getState().open) K.push({ tag: '回答回流', title: answer.name + ' 回答了你的问题', summary: answer.text || '', pack: 'export' });
    else K.snack('收到 1 条回答 · ' + answer.name);
    return true;
  }

  K.on('ask:send', function (d) {
    const ask = d.ask;
    lastAsk = ask;
    const msg = { type: 'invite', ask: { id: ask.id, question: ask.question, audience: ask.audience, region: ask.region, task: ask.task, claimText: ask.claimText } };
    if (ch) ch.postMessage(msg);
    try { localStorage.setItem('kanshan.demo.invite', JSON.stringify(msg.ask)); } catch (e) { /* ignore */ }
    const gap = K.config.demoAutoAnswer;
    if (gap) {
      timers[ask.id] = (SIM[ask.audience] || SIM.local).map(function (a, i) {
        return setTimeout(function () { deliver(ask.id, a); }, gap * (i + 1));
      });
    }
  });

  if (ch) {
    ch.onmessage = function (e) {
      const d = e.data || {};
      if (d.type === 'answer') {
        // 真人回答到了：取消还没到的模拟回答中的一条，避免演示时回答过多
        const t = timers[d.askId || (lastAsk && lastAsk.id)];
        if (t && t.length) clearTimeout(t.pop());
        deliver(d.askId, d.answer);
      }
      if (d.type === 'hello' && lastAsk) ch.postMessage({ type: 'invite', ask: lastAsk });
    };
  }

  /** 调试：模拟一条回答到达最近一次问人 */
  K.demoDeliver = function (answer) {
    const pool = SIM[(lastAsk && lastAsk.audience) || 'local'];
    return deliver(null, answer || pool[Math.floor(Math.random() * pool.length)]);
  };
  K.deliverAnswer = deliver;
})();
