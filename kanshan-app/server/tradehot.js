/* tradehot-skill 适配层（开源项目整合）
 * ---------------------------------------------------------------------
 * 上游：https://github.com/chnjames/tradehot-skill（Python 标准库实现的情报管线）
 * 这里做两件事：
 *   1. 复用上游的 item schema / sources 配置 / 9 类报告类型契约，用 Node 实现同构管线，
 *      让浏览器端不需要 Python 也能跑；
 *   2. 若本地存在 TRADEHOT_VENDOR_DIR（默认 vendor/tradehot-skill），优先读取它的
 *      sources/*.json 知识库，并可调用其 run_pipeline.py 生成官方 Markdown 报告。
 * 报告输出一律保留来源、时间与置信度，高风险事项提示复核官方原文。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFile, spawnSync } = require('child_process');
const config = require('./config');
const adapter = require('./vendor-adapter');
const liveSearch = require('./tradehot-live');
const ds = require('./ds-search');

const DATA_DIR = path.join(config.root, 'data', 'tradehot');

const REPORT_TYPES = ['daily', 'weekly', 'platform', 'market', 'hs', 'risk', 'opportunity', 'tariff', 'calendar'];

const TIER_WEIGHT = { official: 18, platform: 16, industry: 10, industry_media: 8, media: 6 };
const RISK_WEIGHT = { high: 16, medium: 9, low: 3 };

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}

/* 上游仓库目录（可选）：存在则优先使用其数据 */
function vendorDir() {
  return config.tradehot.vendorDir;
}

function vendorSources() {
  const dir = path.join(vendorDir(), 'sources');
  if (!fs.existsSync(dir)) return null;
  return dir;
}

/* 上游原始数据（未归一化），供适配层使用 */
function vendorRaw() {
  const dir = vendorSources();
  if (!dir) return null;
  return {
    user_config: readJSON(path.join(dir, 'user_config.json'), null),
    tariff_reference: readJSON(path.join(dir, 'tariff_reference.json'), null),
    trade_calendar: readJSON(path.join(dir, 'trade_calendar.json'), null),
    rss_sources: readJSON(path.join(dir, 'rss_sources.json'), null)
  };
}

/* 内置数据（始终存在，作为兜底） */
function builtin(name) {
  return readJSON(path.join(DATA_DIR, name), null);
}

/* 合并：上游归一化后的数据 + 内置数据（按业务主键去重）
 * key 可以是字段名，也可以是 (row) => string 的取值函数 */
function mergeById(primary, secondary, key) {
  const keyOf = typeof key === 'function' ? key : function (row) { return row[key]; };
  const out = [];
  const seen = new Set();
  (primary || []).forEach(function (row) {
    const k = String(keyOf(row));
    if (seen.has(k)) return;
    seen.add(k);
    out.push(row);
  });
  (secondary || []).forEach(function (row) {
    const k = String(keyOf(row));
    if (seen.has(k)) return;
    seen.add(k);
    out.push(row);
  });
  return out;
}

/* 关税条目的业务主键：品类 + HS + 市场 */
function tariffKey(t) {
  return [t.category || '', t.hs_code || '', t.market || ''].join('|');
}

/* 日历事件主键：日期 + 标题 */
function calendarKey(e) {
  return [e.date || '', e.title || ''].join('|');
}

/* 偏好配置：上游优先，缺失字段用内置补齐 */
function loadUserConfig() {
  const builtinCfg = builtin('user_config.json') || {};
  const raw = vendorRaw();
  const up = raw ? adapter.normalizeUserConfig(raw.user_config) : null;
  if (!up) return builtinCfg;
  return {
    markets: up.markets.length ? up.markets : (builtinCfg.markets || []),
    platforms: up.platforms.length ? up.platforms : (builtinCfg.platforms || []),
    categories: up.categories.length ? up.categories : (builtinCfg.categories || []),
    hs_codes: up.hs_codes.length ? up.hs_codes : (builtinCfg.hs_codes || []),
    window_days: up.window_days || builtinCfg.window_days || 14,
    risk_alert: up.risk_alert !== undefined ? up.risk_alert : builtinCfg.risk_alert !== false,
    brief_time: up.brief_time || builtinCfg.brief_time || '09:00'
  };
}

