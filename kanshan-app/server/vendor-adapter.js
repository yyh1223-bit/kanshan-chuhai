/* 上游 tradehot-skill 数据源归一化适配层
 * ---------------------------------------------------------------------
 * 上游仓库（https://github.com/chnjames/tradehot-skill）的 sources/*.json
 * 与本项目内部 schema 并不同构，直接读会取到 undefined：
 *
 *   字段            上游 schema                        本项目 schema
 *   ------------------------------------------------------------------
 *   偏好市场        focus_markets: ["United States"]    markets: ["US"]
 *   偏好平台        focus_platforms                     platforms
 *   偏好品类        focus_categories                    categories
 *   偏好 HS         focus_hs_codes                      hs_codes
 *   报告窗口        report_defaults.window_days         window_days
 *   关税            entries[].markets{US:{...}}         items[]{market, mfn_rate...}
 *   日历            events[].name/markets[]/prep_lead  events[].title/market/lead_days
 *
 * 本文件把上游数据归一化成与内置 data/tradehot/*.json 完全一致的形状，
 * 于是 compose.js / tradehot.js 的消费方无需区分数据来自上游还是内置。
 * 同时把上游独有的 4 个知识库（汇率风险 / 竞争国 / 物流热点 / 平台市场字典）
 * 转成标准情报条目，参与去重与热度打分。
 */
'use strict';

const fs = require('fs');
const path = require('path');

/* 通用读取：找不到返回 null */
function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
}

/* ---------- 市场代码映射：上游用全名/中文，本项目用两字母代码 ---------- */
const MARKET_CODE = {
  'united states': 'US', 'us': 'US', 'usa': 'US', '美国': 'US', 'north america': 'US',
  'canada': 'CA', 'ca': 'CA', '加拿大': 'CA',
  'mexico': 'MX', 'mx': 'MX', '墨西哥': 'MX',
  'united kingdom': 'UK', 'uk': 'UK', 'gb': 'UK', '英国': 'UK',
  'germany': 'DE', 'de': 'DE', '德国': 'DE',
  'france': 'FR', 'fr': 'FR', '法国': 'FR',
  'italy': 'IT', 'it': 'IT', '意大利': 'IT',
  'spain': 'ES', 'es': 'ES', '西班牙': 'ES',
  'netherlands': 'NL', 'nl': 'NL', '荷兰': 'NL',
  'poland': 'PL', 'pl': 'PL', '波兰': 'PL',
  'sweden': 'SE', 'se': 'SE', '瑞典': 'SE',
  'europe': 'EU', 'eu': 'EU', '欧盟': 'EU', '欧洲': 'EU',
  'japan': 'JP', 'jp': 'JP', '日本': 'JP',
  'south korea': 'KR', 'kr': 'KR', '韩国': 'KR',
  'india': 'IN', 'in': 'IN', '印度': 'IN',
  'australia': 'AU', 'au': 'AU', '澳大利亚': 'AU',
  'new zealand': 'NZ', 'nz': 'NZ', '新西兰': 'NZ',
  'singapore': 'SG', 'sg': 'SG', '新加坡': 'SG',
  'indonesia': 'ID', 'id': 'ID', '印度尼西亚': 'ID', '印尼': 'ID',
  'thailand': 'TH', 'th': 'TH', '泰国': 'TH',
  'vietnam': 'VN', 'vn': 'VN', '越南': 'VN',
  'southeast asia': 'SEA', 'sea': 'SEA', '东南亚': 'SEA',
  'argentina': 'AR', 'ar': 'AR', '阿根廷': 'AR',
  'turkey': 'TR', 'tr': 'TR', '土耳其': 'TR',
  'brazil': 'BR', 'br': 'BR', '巴西': 'BR',
  'south africa': 'ZA', 'za': 'ZA', '南非': 'ZA',
  'russia': 'RU', 'ru': 'RU', '俄罗斯': 'RU',
  'nigeria': 'NG', 'ng': 'NG', '尼日利亚': 'NG',
  'egypt': 'EG', 'eg': 'EG', '埃及': 'EG',
  'pakistan': 'PK', 'pk': 'PK', '巴基斯坦': 'PK',
  'china': 'CN', 'cn': 'CN', '中国': 'CN',
  'global': 'GLOBAL', '全球': 'GLOBAL'
};

function marketCode(value) {
  if (!value) return '';
  const key = String(value).trim().toLowerCase();
  return MARKET_CODE[key] || String(value).trim().toUpperCase();
}

