/* =====================================================================
 * 看山插件壳 · 标准结果卡片
 * 后端只需返回 { reply, cards: [ { type, ...数据 } ], followups } ，
 * 前端按 type 找到这里的渲染器画出来。每种卡片的数据格式写在函数上方。
 * 新卡片：Kanshan.registerCard('my-type', function (card, api) { return api.h('div', ...) })
 * ===================================================================== */
(function () {
  'use strict';
  const K = window.Kanshan;
  const h = K.h;

  const TONE = { danger: 'is-high', warn: 'is-mid', success: 'is-low', info: 'is-info', muted: 'is-muted' };
  const TONE_COLOR = { danger: '#E5484D', warn: '#E8870E', success: '#12A150', info: '#056DE8', muted: '#8590A6' };
  const LEVEL = { high: { text: '高', tone: 'danger' }, mid: { text: '中', tone: 'warn' }, low: { text: '低', tone: 'success' } };

  function tag(text, tone) { return h('span', { class: 'ks-tag ' + (TONE[tone] || 'is-muted') }, text); }
  K.tag = tag;

  function shell(card, body, opts) {
    opts = opts || {};
    const el = h('div', { class: 'ks-card ks-card-' + card.type });
    if (card.title || opts.extra) {
      el.appendChild(h('div', { class: 'ks-card-head' },
        h('div', { class: 'ks-card-title' }, card.icon ? h('span', { html: K.icon(card.icon, 15) }) : null, card.title || ''),
        opts.extra || (card.extra ? h('span', { class: 'ks-card-extra' }, card.extra) : null)));
    }
    el.appendChild(h('div', { class: 'ks-card-body' }, body));
    return el;
  }

  function cell(v) {
    if (v && typeof v === 'object') {
      if (v.tone) return tag(v.text, v.tone);
      if (v.url) return h('a', { class: 'ks-link', href: v.url, target: '_blank', rel: 'noopener' }, v.text);
      return v.text;
    }
    return v == null ? '' : String(v);
  }

  /* summary —— 文本摘要
   * { type:'summary', title?, text?, bullets?: string[] } */
  K.registerCard('summary', function (c) {
    return shell(c, [
      c.text ? h('div', null, c.text) : null,
      c.bullets ? h('ul', null, c.bullets.map(function (b) { return h('li', null, b); })) : null
    ]);
  });

  /* score —— 环形评分
   * { type:'score', title, value: 0-100, label, tone: 'danger'|'warn'|'success'|'info', note? } */
  K.registerCard('score', function (c) {
    const color = TONE_COLOR[c.tone] || TONE_COLOR.info;
    const r = 26, len = 2 * Math.PI * r, v = Math.max(0, Math.min(100, Number(c.value) || 0));
    const svg = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="' + r + '" fill="none" stroke="#EEF0F4" stroke-width="7"/>' +
      '<circle cx="32" cy="32" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + (len * v / 100).toFixed(1) + ' ' + len.toFixed(1) + '"/></svg>';
    return shell(c, h('div', { class: 'ks-score' },
      h('div', { class: 'ks-gauge' }, h('div', { html: svg }), h('div', { class: 'ks-gauge-num', style: { color: color } }, String(v))),
      h('div', null,
        h('div', { class: 'ks-score-label' }, c.label || '', c.badge ? tag(c.badge, c.tone) : null),
        c.note ? h('div', { class: 'ks-score-note' }, c.note) : null)));
  });

  /* kv —— 键值信息
   * { type:'kv', title, items: [ { label, value, tag?: { text, tone } } ] } */
  K.registerCard('kv', function (c) {
    const dl = h('dl', { class: 'ks-kv' });
    (c.items || []).forEach(function (it) {
      dl.append(h('dt', null, it.label), h('dd', null, it.value == null ? '—' : String(it.value), it.tag ? tag(it.tag.text, it.tag.tone) : null));
    });
    return shell(c, dl);
  });

  /* table —— 表格（单元格可以是字符串，或 { text, tone } 显示为标签，或 { text, url } 显示为链接）
   * { type:'table', title, columns: string[], rows: any[][] } */
  K.registerCard('table', function (c) {
    const table = h('table', { class: 'ks-table' },
      h('thead', null, h('tr', null, (c.columns || []).map(function (col) { return h('th', null, col); }))),
      h('tbody', null, (c.rows || []).map(function (row) { return h('tr', null, row.map(function (v) { return h('td', null, cell(v)); })); })));
    return shell(c, h('div', { class: 'ks-table-wrap' }, table));
  });

  /* risks —— 风险项（可展开看依据）
   * { type:'risks', title, items: [ { level:'high'|'mid'|'low', title, detail, evidence? } ] } */
  K.registerCard('risks', function (c) {
    const list = h('div', { class: 'ks-risk-list' });
    (c.items || []).forEach(function (it, i) {
      const lv = LEVEL[it.level] || LEVEL.mid;
      const row = h('div', { class: 'ks-risk' + (i === 0 ? ' is-open' : '') });
      row.append(
        h('button', { class: 'ks-risk-head', 'aria-expanded': i === 0 ? 'true' : 'false', onClick: function () { row.classList.toggle('is-open'); this.setAttribute('aria-expanded', row.classList.contains('is-open')); } },
          tag(lv.text + '风险', lv.tone), h('span', null, it.title), h('span', { class: 'ks-chev', html: K.icon('chevronDown', 14) })),
        h('div', { class: 'ks-risk-detail' }, it.detail || '', it.evidence ? h('div', { class: 'ks-evidence' }, it.evidence) : null));
      list.appendChild(row);
    });
    const counts = { high: 0, mid: 0, low: 0 };
    (c.items || []).forEach(function (it) { counts[it.level] = (counts[it.level] || 0) + 1; });
    const extra = h('span', { class: 'ks-card-extra' }, '高 ' + counts.high + ' · 中 ' + counts.mid + ' · 低 ' + counts.low);
    return shell(c, list, { extra: extra });
  });

  /* checklist —— 可勾选清单（勾选状态会保存在会话里）
   * { type:'checklist', title, items: [ { text, note?, done? } ], progress?: true, action?: { label, skill, text } } */
  K.registerCard('checklist', function (c, api) {
    const items = c.items || [];
    const bar = h('i');
    const extra = h('span', { class: 'ks-card-extra' });
    function refresh() {
      const done = items.filter(function (x) { return x.done; }).length;
      bar.style.width = (items.length ? done / items.length * 100 : 0) + '%';
      extra.textContent = done + ' / ' + items.length;
    }
    const ul = h('ul', { class: 'ks-check-list' });
    items.forEach(function (it) {
      const li = h('li', { class: 'ks-check-item' + (it.done ? ' is-done' : ''), role: 'checkbox', tabindex: '0', 'aria-checked': it.done ? 'true' : 'false' },
        h('span', { class: 'ks-check-box', html: K.icon('check', 11) }),
        h('span', { class: 'ks-check-text' }, it.text, it.note ? h('span', { class: 'ks-check-note' }, it.note) : null));
      function toggle() {
        it.done = !it.done;
        li.classList.toggle('is-done', it.done); li.setAttribute('aria-checked', it.done);
        refresh(); api.save(); api.emit('checklist:toggle', { item: it.text, done: it.done });
      }
      li.addEventListener('click', toggle);
      li.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
      ul.appendChild(li);
    });
    refresh();
    return shell(c, [
      c.progress !== false ? h('div', { class: 'ks-progress' }, bar) : null,
      ul,
      c.action ? h('div', { style: { marginTop: '8px' } }, h('button', { class: 'ks-btn ks-btn-ghost ks-btn-sm', onClick: function () { api.run(c.action.skill, { text: c.action.text || c.action.label, data: c.action.data }); } }, c.action.label)) : null
    ], { extra: extra });
  });

  /* metrics —— 指标卡 + 迷你趋势线
   * { type:'metrics', title, items: [ { label, value, delta?: '+18%', trend?: number[] } ], note? } */
  function spark(values, color) {
    if (!values || values.length < 2) return null;
    const w = 100, hgt = 28, min = Math.min.apply(null, values), max = Math.max.apply(null, values), span = max - min || 1;
    const pts = values.map(function (v, i) { return (i / (values.length - 1) * w).toFixed(1) + ',' + (hgt - 3 - (v - min) / span * (hgt - 6)).toFixed(1); }).join(' ');
    return h('div', { html: '<svg class="ks-spark" viewBox="0 0 ' + w + ' ' + hgt + '" preserveAspectRatio="none"><polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>' });
  }
  K.registerCard('metrics', function (c) {
    const grid = h('div', { class: 'ks-metrics' });
    (c.items || []).forEach(function (it) {
      const d = String(it.delta || '');
      const up = d.charAt(0) === '+', down = d.charAt(0) === '-';
      grid.appendChild(h('div', { class: 'ks-metric' },
        h('div', { class: 'ks-metric-label' }, it.label),
        h('div', { class: 'ks-metric-value' }, it.value),
        d ? h('div', { class: 'ks-metric-delta ' + (up ? 'is-up' : down ? 'is-down' : '') }, d) : null,
        spark(it.trend, up ? '#12A150' : down ? '#E5484D' : '#056DE8')));
    });
    return shell(c, [grid, c.note ? h('div', { style: { fontSize: '12px', color: '#8590A6', marginTop: '8px' } }, c.note) : null]);
  });

  /* draft —— 可编辑草稿（多语言版本切换、复制）
   * { type:'draft', title, versions: [ { label: 'English', text } ], active?: 0 } */
  K.registerCard('draft', function (c, api) {
    const versions = c.versions || [{ label: '草稿', text: c.text || '' }];
    c.active = c.active || 0;
    const textEl = h('div', { class: 'ks-draft-text', contenteditable: 'true', spellcheck: 'false' });
    const tabs = h('div', { class: 'ks-draft-tabs' });
    function show() {
      textEl.textContent = versions[c.active].text;
      tabs.querySelectorAll('.ks-draft-tab').forEach(function (b, i) { b.classList.toggle('is-on', i === c.active); });
    }
    versions.forEach(function (v, i) {
      tabs.appendChild(h('button', { class: 'ks-draft-tab', onClick: function () { c.active = i; show(); api.save(); } }, v.label));
    });
    textEl.addEventListener('input', function () { versions[c.active].text = textEl.innerText; api.save(); });
    show();
    return shell(c, [textEl, h('div', { class: 'ks-draft-foot' },
      h('span', null, '可直接在上面修改'),
      h('div', { style: { display: 'flex', gap: '6px' } },
        h('button', { class: 'ks-btn ks-btn-primary ks-btn-sm', onClick: function () { api.copy(versions[c.active].text); api.emit('draft:copy', { label: versions[c.active].label }); } }, h('span', { html: K.icon('copy', 14) }), '复制')))],
    { extra: versions.length > 1 ? tabs : null });
  });

  /* feed —— 资讯流（热点推送）
   * { type:'feed', title, items: [ { tag, tone?, title, summary, time, heat?, source?, actions?: [ { label, skill, text } ] } ] } */
  K.registerCard('feed', function (c, api) {
    const list = h('div', { class: 'ks-feed' });
    (c.items || []).forEach(function (it) {
      list.appendChild(h('div', { class: 'ks-feed-item' },
        h('div', { class: 'ks-feed-meta' }, it.tag ? tag(it.tag, it.tone || 'info') : null, h('span', null, [it.source, it.time].filter(Boolean).join(' · ')),
          it.heat ? h('span', { class: 'ks-heat', style: { marginLeft: 'auto' } }, '🔥 ' + it.heat) : null),
        h('div', { class: 'ks-feed-title' }, it.title),
        it.summary ? h('div', { class: 'ks-feed-sum' }, it.summary) : null,
        it.actions && it.actions.length ? h('div', { class: 'ks-feed-actions' }, it.actions.map(function (a) {
          return h('button', { class: 'ks-chip', onClick: function () { api.run(a.skill, { text: a.text || it.title, data: a.data }); } }, a.label);
        })) : null));
    });
    return shell(c, list);
  });

  /* prefs —— 订阅/偏好设置（点保存会触发 'prefs:save' 事件，开发监听后存到后端）
   * { type:'prefs', title, groups: [ { key, label, multi?: true, options: [ { label, value?, on? } ] } ], saveLabel? } */
  K.registerCard('prefs', function (c, api) {
    const groups = c.groups || [];
    const body = h('div');
    groups.forEach(function (g) {
      const opts = h('div', { class: 'ks-pref-opts' });
      g.options.forEach(function (o) {
        const b = h('button', { class: 'ks-pref-opt' + (o.on ? ' is-on' : ''), 'aria-pressed': o.on ? 'true' : 'false' }, o.label);
        b.addEventListener('click', function () {
          if (g.multi === false) g.options.forEach(function (x) { x.on = false; });
          o.on = g.multi === false ? true : !o.on;
          opts.querySelectorAll('.ks-pref-opt').forEach(function (el, i) { el.classList.toggle('is-on', !!g.options[i].on); el.setAttribute('aria-pressed', !!g.options[i].on); });
          api.save();
        });
        opts.appendChild(b);
      });
      body.appendChild(h('div', { class: 'ks-pref-group' }, h('div', { class: 'ks-pref-label' }, g.label), opts));
    });
    body.appendChild(h('div', { style: { marginTop: '12px', display: 'flex', justifyContent: 'flex-end' } },
      h('button', {
        class: 'ks-btn ks-btn-primary ks-btn-sm', onClick: function () {
          const value = {};
          groups.forEach(function (g) { value[g.key || g.label] = g.options.filter(function (o) { return o.on; }).map(function (o) { return o.value || o.label; }); });
          api.emit('prefs:save', { value: value });
          api.snack('订阅已更新');
        }
      }, c.saveLabel || '保存订阅')));
    return shell(c, body);
  });

  /* policy —— 政策条目
   * { type:'policy', title, items: [ { region, title, status, statusTone?, effective?, summary, source?, url? } ] } */
  K.registerCard('policy', function (c) {
    const list = h('div');
    (c.items || []).forEach(function (it) {
      list.appendChild(h('div', { class: 'ks-policy' },
        h('div', { class: 'ks-policy-head' }, it.region ? tag(it.region, 'muted') : null, it.status ? tag(it.status, it.statusTone || 'info') : null),
        h('div', { class: 'ks-policy-title' }, it.title),
        (it.effective || it.source) ? h('div', { class: 'ks-policy-meta' }, [it.effective ? '生效：' + it.effective : '', it.source ? '来源：' + it.source : ''].filter(Boolean).join(' · ')) : null,
        it.summary ? h('div', { class: 'ks-policy-sum' }, it.summary) : null,
        it.url ? h('a', { class: 'ks-link', href: it.url, target: '_blank', rel: 'noopener', style: { fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px' } }, '查看原文', h('span', { html: K.icon('external', 12) })) : null));
    });
    return shell(c, list);
  });

  /* sources —— 参考来源（知乎回答/官方/网页/数据）
   * { type:'sources', title, items: [ { kind: 'zhihu'|'gov'|'web'|'data', title, meta?, url? } ] } */
  const KIND = { zhihu: ['知', '#056DE8'], gov: ['官', '#0E9AA7'], web: ['网', '#7A5AF8'], data: ['数', '#E8870E'] };
  K.registerCard('sources', function (c, api) {
    const list = h('div', { class: 'ks-sources' });
    (c.items || []).forEach(function (it) {
      const k = KIND[it.kind] || KIND.web;
      const tagName = it.url ? 'a' : 'div';
      list.appendChild(h(tagName, {
        class: 'ks-source', href: it.url || null, target: it.url ? '_blank' : null, rel: it.url ? 'noopener' : null,
        onClick: function () { api.emit('source:click', { source: it }); }
      },
      h('span', { class: 'ks-source-icon', style: { background: k[1] } }, k[0]),
      h('span', { style: { minWidth: 0 } }, h('div', { class: 'ks-source-title' }, it.title), it.meta ? h('div', { class: 'ks-source-meta' }, it.meta) : null)));
    });
    return shell(c, list, { extra: h('span', { class: 'ks-card-extra' }, (c.items || []).length + ' 条') });
  });

  /* actions —— 技能联动按钮（一个技能的结果直接交给下一个技能）
   * { type:'actions', title?, items: [ { label, skill?, text?, data?, event?, toast?, primary? } ] } */
  K.registerCard('actions', function (c, api) {
    const row = h('div', { class: 'ks-actions-row' });
    (c.items || []).forEach(function (a) {
      const sk = a.skill && api.getSkill(a.skill);
      row.appendChild(h('button', {
        class: 'ks-action-btn' + (a.primary ? ' is-primary' : ''), onClick: function () {
          api.emit('action', { action: a });
          if (a.event) { api.emit(a.event, { action: a }); if (a.toast) api.snack(a.toast); return; }
          api.run(a.skill || null, { text: a.text || a.label, data: a.data });
        }
      }, sk ? api.skillIcon(sk) : h('span', { html: K.icon(a.icon || 'sparkle', 14) }), a.label));
    });
    return shell(Object.assign({}, c, { title: c.title || '下一步' }), row);
  });

  /* notice —— 提示条
   * { type:'notice', tone: 'warn'|'info'|'danger', text } */
  K.registerCard('notice', function (c) {
    const tone = c.tone || 'info';
    return h('div', { class: 'ks-notice is-' + tone },
      h('span', { html: K.icon(tone === 'info' ? 'info' : 'alert', 14), style: { marginTop: '2px' } }), h('span', null, c.text));
  });
})();