/* 关税参考：上游归一化 + 内置条目合并 */
function loadTariffRef() {
  const builtinRef = builtin('tariff_reference.json') || { items: [] };
  const raw = vendorRaw();
  const up = raw ? adapter.normalizeTariff(raw.tariff_reference) : null;
  if (!up) return builtinRef;
  const items = mergeById(up.items, builtinRef.items || [], tariffKey);
  items.forEach(function (item, i) {
    item.id = 'tariff_' + i;
    // 品类转中文口径，才能与内置条目、compose.detectCategory 对得上
    item.category = adapter.categoryLabel(item.category);
  });
  return { items: items, reference_date: up.reference_date || builtinRef.reference_date || null };
}

/* 外贸日历：上游归一化 + 内置事件合并 */
function loadCalendar() {
  const builtinCal = builtin('trade_calendar.json') || { events: [] };
  const raw = vendorRaw();
  const up = raw ? adapter.normalizeCalendar(raw.trade_calendar) : null;
  if (!up) return builtinCal;
  const events = mergeById(up.events, builtinCal.events || [], calendarKey);
  return { events: events, seasonal_demand_curves: up.seasonal_demand_curves || [] };
}

/* RSS 源：上游 http 源 + 内置源合并；上游本地文件源标记为 local */
function loadRssConfig() {
  const builtinRss = builtin('rss_sources.json') || { sources: [] };
  const raw = vendorRaw();
  const up = raw ? adapter.normalizeRss(raw.rss_sources) : null;
  if (!up) return builtinRss;
  const sources = [];
  const seen = new Set();
  up.sources.forEach(function (s) { if (!seen.has(s.id)) { seen.add(s.id); sources.push(s); } });
  (builtinRss.sources || []).forEach(function (s) { if (!seen.has(s.id)) { seen.add(s.id); sources.push(s); } });
  return { sources: sources };
}

/* 上游独有知识库 → 标准情报条目 */
function vendorKnowledgeItems() {
  const dir = vendorSources();
  if (!dir) return [];
  return adapter.toItems(adapter.loadKnowledge(vendorDir()));
}

const bundled = readJSON(path.join(DATA_DIR, 'items.json'), { items: [] });
const userConfig = loadUserConfig();
const rssConfig = loadRssConfig();
const tariffRef = loadTariffRef();
const calendar = loadCalendar();

