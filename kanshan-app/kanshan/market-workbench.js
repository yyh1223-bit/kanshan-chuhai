/* 市场研究数据通过同源服务接口读取。 */
(function () {
  'use strict';

  const K = window.Kanshan;
  const STORAGE = 'kanshan.market.phase1.v1';
  const statusText = { connected: '已连接', pending: '待授权', unavailable: '接口不可用', failed: '请求失败', demo: '演示模式', disabled: '已停用' };
  const modeText = { real: '真实来源', sample: '样本数据', mock: '模拟数据' };
  const evidenceText = { experience: '从业者经验', consumer_feedback: '消费者线索', market_fact: '市场资料', official_notice: '公开政策背景', search_result: '网页检索线索' };
  const stageText = { running: '执行中', done: '已完成', failed: '失败', skipped: '未执行' };
  const costSources = { estimate: '估算假设', user: '用户输入', quote: '用户录入报价' };

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }

  function values(form) { return Object.fromEntries(new FormData(form)); }
  function usd(value) { return value == null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value); }
  function date(value) { return value ? new Date(value).toLocaleString('zh-CN') : '—'; }

  function storage() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE) || '{}');
      return { favorites: saved.favorites || [], projects: saved.projects || [] };
    } catch (error) { return { favorites: [], projects: [] }; }
  }

  function keep(state) { localStorage.setItem(STORAGE, JSON.stringify(state)); }

  function route(page, query = {}) {
    const url = new URL('workbench.html', location.href);
    if (new URLSearchParams(location.search).get('live') === '1') url.searchParams.set('live', '1');
    Object.entries(query).forEach(([key, value]) => url.searchParams.set(key, value));
    url.hash = page;
    return url.href;
  }

  async function request(endpoint, signal, body) {
    const options = { signal };
    if (body) Object.assign(options, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const response = await fetch('/api/market/' + endpoint, options);
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw new Error(result?.error?.message || '市场研究接口暂时无法访问。');
    return result.data;
  }

  function options(items, placeholder, selected = '') {
    return (placeholder ? '<option value="">' + esc(placeholder) + '</option>' : '') +
      items.map(([value, label]) => '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(label) + '</option>').join('');
  }

  function evidenceRow(item) {
    const release = item.publishedAt && Date.parse(item.publishedAt) > Date.now() ? '计划发布 ' : '发布 ';
    const times = [item.publishedAt ? release + date(item.publishedAt) : '发布时间未知',
      item.updatedAt ? '来源时间 ' + date(item.updatedAt) : '', '读取 ' + date(item.fetchedAt)].filter(Boolean);
    return '<article class="market-evidence"><div class="market-evidence-top"><span class="market-tag">' + esc(modeText[item.dataMode] || '样本数据') +
      '</span><span><span data-market-translate>' + esc(item.platform) + '</span> · ' + esc(evidenceText[item.evidenceType] || item.evidenceType) + '</span>' +
      '<span hidden class="market-tag" data-machine-translation>机器译文</span>' +
      (item.stance === 'counter' ? '<span class="market-tag is-alert">反向线索</span>' : '') +
      '</div><strong data-market-translate>' + esc(item.title) + '</strong>' +
      (item.summary ? '<p data-market-translate>' + esc(item.summary) + '</p>' : '') +
      '<details class="market-evidence-original" data-evidence-original hidden><summary>查看原文</summary><p>' + esc(item.platform) +
      '</p><strong>' + esc(item.title) + '</strong>' + (item.summary ? '<p>' + esc(item.summary) + '</p>' : '') +
      '</details><small>' + esc(times.join(' · ')) +
      (item.attribution ? ' · ' + esc(item.attribution) : '') +
      (item.originalUrl ? ' · <a href="' + esc(item.originalUrl) + '" target="_blank" rel="noopener noreferrer">' +
        (item.dataMode === 'real' ? '查看原始出处' : '查看样本附带的参考入口') + '</a>' : ' · 无原始链接') + '</small></article>';
  }

  function sourcesView(sources) {
    return sources.map((source) =>
      '<div class="market-source-row"><label>' +
      (source.available ? '<input type="checkbox" name="sources" value="' + esc(source.id) + '"' + (source.selected ? ' checked' : '') + '>' : '') +
      '<strong>' + esc(source.name) + '</strong><small>' + esc(source.group) + '</small></label><span class="market-tag" data-status="' + esc(source.status) +
      '">' + esc(statusText[source.status]) + '</span><small>最近读取 ' + esc(date(source.lastUpdatedAt)) + '</small>' +
      (source.detail ? '<small class="market-source-note">' + esc(source.detail) + '</small>' : '') + '</div>'
    ).join('');
  }

  const lenses = [
    ['all', '今日出海机会'], ['demand', '全球市场趋势'], ['commerce', '热门商品趋势'],
    ['consumer', '消费者需求与痛点'], ['relation', '国内外趋势关联'], ['fit', '个性化机会推荐']
  ];

  function opportunityLink(page, item) {
    return route(page, item.mode === 'live'
      ? { opportunity: item.id, product: item.name, market: item.market, ...(item.platform && { platform: item.platform }) }
      : { opportunity: item.id });
  }

  function opportunityCard(item, settings, marked) {
    const liked = marked.includes(item.id);
    const bits = [
      ['国内信号', item.domestic],
      ['海外需求', item.evidence.find((evidence) => evidence.dataType === 'demand')?.title || '等待需求证据'],
      ['电商表现', item.evidence.find((evidence) => evidence.dataType === 'commerce')?.title || '等待平台证据'],
      ['供应链优势', item.evidence.find((evidence) => evidence.dataType === 'supply')?.title || '等待供应链证据'],
      ['行业经验', item.evidence.find((evidence) => evidence.dataType === 'experience')?.title || '进入研究后核查是否有可比案例']
    ];
    return '<article class="wb-card market-opportunity" id="op-' + esc(item.id) + '"><div class="market-op-top"><span class="market-kicker">' +
      esc(item.path + ' · ' + item.pathLabel) + '</span><span class="market-tag">' + (item.mode === 'live' ? '待验证机会' : '模拟机会') + '</span></div><h2>' + esc(item.name) + '</h2>' +
      '<p>' + esc([settings.markets[item.market] || item.market, item.platform, item.audience].filter(Boolean).join(' · ')) + '</p>' +
      '<div class="market-op-concept"><strong>候选方向</strong> ' + esc(item.concept) + '</div>' +
      '<dl class="market-logic">' + bits.map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>' +
      '<div class="market-op-check"><strong>' + esc(item.sufficiency.label) + '</strong><span>' + esc(item.sufficiency.detail + ' ' + item.risk) +
      '</span></div><p><strong>为什么适合你</strong> ' + esc(item.fit) + ' <small>' + esc(item.budgetSource + (item.minimumBudget == null ? '' : ' ' + usd(item.minimumBudget))) + '</small></p>' +
      '<p><strong>下一步</strong> ' + esc(item.action.done) + '</p><details class="market-details"><summary>查看 ' + item.evidence.length +
      ' 条来源线索</summary>' + item.evidence.map(evidenceRow).join('') + '</details><div class="market-actions">' +
      '<a class="wb-button wb-button-primary" href="' + esc(opportunityLink('research', item)) + '">深入研究</a>' +
      '<button type="button" class="wb-button wb-button-secondary" data-market-action="favorite" aria-pressed="' + liked + '" data-id="' + esc(item.id) + '">' +
      (liked ? '已收藏' : '收藏') + '</button><button type="button" class="wb-button wb-button-ghost" data-market-action="share" data-id="' + esc(item.id) + '">分享</button>' +
      '<button type="button" class="wb-button wb-button-ghost" data-market-action="project" data-id="' + esc(item.id) + '">加入创业项目</button></div></article>';
  }

  function saveProject(item, actions) {
    const state = storage();
    let project = state.projects.find((row) => row.id === item.id);
    if (!project) {
      project = { id: item.id, name: item.name, market: item.market, tasks: [] };
      state.projects.push(project);
    }
    actions.forEach((action) => {
      if (!project.tasks.some((task) => task.id === action.id)) project.tasks.push({ ...action, completed: false });
    });
    keep(state);
  }

  function showMessage(target, message) {
    target.textContent = message;
  }

  function discoveryPanel(settings, market) {
    return '<section class="wb-card market-discover" data-market-discovery><h2>还没想好卖什么？</h2>' +
      '<p>先从公开评测和使用资料里找几个值得核查的商品方向。</p><form class="market-discover-form">' +
      '<label>目标市场<select class="wb-select" name="market">' + options(Object.entries(settings.markets), null, market) + '</select></label>' +
      '<label>起步偏好<select class="wb-select" name="goal">' + options(Object.entries(settings.goals)) + '</select></label>' +
      '<button type="submit" class="wb-button wb-button-primary">帮我找选品方向</button></form>' +
      '<p class="market-notice" role="status" data-discover-status></p><div class="market-op-grid" data-discover-cards></div></section>';
  }

  function mountDiscovery(host, settings, signal) {
    const panel = host.querySelector('[data-market-discovery]');
    if (!panel) return;
    const form = panel.querySelector('form');
    const button = form.querySelector('button');
    const status = panel.querySelector('[data-discover-status]');
    const cards = panel.querySelector('[data-discover-cards]');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      button.disabled = true;
      cards.replaceChildren();
      status.textContent = '正在核查公开网页和评测线索…';
      try {
        const result = await request('discover', signal, values(form));
        if (signal.aborted) return;
        if (!result.available) {
          status.textContent = '知乎全网搜索尚不可用，暂时无法找方向。';
          return;
        }
        const count = result.opportunities.length;
        status.textContent = (count ? '找到 ' + count + ' 个可进一步研究的方向。' : '本次未找到足够相关的资料，可以换个市场或偏好再试。') +
          (result.checked < result.attempted ? '部分检索未成功返回。' : '');
        cards.innerHTML = result.opportunities.map((item) =>
          '<article class="market-discover-card"><div class="market-op-top"><h3>' + esc(item.name) +
          '</h3><span class="market-tag">待验证方向</span></div><p>' + esc(settings.markets[item.market]) + ' · ' +
          item.evidence.length + ' 条相关公开资料</p><p><strong>先验证</strong> ' + esc(item.fit) + '</p>' +
          '<details class="market-details"><summary>查看公开资料</summary>' + item.evidence.map(evidenceRow).join('') + '</details>' +
          '<a class="wb-button wb-button-secondary" href="' + esc(opportunityLink('research', item)) + '">研究这个方向</a></article>'
        ).join('');
      } catch (error) {
        if (!signal.aborted) status.textContent = error.message;
      } finally { button.disabled = false; }
    }, { signal });
  }

  function mountRadar(host, settings, signal) {
    const live = settings.mode === 'live';
    host.innerHTML = '<section class="market-intro"><div><span class="market-kicker">市场情报</span><h2>从信号到可验证的机会</h2>' +
      '<p>按市场、平台和资源筛出值得核查的方向，再查看它们凭什么成立。</p></div><span class="market-tag">' + (live ? '真实来源' : '演示模式') + '</span></section>' +
      (live ? discoveryPanel(settings, 'US') : '') +
      '<form class="wb-card market-filters market-radar-form">' + (live ? '<h2>已有方向，搜索资料</h2>' : '') + '<div class="market-filter-grid">' +
      '<label>关键词<input class="wb-input" name="query" placeholder="例如 宠物饮水机"></label>' +
      '<label>目标市场<select class="wb-select" name="market">' + options(Object.entries(settings.markets), '全部市场') + '</select></label>' +
      '<label>' + (live ? '计划经营平台' : '经营平台') + '<select class="wb-select" name="platform">' + options(settings.platforms.map((value) => [value, value]), live ? '请选择（可选）' : '全部平台') + '</select></label>' +
      (live ? '' : '<label>商品类别<select class="wb-select" name="category">' + options(settings.categories.map((value) => [value, value]), '全部类别') + '</select></label>' +
        '<label>发现路径<select class="wb-select" name="path">' + options(Object.entries(settings.paths).map(([id, name]) => [id, id + ' · ' + name]), '全部路径') + '</select></label>' +
        '<label>试样预算 USD<input class="wb-input" name="budget" type="number" min="0" max="1000000" step="0.01" placeholder="不限"></label>' +
        '<label>经营阶段<select class="wb-select" name="stage">' + options([['starting', '准备起步'], ['existing', '已有店铺']]) + '</select></label>' +
        '<label>已有供应链<input class="wb-input" name="supply" maxlength="300" placeholder="可选"></label>') +
      '</div><div class="market-toolbar"><button class="wb-button wb-button-primary" type="submit">刷新机会</button>' +
      '<label class="market-check"><input type="checkbox" name="favorites"> 只看收藏</label><span data-market-time></span></div>' +
      '<details class="market-details market-source-panel"><summary>数据源状态与筛选</summary><p>勾选项仅影响本次读取，可以同时使用多个来源。</p>' +
      '<div data-market-sources>' + sourcesView(settings.sources) + '</div></details></form>' +
      '<div class="market-lenses" aria-label="市场情报视图">' + lenses.map(([id, title]) =>
        '<button type="button" class="wb-button wb-button-ghost" data-market-lens="' + id + '">' + title + '</button>').join('') + '</div>' +
      '<div class="market-notice" role="status" data-market-message></div><input readonly hidden class="wb-input market-share-url" aria-label="可复制的分享链接">' +
      '<div class="market-op-grid" data-market-cards></div>';
    const form = host.querySelector('.market-radar-form');
    mountDiscovery(host, settings, signal);
    const panel = host.querySelector('[data-market-sources]');
    const body = host.querySelector('[data-market-cards]');
    const message = host.querySelector('[data-market-message]');
    const share = host.querySelector('.market-share-url');
    const params = new URLSearchParams(location.search);
    const direct = params.get('opportunity');
    if (live) {
      form.elements.query.value = params.get('product') || '';
      if (params.get('market') && Object.hasOwn(settings.markets, params.get('market'))) {
        form.elements.market.value = params.get('market');
        host.querySelector('.market-discover-form [name="market"]').value = params.get('market');
      }
      form.elements.platform.value = params.get('platform') || '';
    }
    if (live && !form.elements.market.value) form.elements.market.value = 'US';
    let opportunities = [];
    let liveSignals = [];
    let searchingProduct = false;
    let lens = 'all';

    function publicResults() {
      if (lens !== 'all' || form.elements.favorites.checked) return '';
      // 知乎优先：产品定位是「以知乎自身搜索为主」，外部检索（DeepSeek）排在后面作补充
      const sourceGroups = ['zhihu-global', 'zhihu', 'deepseek'].map((adapter) => liveSignals.filter((item) => item.adapter === adapter));
      const leads = Array.from({ length: 6 }, (_, index) => sourceGroups.map((rows) => rows[index]).filter(Boolean)).flat();
      const policies = liveSignals.filter((item) => item.adapter === 'tradehot');
      const researchLeads = searchingProduct ? '<section class="wb-card market-empty"><h2>本次检索的公开资料</h2>' +
        (leads.length ? leads.slice(0, 12).map(evidenceRow).join('') :
          '<p>暂时没有返回商品相关资料。可以尝试更短的品类名，或上方的起步选品。</p>') + '</section>' : '';
      const background = policies.length ? '<details class="wb-card market-empty market-details"><summary>查看市场政策背景</summary>' +
        policies.slice(0, 8).map(evidenceRow).join('') + '</details>' : '';
      return researchLeads + background;
    }

    function render() {
      const favorites = storage().favorites;
      const rows = opportunities.filter((item) => !form.elements.favorites.checked || favorites.includes(item.id));
      host.querySelectorAll('[data-market-lens]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.marketLens === lens)));
      if (!rows.length) {
        body.innerHTML = '<section class="wb-card market-empty">' +
          (live ? (searchingProduct ? '本次没有足够证据形成候选方向，下面是找到的资料。' : '还没选定商品时，可以从上方的起步选品开始。')
            : '没有符合条件的机会。可放宽筛选或勾选其他可用来源。') + '</section>' + publicResults();
        return;
      }
      if (['demand', 'commerce', 'consumer'].includes(lens)) {
        const signals = rows.flatMap((item) => item.evidence).filter((item) =>
          lens === 'consumer' ? item.evidenceType === 'consumer_feedback' : item.dataType === lens);
        body.innerHTML = '<section class="wb-card market-empty"><h2>' + lenses.find(([id]) => id === lens)[1] + '</h2>' +
          (signals.length ? signals.map(evidenceRow).join('') : '<p>本次来源未提供这类线索。</p>') + '</section>';
        return;
      }
      if (lens === 'relation' || lens === 'fit') {
        body.innerHTML = rows.map((item) => '<article class="wb-card market-opportunity"><span class="market-tag">' +
          (item.mode === 'live' ? '待验证机会' : '模拟机会') + '</span><h2>' + esc(item.name) + '</h2><p>' + esc(lens === 'fit' ? item.fit : item.path + ' · ' + item.pathLabel + '。' + item.sufficiency.detail) +
          '</p><p>' + esc(lens === 'fit' ? item.budgetSource + (item.minimumBudget == null ? '' : ' ' + usd(item.minimumBudget)) : item.action.purpose) +
          '</p><a class="wb-button wb-button-secondary" href="' + esc(opportunityLink('research', item)) + '">深入研究</a></article>').join('');
        return;
      }
      body.innerHTML = rows.map((item) => opportunityCard(item, settings, favorites)).join('') + publicResults();
    }

    async function refresh(useDirect) {
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      showMessage(message, '正在读取已选数据源…');
      try {
        const input = values(form);
        input.sources = new FormData(form).getAll('sources');
        if (useDirect && direct) input.opportunityId = direct;
        const result = await request('radar', signal, input);
        opportunities = result.opportunities;
        liveSignals = result.signals || [];
        searchingProduct = Boolean(input.query?.trim());
        panel.innerHTML = sourcesView(result.sources);
        host.querySelector('[data-market-time]').textContent = '最近刷新 ' + date(result.refreshedAt);
        const failed = result.sources.filter((item) => item.execution === 'failed').length;
        const count = live ? liveSignals.filter((item) => item.adapter !== 'tradehot').length : 0;
        showMessage(message, live && !searchingProduct ? (failed ? '部分市场背景暂不可用。' : '') :
          opportunities.length + ' 个候选方向。' + (live ? count + ' 条检索资料。' : '') +
          (failed ? '有 ' + failed + ' 个来源读取失败，其余结果仍可用。' : ''));
        render();
      } catch (error) {
        if (error.name !== 'AbortError') showMessage(message, error.message);
      } finally {
        submit.disabled = false;
      }
    }

    form.addEventListener('submit', (event) => { event.preventDefault(); refresh(false); }, { signal });
    form.elements.favorites.addEventListener('change', render, { signal });
    host.addEventListener('click', async (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.marketLens) { lens = button.dataset.marketLens; render(); return; }
      const item = opportunities.find((row) => row.id === button.dataset.id);
      if (!item) return;
      try {
        if (button.dataset.marketAction === 'favorite') {
          const state = storage();
          const marked = state.favorites.includes(item.id);
          state.favorites = marked ? state.favorites.filter((id) => id !== item.id) : state.favorites.concat(item.id);
          keep(state);
          showMessage(message, marked ? '已取消收藏。' : '已收藏到本浏览器。');
          if (form.elements.favorites.checked && marked) render();
          else {
            button.setAttribute('aria-pressed', String(!marked));
            button.textContent = marked ? '收藏' : '已收藏';
          }
        } else if (button.dataset.marketAction === 'project') {
          saveProject({ id: item.id, name: item.name, market: settings.markets[item.market] || item.market }, [item.action]);
          showMessage(message, '已加入本浏览器的创业项目。');
        } else if (button.dataset.marketAction === 'share') {
          share.value = opportunityLink('radar', item);
          share.hidden = false;
          share.select();
          try { await navigator.clipboard.writeText(share.value); showMessage(message, '已复制机会链接。'); }
          catch (error) { showMessage(message, '可以复制下方链接。'); }
        }
      } catch (error) { showMessage(message, '当前浏览器无法保存此操作。'); }
    }, { signal });
    refresh(true);
  }

  function costFields(settings, opportunity) {
    return '<fieldset class="market-cost-inputs"><legend>单件成本参数 · USD</legend><p>填写报价来源。未填项目不会自动按零计算。</p><div class="market-cost-grid">' +
      settings.costFields.map(([id, label]) =>
        '<div><label for="market-cost-' + esc(id) + '">' + esc(label) + '</label><input class="wb-input" id="market-cost-' + esc(id) +
        '" type="number" name="cost-' + esc(id) + '" min="0" max="' + (id === 'commission' ? 100 : 1000000) +
        '" step="0.01" value="' + (opportunity ? esc(settings.mockCosts[id]) : '') + '">' +
        '<select class="wb-select" aria-label="' + esc(label + '的来源') + '" name="source-' + esc(id) + '">' +
        options(Object.entries(costSources), null, opportunity ? 'estimate' : 'user') + '</select></div>'
      ).join('') + '</div></fieldset>';
  }

  function stepView(step) {
    return '<div class="market-step"><span>' + esc(step.label) + '</span><span class="market-tag" data-status="' + esc(step.status) + '">' +
      esc(stageText[step.status]) + '</span></div>';
  }

  function showTrace(target, trace, report) {
    const evidence = new Map((report?.evidence || []).map((item) => [item.id, item]));
    const visible = trace.filter((step) => step.status !== 'skipped');
    const skipped = trace.filter((step) => step.status === 'skipped');
    const row = (step) => '<details class="market-step-detail"><summary>' + stepView(step) + '</summary>' +
      (step.summary ? '<p>' + esc(step.summary) + '</p>' : '') +
      (step.evidenceIds || []).flatMap((id) => evidence.has(id) ? [evidenceRow(evidence.get(id))] : []).join('') + '</details>';
    target.innerHTML = visible.map(row).join('') +
      (skipped.length ? '<details class="market-skipped"><summary>查看 ' + skipped.length + ' 个未执行节点</summary>' + skipped.map(row).join('') + '</details>' : '');
  }

  function costsView(costs) {
    const { totals, rows } = costs;
    const model = rows.map((row) => {
      const value = row.value === null ? '待填写' : row.id === 'commission' ? row.value + '%' : usd(row.value);
      return '<li><span>' + esc(row.label) + '</span><strong>' + esc(value) + '</strong><small>' + esc(costSources[row.source]) + '</small></li>';
    }).join('');
    let chart = '<p>暂未计算。还需要填写 ' + esc(costs.missing.join('、')) + '。</p>';
    if (totals) {
      const price = rows.find((row) => row.id === 'price').value;
      const costSize = Math.round(totals.cost / (Math.max(price, totals.cost) || 1) * 100);
      const priceSize = Math.round(price / (Math.max(price, totals.cost) || 1) * 100);
      chart = '<div class="market-cost-bars"><div><span>预计售价</span><meter min="0" max="100" value="' + priceSize +
        '" aria-label="预计售价"></meter><strong>' + esc(usd(price)) + '</strong></div><div><span>单件总成本</span><meter min="0" max="100" value="' +
        costSize + '" aria-label="单件总成本"></meter><strong>' + esc(usd(totals.cost)) + '</strong></div></div><dl class="market-cost-outcomes"><div><dt>单件利润</dt><dd>' +
        esc(usd(totals.profit)) + '</dd></div><div><dt>盈亏平衡售价</dt><dd>' + esc(totals.breakeven == null ? '佣金率 100% 时不适用' : usd(totals.breakeven)) +
        '</dd></div></dl>';
    }
    return '<section class="wb-card market-report-section"><h2>成本与利润</h2><p>按填写值计算。佣金按售价计提，其他成本按单件计入。</p>' +
      chart + '<details class="market-details"><summary>查看每项参数的来源</summary><ul class="market-cost-rows">' + model + '</ul></details></section>';
  }

  function drawTrend(canvas, values) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const x = (index) => 35 + index * 86;
    const y = (value) => 133 - value;
    ctx.strokeStyle = '#e3e9f2';
    ctx.fillStyle = '#566981';
    ctx.font = '13px system-ui';
    for (const tick of [20, 40, 60, 80]) {
      ctx.beginPath(); ctx.moveTo(32, y(tick)); ctx.lineTo(471, y(tick)); ctx.stroke();
      ctx.fillText(String(tick), 5, y(tick) + 4);
    }
    ctx.beginPath();
    ctx.strokeStyle = '#056de8';
    ctx.lineWidth = 3;
    values.forEach((value, index) => index ? ctx.lineTo(x(index), y(value)) : ctx.moveTo(x(index), y(value)));
    ctx.stroke();
    ctx.fillStyle = '#056de8';
    values.forEach((value, index) => {
      ctx.beginPath(); ctx.arc(x(index), y(value), 4, 0, 2 * Math.PI); ctx.fill();
      ctx.fillText('W' + (index + 1), x(index) - 9, 145);
    });
  }

  function renderReport(target, study) {
    const { report, input, costs } = study;
    const evidence = new Map(report.evidence.map((item) => [item.id, item]));
    const reportName = input.product || '自定义商品';
    const publication = report.sections.map((section) => '<details class="market-research-section"><summary>' + esc(section.label) + '</summary><p>' +
      esc(section.next) + '</p>' + (section.evidenceIds.length ? section.evidenceIds.map((id) => evidenceRow(evidence.get(id))).join('')
        : '<small>暂无符合条件的来源。</small>') + '</details>').join('');
    const actions = report.actions.map((action) => '<article class="market-action-row"><h3>' + esc(action.title) + '</h3><p>' + esc(action.purpose) +
      '</p><ol>' + action.steps.map((step) => '<li>' + esc(step) + '</li>').join('') + '</ol><p><strong>完成标准</strong> ' +
      esc(action.done) + '</p><p><strong>预期获得</strong> ' + esc(action.output) + '</p><button class="wb-button wb-button-secondary" type="button" data-market-task="' +
      esc(action.id) + '">加入创业项目</button></article>').join('');
    const signalChart = report.charts ? '<section class="wb-card market-report-section market-chart"><span class="market-tag">模拟数据</span>' +
      '<h2>海外搜索兴趣示例</h2><figure><canvas width="480" height="155" aria-label="模拟搜索兴趣，六周依次为 ' + esc(report.charts.trend.join('、')) +
      '"></canvas><figcaption>六周示例序列，数值仅供演示。</figcaption></figure>' +
      (report.charts.prices.length ? '<p>模拟竞品售价 ' + report.charts.prices.map(usd).join(' · ') + '</p>' : '') + '</section>' : '';

    const related = report.evidence.filter((item) => item.adapter !== 'tradehot');
    const external = study.mode === 'live' && (related.length || report.searchLeads?.length)
      ? '<section class="wb-card market-report-section market-verdict"><h2>这次找到的资料</h2>' +
        (related.length ? related.slice(0, 4).map(evidenceRow).join('') :
          '<p>下面是搜索返回的线索，与商品的直接关系还有待核查。</p>') +
        (report.searchLeads?.length ? '<details class="market-details"' + (related.length ? '' : ' open') +
          '><summary>查看待核对的检索结果</summary>' + report.searchLeads.map(evidenceRow).join('') + '</details>' : '') + '</section>'
      : '';
    target.innerHTML = '<section class="wb-card market-report-section market-verdict"><span class="market-tag">' + esc(report.sufficiency.label) +
      '</span><h2>' + esc(report.verdict) + '</h2><p>' + esc(report.basis) + '</p><p><strong>个人适配</strong> ' + esc(report.fit) + '</p>' +
      '<p><strong>需要补证</strong> ' + esc(report.gaps.join('、')) + '。</p><details class="market-details"><summary>关键假设、风险与反面证据</summary><ul>' +
      report.assumptions.concat(report.risks).map((item) => '<li>' + esc(item) + '</li>').join('') + '</ul>' +
      (report.counterEvidence.length ? report.counterEvidence.map((id) => evidenceRow(evidence.get(id))).join('') : '<p>本次未获得反面证据。</p>') +
      '</details></section>' + external + signalChart + costsView(costs) +
      '<section class="wb-card market-report-section"><h2>研究维度与证据</h2>' + publication +
      '<div class="market-actions"><button type="button" class="wb-button wb-button-secondary" data-action="new-task">问当地人</button>' +
      '<button type="button" class="wb-button wb-button-secondary" data-action="new-pro-task">问专业的人</button></div></section>' +
      '<section class="wb-card market-report-section"><div class="market-action-top"><h2>下一步行动</h2><button type="button" class="wb-button wb-button-primary" data-market-task="all">全部加入创业项目</button></div>' +
      actions + '<p role="status" data-market-task-status></p><a class="wb-button wb-button-ghost" href="' + esc(route('projects')) +
      '">查看本地创业项目</a></section>';
    if (signalChart) drawTrend(target.querySelector('canvas'), report.charts.trend);
    target.querySelectorAll('[data-market-task]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.marketTask;
        const chosen = action === 'all' ? report.actions : report.actions.filter((item) => item.id === action);
        const status = target.querySelector('[data-market-task-status]');
        try {
          saveProject({ id: input.opportunityId || [input.market, input.platform, reportName].join(':'), name: reportName, market: input.market }, chosen);
          showMessage(status, '已加入本浏览器的创业项目。');
        } catch (error) { showMessage(status, '当前浏览器无法保存此任务。'); }
      });
    });
  }

  async function mountReportAccount(panel, save, signal) {
    const login = panel.querySelector('form');
    const logout = panel.querySelector('[data-account-signout]');
    const notice = panel.querySelector('[data-account-notice]');
    const history = panel.querySelector('[data-account-history]');
    let account;

    function savedReferences(items) {
      if (!Array.isArray(items)) return '';
      const links = items.flatMap((item) => {
        try {
          const url = new URL(item?.originalUrl);
          if (!['http:', 'https:'].includes(url.protocol)) return [];
          return ['<li><a data-market-translate href="' + esc(url.href) + '" target="_blank" rel="noopener noreferrer">' + esc(item.title) + '</a></li>'];
        } catch (error) { return []; }
      });
      return links.length ? '<details><summary>已保存的公开政策出处</summary><ul>' + links.join('') + '</ul></details>' : '';
    }

    async function refresh() {
      save.disabled = !account?.email;
      if (!account?.email) save.checked = false;
      login.hidden = !account?.configured || Boolean(account.email);
      logout.hidden = !account?.email;
      history.replaceChildren();
      notice.textContent = account?.email ? '已登录 ' + account.email
        : account?.configured ? '登录后可保存研究和查看历史。' : '数据库尚未配置，研究仍可使用。';
      if (!account?.email) return;
      const { reports } = await request('reports', signal);
      history.innerHTML = reports.length ? reports.map(({ id, created_at: created, document: doc }) =>
        '<details class="market-research-section"><summary>' + esc((doc.product || '商品研究') + ' · ' + date(created)) + '</summary>' +
        '<p><strong>' + esc(doc.verdict) + '</strong> ' + esc(doc.basis) + '</p>' +
        (doc.costs?.totals ? '<p>按已填写参数测算单件利润 ' + esc(usd(doc.costs.totals.profit)) + '</p>' : '') +
        '<ul>' + (Array.isArray(doc.actions) ? doc.actions.map((item) => '<li>' + esc(item?.title) + '</li>').join('') : '') + '</ul>' + savedReferences(doc.references) +
        '<button type="button" class="wb-button wb-button-ghost" data-report-delete="' + esc(id) + '">删除报告</button></details>'
      ).join('') : '<p>暂无已保存研究。</p>';
    }

    async function run(task, button) {
      if (button) button.disabled = true;
      try { await task(); }
      catch (error) { if (!signal.aborted) notice.textContent = error.message; }
      finally { if (button) button.disabled = false; }
    }

    login.addEventListener('submit', (event) => {
      event.preventDefault();
      run(async () => {
        try { account = await request('sign-in', signal, values(login)); }
        finally { login.elements.password.value = ''; }
        await refresh();
      }, login.querySelector('button'));
    }, { signal });
    logout.addEventListener('click', () => run(async () => {
      account = await request('sign-out', signal, {});
      await refresh();
    }, logout), { signal });
    history.addEventListener('click', (event) => {
      const button = event.target.closest('[data-report-delete]');
      if (button && window.confirm('删除这份已保存的研究报告？')) run(async () => {
        await request('delete-report', signal, { id: button.dataset.reportDelete });
        await refresh();
      }, button);
    }, { signal });
    await run(async () => { account = await request('session', signal); await refresh(); });
    return () => run(refresh);
  }

  async function mountResearch(host, settings, signal) {
    const live = settings.mode === 'live';
    const params = new URLSearchParams(location.search);
    const opportunityId = params.get('opportunity');
    let opportunity;
    if (params.has('product')) {
      opportunity = {
        name: (params.get('product') || '').slice(0, 120),
        market: params.get('market'),
        platform: params.get('platform'),
        link: params.get('link') || '',
        category: params.get('category') || ''
      };
    } else if (!live && opportunityId) {
      const result = await request('radar', signal, { opportunityId });
      opportunity = result.opportunities.find((item) => item.id === opportunityId);
    }
    const carried = params.has('product');
    const carriedSource = params.get('source') === 'sample' ? '参考样本' : (params.get('source') === 'live' ? '实时来源' : '');
    const carriedBits = [
      params.get('category') ? '类目 ' + params.get('category') : '',
      params.get('price') ? '参考单价 $' + params.get('price') : '',
      carriedSource ? '商品数据 ' + carriedSource : ''
    ].filter(Boolean).join(' · ');
    const workbenchMode = params.get('live') === '1' ? '工作台实时模式' : '工作台演示模式';
    host.innerHTML = '<section class="market-intro"><div><span class="market-kicker">选品研究</span><h2>把一个商品想法变成验证方案</h2>' +
      '<p>先找一个方向，或直接查你手上已有的商品。</p></div><span class="market-tag">' + (live ? '真实来源' : '演示模式') + '</span></section>' +
      (carried ? '<p class="market-notice" role="status">已带入日报商品「' + esc(params.get('product')) + '」'
        + (params.get('market') ? ' · ' + esc(params.get('market')) : '')
        + (params.get('platform') ? ' · ' + esc(params.get('platform')) : '')
        + (carriedBits ? ' · ' + esc(carriedBits) : '')
        + ' · ' + workbenchMode + '</p>' : '') +
      (live && !opportunity ? discoveryPanel(settings, 'US') : '') +
      (live ? '<details class="wb-card market-report-section market-details" data-market-account><summary>研究账号与历史</summary>' +
        '<p role="status" data-account-notice>正在检查数据库配置…</p><form hidden><label>邮箱 <input class="wb-input" type="email" name="email" autocomplete="username" required></label> ' +
        '<label>密码 <input class="wb-input" type="password" name="password" autocomplete="current-password" required></label> ' +
        '<button class="wb-button wb-button-primary" type="submit">登录</button></form><button hidden type="button" class="wb-button wb-button-ghost" data-account-signout>退出登录</button>' +
        '<div data-account-history></div></details>' : '') +
      (live ? '<details class="wb-card market-research-input" data-market-input' + (opportunity ? ' open' : '') +
        '><summary>' + (opportunity ? '研究 ' + esc(opportunity.name) : '已有商品，直接研究') + '</summary>' : '') +
      '<form class="wb-card market-filters market-research-form"><div class="market-filter-grid">' +
      '<label>商品名称<input class="wb-input" name="product" maxlength="120" value="' + esc(opportunity?.name) + '"></label>' +
      '<label>商品链接<input class="wb-input" name="link" type="url" maxlength="2000" placeholder="https://" value="' + esc(opportunity?.link) + '"></label>' +
      '<label>商品图片<input class="wb-input" name="image" type="file" accept="image/*"></label>' +
      '<label>目标市场<select class="wb-select" name="market" required>' + options(Object.entries(settings.markets), null, Object.hasOwn(settings.markets, opportunity?.market || '') ? opportunity.market : 'US') + '</select></label>' +
      '<label>经营平台<select class="wb-select" name="platform" required>' + options(settings.platforms.map((value) => [value, value]), null, settings.platforms.includes(opportunity?.platform) ? opportunity.platform : 'TikTok Shop') + '</select></label>' +
      '<label>试样预算 USD<input class="wb-input" name="budget" type="number" min="0" max="1000000" step="0.01"></label>' +
      '<label>经营阶段<select class="wb-select" name="stage">' + options([['starting', '准备起步'], ['existing', '已有店铺']]) + '</select></label>' +
      '<label class="market-supply">现有供应链资源<textarea class="wb-input" name="supply" maxlength="500" rows="2" placeholder="例如 有支持小批量拿样的供应商"></textarea></label>' +
      '</div><p class="market-asset-note">图片在本浏览器预览，研究接口仅接收文件名。商品链接只记录为上下文。</p><img class="market-image" hidden alt="所选商品图片">' +
      costFields(settings, opportunity) + '<details class="market-details market-source-panel"><summary>选择本次研究的数据源</summary>' +
      sourcesView(settings.sources) + '</details>' +
      (live ? '<p><label class="market-check"><input type="checkbox" name="save" disabled> 生成后保存到我的研究历史</label></p>' : '') +
      '<button class="wb-button wb-button-primary" type="submit">开始选品研究</button></form>' + (live ? '</details>' : '') +
      '<div role="status" class="market-notice" data-market-message></div><section class="wb-card market-report-section market-progress" hidden><h2>研究过程</h2>' +
      '<div data-market-progress></div></section><div class="market-report" data-market-report></div>';
    const form = host.querySelector('.market-research-form');
    mountDiscovery(host, settings, signal);
    const accountRefresh = live ? mountReportAccount(host.querySelector('[data-market-account]'), form.elements.save, signal) : null;
    const message = host.querySelector('[data-market-message]');
    const progress = host.querySelector('[data-market-progress]');
    const report = host.querySelector('[data-market-report]');
    const preview = host.querySelector('.market-image');
    let imageURL;
    signal.addEventListener('abort', () => { if (imageURL) URL.revokeObjectURL(imageURL); }, { once: true });
    form.elements.image.addEventListener('change', () => {
      if (imageURL) URL.revokeObjectURL(imageURL);
      const file = form.elements.image.files[0];
      imageURL = file ? URL.createObjectURL(file) : null;
      preview.hidden = !imageURL;
      if (imageURL) preview.src = imageURL;
      else preview.removeAttribute('src');
    }, { signal });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = values(form);
      const button = form.querySelector('[type="submit"]');
      const requestId = globalThis.crypto?.randomUUID?.() || 'market-' + Date.now() + '-' + Math.random().toString(36).slice(2);
      const trace = new Map();
      const unsubscribe = K.on('market:step', (step) => {
        if (step.requestId !== requestId || signal.aborted) return;
        trace.set(step.id, step);
        showTrace(progress, Array.from(trace.values()));
      });
      const input = {
        product: data.product, link: data.link, imageName: form.elements.image.files[0]?.name,
        market: data.market, platform: data.platform, budget: data.budget, supply: data.supply, stage: data.stage,
        opportunityId: data.product === opportunity?.name && data.market === opportunity.market ? opportunityId : null,
        sources: new FormData(form).getAll('sources'), requestId, save: live && form.elements.save.checked,
        costs: Object.fromEntries(settings.costFields.map(([id]) => [id, { value: data['cost-' + id], source: data['source-' + id] }]))
      };
      if (!input.product.trim() && !input.link && !input.imageName) {
        unsubscribe();
        showMessage(message, '请填写商品名称、链接或选择商品图片。');
        return;
      }
      button.disabled = true;
      report.replaceChildren();
      progress.parentElement.hidden = false;
      progress.replaceChildren();
      showMessage(message, '研究请求已提交。已执行节点会显示在下方。');
      K.emit('workflow:start', { runId: requestId });
      let completed = false;
      try {
        const study = await request('research', signal, input);
        if (signal.aborted) return;
        showTrace(progress, study.steps, study.report);
        renderReport(report, study);
        showMessage(message, study.saveError || (study.savedReportId ? '已生成并保存到研究历史。' : '已生成选品研究和下一步行动。'));
        if (study.savedReportId) await (await accountRefresh)?.();
        completed = true;
      } catch (error) {
        if (error.name !== 'AbortError') showMessage(message, error.message);
      } finally {
        unsubscribe();
        K.emit(completed ? 'workflow:done' : 'workflow:error', { runId: requestId });
        button.disabled = false;
      }
    }, { signal });
  }

  function addProjects(main) {
    const section = document.createElement('section');
    section.className = 'wb-card market-report-section market-projects';
    function draw() {
      const projects = storage().projects;
      if (!projects.length) {
        section.innerHTML = '<h2>本浏览器的验证任务</h2><p>可以从出海机会雷达或选品报告把下一步行动加入这里。</p>';
        return;
      }
      section.innerHTML = '<h2>本浏览器的验证任务</h2><p>任务状态存于当前浏览器。工作台的原有项目继续使用既有数据。</p>' +
        projects.map((project, index) => '<section class="market-project"><h3>' + esc(project.name) + ' <small>' + esc(project.market) + '</small></h3>' +
          project.tasks.map((task, taskIndex) => '<label class="market-project-task"><input type="checkbox" data-project-index="' + index +
            '" data-task-index="' + taskIndex + '"' + (task.completed ? ' checked' : '') + '><span><strong>' + esc(task.title) +
            '</strong><small>' + esc(task.done) + '</small></span></label>').join('') + '</section>').join('');
    }
    section.addEventListener('change', (event) => {
      const input = event.target;
      if (!input.matches('[data-project-index]')) return;
      const state = storage();
      const task = state.projects[input.dataset.projectIndex]?.tasks[input.dataset.taskIndex];
      if (!task) return;
      task.completed = input.checked;
      try { keep(state); }
      catch (error) { input.checked = !input.checked; }
    });
    draw();
    const heading = main.querySelector('.wb-page-head');
    if (heading) heading.after(section);
    else main.prepend(section);
  }

  function mount(host, page) {
    const controller = new AbortController();
    const { signal } = controller;
    host.innerHTML = '<div class="market-notice" role="status">正在读取数据源清单…</div>';
    const params = new URLSearchParams(location.search);
    const legacyResearch = page === 'research' && (params.has('product') || params.has('opportunity'));
    if (window.KanshanMarketReports && !legacyResearch && !params.has('market-legacy')) {
      request('report-settings', signal)
        .then((settings) => {
          if (!signal.aborted) return window.KanshanMarketReports.mount(host, page, settings, signal, request, esc);
        })
        .catch((error) => {
          if (!signal.aborted) showMessage(host, error.message);
        });
      return () => controller.abort();
    }
    request('sources', signal).then(async (settings) => {
      if (signal.aborted) return;
      if (page === 'radar') mountRadar(host, settings, signal);
      else await mountResearch(host, settings, signal);
      if (!signal.aborted) window.KanshanMarketTranslation?.mount(host, signal);
    }).catch((error) => {
      if (!signal.aborted) showMessage(host, error.message);
    });
    return () => controller.abort();
  }

  window.KanshanMarketWorkbench = { mount, addProjects };
})();
