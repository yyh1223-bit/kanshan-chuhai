/* 五大情报知识库的实时检索层
 * ---------------------------------------------------------------------
 * 原来这五块是静态参考库：
 *   关税      data/tradehot/tariff_reference.json（+ 上游 entries 归一化）
 *   日历      data/tradehot/trade_calendar.json
 *   汇率风险  上游 fx_risk.json
 *   竞争国    上游 competitors.json
 *   物流热点  上游 logistics_hotspots.json
 *
 * 现在每一块都能接 DeepSeek 实时搜索（POST /v1/tools/search），把「上一次抓取时的快照」
 * 变成「今天搜到的东西」。设计上守三条：
 *
 * 1. 检索结果只当「线索/公告」，不当「权威结论」。每条都带 url、站点、发布时间、authority，
 *    由上层卡片如实展示；没有来源的统一丢弃（宁可少，不可编）。
 * 2. 税率、HS、法定日期这类硬数字仍然以参考库/官方原文为准，实时结果只补「变更与公告」，
 *    不覆盖参考库；两者在报告里分区呈现，避免把搜索摘要当成税则。
 * 3. 五块共用一套 query 模板 + 一条 QPS 队列：按市场/品类拼词，带 after: 时间窗，
 *    单次运行有 query 上限，超出的跳过并记录原因（不静默）。
 */
'use strict';

const ds = require('./ds-search');
const adapter = require('./vendor-adapter');

const DOMAINS = ['tariff', 'calendar', 'fx', 'competitor', 'logistics'];

const DOMAIN_META = {
  tariff: { label: '关税与准入', category: '合规', defaultCount: 8, freshDays: 365 },
  calendar: { label: '外贸日历', category: '日历', defaultCount: 8, freshDays: 240 },
  fx: { label: '汇率与支付风险', category: '支付', defaultCount: 6, freshDays: 120 },
  competitor: { label: '竞争国动态', category: '跨境', defaultCount: 6, freshDays: 365 },
  logistics: { label: '物流热点', category: '物流', defaultCount: 8, freshDays: 180 }
};

/* ---------------- 市场画像：官方站点 + 英文名 + 本币 ---------------- */
const MARKET_PROFILE = {
  US: { zh: '美国', en: 'United States', currency: 'USD', official: ['hts.usitc.gov', 'cbp.gov', 'federalregister.gov'], rule: 'HTS / CBP' },
  EU: { zh: '欧盟', en: 'European Union', currency: 'EUR', official: ['taxation-customs.ec.europa.eu', 'eur-lex.europa.eu'], rule: 'TARIC' },
  DE: { zh: '德国', en: 'Germany', currency: 'EUR', official: ['zoll.de', 'taxation-customs.ec.europa.eu'], rule: 'TARIC' },
  UK: { zh: '英国', en: 'United Kingdom', currency: 'GBP', official: ['trade-tariff.service.gov.uk', 'gov.uk'], rule: 'UK Trade Tariff' },
  JP: { zh: '日本', en: 'Japan', currency: 'JPY', official: ['customs.go.jp'], rule: '実行関税率表' },
  KR: { zh: '韩国', en: 'South Korea', currency: 'KRW', official: ['customs.go.kr'], rule: '관세율표' },
  CA: { zh: '加拿大', en: 'Canada', currency: 'CAD', official: ['cbsa-asfc.gc.ca'], rule: 'Customs Tariff' },
  AU: { zh: '澳大利亚', en: 'Australia', currency: 'AUD', official: ['abf.gov.au'], rule: 'Customs Tariff Act' },
  SG: { zh: '新加坡', en: 'Singapore', currency: 'SGD', official: ['customs.gov.sg'], rule: 'ASEAN Harmonised Tariff' },
  MX: { zh: '墨西哥', en: 'Mexico', currency: 'MXN', official: ['gob.mx/sat'], rule: 'TIGIE' },
  BR: { zh: '巴西', en: 'Brazil', currency: 'BRL', official: ['gov.br/receitafederal'], rule: 'TEC' },
  SEA: { zh: '东南亚', en: 'Southeast Asia', currency: 'USD', official: ['asean.org'], rule: 'AHTN' }
};