/* ---------- 品类代码映射：上游用英文，内置用中文 ---------- */
/* 两边都归一到同一个代码，热度打分的「关注品类」加权才能命中 */
const CATEGORY_CODE = {
  'pet products': 'pet', 'pet': 'pet', 'pet supplies': 'pet', '宠物用品': 'pet', '宠物': 'pet',
  'consumer electronics': 'electronics', 'electronics': 'electronics', '消费电子': 'electronics', '电子': 'electronics', '智能家居': 'electronics',
  'home': 'home', 'home goods': 'home', 'home storage': 'home', '家居': 'home', '家居收纳': 'home',
  'furniture': 'furniture', '家具': 'furniture',
  'kitchen': 'kitchen', 'kitchen appliances': 'kitchen', '厨房电器': 'kitchen', '厨房': 'kitchen',
  'textiles': 'textiles', '纺织': 'textiles', '纺织服装': 'textiles', '服装': 'textiles',
  'outdoor': 'outdoor', '户外': 'outdoor',
  'beauty': 'beauty', '美妆': 'beauty', '美妆个护': 'beauty',
  'food contact': 'food_contact', '食品接触': 'food_contact',
  'auto parts': 'auto', '汽配': 'auto',
  'toys': 'toys', '玩具': 'toys',
  'children products': 'toys', '儿童用品': 'toys',
  'all': 'all', '全部': 'all'
};

function categoryCode(value) {
  if (!value) return '';
  const key = String(value).trim().toLowerCase();
  return CATEGORY_CODE[key] || key;
}

/* 品类代码 → 中文名（上游英文品类要显示成中文，报告才可读） */
const CATEGORY_ZH = {
  pet: '宠物用品',
  electronics: '消费电子',
  home: '家居',
  furniture: '家具',
  kitchen: '厨房电器',
  textiles: '纺织服装',
  outdoor: '户外',
  beauty: '美妆个护',
  food_contact: '食品接触',
  auto: '汽配',
  toys: '玩具',
  all: '综合品类'
};

/* 归一化品类名：上游英文 → 内置中文，保持同一套展示口径 */
function categoryLabel(value) {
  const code = categoryCode(value);
  return CATEGORY_ZH[code] || String(value || '');
}

/* 上游 focus_markets 是全名数组，逐个转代码 */
function toMarketCodes(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  list.forEach(function (m) {
    const code = marketCode(m);
    if (code && out.indexOf(code) < 0) out.push(code);
  });
  return out;
}

/* ---------- 1. user_config 归一化 ---------- */
function normalizeUserConfig(raw) {
  if (!raw) return null;
  const defaults = raw.report_defaults || {};
  const out = {
    markets: toMarketCodes(raw.focus_markets),
    platforms: Array.isArray(raw.focus_platforms) ? raw.focus_platforms.slice() : [],
    categories: Array.isArray(raw.focus_categories) ? raw.focus_categories.slice() : [],
    hs_codes: Array.isArray(raw.focus_hs_codes) ? raw.focus_hs_codes.slice() : [],
    window_days: Number(defaults.window_days) > 0 ? Number(defaults.window_days) : 14,
    risk_alert: true,
    brief_time: defaults.brief_time || '09:00'
  };
  const notes = raw.notifications || {};
  if (notes.high_risk_only !== undefined) out.risk_alert = !!notes.high_risk_only;
  if (!out.markets.length) out.markets = [];
  return out;
}

/* ---------- 2. tariff_reference 归一化 ---------- */
/* 上游：entries[].markets{US:{mfn_rate, section_301, certifications[], labeling[], trade_remedy, notes}}
 * 本项目：items[]{category, hs_code, market, mfn_rate, additional, certification[], official} */
function normalizeTariff(raw) {
  if (!raw) return null;
  const entries = Array.isArray(raw.entries) ? raw.entries : [];
  const items = [];
  entries.forEach(function (entry) {
    const markets = entry.markets || {};
    Object.keys(markets).forEach(function (mk) {
      const m = markets[mk] || {};
      const code = marketCode(mk);
      const extra = [];
      if (m.section_301) extra.push('加征：' + m.section_301);
      if (m.trade_remedy && (m.trade_remedy.anti_dumping || m.trade_remedy.countervailing)) {
        extra.push('存在贸易救济调查');
      }
      if (m.labeling && m.labeling.length) extra.push('标识：' + m.labeling.join('、'));
      if (m.notes) extra.push(m.notes);
      items.push({
        category: entry.category || '',
        hs_code: entry.hs_prefix || '',
        market: code,
        mfn_rate: m.mfn_rate || '未提供',
        additional: extra.join('；') || '以官方税则为准',
        certification: Array.isArray(m.certifications) ? m.certifications.slice() : [],
        official: (raw.official_sources && (raw.official_sources[code] || raw.official_sources.US)) || 'https://hts.usitc.gov/'
      });
    });
  });
  return items.length ? { items: items, reference_date: raw.reference_date || null } : null;
}

/* ---------- 3. trade_calendar 归一化 ---------- */
/* 上游：events[].date/type/name/location/markets[]/categories[]/prep_lead_days/notes
 * 本项目：events[].date/type/market/title/lead_days/note */
