'use strict';

const zhihu = require('./zhihu');
const tradehot = require('./tradehot');
const config = require('./config');
const ds = require('./ds-search');
const { rowsFor } = require('./market-samples');

const markets = { US: '美国', GB: '英国', DE: '德国', SG: '新加坡' };
const marketCodes = Object.fromEntries(Object.entries(markets).map(([code, label]) => [label, code]));
const clean = (value, limit = 500) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const marketCode = (value) => {
  const input = clean(value, 30);
  const code = (Object.hasOwn(marketCodes, input) ? marketCodes[input] : input).toUpperCase();
  return code === 'UK' ? 'GB' : code;
};

function publicURL(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch (error) { return null; }
}

function dateOrNull(value) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}

const builtin = [
  {
    id: 'zhihu', name: '知乎行业经验', group: '经验', status: () => zhihu.mode() === 'live' ? 'pending' : 'demo',
    async load({ query, market, category }) {
      if (!query) return { items: [], skipped: true, detail: '输入关键词后检索行业经验。' };
      const result = await zhihu.search(query, { market: markets[market] || market, category, limit: 12 });
      const items = result.items.map((item) => ({
        id: item.id, platform: '知乎', title: item.title, summary: item.excerpt,
        originalUrl: item.url, publishedAt: null, updatedAt: item.updated,
        market: marketCode(item.market), category: item.category, dataType: 'experience',
        evidenceType: 'experience', dataMode: result.mode === 'live' ? 'real' : 'sample',
        attribution: clean(item.author?.name, 80)
      }));
      const degraded = zhihu.mode() === 'live' && result.mode !== 'live';
      return { items, status: degraded ? 'failed' : result.mode === 'live' ? 'connected' : 'demo',
        detail: degraded ? '知乎请求失败。' : '' };
    }
  },
  {
    id: 'tradehot', name: 'tradehot 政策与商业情报', group: '政策', status: () => 'demo',
    async load() {
      const result = await tradehot.collect(false);
      return { items: result.items.slice(0, 48).map((item) => ({
        id: item.id, platform: item.source || 'tradehot', title: item.title, summary: item.summary,
        originalUrl: item.url, publishedAt: item.published_at_original, updatedAt: item.updated_at_original, market: marketCode(item.market),
        category: item.category, dataType: ['official', 'platform'].includes(item.source_tier) ? 'policy' : 'industry',
        evidenceType: 'market_fact', dataMode: 'sample'
      })), detail: '读取内置与 vendor 快照，条目须独立核验。' };
    }
  },
  ...[
    ['demo-domestic', '国内趋势演示', '经验'],
    ['demo-demand', '海外需求演示', '需求'],
    ['demo-commerce', '电商市场演示', '电商'],
    ['demo-supply', '供应链演示', '供应链']
  ].map(([id, name, group]) => ({
    id, name, group, status: () => 'demo', load: async () => ({ items: rowsFor(id) })
  }))
];

function zhihuOpenSearch(id, name, endpoint, dataType) {
  const secret = process.env.ZHIHU_ACCESS_SECRET;
  return {
    id, name, group: dataType === 'experience' ? '经验' : '公开资讯', status: () => 'pending',
    ...(secret && { async load({ query }) {
      if (!query) return { items: [], skipped: true, detail: '输入关键词后检索。' };
      const params = { Query: query };
      if (endpoint === 'zhihu_search') params.Count = '10';
      const url = zhihu.contentSearchURL(endpoint, params);
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000), headers: zhihu.openPlatformHeaders(secret) });
      if (!response.ok) throw new Error('Zhihu request failed');
      const result = await response.json();
      const failure = zhihu.officialFailure(result);
      if (failure || !Array.isArray(result.Data?.Items)) throw new Error(failure || 'Zhihu response invalid');
      return { status: 'connected', items: result.Data.Items.slice(0, 10).map((row) => {
        const link = publicURL(row.Url);
        const edited = Number(row.EditTime);
        return {
          id: String(row.ContentID || ''), platform: dataType === 'experience' ? '知乎' : link && new URL(link).hostname,
          title: String(row.Title || '').replace(/<\/?em>/gi, ''), summary: String(row.ContentText || '').replace(/<\/?em>/gi, ''),
          originalUrl: link, updatedAt: edited > 0 ? new Date(edited * 1000).toJSON() : null,
          dataType, evidenceType: dataType === 'experience' ? 'experience' : 'search_result',
          dataMode: 'real', attribution: row.AuthorName
        };
      }) };
    } })
  };
}