/* 品类中文/代码 → 英文检索词（搜索官网只能用英文，用中文词会搜不到税则页） */
const CATEGORY_EN = {
  pet: 'pet products',
  electronics: 'consumer electronics',
  home: 'home goods',
  furniture: 'furniture',
  kitchen: 'kitchen appliances',
  textiles: 'apparel textiles',
  outdoor: 'outdoor gear',
  beauty: 'beauty personal care',
  food_contact: 'food contact materials',
  auto: 'auto parts',
  toys: 'toys',
  all: 'consumer goods'
};

function marketProfile(market) {
  const code = adapter.marketCode(market);
  return MARKET_PROFILE[code] || {
    zh: market || '目标市场',
    en: market || 'target market',
    currency: '',
    official: [],
    rule: ''
  };
}

function categoryEn(category) {
  if (!category) return 'consumer goods';
  const code = adapter.categoryCode(category);
  return CATEGORY_EN[code] || String(category);
}

function afterDate(days) {
  const d = new Date(Date.now() - (Number(days) || 180) * 86400000);
  return d.toISOString().slice(0, 10);
}

/* query 上限 128 字符：超了就先牺牲时间窗，别把语义砍断 */
function fit(base, after) {
  const withAfter = after ? base + ' after:' + after : base;
  if (withAfter.length <= 126) return withAfter;
  return base.length <= 126 ? base : base.slice(0, 126);
}

/* ---------------- 五套 query 模板 ---------------- */
function queriesFor(domain, ctx) {
  const p = marketProfile(ctx.market);
  const cat = categoryEn(ctx.category);
  const now = new Date();
  const year = now.getFullYear();
  // 展会/大促是「提前半年到一年」的信息：第四季度搜的应该是下一年的档期
  const fairYear = now.getMonth() >= 8 ? year + 1 : year;
  const after = afterDate(DOMAIN_META[domain].freshDays);
  const list = [];
  const push = function (q, purpose, count, opts) {
    list.push(Object.assign({ q: q, purpose: purpose, count: count || DOMAIN_META[domain].defaultCount }, opts || {}));
  };

  if (domain === 'tariff') {
    const site = p.official[0];
    if (site) push(fit('site:' + site + ' ' + cat + ' duty rate', null), '官方税则页', 6);
    push(fit(p.en + ' ' + cat + ' import tariff change', after), '关税变更公告', 8);
    push(fit(p.en + ' ' + cat + ' customs requirement certification', after), '准入与认证要求', 6);
  }

  if (domain === 'calendar') {
    push(fit(p.en + ' ' + cat + ' trade fair exhibition ' + fairYear + ' dates', null), '展会与交易会', 8);
    push(fit(p.en + ' shopping festival sales event ' + fairYear + ' official date', after), '大促与销售节点', 6);
    push(fit(p.zh + ' ' + fairYear + ' 跨境电商 展会 时间', after, 4), '中文展会信息', 6);
  }

  if (domain === 'fx') {
    const pair = (p.currency || 'USD') + ' CNY';
    push(fit(pair + ' exchange rate forecast outlook ' + year, after), '汇率走势', 6);
    push(fit(p.en + ' importer payment risk currency control ' + year, after), '收汇与外汇管制', 6);
  }

  if (domain === 'competitor') {
    push(fit(cat + ' export Vietnam India Mexico ' + year + ' growth', after), '竞争国出口动态', 8);
    push(fit(cat + ' sourcing shift ' + p.en + ' suppliers ' + year, after), '供应链转移', 6);
  }

  if (domain === 'logistics') {
    push(fit(p.en + ' shipping freight rate port congestion ' + year, after), '海运与港口', 8);
    push(fit(p.en + ' customs clearance delay strike ' + year, after), '清关与罢工', 6);
  }

  return list;
}

/* ---------------- 搜索结果 → 标准情报条目 ---------------- */
const HIGH_RISK_WORDS = ['ban', 'prohibit', 'restriction', 'increase', 'surcharge', 'anti-dumping', 'antidumping', 'tariff hike', 'strike', 'congestion', 'delay', 'suspend', 'shortage', 'sanction',
  '禁止', '限制', '加征', '反倾销', '罢工', '拥堵', '延误', '暂停', '短缺', '制裁', '上调'];