function normalizeCalendar(raw) {
  if (!raw) return null;
  const events = Array.isArray(raw.events) ? raw.events : [];
  const out = events.map(function (e) {
    const markets = Array.isArray(e.markets) ? e.markets : [];
    const codes = toMarketCodes(markets);
    return {
      date: e.date || '',
      type: e.type || 'season',
      market: codes[0] || 'GLOBAL',
      markets: codes,
      title: e.name || e.title || '',
      location: e.location || '',
      lead_days: Number(e.prep_lead_days) > 0 ? Number(e.prep_lead_days) : 30,
      note: e.notes || e.note || ''
    };
  });
  return out.length ? { events: out, seasonal_demand_curves: raw.seasonal_demand_curves || [] } : null;
}

/* ---------- 4. rss_sources 归一化 ---------- */
/* 上游示例源用的是本地相对路径（../examples/rss_feed_sample.xml），无法直接 HTTP 抓取。
 * 这里只保留 http(s) 绝对地址，其余标记为 localFile，由上层按本地文件读取。 */
function normalizeRss(raw) {
  if (!raw) return null;
  const sources = Array.isArray(raw.sources) ? raw.sources : [];
  const out = [];
  sources.forEach(function (s) {
    const url = String(s.url || '');
    const isHttp = /^https?:/i.test(url);
    out.push({
      id: s.id || 'vendor_' + Math.random().toString(36).slice(2, 7),
      name: s.name || s.id || '上游源',
      url: isHttp ? url : url,
      source_tier: s.source_tier || 'industry_media',
      enabled: s.enabled !== false,
      market: marketCode(s.market) || '',
      topics: Array.isArray(s.topics) ? s.topics : [],
      local: !isHttp,
      baseDir: s.baseDir || null
    });
  });
  return out.length ? { sources: out } : null;
}

/* ---------- 5. 上游独有知识库 → 标准情报条目 ---------- */
function toItems(knowledge) {
  const items = [];

  /* 汇率与支付风险 */
  (knowledge.fxRisk && knowledge.fxRisk.payment_risk_countries || []).forEach(function (c, i) {
    items.push({
      id: 'vendor_fx_' + i,
      title: c.zh_name + '（' + c.country + '）支付与结汇风险',
      summary: c.payment_advice || '',
      url: '',
      source: 'tradehot 汇率与支付风险参考库',
      source_tier: 'official',
      platform: '',
      market: marketCode(c.country),
      category: '支付',
      hs_code: '',
      published_date: (knowledge.fxRisk.reference_date || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
      risk: c.risk_level === 'high' ? 'high' : 'medium',
      confidence: 'medium'
    });
  });

  /* 竞争国动态 */
  (knowledge.competitors && knowledge.competitors.competitors || []).forEach(function (c, i) {
    items.push({
      id: 'vendor_comp_' + i,
      title: c.zh_name + '（' + c.country + '）竞争替代动向',
      summary: (c.advantage || '') + (c.disadvantage ? '；短板：' + c.disadvantage : ''),
      url: '',
      source: 'tradehot 竞争国画像',
      source_tier: 'industry',
      platform: '',
      market: marketCode(c.country),
      category: '跨境',
      hs_code: '',
      published_date: new Date().toISOString().slice(0, 10),
      risk: 'medium',
      confidence: 'low'
    });
  });

  /* 物流关键节点 */
  (knowledge.logistics && knowledge.logistics.hotspots || []).forEach(function (h, i) {
    items.push({
      id: 'vendor_logi_' + i,
      title: (h.name_zh || h.name) + ' · 物流中断风险',
      summary: (h.impact_description || '') + (h.alternative ? '；替代方案：' + h.alternative : ''),
      url: '',
      source: 'tradehot 物流热点库',
      source_tier: 'industry',
      platform: '',
      market: 'GLOBAL',
      category: '物流',
      hs_code: '',
      published_date: new Date().toISOString().slice(0, 10),
      risk: h.risk_level === 'high' ? 'high' : 'medium',
      confidence: 'medium'
    });
  });

  /* 平台与市场字典（作为情报来源清单，不进条目池） */
  return items;
}

function loadKnowledge(vendorDir) {
  const src = path.join(vendorDir, 'sources');
  return {
    fxRisk: readJSON(path.join(src, 'fx_risk.json')),
    competitors: readJSON(path.join(src, 'competitors.json')),
    logistics: readJSON(path.join(src, 'logistics_hotspots.json')),
    platforms: readJSON(path.join(src, 'platforms.json')),
    markets: readJSON(path.join(src, 'markets.json')),
    sourcesZh: readJSON(path.join(src, 'sources.zh.json')),
    sourcesEn: readJSON(path.join(src, 'sources.en.json'))
  };
}

module.exports = {
  readJSON: readJSON,
  marketCode: marketCode,
  categoryCode: categoryCode,
  categoryLabel: categoryLabel,
  toMarketCodes: toMarketCodes,
  normalizeUserConfig: normalizeUserConfig,
  normalizeTariff: normalizeTariff,
  normalizeCalendar: normalizeCalendar,
  normalizeRss: normalizeRss,
  toItems: toItems,
  loadKnowledge: loadKnowledge
};
