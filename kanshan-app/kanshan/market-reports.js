(function () {
  'use strict';

  const sourceStatus = {
    ok: 'Kalodata · TikTok Shop 美国站 · 近 7 天',
    unconfigured: 'Kalodata 尚未配置',
    unmapped: 'Kalodata 未匹配到该类目',
    empty: 'Kalodata 暂无符合条件的榜单',
    failed: 'Kalodata 本次读取失败'
  };
  const hotStatus = { ok: '已读取知乎热榜', unconfigured: '知乎热榜待配置', failed: '知乎热榜暂不可用' };
  const labels = {
    grounded: 'Gemini 联网报告',
    unverified: 'Gemini 报告 · 本次缺少可核验的网页引用',
    preview: '示例报告'
  };

  const integer = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
  const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const chartMetrics = {
    revenue: { label: '销售额', format: dollars.format },
    units: { label: '销量', format: (value) => integer.format(value) + ' 件' }
  };

  function mount(host, page, settings, signal, request, esc) {
    function safeURL(value) {
      try {
        const url = new URL(value, 'https://www.google.com');
        return /^https?:$/.test(url.protocol) ? url.href : '';
      } catch { return ''; }
    }

    function renderBlock(block, cards = false) {
      const text = block.text;
      const citations = block.citations.filter((item) => Number.isInteger(item.end) && item.end >= 0 &&
        item.end <= text.length && typeof item.url === 'string' && /^https?:\/\//i.test(item.url) && safeURL(item.url))
        .sort((a, b) => a.end - b.end);
      let offset = 0;
      const sections = [[]];
      for (const line of text.split('\n')) {
        const start = offset;
        const end = start + line.length;
        offset = end + 1;
        const heading = /^(?:#{1,4}\s+|\*\*(?=.+\*\*$))/.exec(line);
        let position = start + (heading ? heading[0].length : 0);
        const pieces = [];
        for (const item of citations.filter((citation) => citation.end >= position && citation.end <= end)) {
          pieces.push(esc(text.slice(position, item.end)));
          pieces.push(' <a class="market-citation" target="_blank" rel="noopener noreferrer" href="' +
            esc(safeURL(item.url)) + '">' + esc(item.title || new URL(item.url).hostname) + '</a>');
          position = item.end;
        }
        pieces.push(esc(text.slice(position, end)).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'));
        if (!line.trim() && pieces.length === 1) continue;
        if (cards && heading && sections.at(-1).length) sections.push([]);
        sections.at(-1).push(heading ? '<h3>' + pieces.join('').replace(/\*\*$/, '') + '</h3>' : '<p>' + pieces.join('') + '</p>');
      }
      return sections.filter((section) => section.length).map((section) => cards
        ? '<section class="market-brief-card">' + section.join('') + '</section>'
        : section.join('')).join('');
    }

    function searchSuggestions(suggestions = []) {
      const seen = new Set();
      const links = [];
      for (const html of suggestions) {
        const template = document.createElement('template');
        template.innerHTML = html;
        for (const link of template.content.querySelectorAll('a[href]')) {
          const href = safeURL(link.getAttribute('href'));
          if (!href || seen.has(href) || links.length >= 5) continue;
          seen.add(href);
          links.push('<a target="_blank" rel="noopener noreferrer" href="' + esc(href) + '">' +
            esc(link.textContent.trim() || 'Google 搜索') + '</a>');
        }
      }
      return links.length ? '<div class="market-report-suggestions"><strong>Google 搜索建议</strong>' + links.join('') + '</div>' : '';
    }

    function commerceData(data) {
      if (!data.products.length) return '';
      return '<details class="market-report-data"><summary>查看 Kalodata 榜单数据 · ' + data.products.length +
        ' 条</summary><p>' + esc(data.categories.map((item) => item.name).join('、') || '全类目') + ' · 查询于 ' +
        esc(new Date(data.fetchedAt).toLocaleString('zh-CN')) +
        '</p><div class="market-report-table"><table><thead><tr><th scope="col">商品</th><th scope="col">销量</th>' +
        '<th scope="col">销售额</th><th scope="col">单位价格</th></tr></thead><tbody>' + data.products.map((item) =>
          '<tr><td>' + esc(item.name) + '</td><td>' + (item.units == null ? '—' : integer.format(item.units)) +
          '</td><td>' + (item.revenue == null ? '—' : dollars.format(item.revenue)) + '</td><td>' +
          (item.price == null ? '—' : dollars.format(item.price)) + '</td></tr>').join('') +
        '</tbody></table></div></details>';
    }

    function metricRows(products, metric) {
      return products.filter((item) => Number.isFinite(item[metric]) && item[metric] >= 0);
    }

    function chartRows(products, metric) {
      const rows = metricRows(products, metric).sort((a, b) => b[metric] - a[metric]).slice(0, 6);
      if (!rows.length) return '<p class="market-report-meta">榜单暂未返回' + chartMetrics[metric].label + '数据。</p>';
      const max = rows[0][metric];
      return '<ol class="market-bars">' + rows.map((item, index) => {
        const width = max ? 100 * item[metric] / max : 0;
        return '<li><div class="market-bar-label"><span class="market-bar-rank">' + (index + 1) +
          '</span><span class="market-bar-name" title="' + esc(item.name) + '">' + esc(item.name) +
          '</span><strong>' + esc(chartMetrics[metric].format(item[metric])) +
          '</strong></div><div class="market-bar-track" aria-hidden="true"><span style="width:' +
          width.toFixed(2) + '%"></span></div></li>';
      }).join('') + '</ol>';
    }

    function commerceBoard(data) {
      const { products } = data;
      const metrics = Object.entries(chartMetrics);
      const totals = metrics.map(([key, metric]) => {
        const rows = metricRows(products, key);
        const value = rows.reduce((sum, item) => sum + item[key], 0);
        return '<div><dt>样本' + metric.label + '合计</dt><dd>' + (rows.length ? esc(metric.format(value)) : '—') +
          '</dd>' + (rows.length < products.length ? '<span>' + rows.length + ' 款有数据</span>' : '') + '</div>';
      }).join('');
      const heading = '<section class="market-dashboard" aria-labelledby="market-dashboard-title"><div class="market-dashboard-title">' +
        '<h3 id="market-dashboard-title">TikTok Shop 商品榜单</h3><p>Kalodata · 美国站 · 近 7 天</p></div>';
      if (!products.length) return heading + '<p class="market-board-empty">' + esc(sourceStatus[data.status]) + '</p></section>';

      const initial = metricRows(products, 'revenue').length ? 'revenue' : 'units';
      return heading + '<dl class="market-kpis"><div><dt>榜单样本</dt><dd>' + products.length +
        ' 款</dd></div>' + totals + '</dl><div class="market-chart"><div class="market-chart-head"><h4>样本排名 · 前 6</h4>' +
        '<div class="market-chart-switch" role="group" aria-label="榜单指标">' + metrics.map(([key, metric]) =>
          '<button type="button" data-chart-metric="' + key + '" aria-pressed="' + (key === initial) + '">' +
          esc(metric.label) + '</button>').join('') + '</div></div><div class="market-chart-plot" data-chart-plot data-metric="' +
        initial + '" aria-live="polite">' + chartRows(products, initial) + '</div></div>' + commerceData(data) + '</section>';
    }

    function bindChart(output, products) {
      const plot = output.querySelector('[data-chart-plot]');
      if (!plot) return;
      const buttons = Array.from(output.querySelectorAll('[data-chart-metric]'));
      for (const button of buttons) {
        button.addEventListener('click', () => {
          const metric = button.dataset.chartMetric;
          if (metric === plot.dataset.metric) return;
          buttons.forEach((entry) => entry.setAttribute('aria-pressed', String(entry === button)));
          plot.dataset.metric = metric;
          plot.innerHTML = chartRows(products, metric);
        });
      }
    }

    function reportView(report) {
      const radar = page === 'radar';
      const title = radar ? '出海机会日报' : report.category + '选品报告';
      const meta = [report.date, labels[report.mode], radar ? '' : sourceStatus[report.data.status],
        hotStatus[report.zhihuStatus], report.budget ? '试样预算 ' + report.budget.toLocaleString('en-US') + ' USD' : '']
        .filter(Boolean).map(esc).join(' · ');
      return '<article class="wb-card market-report-paper' + (radar ? ' market-daily-paper' : '') +
        '"><header><h2 tabindex="-1">' + esc(title) + '</h2><p class="market-report-meta">' + meta + '</p></header>' +
        (radar ? commerceBoard(report.data) : '') +
        (report.warning ? '<p class="market-report-warning">' + esc(report.warning) + '</p>' : '') +
        '<div class="market-report-prose' + (radar ? ' market-brief-grid' : '') + '">' +
        report.blocks.map((block) => renderBlock(block, radar)).join('') + '</div>' +
        searchSuggestions(report.suggestions) + (radar ? '' : commerceData(report.data)) + '</article>';
    }

    if (page === 'radar') {
      host.innerHTML = '<div class="market-report-output" aria-live="polite"><p class="market-notice">正在生成今日出海日报…</p></div>';
      const output = host.querySelector('.market-report-output');
      async function load() {
        output.innerHTML = '<p class="market-notice">正在生成今日出海日报…</p>';
        try {
          const report = await request('daily-report', signal, {});
          if (signal.aborted) return;
          output.innerHTML = reportView(report);
          bindChart(output, report.data.products);
        } catch (error) {
          if (signal.aborted) return;
          output.innerHTML = '<p class="market-notice">' + esc(error.message) +
            '</p><button type="button" class="wb-button wb-button-primary">重试</button>';
          output.querySelector('button').addEventListener('click', load, { once: true });
        }
      }
      return load();
    }

    const examples = [
      { category: 'home', budget: 500, title: '500 美元测家居收纳', focus: '小体积、容易拍使用前后对比的家居收纳用品' },
      { category: 'beauty', budget: 800, title: '800 美元测美妆工具', focus: '便于短视频展示的非液体美妆工具' },
      { category: 'family', budget: 600, title: '600 美元测宠物日用', focus: '小体积、适合用场景对比验证的宠物用品' }
    ];
    host.innerHTML = '<form class="wb-card market-report-form"><h2>生成选品报告</h2>' +
      '<p class="market-report-meta">' + (settings.geminiConfigured && settings.kalodataConfigured ?
        'Gemini 与 Kalodata 已配置' : '可先查看示例报告 · ' +
        (settings.geminiConfigured ? '' : 'Gemini 待配置') +
        (!settings.geminiConfigured && !settings.kalodataConfigured ? ' · ' : '') +
        (settings.kalodataConfigured ? '' : 'Kalodata 待配置')) + '</p>' +
      '<fieldset><legend>商品类目</legend><div class="market-choose-category">' + settings.categories.map(([id, label]) =>
        '<label><input type="radio" name="category" value="' + esc(id) + '" required><span>' + esc(label) + '</span></label>').join('') +
      '</div></fieldset><div class="market-report-fields">' +
      '<label>目标市场<select class="wb-select" name="market"><option value="US">美国</option></select></label>' +
      '<label>经营平台<select class="wb-select" name="platform"><option>TikTok Shop</option></select></label>' +
      '<label>试样预算（USD）<input class="wb-input" type="number" name="budget" min="0.01" max="1000000" step="0.01" required placeholder="例如 500"></label>' +
      '</div><label class="market-report-focus">关注点（可选）<input class="wb-input" name="focus" maxlength="160" placeholder="例如 体积小、容易拍短视频"></label>' +
      '<div class="market-report-examples"><span>试试这些问题</span>' + examples.map((item, index) =>
        '<button type="button" class="wb-button wb-button-ghost" data-example="' + index + '">' + esc(item.title) + '</button>').join('') +
      '</div><button class="wb-button wb-button-primary" type="submit">生成选品报告</button></form>' +
      '<div class="market-report-output"><p class="market-report-status" role="status"></p><div data-selection-output></div></div>';
    const form = host.querySelector('form');
    const output = host.querySelector('[data-selection-output]');
    const status = host.querySelector('[role="status"]');
    const submit = form.querySelector('[type="submit"]');
    form.querySelectorAll('[data-example]').forEach((button) => button.addEventListener('click', () => {
      const example = examples[Number(button.dataset.example)];
      form.elements.category.value = example.category;
      form.elements.budget.value = example.budget;
      form.elements.focus.value = example.focus;
    }));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      const input = Object.fromEntries(new FormData(form));
      input.budget = Number(input.budget);
      submit.disabled = true;
      status.textContent = '正在查询商品数据并整理报告…';
      output.innerHTML = '';
      try {
        const report = await request('selection-report', signal, input);
        if (signal.aborted) return;
        output.innerHTML = reportView(report);
        status.textContent = '选品报告已生成';
        output.querySelector('h2').focus();
      } catch (error) {
        if (!signal.aborted) status.textContent = error.message;
      } finally {
        submit.disabled = false;
      }
    });
  }

  window.KanshanMarketReports = { mount };
})();
