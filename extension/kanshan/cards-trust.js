/* =====================================================================
 * 看山 · 出海问答 —— 可信度相关卡片
 *   claims     证据链结论（每条结论：来源身份 + 印证状态 + 一键问人）
 *   ask        问人（草稿 → 已发出 → 回答实时回流）
 *   knowledge  知识卡片（沉淀到知乎的结论）
 * 身份标：pro 专业 / exp 经验 / local 在地 / provider 服务商
 * ===================================================================== */
(function () {
  'use strict';
  const K = window.Kanshan;
  const h = K.h;

  const STATUS = {
    verified: { text: '已印证', icon: 'check' },
    disputed: { text: '存疑', icon: 'alert' },
    pending: { text: '待印证', icon: 'info' }
  };
  const ID = { pro: ['专业', 'is-pro'], exp: ['经验', 'is-exp'], local: ['在地', 'is-local'] };

  /** 身份标：{ identity: 'pro'|'exp'|'local', badge?: '西雅图', provider?: true } */
  function idBadges(p) {
    const out = [];
    if (ID[p.identity]) out.push(h('span', { class: 'ks-id-badge ' + ID[p.identity][1] }, ID[p.identity][0] + (p.badge ? ' · ' + p.badge : '')));
    if (p.provider) out.push(h('span', { class: 'ks-id-badge is-provider' }, '服务商'));
    return out;
  }
  K.identityBadges = idBadges;

  function timeAgo(ts) {
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 60) return '刚刚';
    if (s < 3600) return Math.floor(s / 60) + ' 分钟前';
    if (s < 86400) return Math.floor(s / 3600) + ' 小时前';
    return new Date(ts).toLocaleDateString();
  }

  function answerRow(a) {
    const color = a.verdict === 'disagree' ? '#E8870E' : a.identity === 'pro' ? '#056DE8' : a.identity === 'exp' ? '#7A5AF8' : '#12A150';
    return h('div', { class: 'ks-answer' },
      h('span', { class: 'ks-answer-avatar', style: { background: color } }, (a.name || '知').slice(0, 1)),
      h('div', { class: 'ks-answer-body' },
        h('div', { class: 'ks-answer-head' },
          h('span', { class: 'ks-src-name' }, a.name || '知友'),
          idBadges(Object.assign({ identity: 'local' }, a)),
          a.verdict ? K.tag(a.verdict === 'agree' ? '一致' : '不同', a.verdict === 'agree' ? 'success' : 'warn') : null,
          a.at ? h('span', { class: 'ks-answer-time' }, timeAgo(a.at)) : null),
        a.text ? h('div', { class: 'ks-answer-text' }, a.text) : null),
      a.photo ? h('img', { class: 'ks-photo', src: a.photo, alt: '回答者拍的照片' }) : null);
  }
  K.answerRow = answerRow;

  function cardShell(c, body, extra, cls) {
    return h('div', { class: 'ks-card ks-card-' + c.type + (cls ? ' ' + cls : '') },
      (c.title || extra) ? h('div', { class: 'ks-card-head' }, h('div', { class: 'ks-card-title' }, c.title || ''), extra || null) : null,
      h('div', { class: 'ks-card-body' }, body));
  }

  /* claims —— 证据链结论
   * { type:'claims', id, title, items: [ {
   *     id, statement, status: 'verified'|'disputed'|'pending', topic?,
   *     sources: [ { name, identity, badge?, provider?, excerpt?, url? } ],
   *     local:   [ { name, identity, badge?, verdict: 'agree'|'disagree', text?, photo?, at? } ],
   *     updated?: '2026-11-25',
   *     ask?: { label, skill: 'ask_local'|'ask_pro', question, region?, audience? }
   * } ] } */
  K.registerCard('claims', function (c, api) {
    const items = c.items || [];
    const n = { verified: 0, disputed: 0, pending: 0 };
    items.forEach(function (it) { n[it.status] = (n[it.status] || 0) + 1; });
    const extra = h('span', { class: 'ks-claims-legend' },
      h('span', { class: 'is-verified' }, '已印证 ' + n.verified), h('span', { class: 'is-disputed' }, '存疑 ' + n.disputed), h('span', { class: 'is-pending' }, '待印证 ' + n.pending));
    const list = h('div', { class: 'ks-claims' });
    items.forEach(function (it) {
      const st = STATUS[it.status] || STATUS.pending;
      const local = it.local || [];
      const agree = local.filter(function (x) { return x.verdict === 'agree'; }).length;
      const dis = local.filter(function (x) { return x.verdict === 'disagree'; }).length;
      const allLocal = local.every(function (x) { return (x.identity || 'local') === 'local'; });

      let localEl;
      if (local.length) {
        const wrap = h('div', { class: 'ks-claim-local-wrap' + (it.status === 'disputed' || it.justUpdated ? ' is-open' : '') });
        const dots = h('span', { class: 'ks-avatars' }, local.slice(0, 5).map(function (x) {
          return h('span', { class: 'ks-avatar-dot', style: { background: x.verdict === 'disagree' ? '#E8870E' : '#12A150' } }, (x.name || '知').slice(0, 1));
        }));
        wrap.append(
          h('button', { class: 'ks-claim-local', 'aria-expanded': wrap.classList.contains('is-open') ? 'true' : 'false', onClick: function () { wrap.classList.toggle('is-open'); this.setAttribute('aria-expanded', wrap.classList.contains('is-open')); } },
            h('span', { html: K.icon('pin', 14), style: { color: '#12A150' } }), dots,
            h('span', null, (allLocal ? '当地印证：' : '印证：') + agree + ' 位一致' + (dis ? ' · ' + dis + ' 位不同' : '')),
            h('span', { class: 'ks-chev', html: K.icon('chevronDown', 14) })),
          h('div', { class: 'ks-claim-local-list' }, local.map(answerRow)));
        localEl = wrap;
      } else {
        localEl = h('div', { class: 'ks-claim-local is-empty' }, h('span', { html: K.icon('pin', 14) }), '还没有人印证');
      }

      const askBtn = (it.status !== 'verified' && it.ask) ? h('button', {
        class: 'ks-btn ks-btn-sm ' + (it.status === 'pending' ? 'ks-btn-primary' : 'ks-btn-ghost'),
        onClick: function () {
          api.run(it.ask.skill || 'ask_local', { text: it.ask.question || it.statement, data: { claimRef: { card: c.id, item: it.id }, claimText: it.statement, region: it.ask.region, audience: it.ask.audience, reportId: c.reportId || it.ask.reportId || null } });
        }
      }, h('span', { html: K.icon(it.ask.skill === 'ask_pro' ? 'expert' : 'pin', 14) }), it.ask.label || '问当地人') : null;

      list.appendChild(h('div', { class: 'ks-claim is-' + it.status + (it.justUpdated ? ' is-flash' : '') },
        h('div', { class: 'ks-claim-top' },
          h('span', { class: 'ks-claim-status is-' + it.status, html: K.icon(st.icon, 12) + '<span>' + st.text + '</span>' }),
          it.topic ? h('span', { class: 'ks-claim-topic' }, it.topic) : null),
        h('div', { class: 'ks-claim-statement' }, it.statement),
        (it.sources || []).map(function (s) {
          return h(s.url ? 'a' : 'div', { class: 'ks-claim-src', href: s.url || null, target: s.url ? '_blank' : null, rel: s.url ? 'noopener' : null, onClick: function () { api.emit('source:click', { source: s }); } },
            h('div', { class: 'ks-claim-src-head' }, h('span', { class: 'ks-src-name' }, s.name), idBadges(s)),
            s.excerpt ? h('div', { class: 'ks-src-excerpt' }, '「' + s.excerpt + '」') : null);
        }),
        localEl,
        h('div', { class: 'ks-claim-foot' }, h('span', null, it.updated ? '更新于 ' + it.updated : ''), askBtn)));
      if (it.justUpdated) setTimeout(function () { delete it.justUpdated; api.save(); }, 2000);
    });
    return cardShell(c, list, extra);
  });

  /* ask —— 问人
   * { type:'ask', id, state: 'draft'|'sent', question, audience: 'local'|'pro', region, task,
   *   claimRef?: { card, item }, claimText?, estimate?, invited?, answers: [ 同 claims.local ] }
   * 点「发送邀请」→ 触发事件 'ask:send' { ask }，由后端（或 demo.js）推送给回答者。 */
  const AUDIENCES = [{ value: 'local', label: '在地知友' }, { value: 'pro', label: '专业答主' }];
  const TASKS = [{ value: 'yesno_photo', label: '是/否 + 拍照' }, { value: 'price', label: '报个价格' }, { value: 'text', label: '说说看法' }];

  function optionGroup(label, options, get, set) {
    const wrap = h('div', { class: 'ks-pref-opts' });
    options.forEach(function (o) {
      const v = typeof o === 'string' ? o : o.value, l = typeof o === 'string' ? o : o.label;
      const b = h('button', { class: 'ks-pref-opt' + (get() === v ? ' is-on' : ''), 'aria-pressed': get() === v ? 'true' : 'false' }, l);
      b.addEventListener('click', function () {
        set(v);
        wrap.querySelectorAll('.ks-pref-opt').forEach(function (el) { el.classList.remove('is-on'); el.setAttribute('aria-pressed', 'false'); });
        b.classList.add('is-on'); b.setAttribute('aria-pressed', 'true');
      });
      wrap.appendChild(b);
    });
    return h('div', { class: 'ks-pref-group' }, h('div', { class: 'ks-pref-label' }, label), wrap);
  }

  K.registerCard('ask', function (c, api) {
    c.answers = c.answers || [];
    const audLabel = (AUDIENCES.find(function (a) { return a.value === c.audience; }) || AUDIENCES[0]).label;

    const issued = c.state === 'sent' || c.state === 'link_ready';
    if (!issued) {
      const q = h('div', { class: 'ks-draft-text', contenteditable: 'true', spellcheck: 'false', 'aria-label': '要问的问题' }, c.question || '');
      q.addEventListener('input', function () { c.question = q.innerText.trim(); api.save(); });
      const body = h('div', null,
        c.claimText ? h('div', { class: 'ks-ask-claim' }, h('span', null, '要验证的结论'), h('b', null, c.claimText)) : null,
        h('div', { class: 'ks-pref-label' }, '问题（可以直接改）'), q,
        h('div', { style: { height: '10px' } }),
        optionGroup('问谁', c.audiences || AUDIENCES, function () { return c.audience; }, function (v) { c.audience = v; api.save(); }),
        optionGroup('地区', c.regions || ['美国', '西雅图', '纽约', '加州'], function () { return c.region; }, function (v) { c.region = v; api.save(); }),
        optionGroup('任务', c.tasks || TASKS, function () { return c.task; }, function (v) { c.task = v; api.save(); }),
        c.estimate ? h('div', { class: 'ks-ask-estimate' }, h('span', { html: K.icon('expert', 14) }), c.estimate) : null,
        h('div', { class: 'ks-notice is-info', style: { marginTop: '10px' } }, h('span', { html: K.icon('info', 14), style: { marginTop: '2px' } }),
          h('span', null, '回答会以对方的知乎身份公开；你不能为回答付费；服务商不能印证自己的回答。')),
        h('button', {
          class: 'ks-btn ks-btn-primary ks-btn-block', onClick: function () {
            if (!c.question) { api.snack('先写一下要问的问题'); return; }
            c.state = 'link_ready'; c.sentAt = Date.now(); c.invited = 0; c.delivered = 0;
            c.linkStatus = 'generated'; c.deliveryStatus = 'not_delivered';
            c.inviteURL = c.inviteURL || ('/answer.html?ask=' + encodeURIComponent(c.id));
            api.emit('ask:send', { ask: JSON.parse(JSON.stringify(c)) });
            api.rerender();
          }
        }, h('span', { html: K.icon('send', 15) }), '发送邀请'));
      return cardShell(Object.assign({}, c, { title: c.title || '发起问人' }), body);
    }

    const link = c.inviteURL || ('/answer.html?ask=' + encodeURIComponent(c.id));
    const delivered = c.deliveryStatus === 'delivered';
    const head = h('div', { class: 'ks-ask-status' },
      h('span', { class: 'ks-pulse' + (c.answers.length ? ' is-done' : '') }),
      h('span', null, '連結已產生' + (c.region ? ' · ' + c.region : '') + ' · ' + audLabel),
      h('span', { class: 'ks-ask-count' }, delivered ? ('已投遞 ' + (c.delivered || 0) + ' 位') : '尚未投遞到知乎'),
      h('span', { class: 'ks-ask-count' }, '收到 ' + c.answers.length + ' 條'));
    const list = c.answers.length
      ? h('div', { class: 'ks-answers' }, c.answers.slice().reverse().map(answerRow))
      : h('div', { class: 'ks-ask-wait' }, h('div', { class: 'ks-skeleton' }), h('div', { class: 'ks-skeleton is-short' }), h('div', { class: 'ks-ask-wait-text' }, '等待回答中，通常几分钟内会有第一条'));
    const body = h('div', null, head,
      h('div', { class: 'ks-ask-q' }, c.question),
      list,
      c.answers.length && c.claimRef ? h('div', { class: 'ks-ask-synced' }, h('span', { html: K.icon('check', 13) }), '已同步到调研报告里的对应结论') : null,
      h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' } },
        h('a', { class: 'ks-btn ks-btn-ghost ks-btn-sm', href: link, target: '_blank', rel: 'noopener' }, '打開回答頁'),
        h('button', { class: 'ks-btn ks-btn-ghost ks-btn-sm', onClick: function () {
          const base = (window.Kanshan && Kanshan.config && Kanshan.config.workbenchBase) || location.origin;
          const absolute = link.indexOf('http') === 0 ? link : String(base).replace(/\/$/, '') + link;
          if (navigator.clipboard) navigator.clipboard.writeText(absolute).then(function () { api.snack('邀請連結已複製'); });
          else api.snack(absolute);
        } }, '複製連結')));
    return cardShell(Object.assign({}, c, { title: c.title || '问人' }), body);
  });

  /* knowledge —— 知识卡片
   * { type:'knowledge', id?, path: ['美国','宠物用品','饮水机'], title, statement, status, evidence, updated, contributors: [ { name, identity, badge } ] } */
  K.registerCard('knowledge', function (c, api) {
    const st = STATUS[c.status] || STATUS.verified;
    const body = h('div', null,
      h('div', { class: 'ks-kn-path' }, (c.path || []).map(function (p, i) { return [i ? h('span', { class: 'ks-kn-sep' }, '/') : null, h('span', null, p)]; })),
      h('div', { class: 'ks-kn-title' }, c.headline || ''),
      c.statement ? h('div', { class: 'ks-kn-text' }, c.statement) : null,
      h('div', { class: 'ks-kn-meta' },
        h('span', { class: 'ks-claim-status is-' + (c.status || 'verified'), html: K.icon(st.icon, 12) + '<span>' + st.text + '</span>' }),
        c.evidence ? h('span', null, c.evidence) : null,
        c.updated ? h('span', null, '更新于 ' + c.updated) : null),
      (c.contributors && c.contributors.length) ? h('div', { class: 'ks-kn-people' }, c.contributors.map(function (p) { return h('span', { class: 'ks-kn-person' }, p.name, idBadges(p)); })) : null,
      h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px' } },
        h('button', { class: 'ks-btn ks-btn-ghost ks-btn-sm', onClick: function () { api.emit('knowledge:subscribe', { id: c.id }); api.snack('已订阅，这张卡片更新时会提醒你'); } }, '订阅更新'),
        h('button', { class: 'ks-btn ks-btn-ghost ks-btn-sm', onClick: function () { api.emit('knowledge:correct', { id: c.id }); api.snack('纠错入口（演示）'); } }, '补充 / 纠错')));
    return cardShell(Object.assign({}, c, { title: c.title || '知识卡片' }), body, null, 'ks-knowledge');
  });
})();