/* ---------------- RSS 抓取（可选，失败即跳过） ---------------- */
function stripTags(text) {
  return String(text || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sourceDate(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}

function parseFeed(xml, source) {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || [];
  return blocks.slice(0, 20).map(function (block, i) {
    const pick = function (tag) {
      const m = block.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i'));
      return m ? stripTags(m[1]) : '';
    };
    const link = pick('link') || (block.match(/<link[^>]+href="([^"]+)"/i) || [])[1] || '';
    return {
      id: 'rss_' + source.id + '_' + i,
      title: pick('title'),
      summary: pick('description') || pick('summary') || pick('content'),
      url: link,
      source: source.name,
      source_tier: source.source_tier || 'industry_media',
      platform: '',
      market: source.market || '',
      category: '',
      hs_code: '',
      published_at_original: sourceDate(pick('pubDate') || pick('published')),
      updated_at_original: sourceDate(pick('updated')),
      risk: 'medium',
      confidence: 'low'
    };
  }).filter(function (item) { return item.title; });
}

/* JSON API 源解析器：把各家的返回结构归一到标准 item */
const JSON_PARSERS = {
  /* U.S. Federal Register：{ results: [{title, abstract, html_url, publication_date, type, agencies:[{name}]}] } */
  federal_register: function (payload, source) {
    const rows = (payload && payload.results) || [];
    return rows.map(function (r, i) {
      const agencies = (r.agencies || []).map(function (a) { return a.name; }).join('、');
      return {
        id: 'rss_' + source.id + '_' + (r.document_number || i),
        title: r.title || '',
        summary: [r.abstract, agencies ? '主管机构：' + agencies : '', r.type ? '文件类型：' + r.type : ''].filter(Boolean).join(' '),
        url: r.html_url || r.pdf_url || '',
        source: source.name,
        source_tier: source.source_tier || 'official',
        platform: '',
        market: source.market || '',
        category: '合规',
        hs_code: '',
        published_at_original: sourceDate(r.publication_date),
        risk: 'medium',
        confidence: 'high'
      };
    }).filter(function (item) { return item.title; });
  },

  /* 通用结构：{ results|items|data: [{title,name,headline,summary,excerpt,url,link,published_date}] } */
  generic_json: function (payload, source) {
    let rows = payload;
    if (payload && !Array.isArray(payload)) {
      if (Array.isArray(payload.results)) rows = payload.results;
      else if (Array.isArray(payload.items)) rows = payload.items;
      else if (Array.isArray(payload.data)) rows = payload.data;
      else rows = [];
    }
    return (rows || []).map(function (r, i) {
      const title = r.title || r.name || r.headline || '';
      return {
        id: 'rss_' + source.id + '_' + (r.id || i),
        title: title,
        summary: r.summary || r.excerpt || r.description || r.abstract || '',
        url: r.url || r.link || r.html_url || '',
        source: source.name,
        source_tier: source.source_tier || 'industry_media',
        platform: r.platform || '',
        market: r.market || source.market || '',
        category: r.category || '',
        hs_code: r.hs_code || '',
        published_at_original: sourceDate(r.published_date || r.date || r.publishedAt),
        risk: r.risk || 'medium',
        confidence: r.confidence || 'low'
      };
    }).filter(function (item) { return item.title; });
  }
};

/* 本地文件源（上游仓库 examples/rss_feed_sample.xml 之类）：直接读本地文件 */
function fetchLocalFeed(source) {
  try {
    const base = source.baseDir || path.join(vendorDir(), 'sources');
    const file = path.resolve(base, source.url);
    if (!file.startsWith(path.resolve(vendorDir())) && !file.startsWith(path.resolve(DATA_DIR))) {
      return { source: source.id, items: [], error: '本地源路径越界' };
    }
    if (!fs.existsSync(file)) return { source: source.id, items: [], error: '本地源文件不存在：' + source.url };
    const xml = fs.readFileSync(file, 'utf8');
    return { source: source.id, items: parseFeed(xml, source) };
  } catch (error) {
    return { source: source.id, items: [], error: error.message };
  }
}

async function fetchRss() {
  if (!config.tradehot.rssEnabled) return { items: [], sources: [] };
  const sources = (rssConfig.sources || []).filter(function (s) { return s.enabled !== false; });
  const results = await Promise.all(sources.map(async function (source) {
    // 本地文件源
    if (source.local || !/^https?:/i.test(source.url)) return fetchLocalFeed(source);

    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, config.tradehot.timeout);
    try {
      const res = await fetch(source.url, { signal: controller.signal, headers: { 'User-Agent': 'kanshan-tradehot/1.0 (+https://github.com/chnjames/tradehot-skill)' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const body = await res.text();

      // JSON 源
      if (source.format === 'json' || /^application\/json/i.test(res.headers.get('content-type') || '')) {
        let payload = null;
        try { payload = JSON.parse(body); } catch (e) { throw new Error('JSON 解析失败'); }
        const parser = JSON_PARSERS[source.parser] || JSON_PARSERS.generic_json;
        return { source: source.id, items: parser(payload, source), live: true };
      }

      // XML 源
      return { source: source.id, items: parseFeed(body, source), live: true };
    } catch (error) {
      return { source: source.id, items: [], error: error.message };
    } finally {
      clearTimeout(timer);
    }
  }));
  return {
    items: results.flatMap(function (result) {
      return result.items.map(function (item) { return { ...item, data_mode: result.live ? 'real' : 'sample' }; });
    }),
    sources: results.map(function (r) { return { id: r.source, count: r.items.length, live: r.live === true, error: r.error || null }; })
  };
}

/* ---------------- 标准化 / 去重 / 打分 ---------------- */
function daysAgo(date) {
  const t = Date.parse(date);
  if (!Number.isFinite(t)) return 30;
  return Math.max(0, Math.round((Date.now() - t) / 86400000));
}

function normTitle(title) {
  return String(title || '').toLowerCase().replace(/[\s\p{P}]/gu, '').slice(0, 40);
}

function normalize(item) {
  const out = {
    id: item.id || 'th_' + Math.random().toString(36).slice(2, 8),
    title: String(item.title || '').trim(),
    summary: String(item.summary || '').trim(),
    url: item.url || '',
    source: item.source || '未标注来源',
    source_tier: item.source_tier || 'media',
    data_mode: item.data_mode === 'real' ? 'real' : 'sample',
    platform: item.platform || '',
    market: item.market || '',
    // 品类统一成中文口径（上游英文品类在这里转换，内置条目本来就是中文）
    category: adapter.categoryLabel(item.category),
    hs_code: item.hs_code || '',
    published_date: (item.published_date || item.published_at_original || item.updated_at_original || new Date().toISOString()).slice(0, 10),
    published_at_original: item.published_at_original || sourceDate(item.published_date),
    updated_at_original: item.updated_at_original || null,
    risk: item.risk || 'medium',
    confidence: item.confidence || 'low'
  };
  // 实时检索条目额外带检索元信息与「从摘要里抠出来的日期」，透传给上层卡片
  if (item.ds) out.ds = item.ds;
  if (item.event_date_guess) out.event_date_guess = item.event_date_guess;
  if (item.date_estimated) out.date_estimated = true;
  return out;
}

function hotScore(item, prefs) {
  const fresh = Math.max(0, 30 - daysAgo(item.published_date) * 2);
  const tier = TIER_WEIGHT[item.source_tier] || 6;
  const risk = RISK_WEIGHT[item.risk] || 6;

  // 偏好侧与条目侧都归一到「市场代码 / 品类代码」再比较，
  // 这样上游的英文品类（pet products）与内置的中文品类（宠物用品）能互相命中。
  const prefMarkets = (prefs.markets || []).map(function (m) { return adapter.marketCode(m); });
  const prefPlatforms = (prefs.platforms || []).map(function (p) { return String(p).toLowerCase(); });
  const prefCategories = (prefs.categories || []).map(function (c) { return adapter.categoryCode(c); });
  const prefHs = (prefs.hs_codes || []).map(function (h) { return String(h); });

  const itemMarket = adapter.marketCode(item.market);
  const itemCategory = adapter.categoryCode(item.category);
  const itemPlatform = String(item.platform || '').toLowerCase();

  const interest = (prefMarkets.indexOf(itemMarket) >= 0 ? 8 : 0)
    + (prefPlatforms.indexOf(itemPlatform) >= 0 ? 8 : 0)
    + (prefCategories.indexOf(itemCategory) >= 0 ? 6 : 0)
    + (prefHs.some(function (h) { return h && (item.hs_code || '').indexOf(h) >= 0; }) ? 5 : 0);
  const confidence = item.confidence === 'high' ? 6 : item.confidence === 'medium' ? 3 : 0;
  return Math.min(99, Math.round(fresh + tier + risk + interest + confidence));
}

function dedupe(items) {
  const seen = new Map();
  items.forEach(function (item) {
    const key = normTitle(item.title);
    const existed = seen.get(key);
    if (!existed || hotScore(item, userConfig) > hotScore(existed, userConfig)) seen.set(key, item);
  });
  return Array.from(seen.values());
}

/* ---------------- 报告生成 ---------------- */
function groupBy(items, keyFn, titles) {
  const groups = new Map();
  items.forEach(function (item) {
    const key = keyFn(item) || '其他';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });
  return Array.from(groups.entries()).map(function (entry) {
    return { title: (titles && titles[entry[0]]) || entry[0], key: entry[0], items: entry[1] };
  });
}

const MARKET_LABEL = { US: '美国', EU: '欧盟', DE: '德国', SEA: '东南亚', AR: '阿根廷' };
const TYPE_LABEL = {
  daily: '今日外贸 HOT 日报', weekly: '外贸周报', platform: '平台政策监控', market: '国家市场简报',
  hs: 'HS Code 与品类机会', risk: '风险雷达', opportunity: '选品机会', tariff: '关税与准入速查', calendar: '外贸日历'
};

function markdownFor(type, ctx) {
  const lines = ['# ' + TYPE_LABEL[type] + ' · ' + new Date().toISOString().slice(0, 10), ''];
  lines.push('> 来源：tradehot 情报管线（' + ctx.mode + '）· 共 ' + ctx.items.length + ' 条 · 高风险事项请以官方原文复核');
  lines.push('');
  ctx.sections.forEach(function (section) {
    lines.push('## ' + section.title);
    lines.push('');
    section.items.forEach(function (item, i) {
      const dateLabel = item.date_estimated ? '日期未知' : item.published_date;
      lines.push((i + 1) + '. **' + item.title + '** （' + item.market + ' · ' + item.source + ' · ' + dateLabel + ' · 热度 ' + item.heat + '）');
      if (item.summary) lines.push('   - ' + item.summary);
      if (item.url) lines.push('   - 原文：' + item.url);
    });
    lines.push('');
  });
  if (ctx.extra) { lines.push(ctx.extra); lines.push(''); }
  lines.push('---');
  lines.push('本简报不替代法律、税务、海关或合规专业意见。');
  return lines.join('\n');
}

function tariffSection(market, category) {
  const rows = (tariffRef.items || []).filter(function (t) {
    const marketOk = !market || !t.market || t.market === market;
    const categoryOk = !category || !t.category || t.category === category;
    return marketOk && categoryOk;
  });
  const items = (rows.length ? rows : (tariffRef.items || [])).map(function (t) {
    return {
      title: t.category + ' · HS ' + t.hs_code + (t.market ? '（' + t.market + '）' : ''),
      summary: 'MFN ' + t.mfn_rate + '；' + t.additional + '；认证：' + (t.certification || []).join('、'),
      url: t.official,
      source: '官方税则 / 参考库',
      published_date: new Date().toISOString().slice(0, 10),
      market: t.market,
      heat: 70
    };
  });
  return { title: '关税与准入参考', items: items };
}

function calendarSection(days) {
  const limit = days || 365;
  const items = (calendar.events || []).filter(function (e) {
    const diff = (Date.parse(e.date) - Date.now()) / 86400000;
    return diff >= -3 && diff <= limit;
  }).map(function (e) {
    return {
      title: e.date + ' · ' + (e.title || ''),
      summary: (e.note || '') + (e.lead_days ? '（建议提前 ' + e.lead_days + ' 天备货）' : ''),
      url: '',
      source: MARKET_LABEL[e.market] || e.market,
      published_date: e.date,
      market: e.market,
      heat: 60
    };
  });
  return { title: '外贸日历与备货节点', items: items };
}

async function collect(forceRss, { liveOnly = false, live = false, market = '', category = '', domains = null, maxQueries = 0 } = {}) {
  const rss = forceRss ? await fetchRss() : { items: [], sources: [] };
  const base = liveOnly ? [] : (bundled.items || []).map(normalize);
  const knowledge = liveOnly ? [] : vendorKnowledgeItems().map(normalize);

  /* DeepSeek 实时检索：五个知识库（关税/日历/汇率/竞争国/物流）的当日结果 */
  let liveResult = null;
  let liveItems = [];
  if (live) {
    try {
      liveResult = await liveSearch.collect({
        market: market,
        category: category,
        domains: domains,
        maxQueries: maxQueries || config.ds.maxPerRun
      });
      liveItems = (liveResult.items || []).map(normalize);
    } catch (error) {
      // 实时检索整层挂掉不能拖垮报告：降级到参考库，并把原因写进 meta
      liveResult = {
        enabled: false,
        engine: 'error',
        items: [],
        domains: [],
        note: '实时检索异常，已回退参考库：' + error.message
      };
    }
  }

  const all = dedupe(base.concat(knowledge)
    .concat(liveItems)
    .concat(rss.items.filter((item) => !liveOnly || item.data_mode === 'real').map(normalize)));
  all.forEach(function (item) { item.heat = hotScore(item, userConfig); });
  all.sort(function (a, b) { return b.heat - a.heat; });
  return { items: all, rssSources: rss.sources, live: liveResult };
}

async function digest(type, params) {
  const p = params || {};
  const kind = REPORT_TYPES.indexOf(type) >= 0 ? type : 'daily';

  /* 实时检索开关：显式传 live 优先；否则看 DS 是否配置且允许自动联网 */
  const useLive = p.live !== undefined ? !!p.live : (ds.enabled() && config.ds.autoLive);

  const collected = await collect(!!p.refreshRss, {
    live: useLive,
    market: p.market || '',
    category: p.category || '',
    domains: p.domains || null,
    maxQueries: Number(p.maxQueries) || 0
  });
  const { items, rssSources } = collected;

  const windowDays = kind === 'weekly' ? 7 : (p.windowDays || userConfig.window_days || 14);
  let pool = items.filter(function (item) { return daysAgo(item.published_date) <= windowDays * 3; });

  let sections = [];
  let extra = '';

  if (kind === 'platform') {
    const platform = p.platform || 'Amazon';
    pool = pool.filter(function (i) { return i.platform === platform || i.source_tier === 'platform'; });
    sections = groupBy(pool, function (i) { return i.platform || '其他平台'; });
  } else if (kind === 'market') {
    const market = adapter.marketCode(p.market || 'US');
    pool = pool.filter(function (i) { return adapter.marketCode(i.market) === market; });
    sections = groupBy(pool, function (i) { return MARKET_LABEL[i.market] || i.market; });
  } else if (kind === 'hs') {
    const hs = p.hsCode || p.hs;
    if (hs) pool = pool.filter(function (i) { return i.hs_code.indexOf(hs) >= 0 || i.summary.indexOf(hs) >= 0; });
    if (p.category) pool = pool.filter(function (i) { return i.category === p.category; });
    sections = groupBy(pool, function (i) { return i.category || '品类'; });
    sections.push(tariffSection(p.market, p.category));
  } else if (kind === 'risk') {
    pool = pool.filter(function (i) { return i.risk === 'high' || i.risk === 'medium'; });
    sections = groupBy(pool, function (i) { return RISK_WEIGHT[i.risk] >= 16 ? '高风险 · 需立刻处理' : '中等风险 · 本周关注'; });
  } else if (kind === 'opportunity') {
    pool = pool.filter(function (i) { return i.risk !== 'high'; });
    sections = groupBy(pool, function (i) { return i.category || '品类机会'; });
  } else if (kind === 'tariff') {
    const section = tariffSection(adapter.marketCode(p.market || ''), p.category);
    sections = [section];
    extra = '> 税率为参考值，报关前请以目的国海关税则、原产地规则与最新排除清单复核。';
  } else if (kind === 'calendar') {
    sections = [calendarSection(p.days)];
  } else if (kind === 'weekly') {
    sections = groupBy(pool, function (i) { return MARKET_LABEL[i.market] || i.market || '全球'; }, MARKET_LABEL);
  } else {
    // 先按热度取候选池，再按分区各留 5 条：全局只取前 12 条会被当天的实时结果全部占满，
    // 平台政策、召回通报这类反而挤不进来。
    sections = groupBy(pool.slice(0, 40), function (i) {
      // 实时检索条目按所属知识库归位，否则汇率评论会被硬塞进「风险预警」
      if (i.ds && i.ds.domain_label) return '实时检索 · ' + i.ds.domain_label;
      if (i.source_tier === 'platform') return '平台政策';
      if (i.risk === 'high') return '风险预警';
      if (i.source_tier === 'official') return '官方公告';
      return '行业与机会';
    }).map(function (section) {
      return section.items.length > 5 ? { title: section.title, key: section.key, items: section.items.slice(0, 5) } : section;
    });
  }

  sections = sections.filter(function (s) { return s.items && s.items.length; });

  /* 实时检索结果单独成区。
   * 注意顺序：参考库（税率/法定日期）在上，实时检索在下——不能让搜索摘要盖掉官方数字。 */
  const liveItems = items.filter(function (i) { return i.ds; });
  if (liveItems.length) {
    if (kind === 'tariff') {
      const rows = liveItems.filter(function (i) { return i.ds.domain === 'tariff'; });
      if (rows.length) sections.unshift({ title: '实时检索 · 关税与准入变更（需复核官方原文）', key: 'live_tariff', items: rows });
    } else if (kind === 'calendar') {
      const rows = liveItems.filter(function (i) { return i.ds.domain === 'calendar'; });
      if (rows.length) sections.push({ title: '实时检索 · 展会与大促节点（日期来自摘要，需核实）', key: 'live_calendar', items: rows });
    }
    extra = (extra ? extra + '\n\n' : '') + '> 其中 ' + liveItems.length + ' 条来自 DeepSeek 实时搜索（生成时间 ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + '），已标注站点与发布时间；税率与法定日期仍以参考库和官方原文为准。';
  }

  const flat = sections.reduce(function (all, s) { return all.concat(s.items); }, []);

  const modeLabel = (vendorSources() ? 'vendor+tradehot' : 'builtin-tradehot')
    + (liveItems.length ? '+ds-live' : (useLive ? '+ds-live-empty' : ''));

  return {
    type: kind,
    title: TYPE_LABEL[kind],
    generatedAt: new Date().toISOString(),
    mode: modeLabel,
    windowDays: windowDays,
    rssSources: rssSources,
    live: liveSummary(collected.live, useLive),
    sections: sections,
    items: flat,
    markdown: markdownFor(kind, { mode: modeLabel, items: flat, sections: sections, extra: extra })
  };
}

/* 实时检索的元信息：哪个域跑了几条、哪几条失败，全部如实暴露，不静默降级 */
function liveSummary(result, requested) {
  if (!result) {
    return { enabled: false, requested: requested, engine: 'off', note: '本次未启用实时检索' };
  }
  if (!result.enabled) {
    return { enabled: false, requested: requested, engine: result.engine || 'disabled', note: result.note || '未配置 DS_API_KEY', domains: result.domains };
  }
  return {
    enabled: true,
    requested: requested,
    engine: result.engine,
    queries: result.queries,
    failed: result.failed,
    items: result.items.length,
    domains: result.domains.map(function (d) {
      return { domain: d.domain, label: d.label, items: d.items.length, queries: d.queries.length, filtered: d.filtered || 0, errors: d.errors };
    }),
    note: result.failed ? '部分 query 失败，已跳过并记录原因' : '全部 query 成功'
  };
}

/* 可选：直接调用上游 Python 管线，生成官方模板的 Markdown 报告 */
let detectedPython;
function upstreamPython() {
  if (detectedPython === undefined) {
    detectedPython = ['python', 'python3', 'py'].find((command) =>
      spawnSync(command, ['--version'], { timeout: 3000, stdio: 'ignore', windowsHide: true }).status === 0) || null;
  }
  return detectedPython;
}

function runUpstreamPipeline(type, extraArgs) {
  return new Promise(function (resolve, reject) {
    const script = path.join(config.tradehot.vendorDir, 'scripts', 'run_pipeline.py');
    if (!fs.existsSync(script)) return reject(new Error('未找到上游脚本：' + script));
    const python = upstreamPython();
    if (!python) return reject(new Error('未检测到 Python，上游管线不可用（本项目内置同构管线仍可工作）'));
    const args = [script, '--type', type].concat(extraArgs || []);
    execFile(python, args, { cwd: path.join(config.tradehot.vendorDir, 'scripts'), timeout: 90000, windowsHide: true }, function (error, stdout, stderr) {
      if (error) return reject(new Error(String(stderr || error.message).slice(0, 500)));
      resolve({ stdout: stdout, stderr: stderr, command: python + ' ' + args.join(' ') });
    });
  });
}

/* 上游报告：优先跑官方 Python 管线，失败则回退内置同构报告
 * 上游脚本把报告写到 examples/pipeline_<type>_<date>_report.md，
 * 这里把生成的报告文件读回来作为真正的 Markdown 正文。 */
async function upstreamReport(type, params) {
  const script = path.join(config.tradehot.vendorDir, 'scripts', 'run_pipeline.py');
  if (!fs.existsSync(script)) return null;
  const args = [];
  if (params && params.platform) args.push('--platform', params.platform);
  if (params && params.market) args.push('--market', params.market);
  if (params && params.hsCode) args.push('--hs-code', params.hsCode);
  if (params && params.category) args.push('--category', params.category);
  if (params && params.days) args.push('--days', String(params.days));

  const examplesDir = path.join(config.tradehot.vendorDir, 'examples');
  const before = listReports(examplesDir);

  try {
    const result = await runUpstreamPipeline(type, args);
    const after = listReports(examplesDir);
    const fresh = after.filter(function (f) { return before.indexOf(f) < 0; });
    const reportFile = fresh.find(function (f) { return /_report\.md$/.test(f); })
      || after.filter(function (f) { return /_report\.md$/.test(f); }).sort().pop();

    let markdown = null;
    if (reportFile) {
      try { markdown = fs.readFileSync(path.join(examplesDir, reportFile), 'utf8'); } catch (e) { /* 读不到就退回 stdout */ }
    }
    return {
      markdown: markdown || result.stdout,
      engine: 'upstream-python',
      command: result.command,
      reportFile: reportFile || null,
      stdout: result.stdout
    };
  } catch (error) {
    return { markdown: null, engine: 'upstream-python-failed', error: error.message };
  }
}

/* 列出 examples 目录下的报告文件（用于识别本次新生成的文件） */
function listReports(dir) {
  try {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter(function (f) { return /_report\.md$/.test(f); });
  } catch (e) { return []; }
}

module.exports = {
  REPORT_TYPES: REPORT_TYPES,
  digest: digest,
  collect: collect,
  fetchRss: fetchRss,
  runUpstreamPipeline: runUpstreamPipeline,
  upstreamReport: upstreamReport,
  upstreamPython: upstreamPython,
  userConfig: userConfig,
  tariffRef: tariffRef,
  calendar: calendar,
  marketLabel: MARKET_LABEL,
  typeLabel: TYPE_LABEL,
  live: liveSearch,
  ds: ds,
  liveSummary: liveSummary,
  vendorActive: function () { return Boolean(vendorSources()); },
  vendorDir: function () { return vendorDir(); },
  vendorKnowledgeItems: vendorKnowledgeItems
};
