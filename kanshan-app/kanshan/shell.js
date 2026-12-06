/* =====================================================================
 * 看山插件壳 Kanshan Shell  v0.2.0
 * ---------------------------------------------------------------------
 * 一个可挂到任意网页右下角的 AI 助手悬浮窗"壳"。壳只负责 UI 与交互：
 *   悬浮按钮 / 面板 / 模式切换 / 技能选择 / 输入框 / 对话流 / 执行步骤 /
 *   结果卡片渲染 / 追问 / 历史记录 / 推送气泡 / 划词工具条。
 * 具体能力（Skill）、结果卡片类型、后端接口都通过注册的方式接入：
 *   Kanshan.registerPack()   注册一个"模式"（如：通用、出海工作台）
 *   Kanshan.registerSkill()  注册一个技能
 *   Kanshan.registerCard()   注册一种结果卡片
 *   Kanshan.config.transport 替换为真实后端调用（默认走各技能的 mock）
 * 详见 README.md。
 * ===================================================================== */
(function () {
  'use strict';
  const K = (window.Kanshan = window.Kanshan || {});
  K.version = '0.2.0';

  /* ------------------------------------------------------------------ */
  /* 图标（24×24 线性图标，currentColor 着色）                           */
  /* ------------------------------------------------------------------ */
  const ICONS = {
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    newChat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M12 9v6M9 12h6"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    chevronDown: '<path d="M6 9l6 6 6-6"/>',
    chevronRight: '<path d="M9 6l6 6-6 6"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    send: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>',
    attach: '<path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    slash: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M14.5 7.5l-5 9"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    thumbUp: '<path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3zM7 10l4-7a2.5 2.5 0 0 1 2.5 2.5V9h5.6a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 17.8 21H7"/>',
    thumbDown: '<path d="M17 14V3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-3zM17 14l-4 7a2.5 2.5 0 0 1-2.5-2.5V15H4.9a2 2 0 0 1-2-2.3l1.3-8A2 2 0 0 1 6.2 3H17"/>',
    home: '<path d="m3 10 9-7 9 7v10H3zM9 20v-6h6v6"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    fire: '<path d="M12 22c4 0 7-2.8 7-6.8 0-3.5-2.3-5.6-4-7.7-.6 2-1.6 3-3 3.5.3-3.4-1-6.3-3.5-8-.3 3.3-1.8 5.3-3.3 7.3C4.2 11.6 5 13.4 5 15.2 5 19.2 8 22 12 22z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
    page: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.01"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 1.8 1.8.7-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z"/>',
    // 技能图标
    research: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/><path d="M8 11h6M11 8v6"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    expert: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/><path d="M16.5 3.5l1 1 2-2"/>',
    publish: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
    inquiry: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    risk: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M12 8v5M12 16.5v.01"/>',
    docs: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 13l2 2 4-4"/>',
    market: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    trends: '<path d="M6 16v-5a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    policy: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>'
  };
  K.icons = ICONS;
  K.icon = function (name, size) {
    size = size || 18;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.sparkle) + '</svg>';
  };

  /* ------------------------------------------------------------------ */
  /* 小工具                                                              */
  /* ------------------------------------------------------------------ */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      });
    }
    const kids = Array.prototype.slice.call(arguments, 2);
    (function add(list) {
      list.forEach(function (c) {
        if (c == null || c === false) return;
        if (Array.isArray(c)) return add(c);
        el.append(c instanceof Node ? c : document.createTextNode(String(c)));
      });
    })(kids);
    return el;
  }
  K.h = h;

  K.workbenchControl = function (url, attrs, report, ...children) {
    if (!K.config.openWorkbench) return h('a', { ...attrs, href: url }, ...children);
    return h('button', {
      ...attrs, type: 'button',
      onClick: async function () {
        this.disabled = true;
        try { await K.config.openWorkbench(url, report); }
        catch (error) { snack(error.message); }
        finally { this.disabled = false; }
      }
    }, ...children);
  };

  const uid = function (p) { return (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  function sleep(ms, signal) {
    return new Promise(function (resolve, reject) {
      const t = setTimeout(resolve, ms);
      if (signal) signal.addEventListener('abort', function () { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); }, { once: true });
    });
  }
  K.sleep = sleep;
  function fmtTime(ts) {
    const d = new Date(ts), now = new Date();
    const pad = function (n) { return String(n).padStart(2, '0'); };
    if (d.toDateString() === now.toDateString()) return pad(d.getHours()) + ':' + pad(d.getMinutes());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
    return Promise.resolve();
  }

  /* ------------------------------------------------------------------ */
  /* 注册表 & 事件                                                        */
  /* ------------------------------------------------------------------ */
  const reg = { skills: new Map(), packs: new Map(), cards: new Map() };

  /**
   * 注册技能
   * @param {Object} m
   *  id, name, icon, color, bg, desc            —— 展示信息
   *  placeholder, examples[]                    —— 输入引导
   *  steps[]                                    —— 执行时展示的步骤文案
   *  accept                                     —— 可上传的文件类型，如 '.txt,.eml,.pdf,image/*'
   *  autoRun, autoText                          —— 点开就直接执行（如热点推送）
   *  keywords[]                                 —— 自由输入时的意图路由关键词
   *  mock(payload) => result                    —— 演示数据（接入后端后可删除）
   */
  K.registerSkill = function (m) {
    if (!m || !m.id || !m.name) throw new Error('[Kanshan] registerSkill 需要 id 和 name');
    reg.skills.set(m.id, Object.assign({ icon: m.id, color: '#056DE8', bg: '#EBF3FF', steps: [], examples: [], keywords: [] }, m));
    return K;
  };
  /** 注册模式（技能包）：{ id, name, desc, icon, greeting, sub, skills: [skillId], suggestions: [{icon,label,text,skill}], showHot } */
  K.registerPack = function (p) {
    if (!p || !p.id) throw new Error('[Kanshan] registerPack 需要 id');
    reg.packs.set(p.id, Object.assign({ skills: [], suggestions: [] }, p));
    if (S.mounted) renderAll();
    return K;
  };
  /** 注册卡片渲染器：render(card, api) => HTMLElement */
  K.registerCard = function (type, render) { reg.cards.set(type, render); return K; };
  K.getSkill = function (id) { return reg.skills.get(id); };
  K.listSkills = function () { return Array.from(reg.skills.values()); };

  const listeners = {};
  K.on = function (evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); return function () { K.off(evt, fn); }; };
  K.off = function (evt, fn) { listeners[evt] = (listeners[evt] || []).filter(function (f) { return f !== fn; }); };
  function emit(evt, data) {
    (listeners[evt] || []).concat(listeners['*'] || []).forEach(function (fn) {
      try { fn(data, evt); } catch (e) { console.error('[Kanshan] listener error', e); }
    });
  }
  K.emit = emit;

  /* ------------------------------------------------------------------ */
  /* 配置                                                                */
  /* ------------------------------------------------------------------ */
  K.config = Object.assign({
    title: '看山',
    avatar: null,                 // 看山形象图片地址；为空时显示占位圆
    defaultPack: 'export',
    position: { right: 24, bottom: 24 },
    zIndex: 2147483000,
    disclaimer: '内容由 AI 生成，请核查重要信息。',
    selectionToolbar: true,       // 划词后出现「解析询盘 / 查风险 / 问看山」
    selectionActions: [
      { label: '解析询盘', skill: 'inquiry' },
      { label: '查风险', skill: 'risk' },
      { label: '问看山', skill: null }
    ],
    pageContext: true,            // 把当前页面标题/链接/选中文字带给技能
    persist: true,                // 历史会话存 localStorage
    storageKey: 'kanshan.sessions.v1',
    transport: null,              // 真实后端：async (skillId, payload, { onStep, signal }) => result
    router: null,                 // 自由输入时选技能：(text, ctx) => skillId | null
    toastDuration: 8000
  }, K.config || {});

  /* ------------------------------------------------------------------ */
  /* 状态                                                                */
  /* ------------------------------------------------------------------ */
  const S = {
    mounted: false, open: false, expanded: false,
    pack: null, sessions: [], currentId: null,
    activeSkill: null, files: [], unread: [],
    running: null, pickerIndex: 0, selectionText: ''
  };
  const E = {}; // DOM 引用

  K.getState = function () {
    return JSON.parse(JSON.stringify({ open: S.open, expanded: S.expanded, pack: S.pack, currentId: S.currentId, activeSkill: S.activeSkill, unread: S.unread, sessions: S.sessions }));
  };

  function currentPack() { return reg.packs.get(S.pack) || reg.packs.values().next().value || { id: 'none', name: '', skills: [] }; }
  function packSkills() { return currentPack().skills.map(function (id) { return reg.skills.get(id); }).filter(Boolean); }
  function current() { return S.sessions.find(function (s) { return s.id === S.currentId; }); }
  function newSession() {
    const s = { id: uid('s'), title: '新对话', pack: S.pack, createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
    S.sessions.unshift(s);
    S.currentId = s.id;
    return s;
  }
  function save() {
    if (!K.config.persist) return;
    try {
      sessionStorage.setItem(K.config.storageKey + '.view:' + location.pathname, S.currentId || '');
    } catch (e) { /* 会话仍可从历史列表打开。 */ }
    try {
      const data = new Map();
      if (K.V2) {
        const saved = JSON.parse(localStorage.getItem(K.config.storageKey) || '[]');
        if (Array.isArray(saved)) saved.forEach(function (session) { data.set(session.id, session); });
      }
      S.sessions.filter(function (session) { return session.messages.length; }).forEach(function (session) {
        const stored = data.get(session.id);
        if (!stored || stored.updatedAt <= session.updatedAt) data.set(session.id, session);
      });
      const recent = Array.from(data.values()).sort(function (a, b) { return b.updatedAt - a.updatedAt; }).slice(0, 30);
      localStorage.setItem(K.config.storageKey, JSON.stringify(recent));
    } catch (e) { /* 存储不可用时静默 */ }
  }
  function load() {
    if (!K.config.persist) return;
    try {
      const raw = localStorage.getItem(K.config.storageKey);
      if (!raw) return;
      const list = JSON.parse(raw);
      list.forEach(function (s) { s.messages.forEach(function (m) { if (m.status === 'running') m.status = 'stopped'; }); });
      S.sessions = list;
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ */
  /* 挂载                                                                */
  /* ------------------------------------------------------------------ */
  K.mount = function (opts) {
    if (S.mounted) return K;
    if (opts) {
      if (opts.position) opts.position = Object.assign({}, K.config.position, opts.position);
      Object.assign(K.config, opts);
    }
    S.pack = reg.packs.has(K.config.defaultPack) ? K.config.defaultPack : (reg.packs.keys().next().value || null);
    load();
    if (K.config.persist && K.V2) {
      try {
        const previous = sessionStorage.getItem(K.config.storageKey + '.view:' + location.pathname);
        const saved = S.sessions.find(function (session) { return session.id === previous; });
        if (saved) {
          S.currentId = saved.id;
          if (reg.packs.has(saved.pack)) S.pack = saved.pack;
        }
      } catch (e) { /* 沿用默认首页。 */ }
    }
    if (!current()) newSession();

    const host = h('div', { id: K.config.hostId || 'kanshan-root' });
    host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:' + K.config.zIndex + ';';
    (K.config.hostParent || document.body).appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    if (K.config.inlineStyles) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(K.styles || '');
      shadow.adoptedStyleSheets = [sheet];
    } else {
      shadow.appendChild(h('style', null, K.styles || ''));
    }
    const root = h('div', { class: 'ks-root' });
    shadow.appendChild(root);
    E.host = host; E.shadow = shadow; E.root = root;

    buildFab();
    buildPanel();
    E.pet = K.config.pet !== false && K.Pet ? K.Pet.mount({
      root: E.root, launcher: E.fab, panel: E.panel, toastSlot: E.toastSlot, clearToast: clearToast
    }) : null;
    buildSelectionBar();
    bindGlobal();
    S.mounted = true;
    renderAll();
    emit('mount', {});
    return K;
  };

  K.unmount = function () {
    if (!S.mounted) return;
    if (E.pet) E.pet.destroy();
    E.pet = null;
    E.host.remove();
    document.removeEventListener('mouseup', onDocMouseUp);
    document.removeEventListener('mousedown', onDocMouseDown);
    document.removeEventListener('keydown', onDocKey);
    window.removeEventListener('scroll', hideSelBar, true);
    S.mounted = false;
    S.open = false;
  };

  K.showPet = function () { E.pet?.restore(); };

  function avatarEl(cls) {
    if (K.config.avatar) return h('img', { class: cls, src: K.config.avatar, alt: K.config.title });
    return h('div', { class: cls + ' ks-avatar-ph', 'aria-hidden': 'true' }, K.config.title);
  }

  function skillIcon(skill) {
    return h('span', { class: 'ks-skill-icon', style: { background: skill.bg, color: skill.color }, html: K.icon(skill.icon, 18) });
  }
  function skillTag(skill) {
    return h('span', { class: 'ks-skill-tag', style: { background: skill.bg, color: skill.color } }, skillIcon(skill), skill.name);
  }

  /* ---------- 悬浮按钮 ---------- */
  function buildFab() {
    const p = K.config.position;
    E.badge = h('span', { class: 'ks-badge', hidden: true });
    E.fab = h('button', {
      class: 'ks-fab', 'aria-label': '打开' + K.config.title, title: K.config.title,
      style: { right: p.right + 'px', bottom: p.bottom + 'px' },
      onClick: function (event) { if (E.pet) E.pet.activate(event); else K.open(); }
    }, avatarEl(''), E.badge);
    E.root.appendChild(E.fab);
    E.toastSlot = h('div');
    E.root.appendChild(E.toastSlot);
  }

  /* ---------- 面板 ---------- */
  function buildPanel() {
    const p = K.config.position;
    E.panel = h('section', { class: 'ks-panel', hidden: true, role: 'dialog', 'aria-label': K.config.title, style: { right: p.right + 'px', bottom: p.bottom + 'px' } });

    // 头部
    E.modePill = h('span', { class: 'ks-mode-pill' });
    E.titleBtn = h('button', { class: 'ks-title-btn', 'aria-haspopup': 'menu', title: '切换模式', onClick: toggleMenu },
      h('span', null, K.config.title), E.modePill, h('span', { html: K.icon('chevronDown', 14) }));
    E.menu = h('div', { class: 'ks-menu', role: 'menu', hidden: true });
    E.expandBtn = h('button', { class: 'ks-icon-btn', title: '展开', 'aria-label': '展开', onClick: toggleExpand });
    E.header = h('header', { class: 'ks-header' },
      h('div', { class: 'ks-header-group' },
        K.V2 ? h('button', { class: 'ks-icon-btn', title: '返回首页', 'aria-label': '返回首页', html: K.icon('home', 18),
          onClick: function () { K.setExpanded(false); K.newSession(); } }) : null,
        h('button', { class: 'ks-icon-btn', title: '历史记录', 'aria-label': '历史记录', html: K.icon('history', 20), onClick: openDrawer })),
      h('div', { class: 'ks-header-center' }, E.titleBtn),
      h('div', { class: 'ks-header-group ks-header-right' },
        E.expandBtn,
        h('button', { class: 'ks-icon-btn', title: '新对话', 'aria-label': '新对话', html: K.icon('newChat', 20), onClick: function () { K.newSession(); } }),
        h('button', { class: 'ks-icon-btn', title: '收起', 'aria-label': '收起', html: K.icon('chevronDown', 20), onClick: function () { K.close(); } })),
      E.menu);

    if (K.config.workbenchLink) {
      E.header.querySelector('.ks-header-right').prepend(K.workbenchControl(K.config.workbenchLink, {
        class: 'ks-icon-btn', target: '_blank', rel: 'noopener',
        style: { width: 'auto', whiteSpace: 'nowrap', padding: '0 6px', fontSize: '12px' }
      }, null, '打开工作台'));
    }

    // 主体
    E.body = h('div', { class: 'ks-body' });
    E.body.addEventListener('scroll', function () { E.header.classList.toggle('is-scrolled', E.body.scrollTop > 4); });

    // 输入区
    E.picker = h('div', { class: 'ks-picker', hidden: true, role: 'listbox' });
    E.inputTop = h('div', { class: 'ks-input-top' });
    E.textarea = h('textarea', { class: 'ks-textarea', rows: '2', 'aria-label': '输入内容' });
    E.fileInput = h('input', { type: 'file', multiple: true, hidden: true });
    E.sendBtn = h('button', { class: 'ks-send', 'aria-label': '发送', html: K.icon('send', 18), onClick: onSendClick });
    E.hint = h('span', { class: 'ks-hint' });
    E.inputBox = h('div', { class: 'ks-input-box' },
      E.inputTop, E.textarea,
      h('div', { class: 'ks-input-bar' },
        h('button', { class: 'ks-icon-btn', title: '上传文件（询盘邮件、PDF、截图）', 'aria-label': '上传文件', html: K.icon('attach', 18), onClick: function () { E.fileInput.click(); } }),
        h('button', { class: 'ks-icon-btn', title: '选择技能（输入 /）', 'aria-label': '选择技能', html: K.icon('slash', 18), onClick: function () { openPicker(''); } }),
        E.hint, E.sendBtn),
      E.fileInput);
    E.composer = h('div', { class: 'ks-composer' }, E.picker, E.inputBox, h('div', { class: 'ks-disclaimer' }, K.config.disclaimer));

    // 历史抽屉
    E.drawerList = h('div', { class: 'ks-drawer-list' });
    E.drawerMask = h('div', { class: 'ks-drawer-mask', hidden: true, onClick: function (e) { if (e.target === E.drawerMask) closeDrawer(); } },
      h('aside', { class: 'ks-drawer', 'aria-label': '历史记录' },
        h('div', { class: 'ks-drawer-head' }, h('span', null, '历史记录'),
          h('div', { class: 'ks-header-group' },
            h('button', { class: 'ks-icon-btn', title: '清空历史', 'aria-label': '清空历史', html: K.icon('trash', 18), onClick: clearHistory }),
            h('button', { class: 'ks-icon-btn', title: '关闭', 'aria-label': '关闭', html: K.icon('close', 18), onClick: closeDrawer }))),
        E.drawerList));

    E.panel.append(E.header, E.body, E.composer, E.drawerMask);
    E.root.appendChild(E.panel);

    // 输入事件
    E.textarea.addEventListener('input', onInput);
    E.textarea.addEventListener('keydown', onKeyDown);
    E.textarea.addEventListener('paste', function (e) {
      const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
      if (files.length) { e.preventDefault(); addFiles(files); }
    });
    E.fileInput.addEventListener('change', function () { addFiles(Array.from(E.fileInput.files)); E.fileInput.value = ''; });
    ['dragenter', 'dragover'].forEach(function (t) { E.inputBox.addEventListener(t, function (e) { e.preventDefault(); E.inputBox.classList.add('is-drag'); }); });
    ['dragleave', 'drop'].forEach(function (t) { E.inputBox.addEventListener(t, function (e) { e.preventDefault(); E.inputBox.classList.remove('is-drag'); }); });
    E.inputBox.addEventListener('drop', function (e) { addFiles(Array.from(e.dataTransfer.files || [])); });
  }

  /* ------------------------------------------------------------------ */
  /* 渲染                                                                */
  /* ------------------------------------------------------------------ */
  function renderAll() {
    if (!S.mounted) return;
    renderHeader();
    renderBody();
    renderComposer();
    renderBadge();
  }

  function renderHeader() {
    const pack = currentPack();
    E.modePill.textContent = pack.short || pack.name || '';
    E.modePill.hidden = !pack.name;
    E.expandBtn.innerHTML = K.icon(S.expanded ? 'shrink' : 'expand', 18);
    E.expandBtn.title = S.expanded ? '还原' : '展开';
    E.panel.classList.toggle('is-expanded', S.expanded);
  }

  function renderBody() {
    const s = current();
    E.body.innerHTML = '';
    E.msgEls = new Map();
    if (!s || !s.messages.length) { E.body.appendChild(renderHome()); return; }
    const thread = h('div', { class: 'ks-thread' });
    s.messages.forEach(function (m) {
      const el = m.role === 'user' ? renderUserMsg(m) : renderAiMsg(m);
      E.msgEls.set(m.id, el);
      thread.appendChild(el);
    });
    E.thread = thread;
    E.body.appendChild(thread);
  }

  function renderHome() {
    const pack = currentPack();
    const wrap = h('div', { class: 'ks-home' });
    wrap.appendChild(avatarEl('ks-home-avatar'));
    wrap.appendChild(h('h2', { class: 'ks-greeting' }, pack.greeting || 'Hey，接下来想聊点什么？'));
    if (pack.sub) wrap.appendChild(h('p', { class: 'ks-greeting-sub' }, pack.sub));

    if (pack.features) {
      const grid = h('div', { class: 'ks-feature-grid', 'aria-label': '出海核心功能' });
      pack.features.forEach(function (entry) {
        grid.appendChild(K.workbenchControl(K.V2.workbenchURL(entry.id), { class: 'ks-feature-tile' }, null,
          h('span', { class: 'ks-feature-icon', html: K.icon(entry.id === 'risk' ? 'risk' : entry.icon, 17) }),
          h('span', { class: 'ks-feature-name' }, entry.name),
          h('span', { class: 'ks-feature-desc' }, entry.desc)));
      });
      wrap.appendChild(grid);
    }

    // 热点条（有推送技能时显示）
    if (pack.showHot && reg.skills.get(pack.showHot)) {
      const hotSkill = reg.skills.get(pack.showHot);
      const latest = S.unread[S.unread.length - 1];
      wrap.appendChild(h('button', {
        class: 'ks-hot-strip', onClick: function () {
          const n = S.unread[S.unread.length - 1];
          S.unread = []; renderBadge();
          K.run(hotSkill.id, n && n.payload ? n.payload : { text: hotSkill.autoText || hotSkill.name });
        }
      },
      h('span', { class: 'ks-hot-icon', html: K.icon('fire', 16) }),
      h('span', { class: 'ks-hot-text' },
        h('div', { class: 'ks-hot-title' }, latest ? '新热点：' + latest.title : '今日出海热点'),
        h('div', { class: 'ks-hot-sub' }, latest ? (latest.summary || '') : '按你订阅的市场和品类筛好了，点开看看')),
      S.unread.length ? h('span', { class: 'ks-hot-count' }, S.unread.length) : h('span', { html: K.icon('chevronRight', 16), style: { color: '#8590A6' } })));
    }

    const skills = packSkills().filter(function (skill) { return !pack.features || !skill.local; });
    if (skills.length) {
      const grid = h('div', { class: 'ks-skill-grid' });
      skills.forEach(function (sk) {
        grid.appendChild(h('button', { class: 'ks-skill-tile', onClick: function () { pickSkill(sk.id); } },
          skillIcon(sk),
          h('span', null, h('div', { class: 'ks-skill-name' }, sk.name), h('div', { class: 'ks-skill-desc' }, sk.desc || ''))));
      });
      if (pack.features) {
        wrap.appendChild(h('details', { class: 'ks-feature-quick' },
          h('summary', null, '原有快捷技能'), grid));
      } else {
        wrap.appendChild(h('div', { class: 'ks-section-label' }, h('span', null, pack.skillsLabel || '技能'), h('span', null, '输入 / 快速调用')), grid);
      }
    }

    if (pack.suggestions && pack.suggestions.length) {
      const list = h('div', { class: 'ks-suggest-list', style: { marginTop: skills.length ? '14px' : '0' } });
      pack.suggestions.forEach(function (sg) {
        list.appendChild(h('button', { class: 'ks-suggest', onClick: function () { K.run(sg.skill || null, { text: sg.text || sg.label }); } },
          h('span', { html: K.icon(sg.icon || 'sparkle', 18) }), h('span', null, sg.label)));
      });
      wrap.appendChild(list);
    }

    // 页面感知
    if (K.config.pageContext && pack.pageHint) {
      const ctx = pageContext();
      const hint = pack.pageHint(ctx);
      if (hint) {
        wrap.appendChild(h('div', { class: 'ks-page-hint' },
          h('span', { html: K.icon('page', 16), style: { marginTop: '2px', color: '#8590A6' } }),
          h('div', null,
            h('div', null, '当前页面：', h('b', null, ctx.title || '未命名页面')),
            h('button', { class: 'ks-link', onClick: function () { K.run(hint.skill, hint.payload); } }, hint.label + ' ›'))));
      }
    }
    return wrap;
  }

  function renderUserMsg(m) {
    const skill = m.skill && reg.skills.get(m.skill);
    const el = h('div', { class: 'ks-msg-user' });
    if (skill) el.appendChild(skillTag(skill));
    if (m.files && m.files.length) {
      el.appendChild(h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' } },
        m.files.map(function (f) { return h('span', { class: 'ks-file-chip' }, h('span', { html: K.icon('file', 14) }), h('span', null, f.name)); })));
    }
    if (m.text) {
      const bubble = h('div', { class: 'ks-bubble' }, m.text);
      el.appendChild(bubble);
      requestAnimationFrame(function () {
        if (bubble.scrollHeight > bubble.clientHeight + 4) {
          bubble.classList.add('is-clamped');
          bubble.title = '点击展开全文';
          bubble.style.cursor = 'pointer';
          bubble.addEventListener('click', function () { bubble.style.maxHeight = 'none'; bubble.classList.remove('is-clamped'); bubble.style.cursor = ''; }, { once: true });
        }
      });
    }
    return el;
  }

  function renderSteps(m) {
    const steps = m.steps || [];
    if (!steps.length) return null;
    const done = m.status !== 'running';
    const box = h('div', { class: 'ks-steps' + (done && !m.stepsOpen ? ' is-collapsed' : '') });
    const skill = m.skill && reg.skills.get(m.skill);
    const headText = done
      ? (m.status === 'done' ? '已完成 ' + steps.length + ' 个步骤' : m.status === 'stopped' ? '已停止' : '执行中断')
      : '看山正在' + (skill ? skill.name : '思考') + '…';
    box.appendChild(h('button', {
      class: 'ks-steps-head', onClick: function () { m.stepsOpen = !box.classList.contains('is-collapsed') ? false : true; box.classList.toggle('is-collapsed'); }
    }, h('span', { html: K.icon(done ? 'check' : 'sparkle', 14), style: { color: done ? '#12A150' : '#056DE8' } }), headText, h('span', { class: 'ks-chev', html: K.icon('chevronDown', 14) })));
    const ul = h('ul', { class: 'ks-steps-list' });
    steps.forEach(function (label, i) {
      let st = 'is-pending';
      if (m.status === 'done' || i < m.stepIndex) st = 'is-done';
      else if (i === m.stepIndex && m.status === 'running') st = 'is-active';
      ul.appendChild(h('li', { class: 'ks-step ' + st },
        h('span', { class: 'ks-step-dot', html: st === 'is-done' ? K.icon('check', 10) : '' }), label));
    });
    box.appendChild(ul);
    return box;
  }

  function cardApi(m) {
    return {
      h: h, icon: K.icon, skillTag: skillTag, skillIcon: skillIcon, getSkill: K.getSkill,
      run: function (skillId, payload) { K.run(skillId, payload); },
      copy: function (text) { return copyText(text).then(function () { snack('已复制'); }); },
      snack: snack,
      emit: function (evt, data) { emit(evt, Object.assign({ messageId: m.id, skill: m.skill }, data)); },
      save: save,
      rerender: function () { save(); updateAiMsg(m); },
      message: m
    };
  }

  function renderCard(card, m) {
    const fn = reg.cards.get(card.type);
    try {
      if (!fn) throw new Error('未注册的卡片类型：' + card.type);
      return fn(card, cardApi(m));
    } catch (e) {
      console.warn('[Kanshan] card render error', e, card);
      return h('div', { class: 'ks-notice is-danger' }, h('span', { html: K.icon('alert', 14) }), h('span', null, e.message));
    }
  }

  function renderAiMsg(m, fullReport) {
    const el = h('div', { class: 'ks-msg-ai', 'data-id': m.id });
    el.appendChild(avatarEl('ks-ai-avatar'));
    const c = h('div', { class: 'ks-ai-content' });
    el.appendChild(c);
    const steps = renderSteps(m);
    if (steps) c.appendChild(steps);

    if (m.status === 'done' && m.result) {
      const r = m.result;
      if (m.mock) c.appendChild(h('span', { class: 'ks-demo-flag' }, '模擬數據'));
      else if (r.meta?.engine === 'zhida') c.appendChild(h('span', { class: 'ks-demo-flag' }, '知乎直答'));
      else if (r.meta?.engine === 'llm') c.appendChild(h('span', { class: 'ks-demo-flag' }, '模型回答'));
      else if (r.meta?.engine === 'unconfigured') c.appendChild(h('span', { class: 'ks-demo-flag' }, '模型未啟用'));
      else if (r.meta?.engine === 'failed') c.appendChild(h('span', { class: 'ks-demo-flag' }, '模型失敗'));
      else if (r.meta?.zhihu === 'sample' && ['research', 'publish', 'ask_local', 'ask_pro'].includes(m.skill)) {
        c.appendChild(h('span', { class: 'ks-demo-flag' }, '演示樣本'));
      } else if (r.meta?.status && r.meta.status !== 'ok' && r.meta.engine !== 'llm') {
        c.appendChild(h('span', { class: 'ks-demo-flag' }, '狀態：' + r.meta.status));
      }
      if (r.reply) c.appendChild(h('div', { class: 'ks-ai-text' }, r.reply));
      const report = K.V2?.reportPage(m.skill);
      if (report && !fullReport) {
        c.appendChild(K.workbenchControl(K.V2.workbenchURL(report, m.id), { class: 'ks-feature-link' }, m,
          '在工作台查看完整内容 ', h('span', { html: K.icon('external', 14) })));
        return el;
      }
      (r.cards || []).forEach(function (card) { c.appendChild(renderCard(card, m)); });
      c.appendChild(renderMsgActions(m));
      if (r.followups && r.followups.length) {
        c.appendChild(h('div', { class: 'ks-followups' }, r.followups.map(function (f) {
          const fo = typeof f === 'string' ? { label: f } : f;
          return h('button', { class: 'ks-chip', onClick: function () { K.run(fo.skill !== undefined ? fo.skill : m.skill, fo.payload || { text: fo.text || fo.label }); } }, fo.label);
        })));
      }
    } else if (m.status === 'error') {
      c.appendChild(h('div', { class: 'ks-notice is-danger' }, h('span', { html: K.icon('alert', 14) }), h('span', null, '出错了：' + (m.error || '未知错误'))));
      c.appendChild(h('div', null, h('button', { class: 'ks-btn ks-btn-ghost ks-btn-sm', onClick: function () { regenerate(m); } }, h('span', { html: K.icon('refresh', 14) }), '重试')));
    } else if (m.status === 'stopped') {
      c.appendChild(h('div', { style: { fontSize: '12px', color: '#8590A6' } }, '已停止生成。'),
        h('div', null, h('button', { class: 'ks-btn ks-btn-ghost ks-btn-sm', onClick: function () { regenerate(m); } }, h('span', { html: K.icon('refresh', 14) }), '重新生成')));
    }
    return el;
  }

  K.renderFeatureResult = function (target, skill, messageId) {
    let result = null;
    S.sessions.forEach(function (session) {
      session.messages.forEach(function (message) {
        if (message.role !== 'ai' || message.skill !== skill) return;
        if (messageId ? message.id === messageId : message.status === 'done' && (!result || message.at >= result.at)) result = message;
      });
    });
    if (!result && messageId) {
      try {
        const handedOff = JSON.parse(sessionStorage.getItem('kanshan.workbench.report:' + messageId));
        if (handedOff?.id === messageId && handedOff.skill === skill && handedOff.status === 'done') result = handedOff;
      } catch (error) { /* Report handoff is only available in the workbench tab that received it. */ }
    }
    if (!result) return false;
    target.dataset.query = result.request?.text || '';
    const shadow = target.shadowRoot || target.attachShadow({ mode: 'open' });
    shadow.replaceChildren(
      h('style', null, K.styles || ''),
      h('div', { class: 'ks-root ks-workbench-result' }, renderAiMsg(result, true))
    );
    return true;
  };

  function renderMsgActions(m) {
    const up = h('button', { class: 'ks-icon-btn' + (m.feedback === 'up' ? ' is-on' : ''), title: '有帮助', 'aria-label': '有帮助', html: K.icon('thumbUp', 16) });
    const down = h('button', { class: 'ks-icon-btn' + (m.feedback === 'down' ? ' is-on' : ''), title: '没帮助', 'aria-label': '没帮助', html: K.icon('thumbDown', 16) });
    function setFb(v) {
      m.feedback = m.feedback === v ? null : v;
      up.classList.toggle('is-on', m.feedback === 'up'); down.classList.toggle('is-on', m.feedback === 'down');
      emit('feedback', { messageId: m.id, skill: m.skill, value: m.feedback });
      save();
    }
    up.addEventListener('click', function () { setFb('up'); });
    down.addEventListener('click', function () { setFb('down'); });
    return h('div', { class: 'ks-msg-actions' },
      h('button', { class: 'ks-icon-btn', title: '复制全部结果', 'aria-label': '复制', html: K.icon('copy', 16), onClick: function () { copyText(resultToText(m.result)).then(function () { snack('已复制结果'); }); } }),
      up, down,
      h('button', { class: 'ks-icon-btn', title: '重新生成', 'aria-label': '重新生成', html: K.icon('refresh', 16), onClick: function () { regenerate(m); } }));
  }

  function resultToText(r) {
    if (!r) return '';
    const out = [];
    if (r.reply) out.push(r.reply);
    (r.cards || []).forEach(function (c) {
      if (c.title) out.push('\n【' + c.title + '】');
      if (c.text) out.push(c.text);
      if (c.bullets) c.bullets.forEach(function (b) { out.push('· ' + b); });
      if (c.columns && c.rows) { out.push(c.columns.join(' | ')); c.rows.forEach(function (row) { out.push(row.map(function (x) { return typeof x === 'object' && x ? x.text : x; }).join(' | ')); }); }
      (c.items || []).forEach(function (it) {
        if (typeof it === 'string') return out.push('· ' + it);
        const parts = [it.label, it.title, it.statement, it.text, it.value, it.summary, it.detail].filter(function (x) { return x != null && x !== ''; });
        out.push('· ' + parts.join('：'));
      });
      if (c.type === 'draft' && c.versions) out.push(c.versions[c.active || 0].text);
    });
    return out.join('\n');
  }

  function updateAiMsg(m) {
    const old = E.msgEls && E.msgEls.get(m.id);
    if (!old) return renderBody();
    const nearBottom = E.body.scrollHeight - E.body.scrollTop - E.body.clientHeight < 80;
    const el = renderAiMsg(m);
    old.replaceWith(el);
    E.msgEls.set(m.id, el);
    if (nearBottom) scrollBottom();
  }
  function scrollBottom() { requestAnimationFrame(function () { E.body.scrollTop = E.body.scrollHeight; }); }

  /* ---------- 输入区 ---------- */
  function renderComposer() {
    const skill = S.activeSkill && reg.skills.get(S.activeSkill);
    E.inputTop.innerHTML = '';
    if (skill) {
      E.inputTop.appendChild(h('span', { class: 'ks-active-skill', style: { background: skill.bg, color: skill.color } },
        skillIcon(skill), skill.name,
        h('button', { 'aria-label': '取消技能', title: '取消技能', html: K.icon('close', 12), onClick: function () { setActiveSkill(null); E.textarea.focus(); } })));
    }
    S.files.forEach(function (f, i) {
      E.inputTop.appendChild(h('span', { class: 'ks-file-chip' }, h('span', { html: K.icon('file', 14) }), h('span', null, f.name),
        h('button', { 'aria-label': '移除文件', html: K.icon('close', 12), onClick: function () { S.files.splice(i, 1); renderComposer(); } })));
    });
    E.textarea.placeholder = skill ? (skill.placeholder || '描述你的需求…') : (currentPack().placeholder || '畅所欲问，输入 / 调用技能');
    E.fileInput.accept = (skill && skill.accept) || '';
    // 提示 / 示例
    E.hint.innerHTML = '';
    if (skill && skill.examples && skill.examples.length && !E.textarea.value.trim()) {
      E.hint.appendChild(h('button', { class: 'ks-link', style: { fontSize: '12px' }, onClick: fillExample }, '填入示例'));
    }
    updateSendBtn();
  }

  function updateSendBtn() {
    if (S.running) {
      E.sendBtn.disabled = false; E.sendBtn.classList.add('is-stop'); E.sendBtn.innerHTML = K.icon('stop', 18); E.sendBtn.setAttribute('aria-label', '停止生成');
    } else {
      E.sendBtn.classList.remove('is-stop'); E.sendBtn.innerHTML = K.icon('send', 18); E.sendBtn.setAttribute('aria-label', '发送');
      const skill = S.activeSkill && reg.skills.get(S.activeSkill);
      E.sendBtn.disabled = !(E.textarea.value.trim() || S.files.length || (skill && skill.autoRun));
    }
  }

  function autosize() { E.textarea.style.height = 'auto'; E.textarea.style.height = Math.min(E.textarea.scrollHeight, 160) + 'px'; }

  function fillExample() {
    const skill = reg.skills.get(S.activeSkill);
    if (!skill) return;
    const ex = skill.examples[skill._exIdx = ((skill._exIdx == null ? -1 : skill._exIdx) + 1) % skill.examples.length];
    E.textarea.value = ex; autosize(); renderComposer(); E.textarea.focus();
  }

  function setActiveSkill(id) { S.activeSkill = id; renderComposer(); emit('skill:select', { skill: id }); }

  /** 首页点技能 / 选择器选技能 */
  function pickSkill(id) {
    const sk = reg.skills.get(id);
    if (!sk) return;
    if (sk.autoRun) { K.run(id, { text: sk.autoText || sk.name }); return; }
    setActiveSkill(id);
    E.textarea.focus();
  }

  function addFiles(files) {
    files.slice(0, 5).forEach(function (f) {
      const item = { name: f.name, size: f.size, type: f.type, file: f };
      const isText = /^text\//.test(f.type) || /\.(txt|eml|md|csv|json)$/i.test(f.name);
      if (isText && f.size < 300000) {
        const fr = new FileReader();
        fr.onload = function () { item.content = String(fr.result || ''); };
        fr.readAsText(f);
      }
      S.files.push(item);
    });
    renderComposer();
  }

  function onInput() {
    autosize();
    const v = E.textarea.value;
    if (/^\/\S*$/.test(v)) openPicker(v.slice(1)); else closePicker();
    if (E.hint.firstChild && v.trim()) E.hint.innerHTML = '';
    updateSendBtn();
  }

  function onKeyDown(e) {
    if (e.isComposing || e.keyCode === 229) return; // 中文输入法组字中
    if (!E.picker.hidden) {
      const items = E.picker.querySelectorAll('.ks-picker-item');
      if (e.key === 'ArrowDown') { e.preventDefault(); S.pickerIndex = (S.pickerIndex + 1) % items.length; hlPicker(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); S.pickerIndex = (S.pickerIndex - 1 + items.length) % items.length; hlPicker(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); if (items[S.pickerIndex]) items[S.pickerIndex].click(); return; }
      if (e.key === 'Escape') { e.preventDefault(); closePicker(); return; }
    }
    if (e.key === 'Backspace' && !E.textarea.value && S.activeSkill) { setActiveSkill(null); return; }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  }

  function onSendClick() { if (S.running) K.stop(); else send(); }

  function send() {
    if (S.running) return;
    const text = E.textarea.value.trim();
    const skill = S.activeSkill && reg.skills.get(S.activeSkill);
    if (!text && !S.files.length && !(skill && skill.autoRun)) return;
    let skillId = S.activeSkill;
    if (!skillId && text) skillId = route(text);
    const files = S.files.slice();
    E.textarea.value = ''; autosize();
    S.files = [];
    closePicker();
    K.run(skillId, { text: text || (skill && skill.autoText) || '', files: files });
  }

  /** 自由输入时根据关键词选技能；可用 config.router 覆盖 */
  function route(text) {
    if (typeof K.config.router === 'function') return K.config.router(text, { pack: S.pack });
    const pack = currentPack();
    if (pack.route === false) return null;
    const v2Skill = pack.features && K.V2.route(text);
    if (v2Skill && reg.skills.has(v2Skill)) return v2Skill;
    let best = null, bestScore = 0;
    packSkills().forEach(function (sk) {
      let score = 0;
      (sk.keywords || []).forEach(function (kw) { if (text.toLowerCase().indexOf(kw.toLowerCase()) >= 0) score += 1; });
      if (score > bestScore) { bestScore = score; best = sk.id; }
    });
    return best;
  }

  /* ---------- / 技能选择器 ---------- */
  function openPicker(q) {
    const list = packSkills().filter(function (sk) { return !q || sk.name.indexOf(q) >= 0 || sk.id.indexOf(q.toLowerCase()) >= 0 || (sk.keywords || []).some(function (k) { return k.indexOf(q) >= 0; }); });
    E.picker.innerHTML = '';
    if (!list.length) { closePicker(); return; }
    E.picker.appendChild(h('div', { class: 'ks-picker-title' }, '选择技能 · ↑↓ 切换，回车确认'));
    list.forEach(function (sk, i) {
      E.picker.appendChild(h('button', {
        class: 'ks-picker-item', role: 'option', onMouseenter: function () { S.pickerIndex = i; hlPicker(); },
        onClick: function () { E.textarea.value = ''; autosize(); closePicker(); pickSkill(sk.id); }
      }, skillIcon(sk), h('span', null, h('div', { class: 'ks-skill-name' }, sk.name), h('div', { class: 'ks-skill-desc' }, sk.desc || '')),
      sk.autoRun ? h('kbd', null, '直接运行') : null));
    });
    S.pickerIndex = 0; hlPicker();
    E.picker.hidden = false;
  }
  function hlPicker() { E.picker.querySelectorAll('.ks-picker-item').forEach(function (el, i) { el.classList.toggle('is-hl', i === S.pickerIndex); }); }
  function closePicker() { E.picker.hidden = true; }

  /* ---------- 模式菜单 ---------- */
  function toggleMenu() {
    if (!E.menu.hidden) { E.menu.hidden = true; return; }
    E.menu.innerHTML = '';
    reg.packs.forEach(function (p) {
      E.menu.appendChild(h('button', { class: 'ks-menu-item', role: 'menuitem', onClick: function () { E.menu.hidden = true; K.setPack(p.id); } },
        h('span', { html: K.icon(p.icon || 'sparkle', 18), style: { color: '#444A59' } }),
        h('span', null, p.name, p.desc ? h('span', { class: 'ks-menu-sub' }, p.desc) : null),
        p.id === S.pack ? h('span', { class: 'ks-check', html: K.icon('check', 16) }) : null));
    });
    E.menu.hidden = false;
  }

  /* ---------- 历史抽屉 ---------- */
  function openDrawer() {
    E.drawerList.innerHTML = '';
    const list = S.sessions.filter(function (s) { return s.messages.length; });
    if (!list.length) E.drawerList.appendChild(h('div', { class: 'ks-drawer-empty' }, '还没有历史记录'));
    list.forEach(function (s) {
      const firstSkill = s.messages.find(function (m) { return m.skill; });
      const sk = firstSkill && reg.skills.get(firstSkill.skill);
      E.drawerList.appendChild(h('button', {
        class: 'ks-hist-item' + (s.id === S.currentId ? ' is-current' : ''),
        onClick: function () { S.currentId = s.id; if (s.pack && reg.packs.has(s.pack)) S.pack = s.pack; save(); closeDrawer(); renderAll(); scrollBottom(); }
      }, sk ? skillIcon(sk) : h('span', { class: 'ks-skill-icon', style: { background: '#F6F7F9', color: '#8590A6' }, html: K.icon('chat', 18) }),
      h('span', { style: { minWidth: 0, flex: 1 } }, h('div', { class: 'ks-hist-title' }, s.title), h('div', { class: 'ks-hist-meta' }, (sk ? sk.name + ' · ' : '') + fmtTime(s.updatedAt)))));
    });
    E.drawerMask.hidden = false;
  }
  function closeDrawer() { E.drawerMask.hidden = true; }
  function clearHistory() {
    if (K.config.persist && K.V2) {
      try { localStorage.removeItem(K.config.storageKey); } catch (e) { /* 当前页面仍可清除。 */ }
    }
    S.sessions = []; newSession(); save(); closeDrawer(); renderAll();
    emit('history:clear', {});
  }

  /* ---------- 提示 ---------- */
  function snack(text) {
    const el = h('div', { class: 'ks-snack' }, text);
    E.panel.appendChild(el);
    setTimeout(function () { el.remove(); }, 1600);
  }
  K.snack = snack;

  function renderBadge() {
    const n = S.unread.length;
    E.badge.hidden = !n;
    E.badge.textContent = n > 99 ? '99+' : String(n);
  }

  /* ------------------------------------------------------------------ */
  /* 执行技能                                                             */
  /* ------------------------------------------------------------------ */
  function cleanPageTitle(title) {
    return String(title || '')
      .replace(/^\s*[（(\[【]\s*\d{1,3}\+?\s*(?:条|條)?\s*(?:未读|未讀)?\s*[）)\]】]\s*/, '')
      .replace(/\s*[（(\[【]\s*\d{1,3}\+?\s*(?:条|條)?\s*(?:未读|未讀)\s*[）)\]】]\s*/g, ' ')
      .replace(/\s*[-–—|·]\s*知乎\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pageContext() {
    if (!K.config.pageContext) return {};
    return { title: cleanPageTitle(document.title), url: location.href, selection: S.selectionText || '' };
  }

  /**
   * 执行技能（也可由外部调用，例如划词、推送、卡片里的联动按钮）
   * @param {string|null} skillId  为 null 时走通用对话
   * @param {Object} payload       { text, files?, data? }
   */
  K.run = function (skillId, payload, options) {
    if (!S.mounted) K.mount();
    if (S.running) K.stop();
    payload = payload || {};
    if (!S.open && !options?.inWorkbench) K.open();
    let s = current();
    if (!s) s = newSession();
    if (skillId && currentPack().skills.indexOf(skillId) < 0) {
      // 技能属于别的模式时自动切换
      reg.packs.forEach(function (p) { if (p.skills.indexOf(skillId) >= 0 && p.id !== S.pack) { S.pack = p.id; s.pack = p.id; } });
    }
    const skill = skillId && reg.skills.get(skillId);
    const userMsg = { id: uid('m'), role: 'user', skill: skillId || null, text: payload.text || '', files: (payload.files || []).map(function (f) { return { name: f.name, size: f.size, type: f.type }; }), at: Date.now() };
    const aiMsg = { id: uid('m'), role: 'ai', skill: skillId || null, status: 'running', steps: (skill && skill.steps && skill.steps.length) ? skill.steps.slice() : ['理解你的问题', '组织回答'], stepIndex: 0, at: Date.now(), request: payload };
    s.messages.push(userMsg, aiMsg);
    if (s.title === '新对话') s.title = (skill ? skill.name + '：' : '') + (userMsg.text || (userMsg.files[0] && userMsg.files[0].name) || '').slice(0, 24);
    s.updatedAt = Date.now();
    setActiveSkill(null);
    renderAll();
    scrollBottom();
    return execute(aiMsg, skillId, payload);
  };

  function execute(aiMsg, skillId, payload) {
    const ctrl = new AbortController();
    S.running = { ctrl: ctrl, msg: aiMsg };
    updateSendBtn();
    const s = S.sessions.find(function (session) { return session.messages.includes(aiMsg); }) || current();
    const fullPayload = {
      text: payload.text || '',
      files: (payload.files || []).map(function (f) { return { name: f.name, size: f.size, type: f.type, content: f.content, file: f.file }; }),
      data: payload.data || null,
      context: { page: pageContext(), pack: s ? s.pack : S.pack, sessionId: s && s.id, history: historyFor(s, aiMsg) }
    };
    emit('skill:start', { skill: skillId, payload: fullPayload, messageId: aiMsg.id });
    const sk = reg.skills.get(skillId);
    const transport = !sk?.local && typeof K.config.transport === 'function' ? K.config.transport : mockTransport;
    const isMock = transport === mockTransport;
    return Promise.resolve()
      .then(function () {
        return transport(skillId, fullPayload, {
          signal: ctrl.signal,
          onStep: function (i, label) {
            if (ctrl.signal.aborted) return;
            if (label && aiMsg.steps[i] !== label) aiMsg.steps[i] = label;
            aiMsg.stepIndex = i; updateAiMsg(aiMsg);
          }
        });
      })
      .then(function (result) {
        aiMsg.result = normalizeResult(result);
        aiMsg.status = 'done';
        aiMsg.stepIndex = aiMsg.steps.length;
        aiMsg.mock = isMock;
        if (sk && sk.expand && !S.expanded && !K.V2?.reportPage(skillId)) { S.expanded = true; renderHeader(); }
        emit('skill:done', { skill: skillId, result: aiMsg.result, messageId: aiMsg.id });
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') {
          aiMsg.status = 'stopped';
          if (!ctrl.signal.aborted) emit('skill:stop', { skill: skillId, messageId: aiMsg.id });
        }
        else { aiMsg.status = 'error'; aiMsg.error = (err && err.message) || String(err); console.error('[Kanshan] skill error', err); emit('skill:error', { skill: skillId, error: err, messageId: aiMsg.id }); }
      })
      .then(function () {
        if (S.running && S.running.msg === aiMsg) S.running = null;
        if (s) s.updatedAt = Date.now();
        save();
        updateAiMsg(aiMsg);
        updateSendBtn();
        return aiMsg.id;
      });
  }

  function historyFor(s, uptoMsg) {
    if (!s) return [];
    const out = [];
    for (let i = 0; i < s.messages.length; i++) {
      const m = s.messages[i];
      if (m === uptoMsg) break;
      if (m.role === 'user') out.push({ role: 'user', skill: m.skill, text: m.text });
      else if (m.result) out.push({ role: 'assistant', skill: m.skill, text: m.result.reply || '' });
    }
    return out.slice(0, -1).slice(-10); // 不含本轮用户消息，最多 10 条
  }

  function normalizeResult(r) {
    if (typeof r === 'string') return { reply: r, cards: [], followups: [] };
    r = r || {};
    return { reply: r.reply || '', cards: Array.isArray(r.cards) ? r.cards : [], followups: Array.isArray(r.followups) ? r.followups : [], meta: r.meta || null };
  }

  function regenerate(aiMsg) {
    if (S.running) K.stop();
    aiMsg.status = 'running'; aiMsg.stepIndex = 0; aiMsg.result = null; aiMsg.error = null; aiMsg.feedback = null;
    updateAiMsg(aiMsg);
    execute(aiMsg, aiMsg.skill, aiMsg.request || {});
  }

  K.stop = function () {
    if (!S.running || S.running.ctrl.signal.aborted) return;
    const { ctrl, msg } = S.running;
    ctrl.abort();
    emit('skill:stop', { skill: msg.skill, messageId: msg.id });
  };

  /** 默认的演示传输层：按步骤模拟进度，然后返回技能自带的 mock 数据 */
  function mockTransport(skillId, payload, opts) {
    const skill = skillId && reg.skills.get(skillId);
    const steps = (skill && skill.steps && skill.steps.length) ? skill.steps : ['理解你的问题', '组织回答'];
    let p = Promise.resolve();
    steps.forEach(function (_, i) {
      p = p.then(function () { opts.onStep(i); return sleep(420 + Math.random() * 380, opts.signal); });
    });
    return p.then(function () {
      if (skill && typeof skill.mock === 'function') return skill.mock(payload);
      const fallback = reg.skills.get('__chat');
      if (fallback && typeof fallback.mock === 'function') return fallback.mock(payload);
      return { reply: '（演示）这里会接入看山原有的通用对话能力。', cards: [], followups: [] };
    });
  }
  K.mockTransport = mockTransport;

  /* ------------------------------------------------------------------ */
  /* 公开方法                                                             */
  /* ------------------------------------------------------------------ */
  K.open = function () {
    if (!S.mounted) K.mount();
    if (S.open) return K;
    S.open = true;
    E.panel.hidden = false;
    if (!E.pet || !E.pet.isActive()) E.fab.classList.add('is-hidden');
    clearToast();
    hideSelBar();
    renderAll();
    setTimeout(function () { E.textarea.focus(); }, 50);
    emit('open', {});
    return K;
  };
  K.close = function () {
    if (!S.open) return K;
    S.open = false;
    E.panel.hidden = true;
    E.menu.hidden = true;
    closePicker(); closeDrawer();
    E.fab.classList.remove('is-hidden');
    emit('close', {});
    return K;
  };
  K.toggle = function () { return S.open ? K.close() : K.open(); };
  function toggleExpand() { S.expanded = !S.expanded; renderHeader(); emit('expand', { expanded: S.expanded }); }
  K.setExpanded = function (v) { S.expanded = !!v; renderHeader(); };

  K.newSession = function () {
    if (S.running) K.stop();
    const s = current();
    if (!s || s.messages.length) newSession();
    S.activeSkill = null; S.files = [];
    E.textarea.value = ''; autosize();
    renderAll();
    save();
    emit('session:new', {});
    return K;
  };
  K.setPack = function (id) {
    if (!reg.packs.has(id)) return K;
    S.pack = id;
    const s = current();
    if (s && s.messages.length) newSession(); else if (s) s.pack = id;
    S.activeSkill = null;
    renderAll();
    emit('pack:change', { pack: id });
    return K;
  };
  K.selectSkill = function (id) { if (!S.open) K.open(); pickSkill(id); return K; };

  /**
   * 推送一条通知（热点推送等）
   * @param {Object} n { title, summary, tag, skill = 'trends', payload }
   */
  K.push = function (n) {
    n = Object.assign({ id: uid('n'), at: Date.now() }, n);
    if (!n.transient) {
      S.unread.push(n);
      renderBadge();
    }
    if ((!S.open || n.whileOpen) && (!E.pet || E.pet.canNotify())) showToast(n);
    else if (!n.transient && S.open && !(current() && current().messages.length)) renderBody();
    emit('push', n);
    return K;
  };
  K.clearUnread = function () { S.unread = []; renderBadge(); };

  /**
   * 更新任意会话里某张卡片（按 card.id 查找），用于实时回流：后端推来新回答时调用。
   * @param {string} cardId
   * @param {Object|Function} patch  对象 = 浅合并；函数 = (card) => void，直接改 card
   * @returns {boolean} 是否找到
   */
  K.updateCard = function (cardId, patch) {
    let found = false;
    S.sessions.forEach(function (s) {
      s.messages.forEach(function (m) {
        if (!m.result || !m.result.cards) return;
        m.result.cards.forEach(function (c) {
          if (c.id !== cardId) return;
          found = true;
          if (typeof patch === 'function') patch(c); else Object.assign(c, patch);
          if (s.id === S.currentId && S.mounted) updateAiMsg(m);
        });
      });
    });
    if (found) { save(); emit('card:update', { id: cardId }); }
    return found;
  };
  /** 按 id 读取卡片数据（只读副本） */
  K.getCard = function (cardId) {
    let out = null;
    S.sessions.forEach(function (s) { s.messages.forEach(function (m) { ((m.result && m.result.cards) || []).forEach(function (c) { if (c.id === cardId) out = c; }); }); });
    return out ? JSON.parse(JSON.stringify(out)) : null;
  };

  function clearToast() { if (E.toastSlot) E.toastSlot.innerHTML = ''; if (E.toastTimer) clearTimeout(E.toastTimer); }
  function showToast(n) {
    clearToast();
    const p = K.config.position;
    const t = h('div', { class: 'ks-toast', role: 'status', style: { right: p.right + 'px', bottom: (p.bottom + 68) + 'px' } },
      h('button', { class: 'ks-toast-close', 'aria-label': '关闭', html: K.icon('close', 14), onClick: clearToast }),
      h('div', { class: 'ks-toast-head' }, h('span', { class: 'ks-dot' }), K.config.title + (n.tag ? ' · ' + n.tag : ' · 新消息')),
      h('div', { class: 'ks-toast-title' }, n.title),
      n.summary ? h('div', { class: 'ks-toast-text' }, n.summary) : null,
      h('div', { class: 'ks-toast-actions' },
        h('button', { class: 'ks-btn ks-btn-ghost ks-btn-sm', onClick: clearToast }, '稍后'),
        h('button', {
          class: 'ks-btn ks-btn-primary ks-btn-sm', onClick: function () {
            clearToast(); S.unread = S.unread.filter(function (x) { return x !== n; }); renderBadge();
            if (n.pack && reg.packs.has(n.pack) && n.pack !== S.pack) K.setPack(n.pack);
            if (n.skill) K.run(n.skill, n.payload || { text: n.title });
            else K.open();
          }
        }, '查看')));
    E.toastSlot.appendChild(t);
    if (E.pet) E.pet.positionToast(t);
    E.toastTimer = setTimeout(clearToast, K.config.toastDuration);
  }

  /* ------------------------------------------------------------------ */
  /* 划词工具条 & 全局事件                                                */
  /* ------------------------------------------------------------------ */
  function buildSelectionBar() {
    E.selbar = h('div', { class: 'ks-selbar', hidden: true });
    E.selbar.addEventListener('mousedown', function (e) { e.preventDefault(); }); // 不让点击清掉选区
    E.root.appendChild(E.selbar);
  }
  function hideSelBar() { if (E.selbar) E.selbar.hidden = true; }
  function onDocMouseDown(e) { if (e.composedPath().indexOf(E.host) < 0) hideSelBar(); }
  function onDocMouseUp(e) {
    if (!K.config.selectionToolbar) return;
    if (e.composedPath().indexOf(E.host) >= 0) return;
    setTimeout(function () {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (!text || text.length < 6 || !sel.rangeCount) { S.selectionText = ''; return hideSelBar(); }
      S.selectionText = text.slice(0, 5000);
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      E.selbar.innerHTML = '';
      E.selbar.appendChild(h('span', { class: 'ks-selbar-brand', html: K.icon('sparkle', 14) + '<span>' + K.config.title + '</span>' }));
      K.config.selectionActions.forEach(function (a) {
        if (a.skill && !reg.skills.has(a.skill)) return;
        E.selbar.appendChild(h('button', {
          onClick: function () {
            const t = S.selectionText; hideSelBar();
            if (a.skill) K.run(a.skill, { text: t, data: { source: 'selection' } });
            else { K.open(); E.textarea.value = '「' + t.slice(0, 500) + '」\n'; autosize(); updateSendBtn(); E.textarea.focus(); }
          }
        }, a.label));
      });
      E.selbar.hidden = false;
      const w = E.selbar.offsetWidth, hgt = E.selbar.offsetHeight;
      let top = rect.top - hgt - 8; if (top < 8) top = rect.bottom + 8;
      let left = rect.left + rect.width / 2 - w / 2; left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
      E.selbar.style.top = top + 'px'; E.selbar.style.left = left + 'px';
    }, 0);
  }
  function onDocKey(e) {
    if (e.key !== 'Escape') return;
    hideSelBar();
    if (!S.open) return;
    if (!E.picker.hidden) return; // 选择器自己处理
    if (!E.drawerMask.hidden) return closeDrawer();
    if (!E.menu.hidden) { E.menu.hidden = true; return; }
    K.close();
  }
  function bindGlobal() {
    document.addEventListener('mouseup', onDocMouseUp);
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onDocKey);
    window.addEventListener('scroll', hideSelBar, true);
    E.shadow.addEventListener('click', function (e) {
      if (!E.menu.hidden && e.composedPath().indexOf(E.menu) < 0 && e.composedPath().indexOf(E.titleBtn) < 0) E.menu.hidden = true;
      if (!E.picker.hidden && e.composedPath().indexOf(E.picker) < 0 && e.composedPath().indexOf(E.inputBox) < 0) closePicker();
    });
  }
})();