const publicTradehot = {
  id: 'tradehot', name: 'tradehot 公开政策与贸易资讯', group: '政策',
  status: () => config.tradehot.rssEnabled ? 'pending' : 'disabled',
  ...(config.tradehot.rssEnabled && { async load({ market }) {
    const result = await tradehot.collect(true, { liveOnly: true });
    const available = result.rssSources.some((source) => source.live);
    const failed = result.rssSources.filter((source) => source.error).length;
    return {
      status: available ? 'connected' : 'failed',
      detail: available ? '公开信息已读取。' + (failed ? '部分订阅源读取失败。' : '') : '公开订阅源暂未返回可用响应。',
      items: result.items.filter((item) => !market || marketCode(item.market) === market ||
        (market === 'DE' && marketCode(item.market) === 'EU')).slice(0, 24).map((item) => ({
        id: item.id, platform: item.source, title: item.title, summary: item.summary,
        originalUrl: item.url, publishedAt: item.published_at_original, updatedAt: item.updated_at_original, market: marketCode(item.market),
        category: item.category, dataType: item.source_tier === 'official' ? 'policy' : 'industry',
        evidenceType: item.source_tier === 'official' ? 'official_notice' : 'search_result', dataMode: 'real'
      }))
    };
  } })
};

/* DeepSeek 实时搜索：雷达与选品的公开资讯来源。
 * 之前这一层的知乎 / Google / Trends 全部「未配置」，选品研究只剩 tradehot 一路有数据；
 * 接上 DS 后即使没有任何第三方订阅凭据，也能拿到带原文链接的当日结果。 */
const deepseekSource = {
  id: 'deepseek', name: 'DeepSeek 实时搜索', group: '公开资讯',
  status: () => ds.enabled() ? 'pending' : 'disabled',
  ...(ds.enabled() && { async load({ query, market, category }) {
    const q = clean(query, 64);
    if (!q) return { items: [], skipped: true, detail: '输入关键词后检索。' };
    const label = markets[market] || market || '';
    // 一条中文（选品/需求口吻）+ 一条英文（法规/准入口吻），覆盖两类证据
    const queries = [
      [q, label, '市场 需求 竞争', '2026'].filter(Boolean).join(' '),
      [q, label, 'regulation import compliance', '2026'].filter(Boolean).join(' ')
    ];
    const results = await Promise.all(queries.map((text) => ds.search(text, { count: 6, purpose: 'market' }).catch((error) => ({ error: error }))));
    const failed = results.filter((r) => r.error).length;
    const items = results.flatMap((r) => (r.results || [])).map((row) => ({
      id: row.url, platform: row.site_name || row.host, title: row.title,
      summary: row.summary || row.snippet, originalUrl: row.url,
      publishedAt: row.date, updatedAt: null, market,
      category, dataType: 'web_signal',
      evidenceType: row.authority >= 3 ? 'market_fact' : 'search_result',
      dataMode: 'real', attribution: row.site_name || null
    }));
    const seen = new Set();
    return {
      status: failed && !items.length ? 'failed' : 'connected',
      detail: items.length ? 'DeepSeek 实时检索 ' + queries.length + ' 条查询。' + (failed ? ' 其中 ' + failed + ' 条未返回。' : '') : '未检索到可用结果。',
      items: items.filter((item) => !seen.has(item.id) && seen.add(item.id))
    };
  } })
};

const deferred = [  ['domestic', '国内行业报告与产业带', '经验', 'unavailable'],
  ['google-search', 'Google Search', '需求'], ['google-trends', 'Google Trends', '需求'],
  ['reddit', 'Reddit', '需求'], ['youtube', 'YouTube', '需求'], ['instagram', 'Instagram', '需求'],
  ['tiktok-creative', 'TikTok Creative Center', '电商', 'unavailable'], ['tiktok-shop', 'TikTok Shop API', '电商'],
  ['amazon', 'Amazon', '电商'], ['shopee', 'Shopee', '电商'], ['lazada', 'Lazada', '电商'],
  ['aliexpress', 'AliExpress', '电商', 'unavailable'], ['ebay', 'eBay', '电商', 'unavailable'], ['etsy', 'Etsy', '电商', 'unavailable'],
  ['1688', '1688', '供应链'], ['logistics', '物流报价与平台费用', '供应链', 'unavailable'],
  ['kalodata', 'Kalodata', '商业数据', 'unavailable'], ['fastmoss', 'FastMoss', '商业数据', 'unavailable'],
  ['similarweb', 'Similarweb', '商业数据'], ['meta-ads', 'Meta Ad Library', '商业数据']
].map(([id, name, group, status]) => ({ id, name, group, status: () => status || 'pending' }));