const LOW_RISK_WORDS = ['cut', 'reduce', 'exemption', 'exempt', 'free trade', 'agreement', 'resume', 'recovery',
  '下调', '减免', '豁免', '自贸', '恢复'];

function riskOf(text) {
  const s = String(text || '').toLowerCase();
  if (HIGH_RISK_WORDS.some(function (w) { return s.indexOf(w) >= 0; })) return 'high';
  if (LOW_RISK_WORDS.some(function (w) { return s.indexOf(w) >= 0; })) return 'low';
  return 'medium';
}

/* 从摘要里抠日期：只认明确写出来的，抠不到就留 null，绝不猜。
 * 支持 2027-03-15 / 2027年3月15日 / March 10-12, 2027 / 10–12 March 2027。 */
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MONTH_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';

function guessDate(text) {
  // 检索式里的 after:/before: 不是新闻日期，先剔掉再解析
  const s = String(text || '').replace(/\b(after|before):\d{4}-\d{2}-\d{2}/gi, ' ');

  let m = s.match(/(20\d{2})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (m) return pad(m[1], m[2], m[3]);

  // March 10-12, 2027 / March 10–12 2027
  m = s.match(new RegExp('\\b' + MONTH_RE + '\\s+(\\d{1,2})\\s*[-–~至]\\s*\\d{1,2},?\\s+(20\\d{2})', 'i'));
  if (m) return pad(m[3], MONTHS[m[1].slice(0, 3).toLowerCase()], m[2]);

  // March 10, 2027
  m = s.match(new RegExp('\\b' + MONTH_RE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})', 'i'));
  if (m) return pad(m[3], MONTHS[m[1].slice(0, 3).toLowerCase()], m[2]);

  // 10-12 March 2027 / 10 March 2027
  m = s.match(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-–~至]\\s*\\d{1,2})?\\s+' + MONTH_RE + ',?\\s+(20\\d{2})', 'i'));
  if (m) return pad(m[3], MONTHS[m[2].slice(0, 3).toLowerCase()], m[1]);

  return null;
}

function pad(y, m, d) {
  const month = String(Number(m)).padStart(2, '0');
  const day = String(Number(d)).padStart(2, '0');
  const monthOk = Number(m) >= 1 && Number(m) <= 12;
  const dayOk = Number(d) >= 1 && Number(d) <= 31;
  return monthOk && dayOk ? y + '-' + month + '-' + day : null;
}

function hashId(text) {
  let h = 0;
  const s = String(text || '');
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36).slice(0, 8);
}

/* 站点类型：政府/海关/法规库才算 official。
 * 只按 authority 打分会把路透社（authority 3）算成「官方」，对外展示会误导。 */
const OFFICIAL_HOST = /(^|\.)(gov|gov\.[a-z]{2}|mil|europa\.eu|ec\.europa\.eu)$/i;

/* 站点白名单：常见的官方/协会站点按 host 提级 */
const KNOWN_OFFICIAL_HOSTS = [
  'hts.usitc.gov', 'cbp.gov', 'federalregister.gov', 'ustr.gov', 'trade.gov',
  'taxation-customs.ec.europa.eu', 'eur-lex.europa.eu', 'zoll.de',
  'trade-tariff.service.gov.uk', 'gov.uk', 'customs.go.jp', 'customs.go.kr',
  'cbsa-asfc.gc.ca', 'abf.gov.au', 'customs.gov.sg', 'wto.org'
];

function tierOf(row) {
  const host = String(row.host || '').toLowerCase();
  const known = KNOWN_OFFICIAL_HOSTS.some(function (d) { return host === d || host.endsWith('.' + d); });
  if (known || OFFICIAL_HOST.test(host)) return 'official';
  if (row.authority >= 3) return 'industry';
  if (row.authority === 2) return 'industry_media';
  return 'media';
}

/* 搜索结果质量闸门
 * 实测发现两类必须挡掉的噪声：
 *   1. 站内检索/列表页（hts.usitc.gov/search?query=… 会返回一堆无关税号，
 *      FreightWaves/category/ 只是一个栏目页），它们不是「某条信息」，无法引用；
 *   2. 纯税号碎片标题（"(70) Ring terminals…"），离开上下文没有意义。
 * 另外「官方税则页」这一路必须提到品类词，否则就是随便一个税号页。 */
