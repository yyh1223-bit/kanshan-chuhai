/* =====================================================================
 * 看山 · 出海问答 —— 一键发问
 * ---------------------------------------------------------------------
 * 知乎 OAuth 只提供五项只读用户接口，没有「发提问」接口。所以「一键发问」
 * 拆成两步，让评委看到真实动作：
 *   1) 后端按关键词检索知乎，聚合成真实候选答主（昵称 / 身份 / 代表作）
 *   2) 点「去提问」打开知乎提问页并预填问题标题与描述（@ 目标答主），用户点发送
 * 不伪造「已投递 N 位」，投递状态如实显示为「待你在知乎确认发送」。
 * ===================================================================== */
(function () {
  'use strict';
  if (!window.Kanshan || typeof Kanshan.registerSkill !== 'function') return;
  if (window.KanshanAskPickLoaded) return;
  window.KanshanAskPickLoaded = true;

  const K = window.Kanshan;
  const h = K.h;
  const rid = function (p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); };

  /* 追加图标（不覆盖已有） */
  const ICONS = K.icons || (K.icons = {});
  if (!ICONS.askPick) {
    ICONS.askPick = '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>';
  }

  /* 追加到「出海问答」模式技能列表末尾 */
  const originalRegisterPack = K.registerPack;
  if (typeof originalRegisterPack === 'function') {
    K.registerPack = function (pack) {
      if (pack && pack.id === 'export' && Array.isArray(pack.skills) && pack.skills.indexOf('ask_pick') < 0) {
        pack.skills.push('ask_pick');
      }
      return originalRegisterPack.call(K, pack);
    };
  }

  /* ---------------- 技能：一键发问 ---------------- */
  K.registerSkill({
    id: 'ask_pick',
    name: '一键发问',
    icon: 'askPick',
    color: '#056DE8',
    bg: '#EBF3FF',
    desc: '按关键词找到能回答的知友，一键去知乎提问',
    placeholder: '想找谁问？比如：宠物饮水机 美国',
    keywords: ['发问', '一键问', '找答主', '找谁问', '问谁', '提问', '邀请回答', '@'],
    steps: ['理解你要问的方向', '检索知乎相关答主', '生成提问预填'],
    examples: ['宠物饮水机想进美国，找懂行的人问'],
    expand: false,
    mock: function (p) {
      // 无服务端时的演示数据（名字与引用均为虚构）
      return {
        reply: '（演示）找到 3 位相关答主。接入知乎检索后这里会显示真实答主。',
        cards: [{
          type: 'answerer_picker',
          id: rid('pick'),
          question: (p && p.text) || '',
          source: 'sample',
          items: [
            { name: '宠物用品运营 Lynn', identity: 'exp', badge: '美国站 6 年', votes: 3200, homepage: 'https://www.zhihu.com/people/demo', best: { title: '做宠物用品出海，美国站选品踩过哪些坑？（示例）' } },
            { name: '跨境数据分析师 老K', identity: 'pro', badge: '电商数据分析', votes: 2100, homepage: 'https://www.zhihu.com/people/demo', best: { title: '抓了 3 个头部款的差评（示例）' } },
            { name: '王经理', identity: 'exp', badge: '海外仓 8 年', votes: 1500, homepage: 'https://www.zhihu.com/people/demo', best: { title: '跨境小件商品，海外仓和直邮怎么选？（示例）' } }
          ]
        }]
      };
    }
  });

  /* ---------------- 卡片：候选答主 + 去提问 ---------------- */
  const ID = { pro: ['专业', 'is-pro'], exp: ['经验', 'is-exp'], local: ['在地', 'is-local'] };

  function badge(p) {
    const id = ID[p.identity] || ID.exp;
    return h('span', { class: 'ks-id-badge ' + id[1] }, id[0] + (p.badge ? ' · ' + p.badge : ''));
  }

  function buildAskUrl(question, answerer) {
    // 知乎提问页预填：title 预填标题，detail 预填描述并 @ 目标答主
    const u = new URL('https://www.zhihu.com/question/ask');
    u.searchParams.set('title', question || '');
    if (answerer && answerer.name) {
      const detail = '@' + answerer.name + ' 想请教一下这个问题，期待你的回答。';
      u.searchParams.set('detail', detail);
    }
    return u.toString();
  }

  K.registerCard('answerer_picker', function (c, api) {
    const items = c.items || [];
    const isSample = c.source === 'sample';
    const q = c.question || '';

    const header = h('div', { class: 'ks-pick-head' },
      isSample
        ? h('span', { class: 'ks-notice is-info', style: { flex: '1' } }, h('span', { html: K.icon('info', 14) }), h('span', null, '演示数据：接入知乎检索后显示真实答主'))
        : h('span', { class: 'ks-pick-count' }, '找到 ' + items.length + ' 位相关答主'));

    const list = h('div', { class: 'ks-pick-list' });

    if (!items.length) {
      list.appendChild(h('div', { class: 'ks-notice is-warn' }, h('span', { html: K.icon('alert', 14) }), h('span', null, '没有检索到可提问的答主，换个关键词试试。')));
    }

    items.forEach(function (a) {
      const bestLink = a.best && a.best.url
        ? h('a', { class: 'ks-pick-best', href: a.best.url, target: '_blank', rel: 'noopener', onClick: function (e) { e.stopPropagation(); } }, '代表作：' + a.best.title)
        : (a.best && a.best.title ? h('div', { class: 'ks-pick-best' }, '代表作：' + a.best.title) : null);
      const row = h('div', { class: 'ks-pick-row' },
        h('div', { class: 'ks-pick-avatar', style: { background: a.identity === 'pro' ? '#056DE8' : '#7A5AF8' } }, (a.name || '知').slice(0, 1)),
        h('div', { class: 'ks-pick-body' },
          h('div', { class: 'ks-pick-name' }, a.name || '知友', badge(a)),
          a.votes ? h('div', { class: 'ks-pick-meta' }, '获赞 ' + a.votes) : null,
          bestLink),
        h('div', { class: 'ks-pick-actions' },
          h('button', {
            class: 'ks-btn ks-btn-primary ks-btn-sm',
            onClick: function () {
              const url = buildAskUrl(q, a);
              window.open(url, '_blank', 'noopener');
              api.snack('已打开知乎提问页并预填问题，@ 了 ' + (a.name || '') + '，请确认后发送');
            }
          }, h('span', { html: K.icon('askPick', 13) }), '去提问')));
      list.appendChild(row);
    });

    const foot = h('div', { class: 'ks-pick-foot' },
      h('span', { html: K.icon('info', 13) }),
      h('span', null, '知乎暂未开放「自动发问」接口，打开提问页后由你确认发送。'));

    const body = h('div', null, header, list, foot);
    return h('div', { class: 'ks-card ks-card-answerer_picker' },
      h('div', { class: 'ks-card-head' }, h('div', { class: 'ks-card-title' }, c.title || '候选答主')),
      h('div', { class: 'ks-card-body' }, body));
  });

  /* 服务端传输：把 answerer_picker 卡片里的「检索答主」真正打到后端 */
  // 说明：技能通过 transport 执行时，后端 /api/kanshan/skills/ask_pick 会返回卡片。
  // 这里不额外封装，检索由后端 skill 路由完成；前端 buildAskUrl 负责预填跳转。
})();