function normalize(adapter, item, index, fetchedAt) {
  const modes = ['real', 'sample', 'mock'];
  return {
    id: adapter.id + ':' + (clean(item.id, 120) || index),
    adapter: adapter.id, platform: clean(item.platform, 100) || adapter.name,
    title: clean(item.title, 240), originalUrl: publicURL(item.originalUrl),
    publishedAt: dateOrNull(item.publishedAt), updatedAt: dateOrNull(item.updatedAt), fetchedAt,
    market: marketCode(item.market) || null, category: clean(item.category, 80) || null,
    dataType: clean(item.dataType, 40), summary: clean(item.summary, 650),
    evidenceType: clean(item.evidenceType, 40), dataMode: modes.includes(item.dataMode) ? item.dataMode : 'sample',
    attribution: clean(item.attribution, 80) || null, scenarioId: clean(item.scenarioId, 80) || null,
    stance: item.stance === 'counter' ? 'counter' : 'support'
  };
}

function registry({ mode = 'demo', adapters, disabled = [], timeout = 11000 } = {}) {
  const live = mode === 'live';
  adapters ||= live ? [
    // 知乎在前：产品定位是「以知乎自身搜索为主」，外部检索只做补充。
    // 未配置 ZHIHU_ACCESS_SECRET 时这两个适配器没有 load，会在来源列表里显示「待授权」。
    process.env.ZHIHU_ACCESS_SECRET || zhihu.mode() !== 'live'
      ? zhihuOpenSearch('zhihu', '知乎行业经验', 'zhihu_search', 'experience') : builtin[0],
    zhihuOpenSearch('zhihu-global', '知乎全网搜索', 'global_search', 'web_signal'),
    deepseekSource,
    publicTradehot,
    ...deferred
  ] : [...builtin, ...deferred];
  const snapshots = new Map();

  function describe(adapter, selected) {
    const enabled = !disabled.includes(adapter.id);
    const snapshot = snapshots.get(adapter.id) || {};
    return {
      id: adapter.id, name: adapter.name, group: adapter.group, available: Boolean(adapter.load) && enabled,
      status: enabled ? snapshot.status || adapter.status() : 'disabled',
      selected: selected ? enabled && selected.includes(adapter.id) : enabled && Boolean(adapter.load),
      lastUpdatedAt: snapshot.lastUpdatedAt || null,
      detail: snapshot.detail || ''
    };
  }

  async function collect(context = {}, onSource = () => {}) {
    const requested = Array.isArray(context.sources) ? context.sources : adapters.filter((adapter) => adapter.load).map((adapter) => adapter.id);
    const rows = await Promise.all(adapters.map(async (adapter) => {
      const view = describe(adapter, requested);
      if (!view.available || !view.selected) return { source: view, items: [] };
      let timer;
      onSource({ ...view, execution: 'running', count: 0 });
      try {
        const response = await Promise.race([
          Promise.resolve().then(() => adapter.load({ ...context, query: context.queries?.[adapter.id] ?? context.query })),
          new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeout); })
        ]);
        const fetchedAt = new Date().toISOString();
        const items = (response.items || []).map((item, index) => normalize(adapter, item, index, fetchedAt))
          .filter((item) => item.title && (!live || (item.dataMode === 'real' && item.originalUrl)));
        snapshots.set(adapter.id, {
          status: response.skipped ? view.status : response.status || adapter.status(), lastUpdatedAt: items.length ? fetchedAt : snapshots.get(adapter.id)?.lastUpdatedAt || null,
          detail: response.detail || ''
        });
        const source = { ...describe(adapter, requested), execution: response.skipped ? 'skipped' : response.status === 'failed' ? 'failed' : 'done', count: items.length };
        onSource(source);
        return { source, items };
      } catch (error) {
        snapshots.set(adapter.id, { status: 'failed', lastUpdatedAt: snapshots.get(adapter.id)?.lastUpdatedAt || null,
          detail: error.message === 'timeout' ? '本次读取超时。' : '本次读取失败。' });
        const source = { ...describe(adapter, requested), execution: 'failed', count: 0 };
        onSource(source);
        return { source, items: [] };
      } finally {
        clearTimeout(timer);
      }
    }));
    return { sources: rows.map((row) => row.source), items: rows.flatMap((row) => row.items) };
  }
  return { list: () => adapters.map((adapter) => describe(adapter)), collect };
}

module.exports = { registry, clean, markets, marketCode, publicURL };