const NAV_URL = /(\/search\?|\/reststop\/|\/tag\/|\/category\/|\/archives\/|[?&]page=|[?&]s=)/i;
const NAV_TITLE = /^(archives?|news|latest news|category|all articles|home)$/i;
const CODE_FRAGMENT = /^\(\d+\)\s/;

function isNavigational(row) {
  if (NAV_URL.test(row.url || '')) return true;
  const title = String(row.title || '').trim();
  if (title.length < 6) return true;
  if (NAV_TITLE.test(title)) return true;
  if (CODE_FRAGMENT.test(title)) return true;
  return false;
}

/* 品类相关性：品类词整体出现才算切题；没给品类（通用词）时不做这一层过滤 */
function isOnTopic(row, ctx) {
  const en = categoryEn(ctx && ctx.category);
  const token = en.split(' ')[0].toLowerCase();
  if (!token || token === 'consumer') return true;
  const text = ((row.title || '') + ' ' + (row.summary || '') + ' ' + (row.snippet || '')).toLowerCase();
  return text.indexOf(token) >= 0;
}

/* 各域无关键词时的默认风险级：展会/竞争国本身不是风险，别把日报塞满「风险预警」 */
const DOMAIN_RISK = { tariff: 'medium', calendar: 'low', fx: 'medium', competitor: 'low', logistics: 'medium' };

function toItem(row, domain, ctx) {
  const meta = DOMAIN_META[domain];
  const text = (row.title || '') + ' ' + (row.snippet || '') + ' ' + (row.summary || '');
  const eventDate = domain === 'calendar' ? guessDate(text) : null;
  const detected = riskOf(text);
  return {
    id: 'ds_' + domain + '_' + hashId(row.url || row.title),
    title: row.title,
    summary: row.summary || row.snippet || '',
    url: row.url,
    source: row.site_name || row.host || '网络来源',
    source_tier: tierOf(row),
    data_mode: 'real',
    platform: '',
    market: adapter.marketCode(ctx.market || '') || 'GLOBAL',
    category: meta.category,
    hs_code: '',
    published_date: row.date ? row.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
    published_at_original: row.date || null,
    // 搜索引擎没给发布时间时，published_date 只是「抓取日」，必须标出来，不能当成真实发布日期
    date_estimated: !row.date,
    risk: detected === 'medium' ? (DOMAIN_RISK[domain] || 'medium') : detected,
    confidence: row.authority >= 3 ? 'high' : row.authority === 2 ? 'medium' : 'low',
    event_date_guess: eventDate,
    ds: {
      domain: domain,
      domain_label: meta.label,
      authority: row.authority,
      rerank_score: row.rerank_score,
      site: row.host || null,
      query: null
    }
  };
}

/* ---------------- 执行 ---------------- */
function pMap(list, limit, worker) {
  const results = new Array(list.length);
  let cursor = 0;
  const runners = new Array(Math.min(limit, list.length)).fill(0).map(async function () {
    while (cursor < list.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(list[index], index);
    }
  });
  return Promise.all(runners).then(function () { return results; });
}

