/* =====================================================================
 * 看山出海工作台 · 页面与交互
 * 数据访问统一经过 KanshanWorkbenchApi；组件不直接读取演示数据。
 * ===================================================================== */
(function () {
  'use strict';

  const api = window.KanshanWorkbenchApi;
  const K = window.Kanshan;
  const main = document.getElementById('main-content');
  const modalMask = document.getElementById('modal-mask');
  const modal = document.getElementById('modal');
  const drawer = document.getElementById('notification-drawer');
  const drawerMask = document.getElementById('drawer-mask');

  const PAGE_META = {
    overview: { title: '工作台', resource: 'overview' },
    projects: { title: '创业项目', resource: 'projects' },
    tasks: { title: '印证任务', resource: 'tasks' },
    knowledge: { title: '知识卡片', resource: 'knowledge' },
    workflow: { title: 'AI 工作流', resource: 'workflow' },
    members: { title: '团队与权限', resource: 'members' },
    settings: { title: '数据与接口', resource: 'settings' }
  };

  const features = window.KanshanWorkbenchFeatures;
  const pageStorage = 'kanshan.workbench.page:' + location.pathname;
  (K.V2?.entries || []).forEach(function (entry) {
    PAGE_META[entry.id] = { title: entry.name, feature: entry };
  });
  const hasPage = (page) => Object.prototype.hasOwnProperty.call(PAGE_META, page);
  let cleanupFeature = null;

  const STATUS = {
    verified: '已印证', disputed: '存疑', pending: '待印证', completed: '已完成',
    verifying: '印证中', in_progress: '调研中', collecting: '收集中',
    active: '正常', invited: '已邀请', paused: '已停用'
  };

  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.2 2.2 4.8-4.8"/>',
    book: '<path d="M4 4a2 2 0 0 1 2-2h5v18H6a2 2 0 0 0-2 2z"/><path d="M20 4a2 2 0 0 0-2-2h-5v18h5a2 2 0 0 1 2 2z"/>',
    workflow: '<rect x="3" y="3" width="6" height="6" rx="2"/><rect x="15" y="15" width="6" height="6" rx="2"/><path d="M9 6h4a4 4 0 0 1 4 4v5M15 12l2 3 2-3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21H9.6v-.09A1.7 1.7 0 0 0 8.5 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.6-1H3v-4h.09A1.7 1.7 0 0 0 4.6 8.5a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6V3h4v.09A1.7 1.7 0 0 0 15.5 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.15.38.37.72.69 1H21v4h-.09A1.7 1.7 0 0 0 19.4 15z"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 1.8 1.8.7-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z"/>',
    more: '<circle cx="5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    research: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8 11h6M11 8v6"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    docs: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 13l2 2 4-4"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    publish: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    chevronRight: '<path d="M9 6l6 6-6 6"/>',
    chevronDown: '<path d="M6 9l6 6 6-6"/>',
    arrowUpRight: '<path d="M7 17L17 7M7 7h10v10"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.01"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
    filter: '<path d="M4 5h16M7 12h10M10 19h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    expert: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6M16.5 3.5l1 1 2-2"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    send: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    empty: '<path d="M4 7a2 2 0 0 1 2-2h4l2 3h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M9 14h6"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="M8 5l11 7-11 7z"/>'
  };

  const state = {
    page: 'overview',
    data: {},
    filters: { projects: '', projectStatus: 'all', tasks: '', taskAudience: 'all', knowledge: '', members: '' },
    notifications: [],
    notificationFilter: 'all',
    selectedWorkflowNode: 'synthesize',
    workflowRun: { active: false, index: -1, completed: false, timer: null },
    requestController: null,
    searchData: null,
    searchQuery: ''
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function icon(name, size) {
    size = size || 18;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.sparkle) + '</svg>';
  }

  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      el.innerHTML = icon(el.getAttribute('data-icon'), Number(el.getAttribute('data-icon-size')) || 18);
    });
  }

  function statusPill(status, label) {
    return '<span class="wb-status is-' + esc(status) + '">' + esc(label || STATUS[status] || status) + '</span>';
  }

  function identityBadge(person) {
    const identity = person.identity || 'local';
    const labels = { local: '在地', pro: '专业', exp: '经验' };
    return '<span class="wb-identity is-' + esc(identity) + '">' + esc(labels[identity] || identity) + (person.badge ? ' · ' + esc(person.badge) : '') + '</span>';
  }

  function avatar(name, tone) {
    return '<span class="wb-avatar ' + (tone || 'wb-avatar-blue') + '">' + esc((name || '知').slice(0, 1)) + '</span>';
  }

  function pageHead(title, description, actions) {
    return '<div class="wb-page-head"><div><h1>' + title + '</h1><p>' + description + '</p></div><div class="wb-page-head-actions">' + (actions || '') + '</div></div>';
  }

  function loadingTemplate() {
    return '<div class="wb-page-loading" aria-label="页面加载中"><div class="wb-skeleton wb-skeleton-title"></div><div class="wb-skeleton-grid">' +
      Array(4).fill('<div class="wb-skeleton wb-skeleton-card"></div>').join('') + '</div><div class="wb-skeleton wb-skeleton-panel"></div></div>';
  }

  function emptyTemplate(title, description, action) {
    return '<section class="wb-card wb-state-panel"><div class="wb-state-icon">' + icon('empty', 26) + '</div><h2>' + esc(title || '暂无数据') + '</h2><p>' + esc(description || '当前还没有可展示的内容。') + '</p>' + (action || '') + '</section>';
  }

  function errorTemplate(error) {
    return pageHead(PAGE_META[state.page].title, '数据加载失败', '') +
      '<section class="wb-card wb-state-panel is-error"><div class="wb-state-icon">' + icon('alert', 26) + '</div><h2>暂时无法获取数据</h2><p>' + esc(error.message || '服务暂时不可用，请稍后重试。') + '</p><button class="wb-button wb-button-primary" data-action="retry">' + icon('refresh', 15) + '重新加载</button></section>';
  }

  function toast(message, tone) {
    const stack = document.getElementById('toast-stack');
    const el = document.createElement('div');
    el.className = 'wb-toast ' + (tone ? 'is-' + tone : '');
    el.innerHTML = '<span>' + icon(tone === 'error' ? 'alert' : 'check', 15) + '</span>' + esc(message);
    stack.appendChild(el);
    setTimeout(function () { el.remove(); }, 2400);
  }

  async function loadPage(page, initial) {
    if (!hasPage(page)) return;
    if (cleanupFeature) { cleanupFeature(); cleanupFeature = null; }
    if (state.requestController) state.requestController.abort();
    const controller = new AbortController();
    state.requestController = controller;
    state.page = page;

    document.querySelectorAll('.wb-nav-item').forEach(function (item) {
      const active = item.getAttribute('data-page') === (PAGE_META[page].feature ? 'overview' : page);
      item.classList.toggle('is-active', active);
      if (active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    document.getElementById('breadcrumb-current').textContent = PAGE_META[page].title;
    document.title = PAGE_META[page].title + ' · 看山出海';
    if (location.hash !== '#' + page) {
      const url = new URL(location.href);
      if (!initial) {
        url.searchParams.delete('page');
        url.searchParams.delete('result');
      }
      url.hash = page;
      if (initial) history.replaceState({ page }, '', url);
      else history.pushState({ page }, '', url);
    }
    try { sessionStorage.setItem(pageStorage, page); } catch (error) { /* URL 仍会记录页面。 */ }
    closeMobileNav();
    if (PAGE_META[page].feature) { renderPage(); return; }
    main.innerHTML = loadingTemplate();

    try {
      const data = await api.get(PAGE_META[page].resource, { signal: controller.signal });
      if (state.page !== page || controller.signal.aborted) return;
      state.data[page] = data;
      renderPage();
    } catch (error) {
      if (error.name === 'AbortError' || controller.signal.aborted) return;
      main.innerHTML = errorTemplate(error);
    }
  }

  function renderPage() {
    const entry = PAGE_META[state.page].feature;
    if (entry) {
      if (cleanupFeature) cleanupFeature();
      cleanupFeature = features.render(main, entry, { pageHead, esc });
      return;
    }
    const renderers = {
      overview: renderOverview,
      projects: renderProjects,
      tasks: renderTasks,
      knowledge: renderKnowledge,
      workflow: renderWorkflow,
      members: renderMembers,
      settings: renderSettings
    };
    renderers[state.page]();
    if (features && state.page === 'overview') features.addOverview(main, esc);
    if (state.page === 'projects') window.KanshanMarketWorkbench?.addProjects(main);
    hydrateIcons(main);
  }

  function renderMetric(item) {
    return '<section class="wb-card wb-metric-card"><div class="wb-metric-top"><span>' + esc(item.label) + '</span><span class="wb-metric-icon is-' + esc(item.tone) + '">' + icon(item.icon, 17) + '</span></div><div class="wb-metric-value">' + esc(item.value) + '</div><div class="wb-metric-foot"><span class="wb-metric-delta ' + (String(item.delta).indexOf('-') === 0 ? 'is-down' : '') + '">' + esc(item.delta) + '</span><span>' + esc(item.note) + '</span></div></section>';
  }

  function projectRow(project) {
    return '<button class="wb-project-row" data-action="open-project" data-id="' + esc(project.id) + '"><span class="wb-project-icon">' + icon('research', 18) + '</span><span class="wb-project-main"><span class="wb-project-title">' + esc(project.title) + '</span><span class="wb-project-meta"><span>' + esc(project.market) + ' · ' + esc(project.category) + '</span><span>' + esc(project.stats.pending) + ' 条待印证</span></span></span>' + statusPill(project.status) + '<span class="wb-project-progress"><span class="wb-progress-track"><i style="width:' + Number(project.progress) + '%"></i></span><span class="wb-progress-copy"><span>完成度</span><span>' + esc(project.progress) + '%</span></span></span><span class="wb-row-chevron">' + icon('chevronRight', 16) + '</span></button>';
  }

  function miniFlow(workflow) {
    return '<div class="wb-mini-flow">' + workflow.nodes.map(function (node) {
      return '<div class="wb-mini-flow-item is-' + esc(node.status) + '"><span class="wb-mini-flow-icon">' + icon(node.status === 'done' ? 'check' : node.icon, 15) + '</span><span class="wb-mini-flow-copy"><strong>' + esc(node.short) + '</strong><span>' + esc(node.actor) + '</span></span></div>';
    }).join('') + '</div>';
  }

  function activityRow(item) {
    const tone = item.identity === 'local' ? 'wb-avatar-green' : item.identity === 'pro' ? 'wb-avatar-blue' : 'wb-avatar-purple';
    return '<div class="wb-activity">' + avatar(item.name, tone) + '<div class="wb-activity-main"><div class="wb-activity-head"><strong>' + esc(item.name) + '</strong>' + identityBadge(item) + '<span class="wb-verdict ' + (item.verdict === 'agree' ? 'is-agree' : 'is-disagree') + '">' + (item.verdict === 'agree' ? '一致' : '不同') + '</span><span class="wb-activity-time">' + esc(item.time) + '</span></div><div class="wb-activity-text">' + esc(item.text) + '</div></div></div>';
  }

  function renderOverview() {
    const data = state.data.overview;
    if (!data) {
      main.innerHTML = emptyTemplate('还没有工作台数据', '创建第一个出海调研后，这里会展示项目进展、回答和建议工作流。', '<button class="wb-button wb-button-primary" data-action="new-research">' + icon('plus', 15) + '新建调研</button>');
      return;
    }
    const actions = '<button class="wb-button wb-button-secondary" data-action="open-kanshan">' + icon('chat', 15) + '打开看山</button><button class="wb-button wb-button-primary" data-action="new-research">' + icon('plus', 15) + '新建调研</button>';
    main.innerHTML = pageHead(esc(data.user.greeting) + '，' + esc(data.user.name) + '<span class="wb-date">2026 年 11 月 26 日 · 星期四</span>', '今天也让每一个出海判断，都有来源和印证。', actions) +
      '<div class="wb-metrics">' + data.metrics.map(renderMetric).join('') + '</div>' +
      '<div class="wb-overview-grid"><div class="wb-overview-column">' +
        '<section class="wb-card"><div class="wb-card-header"><div><h2>进行中的调研</h2><p>优先展示最近更新的项目</p></div><button class="wb-link-button" data-page="projects">全部项目 ' + icon('chevronRight', 13) + '</button></div><div class="wb-project-list">' + (data.projects.length ? data.projects.map(projectRow).join('') : '<div class="wb-empty-inline">暂无进行中的项目</div>') + '</div></section>' +
        '<section class="wb-card"><div class="wb-card-header"><div><h2>最新回答</h2><p>在地與專業回答回流</p></div><span class="wb-demo-label">' + esc(data.activitiesLabel || '演示數據') + '</span></div><div class="wb-activity-list">' + (data.activities && data.activities.length ? data.activities.map(activityRow).join('') : '<div class="wb-empty-inline">還沒有回流</div>') + '</div></section>' +
      '</div><div class="wb-overview-column">' +
        '<section class="wb-card wb-ai-card"><div class="wb-card-header"><div class="wb-card-title-group"><h2>AI 建议工作流</h2><span class="wb-ai-badge">' + icon('sparkle', 11) + 'AI 推荐</span></div></div><div class="wb-ai-intro">' + esc(data.workflowNote || '基于「宠物智能饮水机 · 美国」项目生成') + '</div>' + miniFlow(data.workflow) + '<div class="wb-ai-card-footer"><button class="wb-button wb-button-ghost wb-button-block" data-page="workflow">查看完整工作流 ' + icon('chevronRight', 14) + '</button></div></section>' +
        '<section class="wb-card wb-quick-card"><div class="wb-card-header"><h2>快捷操作</h2></div><div class="wb-card-body"><button class="wb-quick-action" data-action="run-research"><span>' + icon('research', 19) + '</span><strong>出海调研</strong><small>生成证据链结论</small></button><button class="wb-quick-action" data-action="new-task"><span>' + icon('pin', 19) + '</span><strong>问当地人</strong><small>获取在地印证</small></button><button class="wb-quick-action" data-action="new-pro-task"><span>' + icon('expert', 19) + '</span><strong>问专业的人</strong><small>匹配专业答主</small></button><button class="wb-quick-action" data-action="open-publish"><span>' + icon('publish', 19) + '</span><strong>发回知乎</strong><small>沉淀知识卡片</small></button></div></section>' +
      '</div></div>';
  }

  function filteredProjects() {
    const list = state.data.projects || [];
    const query = state.filters.projects.trim().toLowerCase();
    return list.filter(function (project) {
      const matchesQuery = !query || (project.title + project.category + project.market + project.owner).toLowerCase().indexOf(query) >= 0;
      const matchesStatus = state.filters.projectStatus === 'all' || project.status === state.filters.projectStatus;
      return matchesQuery && matchesStatus;
    });
  }

  function projectTableRow(project) {
    return '<tr><td><button class="wb-text-link wb-project-title" data-action="open-project" data-id="' + esc(project.id) + '">' + esc(project.title) + '</button><div class="wb-table-sub">' + esc(project.id) + '</div></td><td>' + esc(project.market) + '<div class="wb-table-sub">' + esc(project.category) + '</div></td><td>' + statusPill(project.status) + '</td><td><div class="wb-owner">' + avatar(project.owner, 'wb-avatar-purple') + esc(project.owner) + '</div></td><td><div class="wb-progress-track"><i style="width:' + Number(project.progress) + '%"></i></div><div class="wb-progress-copy"><span>' + esc(project.progress) + '%</span><span>' + esc(project.stats.verified) + '/' + esc(project.stats.claims) + ' 已印证</span></div></td><td>' + esc(project.updatedAt) + '</td><td><div class="wb-table-actions"><button class="wb-icon-button" data-action="open-project" data-id="' + esc(project.id) + '" aria-label="查看项目">' + icon('chevronRight', 16) + '</button></div></td></tr>';
  }

  function renderProjects() {
    const all = state.data.projects || [];
    const projectBadge = document.querySelector('[data-page="projects"] .wb-nav-count');
    if (projectBadge && window.KanshanWorkbenchApi && window.KanshanWorkbenchApi.baseURL) projectBadge.textContent = String(all.length);
    if (!all.length) {
      main.innerHTML = emptyTemplate('还没有调研项目', '从一个品类和目标市场开始，看山会为你生成带证据链的调研结论。', '<button class="wb-button wb-button-primary" data-action="new-research">' + icon('plus', 15) + '新建调研</button>');
      return;
    }
    const projects = filteredProjects();
    const actions = '<button class="wb-button wb-button-secondary" data-action="export-projects">' + icon('download', 15) + '导出</button><button class="wb-button wb-button-primary" data-action="new-research">' + icon('plus', 15) + '新建调研</button>';
    main.innerHTML = pageHead('创业项目', '管理市场研究、证据链结论与项目进度。', actions) +
      '<section class="wb-card wb-filter-bar"><div class="wb-filter-search"><span>' + icon('search', 16) + '</span><input class="wb-input" data-filter-search="projects" value="' + esc(state.filters.projects) + '" placeholder="搜索项目、品类或市场" aria-label="搜索项目"></div><select class="wb-select" data-filter="projectStatus" aria-label="项目状态"><option value="all">全部状态</option><option value="in_progress">调研中</option><option value="verifying">印证中</option><option value="completed">已完成</option></select><div class="wb-filter-spacer"></div><span class="wb-result-count">共 ' + projects.length + ' 个项目</span></section>' +
      '<section class="wb-card wb-table-card"><div class="wb-table-wrap"><table class="wb-table"><thead><tr><th>项目名称</th><th>市场 / 品类</th><th>状态</th><th>负责人</th><th>项目进度</th><th>最近更新</th><th></th></tr></thead><tbody>' + (projects.length ? projects.map(projectTableRow).join('') : '<tr><td colspan="7"><div class="wb-empty-inline">没有符合筛选条件的项目</div></td></tr>') + '</tbody></table></div></section>';
    const statusSelect = main.querySelector('[data-filter="projectStatus"]');
    if (statusSelect) statusSelect.value = state.filters.projectStatus;
  }

  function taskCard(task) {
    const isPro = task.audience === 'pro';
    const inviteStat = task.origin === 'live'
      ? (task.deliveryStatus === 'delivered' ? '已投遞<strong>' + esc(task.delivered || 0) + '</strong>' : '連結已產生 · 尚未投遞')
      : '已邀請<strong>' + esc(task.invited) + '</strong>';
    return '<section class="wb-card wb-task-card"><div class="wb-task-top"><span class="wb-task-audience">' + icon(isPro ? 'expert' : 'pin', 15) + (isPro ? '专业答主' : '在地知友') + ' · ' + esc(task.region) + '</span>' + statusPill(task.status) + '</div><div class="wb-task-question">' + esc(task.question) + '</div><div class="wb-task-claim">验证结论：<b>' + esc(task.claim) + '</b></div><div class="wb-task-stats"><span>' + inviteStat + '</span><span>收到回答<strong>' + esc(task.answers) + '</strong></span><span>' + esc(task.task) + '</span></div><div class="wb-task-foot"><span class="wb-task-project">' + esc(task.project) + '</span>' + (task.inviteURL ? '<a class="wb-button wb-button-ghost wb-button-sm" href="' + esc(task.inviteURL) + '" target="_blank" rel="noopener">回答頁</a>' : '') + '<button class="wb-button wb-button-secondary wb-button-sm" data-action="open-task" data-id="' + esc(task.id) + '">查看详情</button></div></section>';
  }

  function renderTasks() {
    const all = state.data.tasks || [];
    if (!all.length) {
      main.innerHTML = emptyTemplate('还没有印证任务', '从调研结论发起问人，或直接向当地知友和专业答主提问。', '<button class="wb-button wb-button-primary" data-action="new-task">' + icon('plus', 15) + '发起问人</button>');
      return;
    }
    const query = state.filters.tasks.trim().toLowerCase();
    const tasks = all.filter(function (task) {
      return (!query || (task.question + task.claim + task.project).toLowerCase().indexOf(query) >= 0) && (state.filters.taskAudience === 'all' || task.audience === state.filters.taskAudience);
    });
    const actions = '<button class="wb-button wb-button-secondary" data-action="new-pro-task">' + icon('expert', 15) + '问专业的人</button><button class="wb-button wb-button-primary" data-action="new-task">' + icon('plus', 15) + '问当地人</button>';
    main.innerHTML = pageHead('印证任务', '跟踪邀请、回答回流与结论状态更新。', actions) +
      '<section class="wb-card wb-filter-bar"><div class="wb-filter-search"><span>' + icon('search', 16) + '</span><input class="wb-input" data-filter-search="tasks" value="' + esc(state.filters.tasks) + '" placeholder="搜索问题或关联结论" aria-label="搜索印证任务"></div><select class="wb-select" data-filter="taskAudience"><option value="all">全部回答者</option><option value="local">在地知友</option><option value="pro">专业答主</option></select><div class="wb-filter-spacer"></div><span class="wb-result-count">共 ' + tasks.length + ' 个任务</span></section>' +
      (tasks.length ? '<div class="wb-task-grid">' + tasks.map(taskCard).join('') + '</div>' : '<section class="wb-card wb-empty-inline">没有符合筛选条件的任务</section>');
    const select = main.querySelector('[data-filter="taskAudience"]');
    if (select) select.value = state.filters.taskAudience;
  }

  function knowledgeCard(card) {
    return '<article class="wb-card wb-knowledge-card"><div class="wb-knowledge-path">' + card.path.map(function (part, index) { return (index ? '<span>/</span>' : '') + esc(part); }).join('') + '</div><h2 class="wb-knowledge-title">' + esc(card.headline) + '</h2><div class="wb-knowledge-text">' + esc(card.statement) + '</div><div class="wb-knowledge-meta">' + statusPill(card.status) + '<span>' + esc(card.evidence) + '</span><span>更新于 ' + esc(card.updated) + '</span></div><div class="wb-knowledge-foot"><div class="wb-contributors">' + card.contributors.map(function (name, index) { return avatar(name, ['wb-avatar-blue', 'wb-avatar-green', 'wb-avatar-purple'][index % 3]); }).join('') + '</div><button class="wb-button wb-button-ghost wb-button-sm wb-subscribe-button ' + (card.subscribed ? 'is-on' : '') + '" data-action="subscribe" data-id="' + esc(card.id) + '" data-subscribed="' + card.subscribed + '">' + icon('bell', 13) + (card.subscribed ? '已订阅' : '订阅更新') + '</button></div></article>';
  }

  function renderKnowledge() {
    const all = state.data.knowledge || [];
    if (!all.length) {
      main.innerHTML = emptyTemplate('还没有知识卡片', '当结论获得足够印证后，可以沉淀为持续更新的知识卡片。', '<button class="wb-button wb-button-primary" data-action="open-publish">' + icon('publish', 15) + '整理并发布</button>');
      return;
    }
    const query = state.filters.knowledge.trim().toLowerCase();
    const cards = all.filter(function (card) { return !query || (card.headline + card.statement + card.path.join('')).toLowerCase().indexOf(query) >= 0; });
    const actions = '<button class="wb-button wb-button-primary" data-action="open-publish">' + icon('publish', 15) + '发回知乎</button>';
    main.innerHTML = pageHead('知识卡片', '把已印证的结论沉淀为可订阅、可纠错、可持续更新的知识。', actions) +
      '<section class="wb-card wb-filter-bar"><div class="wb-filter-search"><span>' + icon('search', 16) + '</span><input class="wb-input" data-filter-search="knowledge" value="' + esc(state.filters.knowledge) + '" placeholder="搜索知识、市场或品类" aria-label="搜索知识卡片"></div><div class="wb-filter-spacer"></div><span class="wb-result-count">共 ' + cards.length + ' 张知识卡片</span></section>' +
      (cards.length ? '<div class="wb-knowledge-grid">' + cards.map(knowledgeCard).join('') + '</div>' : '<section class="wb-card wb-empty-inline">没有找到相关知识卡片</section>');
  }

  function flowNode(node, index) {
    const stateLabels = { done: '已完成', active: '进行中', pending: '待执行' };
    return '<button class="wb-flow-node is-' + esc(node.status) + (state.selectedWorkflowNode === node.id ? ' is-selected' : '') + '" data-action="select-workflow-node" data-id="' + esc(node.id) + '"><div class="wb-flow-node-top"><span class="wb-flow-node-icon">' + icon(node.status === 'done' ? 'check' : node.icon, 18) + '</span><span class="wb-flow-node-index">0' + (index + 1) + '</span></div><h3>' + esc(node.title) + '</h3><p>' + esc(node.description) + '</p><div class="wb-flow-node-foot"><span class="wb-node-state"><i></i>' + esc(stateLabels[node.status]) + '</span><span>' + esc(node.duration) + '</span></div></button>';
  }

  function runLog(nodes) {
    return nodes.map(function (node, index) {
      let logState = '';
      if (state.workflowRun.completed || index < state.workflowRun.index) logState = 'is-done';
      else if (state.workflowRun.active && index === state.workflowRun.index) logState = 'is-active';
      else if (!state.workflowRun.active && !state.workflowRun.completed && node.status === 'done') logState = 'is-done';
      return '<div class="wb-run-log-item ' + logState + '"><span>' + (logState === 'is-done' ? icon('check', 11) : '') + '</span><span>' + esc(node.short) + '</span></div>';
    }).join('');
  }

  function renderWorkflow() {
    const data = state.data.workflow;
    if (!data || !data.nodes || !data.nodes.length) {
      main.innerHTML = emptyTemplate('暂无建议工作流', '新建调研后，AI 会根据目标自动推荐检索、印证和发布步骤。', '<button class="wb-button wb-button-primary" data-action="new-research">' + icon('plus', 15) + '新建调研</button>');
      return;
    }
    const selected = data.nodes.find(function (node) { return node.id === state.selectedWorkflowNode; }) || data.nodes[0];
    const actions = '<button class="wb-button wb-button-secondary" data-action="open-kanshan">' + icon('chat', 15) + '在看山中打开</button><button class="wb-button wb-button-primary" data-action="run-workflow" ' + (state.workflowRun.active ? 'disabled' : '') + '>' + icon(state.workflowRun.active ? 'clock' : 'play', 15) + (state.workflowRun.active ? '正在运行' : state.workflowRun.completed ? '重新运行' : '运行工作流') + '</button>';
    main.innerHTML = pageHead('AI 工作流', '查看 AI 建议的执行路径、每一步输入输出和人工确认节点。', actions) +
      '<section class="wb-card wb-flow-summary"><div class="wb-flow-summary-icon">' + icon('sparkle', 22) + '</div><div class="wb-flow-summary-copy"><h2>' + esc(data.name) + ' <span class="wb-ai-badge">AI 搭建建议</span></h2><p>' + esc(data.description) + '</p></div><div class="wb-flow-summary-meta"><div><strong>' + esc(data.version) + '</strong><span>流程版本</span></div><div><strong>' + esc(data.estimatedTime) + '</strong><span>预计耗时</span></div></div></section>' +
      '<section class="wb-card wb-flow-card"><div class="wb-flow-card-head"><h2>执行路径</h2><span>点击节点查看输入与输出</span></div><div class="wb-flow-map-wrap"><div class="wb-flow-map">' + data.nodes.map(flowNode).join('') + '</div></div></section>' +
      '<div class="wb-flow-detail"><section class="wb-card wb-flow-detail-main"><div class="wb-flow-detail-head"><span class="wb-flow-node-icon">' + icon(selected.icon, 20) + '</span><div><h3>' + esc(selected.title) + '</h3><p>' + esc(selected.actor) + ' · ' + esc(selected.duration) + '</p></div></div><div class="wb-flow-detail-desc">' + esc(selected.description) + '</div><div class="wb-io-grid"><div class="wb-io-box"><span>输入</span><strong>' + esc(selected.input) + '</strong></div><div class="wb-io-box"><span>预期输出</span><strong>' + esc(selected.output) + '</strong></div></div></section>' +
      '<section class="wb-card wb-run-panel"><h3>运行状态</h3><p>演示运行只展示节点进度，不调用真实服务。</p>' + (state.workflowRun.active ? '<div class="wb-run-status">AI 正在执行：' + esc(data.nodes[state.workflowRun.index].short) + '</div>' : state.workflowRun.completed ? '<div class="wb-run-status">本次流程演示已完成</div>' : '') + '<div class="wb-run-log">' + runLog(data.nodes) + '</div><button class="wb-button wb-button-ghost wb-button-block" data-action="run-research">' + icon('research', 15) + '在看山中体验调研</button></section></div>';
  }

  function memberRow(member, index) {
    const tones = ['wb-avatar-blue', 'wb-avatar-purple', 'wb-avatar-green', 'wb-avatar-orange'];
    return '<tr><td><div class="wb-member-cell">' + avatar(member.name, tones[index % tones.length]) + '<div><strong>' + esc(member.name) + '</strong><span>' + esc(member.email) + '</span></div></div></td><td><select class="wb-select wb-role-select" data-member-role="' + esc(member.id) + '" ' + (member.role === 'owner' ? 'disabled' : '') + '><option value="owner">所有者</option><option value="researcher">研究员</option><option value="viewer">只读成员</option></select></td><td>' + statusPill(member.status) + '</td><td>' + esc(member.projects) + '</td><td>' + esc(member.lastActive) + '</td><td><div class="wb-table-actions"><button class="wb-button wb-button-ghost wb-button-sm" data-action="toggle-member" data-id="' + esc(member.id) + '" data-status="' + esc(member.status) + '" ' + (member.role === 'owner' ? 'disabled' : '') + '>' + (member.status === 'paused' ? '启用' : member.status === 'invited' ? '重新邀请' : '停用') + '</button></div></td></tr>';
  }

  function renderMembers() {
    const all = state.data.members || [];
    if (!all.length) {
      main.innerHTML = emptyTemplate('还没有团队成员', '邀请研究员一起协作，按角色控制项目与发布权限。', '<button class="wb-button wb-button-primary" data-action="invite-member">' + icon('plus', 15) + '邀请成员</button>');
      return;
    }
    const query = state.filters.members.trim().toLowerCase();
    const members = all.filter(function (member) { return !query || (member.name + member.email).toLowerCase().indexOf(query) >= 0; });
    const actions = '<button class="wb-button wb-button-primary" data-action="invite-member">' + icon('plus', 15) + '邀请成员</button>';
    main.innerHTML = pageHead('团队与权限', '管理成员角色、项目协作和后台访问权限。', actions) +
      '<section class="wb-card wb-filter-bar"><div class="wb-filter-search"><span>' + icon('search', 16) + '</span><input class="wb-input" data-filter-search="members" value="' + esc(state.filters.members) + '" placeholder="搜索姓名或邮箱" aria-label="搜索成员"></div><div class="wb-filter-spacer"></div><span class="wb-result-count">' + all.length + ' 位成员 · ' + all.filter(function (m) { return m.status === 'active'; }).length + ' 位正常</span></section>' +
      '<section class="wb-card wb-table-card"><div class="wb-table-wrap"><table class="wb-table"><thead><tr><th>成员</th><th>角色</th><th>状态</th><th>参与项目</th><th>最近活跃</th><th></th></tr></thead><tbody>' + members.map(memberRow).join('') + '</tbody></table></div></section>' +
      '<div class="wb-permission-grid"><section class="wb-card wb-permission-card"><h3>所有者</h3><p>工作空间的完整管理权限</p><div class="wb-permission-row">管理成员与角色<span class="wb-check">' + icon('check', 11) + '</span></div><div class="wb-permission-row">配置数据接口<span class="wb-check">' + icon('check', 11) + '</span></div><div class="wb-permission-row">发布与删除知识<span class="wb-check">' + icon('check', 11) + '</span></div></section><section class="wb-card wb-permission-card"><h3>研究员</h3><p>负责日常调研与印证任务</p><div class="wb-permission-row">创建和编辑项目<span class="wb-check">' + icon('check', 11) + '</span></div><div class="wb-permission-row">发起问人与生成草稿<span class="wb-check">' + icon('check', 11) + '</span></div><div class="wb-permission-row">管理成员与接口<span class="wb-check is-off">' + icon('close', 10) + '</span></div></section><section class="wb-card wb-permission-card"><h3>只读成员</h3><p>查看结果，不修改业务数据</p><div class="wb-permission-row">查看项目与知识<span class="wb-check">' + icon('check', 11) + '</span></div><div class="wb-permission-row">导出项目报告<span class="wb-check">' + icon('check', 11) + '</span></div><div class="wb-permission-row">创建与发布内容<span class="wb-check is-off">' + icon('close', 10) + '</span></div></section></div>';
    members.forEach(function (member) {
      const select = main.querySelector('[data-member-role="' + member.id + '"]');
      if (select) select.value = member.role;
    });
  }

  function renderSettings() {
    const data = state.data.settings;
    if (!data) {
      main.innerHTML = emptyTemplate('暂无接口配置', '当前环境没有返回配置，请检查服务后再试。', '<button class="wb-button wb-button-primary" data-action="retry">' + icon('refresh', 15) + '重新加载</button>');
      return;
    }
    const scenarios = [
      { id: 'success', label: '成功数据', icon: 'check' },
      { id: 'loading', label: '加载状态', icon: 'clock' },
      { id: 'empty', label: '空数据', icon: 'empty' },
      { id: 'error', label: '错误状态', icon: 'alert' }
    ];
    main.innerHTML = pageHead('数据与接口', '预留统一数据结构、请求错误处理和四种资源状态。', '<button class="wb-button wb-button-secondary" data-action="retry">' + icon('refresh', 15) + '重新请求</button>') +
      '<section class="wb-card wb-form-section" id="zhihu-oauth" aria-live="polite"><h2>知乎用户登录</h2><p>正在读取授权状态…</p></section>' +
      '<div class="wb-settings-layout"><div class="wb-settings-column"><section class="wb-card wb-form-section"><h2>服务连接</h2><p>留空时使用内置演示服务；填入真实地址后，所有资源请求切换为 HTTP 接口。</p><div class="wb-field"><label for="api-base-url">API Base URL</label><input class="wb-input" id="api-base-url" value="' + esc(api.baseURL || data.baseURL) + '" placeholder="例如：https://api.example.com"><span class="wb-field-hint">不要在浏览器端存放高权限密钥；生产环境建议通过同源 BFF 转发。</span></div><div class="wb-form-row"><div class="wb-field"><label for="api-token">访问令牌（可选）</label><input class="wb-input" id="api-token" type="password" placeholder="仅本次会话生效"><span class="wb-field-hint">作为 Bearer Token 发送，不写入本地存储。</span></div><div class="wb-field"><label>当前数据源</label><div class="wb-connection" style="height:36px"><i></i><span>' + (api.baseURL ? '真实 HTTP 服务' : '内置演示服务') + '</span></div></div></div><div style="display:flex;gap:10px"><button class="wb-button wb-button-primary" data-action="save-settings">' + icon('check', 15) + '保存并测试</button><button class="wb-button wb-button-ghost" data-action="reset-demo">恢复演示服务</button></div></section>' +
      '<section class="wb-card wb-form-section"><h2>接口资源</h2><p>前端使用统一资源名，真实服务可按下述路径实现。</p><div class="wb-endpoint-list">' + Object.keys(data.endpoints).map(function (key) { return '<div class="wb-endpoint"><span>' + esc(key) + '</span><code>' + esc(data.endpoints[key]) + '</code></div>'; }).join('') + '</div></section></div>' +
      '<div class="wb-settings-column"><section class="wb-card wb-form-section"><h2>状态预览</h2><p>切换后重新请求当前页面，便于联调和验收。</p><div class="wb-scenario-tabs">' + scenarios.map(function (scenario) { return '<button class="wb-scenario-tab ' + (api.scenario === scenario.id ? 'is-active' : '') + '" data-action="scenario" data-scenario="' + scenario.id + '">' + icon(scenario.icon, 18) + scenario.label + '</button>'; }).join('') + '</div></section>' +
      '<section class="wb-card wb-form-section"><h2>响应约定</h2><p>成功响应使用 data 包裹业务数据，meta 携带请求信息。</p><div class="wb-contract">' + esc(data.responseContract) + '</div><button class="wb-button wb-button-ghost wb-button-sm" style="margin-top:10px" data-action="copy-contract">' + icon('copy', 13) + '复制结构</button></section>' +
      '<section class="wb-card wb-form-section"><h2>界面状态覆盖</h2><p>所有业务页面共用同一套资源状态组件。</p><div class="wb-state-list"><div class="wb-state-row is-loading"><span>' + icon('clock', 14) + '</span>加载：骨架屏与请求取消</div><div class="wb-state-row is-success"><span>' + icon('check', 14) + '</span>成功：统一数据渲染</div><div class="wb-state-row is-empty"><span>' + icon('empty', 14) + '</span>空数据：引导下一步操作</div><div class="wb-state-row is-error"><span>' + icon('alert', 14) + '</span>错误：错误说明与重试</div></div></section></div></div>';
    if (window.KanshanZhihuOAuth) window.KanshanZhihuOAuth.paint();
  }

  function openModal(content, wide) {
    modal.className = 'wb-modal' + (wide ? ' wb-modal-wide' : '');
    modal.innerHTML = content;
    modalMask.hidden = false;
    hydrateIcons(modal);
    const focusable = modal.querySelector('input, textarea, select, button');
    if (focusable) setTimeout(function () { focusable.focus(); }, 30);
  }

  function closeModal() {
    modalMask.hidden = true;
    modal.innerHTML = '';
    state.searchData = null;
    state.searchQuery = '';
  }

  function openResearchModal() {
    openModal('<div class="wb-modal-header"><div><h2 id="modal-title">新建出海调研</h2><p>告诉看山品类和目标市场，剩下的交给 AI 工作流。</p></div><button class="wb-icon-button" data-action="close-modal" aria-label="关闭">' + icon('close', 18) + '</button></div><div class="wb-modal-body"><div class="wb-form-row"><div class="wb-field"><label for="research-category">产品品类</label><input class="wb-input" id="research-category" value="宠物智能饮水机" placeholder="例如：宠物智能饮水机"></div><div class="wb-field"><label for="research-market">目标市场</label><select class="wb-select" id="research-market" style="width:100%"><option>美国</option><option>英国</option><option>德国</option><option>日本</option><option>东南亚</option></select></div></div><div class="wb-field"><label for="research-question">最想弄清楚的问题</label><textarea class="wb-textarea" id="research-question">现在还值得进入吗？主流价格带、用户痛点和首批物流方案是什么？</textarea></div><div class="wb-task-claim">AI 将自动执行：检索专业内容 → 生成证据链结论 → 检查待印证项</div></div><div class="wb-modal-footer"><span class="wb-modal-footer-note">演示环境将打开原有看山问答面板</span><button class="wb-button wb-button-secondary" data-action="close-modal">取消</button><button class="wb-button wb-button-primary" data-action="submit-research">' + icon('sparkle', 15) + '开始调研</button></div>');
  }

  function submitResearch() {
    const category = document.getElementById('research-category').value.trim();
    const market = document.getElementById('research-market').value;
    const question = document.getElementById('research-question').value.trim();
    if (!category) { toast('请先填写产品品类', 'error'); return; }
    closeModal();
    K.run('research', { text: category + '想进' + market + '，' + question, data: { source: 'workbench' } });
  }

  function openTaskModal(audience) {
    const isPro = audience === 'pro';
    openModal('<div class="wb-modal-header"><div><h2 id="modal-title">' + (isPro ? '问专业的人' : '问当地人') + '</h2><p>问题会整理成对方 1 分钟就能答完的形式。</p></div><button class="wb-icon-button" data-action="close-modal" aria-label="关闭">' + icon('close', 18) + '</button></div><div class="wb-modal-body"><div class="wb-field"><label for="task-question">你想确认什么？</label><textarea class="wb-textarea" id="task-question" placeholder="例如：你家的宠物饮水机吵吗？晚上能听到吗？"></textarea></div><div class="wb-form-row"><div class="wb-field"><label for="task-region">国家或地区</label><select class="wb-select" id="task-region" style="width:100%"><option>美国</option><option>英国</option><option>德国</option><option>日本</option><option>东南亚</option></select></div><div class="wb-field"><label for="task-type">回答形式</label><select class="wb-select" id="task-type" style="width:100%"><option value="yesno_photo">是/否 + 拍照</option><option value="price">报个价格</option><option value="text">说说看法</option></select></div></div><div class="wb-task-claim">回答会公开对方身份；卖家不能为回答付费；服务商不能印证自己的回答。</div></div><div class="wb-modal-footer"><button class="wb-button wb-button-secondary" data-action="close-modal">取消</button><button class="wb-button wb-button-primary" data-action="submit-task" data-audience="' + audience + '">' + icon('send', 15) + '生成邀请</button></div>');
    if (isPro) document.getElementById('task-type').value = 'text';
  }

  function submitTask(audience) {
    const question = document.getElementById('task-question').value.trim();
    const region = document.getElementById('task-region').value;
    if (!question) { toast('请先填写想问的问题', 'error'); return; }
    closeModal();
    K.run(audience === 'pro' ? 'ask_pro' : 'ask_local', { text: question, data: { region: region, audience: audience, source: 'workbench' } });
  }

  function findProject(id) {
    const sources = [state.data.projects, state.data.overview && state.data.overview.projects, window.KanshanWorkbenchData.projects];
    for (let i = 0; i < sources.length; i++) {
      const found = sources[i] && sources[i].find(function (project) { return project.id === id; });
      if (found) return found;
    }
    return null;
  }

  function openProjectModal(id) {
    const project = findProject(id);
    if (!project) { toast('未找到该项目', 'error'); return; }
    state.activeReportId = project.reportId || project.id;
    const claims = project.claims && project.claims.length ? project.claims.map(function (claim) {
      return '<div class="wb-claim-item"><div>' + statusPill(claim.status) + ' <span class="wb-table-sub">' + esc(claim.topic) + '</span></div><h3>' + esc(claim.statement) + '</h3><div class="wb-claim-source"><div class="wb-claim-source-head"><strong>' + esc(claim.source) + '</strong><span class="wb-identity is-' + (claim.identity.indexOf('专业') === 0 ? 'pro' : 'exp') + '">' + esc(claim.identity) + '</span></div><p>“' + esc(claim.evidence) + '”</p></div><div class="wb-claim-foot"><span>' + esc(claim.local) + ' · 更新于 ' + esc(claim.updated) + '</span>' + (claim.status !== 'verified' ? '<button class="wb-button wb-button-secondary wb-button-sm" data-action="ask-claim" data-question="' + esc(claim.statement) + '">' + icon('pin', 13) + '发起印证</button>' : '') + '</div></div>';
    }).join('') : '<div class="wb-empty-inline">该项目暂无详细结论，打开看山可继续调研。</div>';
    openModal('<div class="wb-modal-header"><div><h2 id="modal-title">' + esc(project.title) + '</h2><p>' + esc(project.market) + ' · ' + esc(project.category) + ' · 负责人 ' + esc(project.owner) + '</p></div><button class="wb-icon-button" data-action="close-modal" aria-label="关闭">' + icon('close', 18) + '</button></div><div class="wb-modal-body"><div class="wb-project-detail-summary">' + esc(project.summary) + '</div><div class="wb-detail-stats"><div class="wb-detail-stat"><strong>' + esc(project.stats.claims) + '</strong><span>全部结论</span></div><div class="wb-detail-stat"><strong>' + esc(project.stats.verified) + '</strong><span>已印证</span></div><div class="wb-detail-stat"><strong>' + esc(project.stats.disputed) + '</strong><span>存疑</span></div><div class="wb-detail-stat"><strong>' + esc(project.stats.answers) + '</strong><span>收到回答</span></div></div><div class="wb-progress-track" style="margin-bottom:16px"><i style="width:' + Number(project.progress) + '%"></i></div><h3 style="font-size:13px;margin:0">证据链结论</h3>' + claims + '</div><div class="wb-modal-footer"><button class="wb-button wb-button-secondary" data-action="run-research">继续调研</button><button class="wb-button wb-button-primary" data-action="open-publish">' + icon('publish', 15) + '整理并发布</button></div>', true);
  }

  function openTaskDetail(id) {
    const task = (state.data.tasks || []).find(function (item) { return item.id === id; });
    if (!task) return;
    const deliveryLabel = task.origin === 'live' ? (task.deliveryStatus === 'delivered' ? '已投遞 ' + (task.delivered || 0) : '連結已產生，尚未投遞') : ('已邀請 ' + (task.invited || 0));
    openModal('<div class="wb-modal-header"><div><h2 id="modal-title">印证任务详情</h2><p>' + esc(task.id) + ' · 创建于 ' + esc(task.createdAt) + '</p></div><button class="wb-icon-button" data-action="close-modal">' + icon('close', 18) + '</button></div><div class="wb-modal-body"><div class="wb-task-question">' + esc(task.question) + '</div><div class="wb-task-claim">关联结论：<b>' + esc(task.claim) + '</b></div><div class="wb-detail-stats" style="margin-top:16px"><div class="wb-detail-stat"><strong>' + esc(deliveryLabel) + '</strong><span>邀請狀態</span></div><div class="wb-detail-stat"><strong>' + esc(task.answers) + '</strong><span>收到回答</span></div><div class="wb-detail-stat"><strong>' + esc(task.region) + '</strong><span>地区</span></div><div class="wb-detail-stat"><strong>' + esc(task.audience === 'pro' ? '专业' : '在地') + '</strong><span>回答者</span></div></div><div class="wb-run-status">回答提交後會回到原任務和原結論。報告 ' + esc(task.reportId || task.projectId || '') + '</div><div class="wb-project-detail-summary">关联项目：' + esc(task.project) + '</div></div><div class="wb-modal-footer"><a class="wb-button wb-button-secondary" href="' + esc(task.inviteURL || 'answer.html') + '" target="_blank" rel="noopener">打開回答頁</a><button class="wb-button wb-button-primary" data-action="close-modal">完成</button></div>');
  }

  function openInviteModal() {
    openModal('<div class="wb-modal-header"><div><h2 id="modal-title">邀请团队成员</h2><p>受邀成员会收到加入工作空间的通知。</p></div><button class="wb-icon-button" data-action="close-modal">' + icon('close', 18) + '</button></div><div class="wb-modal-body"><div class="wb-form-row"><div class="wb-field"><label for="invite-name">姓名</label><input class="wb-input" id="invite-name" placeholder="成员姓名"></div><div class="wb-field"><label for="invite-role">角色</label><select class="wb-select" id="invite-role" style="width:100%"><option value="researcher">研究员</option><option value="viewer">只读成员</option></select></div></div><div class="wb-field"><label for="invite-email">工作邮箱</label><input class="wb-input" id="invite-email" type="email" placeholder="name@example.com"></div></div><div class="wb-modal-footer"><button class="wb-button wb-button-secondary" data-action="close-modal">取消</button><button class="wb-button wb-button-primary" data-action="submit-invite">' + icon('send', 15) + '发送邀请</button></div>');
  }

  async function submitInvite() {
    const name = document.getElementById('invite-name').value.trim();
    const email = document.getElementById('invite-email').value.trim();
    const role = document.getElementById('invite-role').value;
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) { toast('请填写姓名和有效邮箱', 'error'); return; }
    try {
      await api.mutate('members.invite', { name: name, email: email, role: role });
      closeModal();
      toast('邀请已发送', 'success');
      if (state.page === 'members') loadPage('members');
    } catch (error) { toast(error.message, 'error'); }
  }

  function openProfileModal() {
    openModal('<div class="wb-modal-header"><div><h2 id="modal-title">个人与工作空间</h2><p>当前登录的演示账户</p></div><button class="wb-icon-button" data-action="close-modal">' + icon('close', 18) + '</button></div><div class="wb-modal-body"><div class="wb-member-cell" style="margin-bottom:18px"><span class="wb-avatar wb-avatar-blue" style="width:48px;height:48px;font-size:17px">M</span><div><strong style="font-size:15px">Mitter</strong><span>mitter@example.com · 所有者</span></div></div><div class="wb-project-detail-summary">出海研究团队<br><span class="wb-table-sub">工作空间 ID：WS-KANSHAN-DEMO</span></div><div class="wb-state-list"><div class="wb-state-row"><span>' + icon('folder', 14) + '</span>12 个进行中的调研</div><div class="wb-state-row"><span>' + icon('users', 14) + '</span>5 位团队成员</div><div class="wb-state-row"><span>' + icon('book', 14) + '</span>36 张知识卡片</div></div></div><div class="wb-modal-footer"><button class="wb-button wb-button-primary" data-action="close-modal">完成</button></div>');
  }

  async function openSearchModal() {
    openModal('<div class="wb-modal-header"><div><h2 id="modal-title">全局搜索</h2><p>搜索项目、印证任务和知识卡片</p></div><button class="wb-icon-button" data-action="close-modal">' + icon('close', 18) + '</button></div><div class="wb-modal-body"><div class="wb-filter-search" style="max-width:none;margin-bottom:14px"><span>' + icon('search', 16) + '</span><input class="wb-input" id="global-search-input" placeholder="输入关键词" value=""></div><div class="wb-search-results" id="global-search-results"><div class="wb-inline-loading"><span class="wb-spinner"></span>正在加载搜索内容</div></div></div>');
    try {
      if (!state.searchData) {
        const results = await Promise.all([api.get('projects'), api.get('tasks'), api.get('knowledge')]);
        state.searchData = { projects: results[0], tasks: results[1], knowledge: results[2] };
      }
      renderSearchResults();
    } catch (error) {
      const results = document.getElementById('global-search-results');
      if (results) results.innerHTML = '<div class="wb-empty-inline">' + esc(error.message) + '</div>';
    }
  }

  function renderSearchResults() {
    const container = document.getElementById('global-search-results');
    if (!container || !state.searchData) return;
    const query = state.searchQuery.trim().toLowerCase();
    const results = [];
    state.searchData.projects.forEach(function (project) {
      if (!query || (project.title + project.market + project.category).toLowerCase().indexOf(query) >= 0) results.push({ type: 'project', id: project.id, title: project.title, meta: '调研项目 · ' + project.market, icon: 'folder' });
    });
    state.searchData.tasks.forEach(function (task) {
      if (!query || (task.question + task.claim).toLowerCase().indexOf(query) >= 0) results.push({ type: 'task', id: task.id, title: task.question, meta: '印证任务 · ' + task.region, icon: 'shield' });
    });
    state.searchData.knowledge.forEach(function (card) {
      if (!query || (card.headline + card.path.join('')).toLowerCase().indexOf(query) >= 0) results.push({ type: 'knowledge', id: card.id, title: card.headline, meta: '知识卡片 · ' + card.path.join(' / '), icon: 'book' });
    });
    container.innerHTML = results.length ? results.slice(0, 9).map(function (result) {
      return '<button class="wb-search-result" data-action="search-result" data-type="' + result.type + '" data-id="' + esc(result.id) + '"><span>' + icon(result.icon, 16) + '</span><span class="wb-search-result-copy"><strong>' + esc(result.title) + '</strong><span>' + esc(result.meta) + '</span></span>' + icon('chevronRight', 14) + '</button>';
    }).join('') : '<div class="wb-empty-inline">没有找到相关内容</div>';
  }

  async function openNotifications() {
    drawer.hidden = false;
    drawerMask.hidden = false;
    document.getElementById('notification-button').setAttribute('aria-expanded', 'true');
    const list = document.getElementById('notification-list');
    list.innerHTML = '<div class="wb-inline-loading"><span class="wb-spinner"></span>正在获取通知</div>';
    try {
      state.notifications = await api.get('notifications');
      renderNotifications();
    } catch (error) {
      list.innerHTML = '<div class="wb-empty-inline">' + esc(error.message) + '<br><button class="wb-text-link" data-action="open-notifications" style="margin-top:8px">重试</button></div>';
    }
  }

  function closeNotifications() {
    drawer.hidden = true;
    drawerMask.hidden = true;
    document.getElementById('notification-button').setAttribute('aria-expanded', 'false');
  }

  function renderNotifications() {
    const list = state.notifications.filter(function (item) { return state.notificationFilter === 'all' || !item.read; });
    const unread = state.notifications.filter(function (item) { return !item.read; }).length;
    document.getElementById('notification-subtitle').textContent = unread + ' 条未读消息';
    updateNotificationBadge(unread);
    const container = document.getElementById('notification-list');
    container.innerHTML = list.length ? list.map(function (item) {
      return '<button class="wb-notification-item ' + (!item.read ? 'is-unread' : '') + '" data-action="notification" data-id="' + esc(item.id) + '"><span class="wb-notification-icon is-' + esc(item.type) + '">' + icon(item.type === 'answer' ? 'chat' : item.type === 'claim' ? 'shield' : item.type === 'workflow' ? 'sparkle' : item.type === 'member' ? 'users' : 'book', 17) + '</span><span class="wb-notification-copy"><strong>' + esc(item.title) + '</strong><p>' + esc(item.summary) + '</p><span>' + esc(item.time) + ' · ' + esc(item.action) + '</span></span>' + (!item.read ? '<i class="wb-unread-dot"></i>' : '') + '</button>';
    }).join('') : '<div class="wb-empty-inline">暂无' + (state.notificationFilter === 'unread' ? '未读' : '') + '通知</div>';
  }

  function updateNotificationBadge(count) {
    const badge = document.getElementById('notification-badge');
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.hidden = !count;
  }

  async function handleNotification(id) {
    const item = state.notifications.find(function (n) { return n.id === id; });
    if (!item) return;
    if (!item.read) {
      try { await api.mutate('notifications.read', { id: id }); item.read = true; } catch (error) { /* 不阻断导航 */ }
    }
    closeNotifications();
    if (item.type === 'workflow') loadPage('workflow');
    else if (item.type === 'member') loadPage('members');
    else if (item.type === 'knowledge') loadPage('knowledge');
    else if (item.type === 'answer') loadPage('tasks');
    else if (item.projectId) openProjectModal(item.projectId);
  }

  function closeMobileNav() {
    document.getElementById('sidebar').classList.remove('is-mobile-open');
    document.getElementById('mobile-mask').hidden = true;
  }

  function startWorkflowRun() {
    if (state.workflowRun.active) return;
    if (state.workflowRun.timer) clearInterval(state.workflowRun.timer);
    state.workflowRun = { active: true, index: 0, completed: false, timer: null };
    renderPage();
    state.workflowRun.timer = setInterval(function () {
      state.workflowRun.index += 1;
      if (state.workflowRun.index >= state.data.workflow.nodes.length) {
        clearInterval(state.workflowRun.timer);
        state.workflowRun.active = false;
        state.workflowRun.completed = true;
        state.workflowRun.index = state.data.workflow.nodes.length - 1;
        toast('工作流演示已完成', 'success');
      }
      if (state.page === 'workflow') renderPage();
    }, 1100);
  }

  function exportProjects() {
    const projects = filteredProjects();
    const rows = [['项目ID', '项目名称', '市场', '品类', '状态', '负责人', '完成度']].concat(projects.map(function (p) {
      return [p.id, p.title, p.market, p.category, STATUS[p.status], p.owner, p.progress + '%'];
    }));
    const csv = '\uFEFF' + rows.map(function (row) { return row.map(function (cell) { return '"' + String(cell).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = '看山出海调研项目.csv';
    link.click();
    URL.revokeObjectURL(url);
    toast('已导出 ' + projects.length + ' 个项目', 'success');
  }

  async function handleAction(action, element) {
    const id = element.getAttribute('data-id');
    const actions = {
      'new-research': openResearchModal,
      'submit-research': submitResearch,
      'open-kanshan': function () { K.open(); },
      'run-research': function () { closeModal(); K.run('research', { text: '宠物饮水机想进美国，值得做吗？', data: { source: 'workbench' } }); },
      'new-task': function () { openTaskModal('local'); },
      'new-pro-task': function () { openTaskModal('pro'); },
      'submit-task': function () { submitTask(element.getAttribute('data-audience')); },
      'open-project': function () { openProjectModal(id); },
      'open-task': function () { openTaskDetail(id); },
      'ask-claim': function () {
        const reportId = state.activeReportId && String(state.activeReportId).indexOf('rpt_') === 0 ? state.activeReportId : null;
        closeModal();
        K.run('ask_local', { text: '请根据你的实际经历印证：' + element.getAttribute('data-question'), data: { source: 'workbench', region: '美国', reportId: reportId } });
      },
      'open-publish': function () {
        const reportId = state.activeReportId && String(state.activeReportId).indexOf('rpt_') === 0 ? state.activeReportId : null;
        closeModal();
        K.run('publish', { text: '把這份調研整理成知乎文章', data: { source: 'workbench', reportId: reportId } });
      },
      'invite-member': openInviteModal,
      'submit-invite': submitInvite,
      'open-profile': openProfileModal,
      'global-search': openSearchModal,
      'close-modal': closeModal,
      'close-notifications': closeNotifications,
      'open-notifications': openNotifications,
      'notification': function () { handleNotification(id); },
      'select-workflow-node': function () { state.selectedWorkflowNode = id; renderPage(); },
      'run-workflow': startWorkflowRun,
      'retry': function () { loadPage(state.page); },
      'export-projects': exportProjects,
      'reset-demo': function () { api.configure({ baseURL: '', token: '' }); api.setScenario('success'); toast('已恢复演示服务', 'success'); loadPage(state.page); },
      'copy-contract': function () {
        const text = state.data.settings.responseContract;
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text);
        toast('响应结构已复制', 'success');
      }
    };
    if (actions[action]) return actions[action]();

    if (action === 'read-all') {
      try { state.notifications = await api.mutate('notifications.readAll', {}); renderNotifications(); toast('已全部标为已读', 'success'); } catch (error) { toast(error.message, 'error'); }
    }
    if (action === 'scenario') {
      api.setScenario(element.getAttribute('data-scenario'));
      document.querySelector('.wb-connection').classList.toggle('is-error', api.scenario === 'error');
      loadPage(state.page);
    }
    if (action === 'save-settings') {
      const baseURL = document.getElementById('api-base-url').value.trim();
      const token = document.getElementById('api-token').value.trim();
      api.configure({ baseURL: baseURL, token: token });
      toast(baseURL ? '接口配置已保存，正在测试连接' : '已切换为演示服务', 'success');
      loadPage(state.page);
    }
    if (action === 'subscribe') {
      try {
        const subscribed = element.getAttribute('data-subscribed') !== 'true';
        const updated = await api.mutate('knowledge.subscribe', { id: id, subscribed: subscribed });
        const index = state.data.knowledge.findIndex(function (card) { return card.id === id; });
        if (index >= 0) state.data.knowledge[index] = updated;
        renderPage();
        toast(subscribed ? '已订阅知识更新' : '已取消订阅', 'success');
      } catch (error) { toast(error.message, 'error'); }
    }
    if (action === 'toggle-member') {
      const member = state.data.members.find(function (m) { return m.id === id; });
      if (!member) return;
      const nextStatus = member.status === 'paused' ? 'active' : member.status === 'invited' ? 'invited' : 'paused';
      try {
        await api.mutate('members.update', { id: id, patch: { status: nextStatus, lastActive: nextStatus === 'invited' ? '邀请已重新发送' : member.lastActive } });
        toast(nextStatus === 'invited' ? '邀请已重新发送' : nextStatus === 'paused' ? '成员已停用' : '成员已启用', 'success');
        loadPage('members');
      } catch (error) { toast(error.message, 'error'); }
    }
    if (action === 'search-result') {
      const type = element.getAttribute('data-type');
      closeModal();
      if (type === 'project') openProjectModal(id);
      else if (type === 'task') { state.data.tasks = state.searchData ? state.searchData.tasks : state.data.tasks; loadPage('tasks'); }
      else loadPage('knowledge');
    }
  }

  document.addEventListener('click', function (event) {
    const pageButton = event.target.closest('[data-page]');
    if (pageButton) {
      loadPage(pageButton.getAttribute('data-page'));
      main.focus({ preventScroll: true });
      return;
    }
    const actionButton = event.target.closest('[data-action]');
    if (actionButton) { handleAction(actionButton.getAttribute('data-action'), actionButton); return; }
    const notificationFilter = event.target.closest('[data-notification-filter]');
    if (notificationFilter) {
      state.notificationFilter = notificationFilter.getAttribute('data-notification-filter');
      document.querySelectorAll('[data-notification-filter]').forEach(function (button) { button.classList.toggle('is-active', button === notificationFilter); });
      renderNotifications();
    }
  });

  document.addEventListener('change', function (event) {
    const filter = event.target.getAttribute('data-filter');
    if (filter) { state.filters[filter] = event.target.value; renderPage(); }
    const memberRole = event.target.getAttribute('data-member-role');
    if (memberRole) {
      api.mutate('members.update', { id: memberRole, patch: { role: event.target.value } }).then(function () {
        toast('成员角色已更新', 'success');
      }).catch(function (error) { toast(error.message, 'error'); loadPage('members'); });
    }
  });

  document.addEventListener('input', function (event) {
    const filter = event.target.getAttribute('data-filter-search');
    if (filter) {
      state.filters[filter] = event.target.value;
      renderPage();
      const input = main.querySelector('[data-filter-search="' + filter + '"]');
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }
    if (event.target.id === 'global-search-input') {
      state.searchQuery = event.target.value;
      renderSearchResults();
    }
  });

  document.getElementById('notification-button').addEventListener('click', openNotifications);
  drawerMask.addEventListener('click', closeNotifications);
  modalMask.addEventListener('click', function (event) { if (event.target === modalMask) closeModal(); });
  document.getElementById('mobile-menu').addEventListener('click', function () {
    document.getElementById('sidebar').classList.add('is-mobile-open');
    document.getElementById('mobile-mask').hidden = false;
  });
  document.getElementById('mobile-mask').addEventListener('click', closeMobileNav);
  document.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openSearchModal(); }
    if (event.key === 'Escape') {
      if (!modalMask.hidden) closeModal();
      if (!drawer.hidden) closeNotifications();
      closeMobileNav();
    }
  });

  hydrateIcons(document);
  updateNotificationBadge(3);
  K.mount({
    defaultPack: 'export',
    verifyThreshold: 2,
    demoAutoAnswer: 5000,
    selectionToolbar: false,
    persist: true,
    position: { right: 24, bottom: 24 }
  });
  K.on('ask:send', function () { toast('邀请已发送，回答会自动回流', 'success'); });
  K.on('skill:error', function () { toast('看山服务暂时不可用，请在面板中重试', 'error'); });

  // 便于联调：?page=projects&scenario=empty；也支持 #workflow 直接定位页面。
  const params = new URLSearchParams(location.search);
  let lastPage;
  try { lastPage = sessionStorage.getItem(pageStorage); } catch (error) { /* 新标签使用默认页。 */ }
  const currentHash = () => location.hash.replace(/^#/, '');
  const initialPage = [currentHash(), params.get('page'), lastPage].find(hasPage) || 'overview';
  if (params.get('scenario')) api.setScenario(params.get('scenario'));
  function restorePage() {
    const page = currentHash() || 'overview';
    if (page !== state.page) loadPage(page, true);
  }
  window.addEventListener('popstate', restorePage);
  window.addEventListener('hashchange', restorePage);
  loadPage(initialPage, true);
  window.KanshanWorkbenchReload = function () {
    if (state.page === 'tasks' || state.page === 'projects' || state.page === 'overview') loadPage(state.page);
  };
})();
