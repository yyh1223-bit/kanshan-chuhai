/* V2 pages inside the existing workbench. */
(function () {
  'use strict';

  const K = window.Kanshan;
  const { entries } = K.V2;

  function pageButton(id, label) {
    return '<button type="button" class="wb-button wb-button-secondary" data-page="' + id + '">' + label + '</button>';
  }

  function actionButton(id, label) {
    return '<button type="button" class="wb-button wb-button-secondary" data-action="' + id + '">' + label + '</button>';
  }

  function addOverview(main, esc) {
    const section = document.createElement('section');
    section.className = 'wb-feature-overview';
    section.setAttribute('aria-label', '出海核心功能');
    section.innerHTML = '<h2>出海核心功能</h2><div class="wb-feature-grid">' +
      entries.map((entry) =>
        '<button class="wb-card wb-feature-card" type="button" data-page="' + entry.id + '">' +
        '<span class="wb-feature-icon">' + K.icon(entry.id === 'risk' ? 'risk' : entry.icon, 20) + '</span>' +
        '<strong>' + esc(entry.name) + '</strong><small>' + esc(entry.desc) + '</small></button>'
      ).join('') + '</div>';
    const heading = main.querySelector('.wb-page-head');
    if (heading) heading.after(section);
    else main.prepend(section);
  }

  function tabBar(id, esc) {
    return '<nav class="wb-feature-tabs" aria-label="核心功能导航">' +
      pageButton('overview', '返回总览') +
      entries.map((entry) => '<button class="wb-button wb-button-ghost" type="button" data-page="' + entry.id + '"' +
        (entry.id === id ? ' aria-current="page"' : '') + '>' + esc(entry.name) + '</button>').join('') + '</nav>';
  }

  function related(id) {
    if (id === 'research') {
      return '<section class="wb-card wb-feature-section"><h2>经验验证</h2>' +
        '<p>遇到需要印证的结论，可以发起在地或专业邀请。</p><div class="wb-feature-actions">' +
        actionButton('new-task', '问当地人') + actionButton('new-pro-task', '问专业的人') +
        pageButton('tasks', '查看印证任务') + '</div></section>';
    }
    if (id === 'sharing') {
      return '<section class="wb-card wb-feature-section"><h2>知识卡片</h2><p>回看已整理的证据和印证结论。可复制知乎草稿，发布由用户自己确认。</p>' +
        pageButton('knowledge', '打开知识卡片') + '</section>';
    }
    return '';
  }

  function mentorPreview() {
    return '<section class="wb-card wb-feature-section"><span class="wb-demo-label">模拟行动计划</span>' +
      '<h2>从选品假设到第一次验证</h2><p>示例项目 · 美国宠物饮水机　当前阶段 · 商业验证</p>' +
      '<ol class="wb-mentor-steps"><li><strong>收集竞品噪音反馈</strong><span>记录 3 条有来源的用户反馈</span></li>' +
      '<li><strong>请在地知友印证</strong><span>发出一条能在一分钟内回答的问题</span></li>' +
      '<li><strong>决定是否低成本测品</strong><span>整理成本上限、风险和继续条件</span></li></ol>' +
      '<div class="wb-feature-actions">' + pageButton('projects', '管理创业项目') + pageButton('tasks', '查看印证任务') +
      pageButton('workflow', '打开 AI 工作流') + '</div></section>';
  }

  function shopPreview() {
    const metrics = [['近 7 日销售额', 'US$ 1,280'], ['订单', '54'], ['商品转化率', '2.8%']];
    return '<section class="wb-card wb-feature-section"><span class="wb-demo-label">模拟数据</span>' +
      '<h2>美国站示例店铺</h2><p>尚未连接 TikTok Shop。以下经营指标用于预览布局。</p>' +
      '<dl class="wb-shop-metrics">' + metrics.map(([name, value]) =>
        '<div><dt>' + name + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>' +
      '<p>可从商业研究入口继续核查商品需求、竞品和成本。</p>' + pageButton('research', '打开智能选品研究') + '</section>';
  }

  function attachReport(main, entry) {
    const form = main.querySelector('.wb-feature-form');
    const target = main.querySelector('.wb-feature-result');
    const status = main.querySelector('.wb-feature-status');
    let resultId = new URLSearchParams(location.search).get('result');

    function showResult() {
      const available = K.renderFeatureResult(target, entry.skill, resultId);
      status.textContent = available ? '' : resultId ? '这个浏览器里没有这份报告，可以重新查询。' : '完成查询后，完整结果会显示在这里。';
      return available;
    }
    if (showResult() && target.dataset.query) form.elements.query.value = target.dataset.query;

    const subscriptions = [K.on('card:update', showResult)];
    function onReportHandoff() {
      if (showResult() && target.dataset.query) form.elements.query.value = target.dataset.query;
    }
    window.addEventListener('kanshan:workbench-report', onReportHandoff);
    subscriptions.push(() => window.removeEventListener('kanshan:workbench-report', onReportHandoff));
    for (const event of ['skill:start', 'skill:done', 'skill:error']) {
      subscriptions.push(K.on(event, (message) => {
        if (message.messageId === resultId) showResult();
      }));
    }
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = form.elements.query;
      const text = input.value.trim();
      if (!text) return;
      const button = form.querySelector('button');
      button.disabled = true;
      status.textContent = '看山正在处理…';
      const id = await K.run(entry.skill, { text, data: { source: 'workbench' } }, { inWorkbench: true });
      if (!form.isConnected) return;
      resultId = id;
      const url = new URL(location.href);
      url.searchParams.set('result', id);
      history.replaceState(history.state, '', url);
      button.disabled = false;
      showResult();
    });
    return () => subscriptions.forEach((unsubscribe) => unsubscribe());
  }

  function render(main, entry, helpers) {
    const { pageHead, esc } = helpers;
    const params = new URLSearchParams(location.search);
    const dailyBrief = document.querySelector('meta[name="kanshan-daily-brief"]');
    if (entry.id === 'radar' && dailyBrief && !params.has('market-legacy') && !params.has('result')) {
      const address = new URL(dailyBrief.content, location.origin);
      address.searchParams.set('embedded', '1');
      main.innerHTML = pageHead(esc(entry.name), esc(entry.desc), '') + tabBar(entry.id, esc) +
        '<iframe class="wb-daily-brief-panel" title="出海机会日报" src="' + esc(address.pathname + address.search) + '"></iframe>';
      return;
    }
    if (entry.id === 'mentor' && window.KanshanMentorRoadmap) {
      main.innerHTML = pageHead(esc(entry.name), esc(entry.desc), '') + tabBar(entry.id, esc) +
        '<div class="wb-mentor-host"></div>';
      return window.KanshanMentorRoadmap.mount(main.querySelector('.wb-mentor-host'), helpers);
    }
    if (entry.id === 'risk' && window.KanshanRiskGuard && !params.has('result')) {
      main.innerHTML = pageHead(esc(entry.name), esc(entry.desc), '') + tabBar(entry.id, esc) +
        '<div class="wb-risk-host"></div>';
      return window.KanshanRiskGuard.mount(main.querySelector('.wb-risk-host'), helpers);
    }
    let content;
    if (entry.skill) {
      content = '<section class="wb-card wb-feature-section">' +
        '<form class="wb-feature-form"><label for="wb-feature-query">' + (entry.id === 'sharing' ? '草稿要求' : '查询内容') + '</label>' +
        '<div><input class="wb-input" id="wb-feature-query" name="query" required value="' + esc(entry.example) + '">' +
        '<button class="wb-button wb-button-primary" type="submit">' + esc(entry.action) + '</button></div></form>' +
        '<p class="wb-feature-status" role="status"></p><div class="wb-feature-result"></div></section>' + related(entry.id);
    } else {
      content = entry.id === 'mentor' ? mentorPreview() : shopPreview();
    }
    const marketPage = window.KanshanMarketWorkbench && window.KanshanEnhance?.on && ['radar', 'research'].includes(entry.id);
    const legacyResult = marketPage && new URLSearchParams(location.search).has('result');
    const marketHost = marketPage ? '<div class="market-workbench"></div>' : '';
    const legacyHost = '<div class="wb-feature-body">' + (marketPage ? '<details class="market-legacy"' +
      (legacyResult ? ' open' : '') + '><summary>' +
      (entry.id === 'radar' ? '原有外贸热点简报' : '原有出海调研与经验验证') + '</summary>' + content + '</details>' : content) + '</div>';
    main.innerHTML = pageHead(esc(entry.name), esc(entry.desc), '') + tabBar(entry.id, esc) +
      (legacyResult ? legacyHost + marketHost : marketHost + legacyHost);
    const stopReport = entry.skill ? attachReport(main, entry) : null;
    const stopMarket = marketPage ? window.KanshanMarketWorkbench.mount(main.querySelector('.market-workbench'), entry.id) : null;
    return () => { stopReport?.(); stopMarket?.(); };
  }

  window.KanshanWorkbenchFeatures = { addOverview, render };
})();