/* 单域检索 */
async function searchDomain(domain, ctx) {
  const options = ctx || {};
  const kind = DOMAINS.indexOf(domain) >= 0 ? domain : null;
  if (!kind) {
    return { domain: domain, label: domain, items: [], queries: [], errors: [{ code: 'UNKNOWN_DOMAIN', message: '未知情报域：' + domain }], engine: 'none' };
  }
  const meta = DOMAIN_META[kind];
  const queries = Array.isArray(options.onlyQueries) && options.onlyQueries.length
    ? options.onlyQueries
    : queriesFor(kind, options);
  if (!ds.enabled()) {
    return {
      domain: kind, label: meta.label, items: [], queries: queries.map(function (q) { return q.q; }),
      engine: 'disabled',
      errors: [{ code: 'DS_DISABLED', message: '未配置 DS_API_KEY，回退内置参考库' }]
    };
  }

  const errors = [];
  const officialDomains = marketProfile(options.market).official || [];
  let filtered = 0;
  const buckets = await pMap(queries, 3, async function (q) {
    try {
      const result = await ds.search(q.q, {
        count: q.count,
        purpose: kind,
        oriQuestion: options.question || null,
        noCache: options.noCache === true
      });
      const kept = result.results.filter(function (row) {
        if (isNavigational(row)) return false;
        // 海关/税则官网的页面必须提到品类，否则就是站点里的某个无关查询页（实测 zoll.de 会返回"责任查找器"）
        const host = String(row.host || '').toLowerCase();
        const isOfficialHost = officialDomains.some(function (d) { return host === d || host.endsWith('.' + d); });
        if ((q.purpose === '官方税则页' || isOfficialHost) && !isOnTopic(row, options)) return false;
        return true;
      });
      filtered += result.results.length - kept.length;
      return kept.map(function (row) {
        const item = toItem(row, kind, options);
        item.ds.query = q.q;
        item.ds.purpose = q.purpose;
        item.ds.cached = result.cached === true;
        return item;
      });
    } catch (error) {
      errors.push({ code: error.code || null, query: q.q, message: error.message });
      return [];
    }
  });

  // 同一 url 只留 rerank 最高的一条；无 url 的已在 ds 层丢弃
  const byUrl = new Map();
  buckets.flat().forEach(function (item) {
    const existed = byUrl.get(item.url);
    if (!existed || item.ds.rerank_score > existed.ds.rerank_score) byUrl.set(item.url, item);
  });
  const items = Array.from(byUrl.values()).sort(function (a, b) {
    return b.ds.rerank_score - a.ds.rerank_score;
  });

  return {
    domain: kind,
    label: meta.label,
    engine: 'ds-search',
    queries: queries.map(function (q) { return q.q; }),
    items: items,
    filtered: filtered,
    errors: errors
  };
}

/* 多域批量检索：预算内按域轮转，超出上限的域标记 skipped */
async function collect(ctx) {
  const options = ctx || {};
  const wanted = Array.isArray(options.domains) && options.domains.length
    ? options.domains.filter(function (d) { return DOMAINS.indexOf(d) >= 0; })
    : DOMAINS.slice();

  if (!ds.enabled()) {
    return {
      enabled: false,
      engine: 'disabled',
      domains: wanted.map(function (d) {
        return { domain: d, label: DOMAIN_META[d].label, items: [], queries: [], engine: 'disabled', errors: [{ code: 'DS_DISABLED', message: '未配置 DS_API_KEY' }] };
      }),
      items: [],
      note: '实时搜索未启用：五个知识库使用内置参考库'
    };
  }

  const budget = Number(options.maxQueries) > 0 ? Number(options.maxQueries) : 24;
  let used = 0;
  const plan = [];
  wanted.forEach(function (d) {
    const qs = queriesFor(d, options);
    const take = Math.max(0, Math.min(qs.length, budget - used));
    used += take;
    plan.push({ domain: d, queries: qs.slice(0, take), skipped: qs.length - take });
  });

  const results = await pMap(plan, 3, async function (entry) {
    if (!entry.queries.length) {
      return { domain: entry.domain, label: DOMAIN_META[entry.domain].label, items: [], queries: [], engine: 'skipped', errors: [{ code: 'BUDGET_EXCEEDED', message: '本轮 query 预算已用尽' }] };
    }
    const one = await searchDomain(entry.domain, Object.assign({}, options, { onlyQueries: entry.queries }));
    if (entry.skipped > 0) one.errors.push({ code: 'BUDGET_EXCEEDED', message: '另有 ' + entry.skipped + ' 条 query 因预算未执行' });
    return one;
  });

  const items = results.reduce(function (all, r) { return all.concat(r.items); }, []);
  return {
    enabled: true,
    engine: 'ds-search',
    domains: results,
    items: items,
    queries: results.reduce(function (n, r) { return n + r.queries.length; }, 0),
    failed: results.reduce(function (n, r) { return n + r.errors.filter(function (e) { return e.code !== 'BUDGET_EXCEEDED'; }).length; }, 0)
  };
}

module.exports = {
  DOMAINS: DOMAINS,
  DOMAIN_META: DOMAIN_META,
  MARKET_PROFILE: MARKET_PROFILE,
  categoryEn: categoryEn,
  queriesFor: queriesFor,
  searchDomain: searchDomain,
  collect: collect,
  guessDate: guessDate,
  riskOf: riskOf
};
