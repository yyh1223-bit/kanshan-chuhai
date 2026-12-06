/* 风险雷达与关税/准入速查
 * 结构对齐 tradehot-skill 的风险雷达、关税与市场准入报告，以及
 * tariff_reference / fx_risk / logistics_hotspots / platforms 知识库。
 * 参考库明确标注 dataMode=reference，不用样本数字冒充实时税率或实时风险。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const config = require('./config');

const VENDOR = path.join(config.root, 'vendor', 'tradehot-skill', 'sources');

function readJSON(name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(VENDOR, name), 'utf8'));
  } catch (error) {
    return null;
  }
}

const CATEGORIES = [
  { id: 'pet products', label: '宠物用品', keys: /宠物|猫|狗|pet/i },
  { id: 'consumer electronics', label: '消费电子', keys: /电子|电器|充电|电池|usb|耳机|风扇|传感器|智能/i },
  { id: 'furniture', label: '家具', keys: /家具|桌椅|沙发|柜|床/i },
  { id: 'home storage', label: '家居收纳', keys: /收纳|家居|家用/i },
  { id: 'beauty', label: '美妆个护', keys: /美妆|护肤|化妆|个护/i },
  { id: 'children products', label: '儿童用品', keys: /儿童|婴|童|玩具/i },
  { id: 'textiles', label: '纺织服装', keys: /纺织|服装|服饰|面料|鞋/i },
  { id: 'outdoor', label: '户外', keys: /户外|露营|登山/i },
  { id: 'food contact', label: '食品接触', keys: /食品接触|餐具|辅食|硅胶碗|饮水/i }
];

const MARKET_TO_VENDOR = {
  US: 'US', EU: 'EU', DE: 'EU', UK: 'UK', JP: 'Japan', SEA: 'Southeast Asia'
};

const DUTY_LINKS = {
  US: { name: 'USITC HTS', url: 'https://hts.usitc.gov/' },
  EU: { name: 'EU TARIC', url: 'https://ec.europa.eu/taxation_customs/dds2/taric/taric_consultation.jsp' },
  DE: { name: '德国海关 Zoll', url: 'https://www.zoll.de/' },
  UK: { name: 'UK Global Tariff', url: 'https://www.trade-tariff.service.gov.uk/search' },
  JP: { name: '日本海关税则', url: 'https://www.customs.go.jp/english/tariff/index.htm' },
  SEA: { name: 'ITC Market Access Map', url: 'https://www.macmap.org/' },
  OTHER: { name: 'ITC Market Access Map', url: 'https://www.macmap.org/' }
};

/* 目的地消费税是卖家成本的一部分，但不是进口关税。税率写明为参考，并给出官方入口。 */
const CONSUMPTION_TAX = {
  US: { name: '销售税 Sales Tax', rate: '无联邦统一税率，按州征收', url: 'https://www.streamlinedsalestax.org/', note: '是否构成该州的纳税连接点，以州税局原文为准。这不是进口关税。' },
  EU: { name: '增值税 VAT', rate: '标准税率由成员国规定（例如德国为 19%）', url: 'https://taxation-customs.ec.europa.eu/taxation/vat_en', note: '进口增值税与 IOSS/OSS 申报以欧盟及成员国原文为准。' },
  DE: { name: '德国增值税 VAT', rate: '标准税率 19%（参考）', url: 'https://www.bzst.de/', note: '减税税率和进口增值税递延以德国税务机关原文为准。' },
  UK: { name: '增值税 VAT', rate: '标准税率 20%（参考）', url: 'https://www.gov.uk/vat-rates', note: '135 英镑上下的进口增值税规则不同，以 GOV.UK 原文为准。' },
  JP: { name: '消费税', rate: '标准税率 10%（参考）', url: 'https://www.customs.go.jp/', note: '减轻税率不自动适用于全部商品。' },
  SEA: { name: '增值税 / GST / SST', rate: '各国不同，此处不填单一数字', url: 'https://www.macmap.org/', note: '新加坡 GST、马来西亚 SST、印尼 PPN 等需分别查该国官方。' },
  OTHER: { name: '目的地消费税', rate: '未收录', url: 'https://www.macmap.org/', note: '请到目的国税局官网核对增值税、GST 或销售税。' }
};

const SANCTION_LINKS = [
  { name: '美国 OFAC 制裁项目', url: 'https://ofac.treasury.gov/sanctions-programs-and-country-information' },
  { name: '欧盟制裁地图', url: 'https://www.sanctionsmap.eu/' }
];

function clean(value, limit) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, limit || 160);
}

function matchCategory(text, hs) {
  const tariff = readJSON('tariff_reference.json') || { entries: [] };
  const entries = tariff.entries || [];
  const raw = clean(text, 120).toLowerCase();
  const digits = String(hs || raw).replace(/\D/g, '');
  const alias = CATEGORIES.find(function (item) { return item.keys.test(text || ''); });
  let entry = null;
  if (alias) entry = entries.find(function (row) { return row.category === alias.id; }) || null;
  if (!entry && raw) {
    entry = entries.find(function (row) { return String(row.category).toLowerCase() === raw; })
      || entries.find(function (row) { return raw.indexOf(String(row.category).toLowerCase()) >= 0; })
      || null;
  }
  if (!entry && digits) {
    entry = entries.find(function (row) {
      return String(row.hs_prefix || '').split('/').some(function (prefix) {
        const code = prefix.trim();
        return code && digits.indexOf(code) === 0;
      });
    }) || null;
  }
  return { entry: entry, label: alias ? alias.label : (entry ? entry.category : ''), referenceDate: tariff.reference_date || '', official: tariff.official_sources || [] };
}

function marketKey(code) {
  const key = clean(code, 12).toUpperCase();
  return Object.prototype.hasOwnProperty.call(MARKET_TO_VENDOR, key) ? key : (key || 'US');
}

function item(partial) {
  return Object.assign({
    level: 'info',
    title: '',
    detail: '',
    source: '参考资料',
    sourceUrl: '',
    publishedAt: '',
    dataMode: 'reference',
    action: ''
  }, partial);
}

function tariffLookup(options) {
  const opts = options || {};
  const market = marketKey(opts.market);
  const vendorMarket = MARKET_TO_VENDOR[market] || '';
  const matched = matchCategory(opts.category || opts.product || '', opts.hs);
  const duty = DUTY_LINKS[market] || DUTY_LINKS.OTHER;
  const tax = CONSUMPTION_TAX[market] || CONSUMPTION_TAX.OTHER;
  const base = {
    market: market,
    vendorMarket: vendorMarket,
    query: clean(opts.category || opts.product || opts.hs, 120),
    hs: clean(opts.hs, 20),
    referenceDate: matched.referenceDate,
    dataMode: 'reference',
    caveat: '税率为品类级参考，不替代海关归类、官方税则、原产地规则或税务意见。报关前请打开下列官方链接复核。',
    officialSources: matched.official.concat([duty]).filter(function (source, index, all) {
      return source && source.url && all.findIndex(function (row) { return row.url === source.url; }) === index;
    }),
    consumptionTax: Object.assign({ dataMode: 'reference' }, tax),
    live: liveStatus(false)
  };
  if (!matched.entry || !vendorMarket || !matched.entry.markets || !matched.entry.markets[vendorMarket]) {
    return Object.assign(base, {
      status: 'missing',
      category: matched.entry ? matched.entry.category : '',
      categoryLabel: matched.label,
      note: matched.entry
        ? '参考资料没有「' + (matched.label || matched.entry.category) + '」在该市场的税率，未用其他品类补数。'
        : '没有匹配到品类或 HS 前缀，未展示税率。请改用品类名称，或直接打开官方税则。',
      row: null
    });
  }
  const row = matched.entry.markets[vendorMarket];
  const remedy = row.trade_remedy || {};
  return Object.assign(base, {
    status: 'ok',
    category: matched.entry.category,
    categoryLabel: matched.label || matched.entry.category,
    hsPrefix: matched.entry.hs_prefix || '',
    row: {
      mfnRate: row.mfn_rate || '未提供',
      section301: row.section_301 || '',
      rcepRate: row.rcep_rate || '',
      certifications: row.certifications || [],
      labeling: row.labeling || [],
      antiDumping: remedy.anti_dumping && remedy.anti_dumping !== false ? String(remedy.anti_dumping) : '',
      countervailing: remedy.countervailing && remedy.countervailing !== false ? String(remedy.countervailing) : '',
      notes: row.notes || '',
      officialUrl: duty.url,
      officialName: duty.name,
      ftaUrl: 'http://fta.mofcom.gov.cn/'
    }
  });
}

function radar(options) {
  const opts = options || {};
  const market = marketKey(opts.market);
  const platformName = clean(opts.platform, 40) || 'TikTok Shop';
  const tariff = tariffLookup(opts);
  const fx = readJSON('fx_risk.json') || {};
  const logistics = readJSON('logistics_hotspots.json') || {};
  const platforms = (readJSON('platforms.json') || {}).platforms || [];
  const referenceDate = fx.reference_date || tariff.referenceDate || '';

  const tariffItems = [];
  if (tariff.status === 'ok' && tariff.row) {
    const level = tariff.row.antiDumping || tariff.row.section301 ? 'high' : 'medium';
    tariffItems.push(item({
      level: level,
      title: tariff.categoryLabel + ' · ' + market + ' 关税参考',
      detail: 'MFN ' + tariff.row.mfnRate
        + (tariff.row.section301 ? '；加征 ' + tariff.row.section301 : '')
        + (tariff.row.rcepRate ? '；RCEP ' + tariff.row.rcepRate : '')
        + (tariff.row.antiDumping ? '；反倾销 ' + tariff.row.antiDumping : ''),
      source: tariff.row.officialName,
      sourceUrl: tariff.row.officialUrl,
      publishedAt: tariff.referenceDate,
      action: '用 8–10 位 HS 编码到官方税则复核，不要直接把品类区间当报关税率。'
    }));
  } else {
    tariffItems.push(item({
      level: 'info',
      title: '尚未匹配到可展示的关税参考',
      detail: tariff.note,
      source: (DUTY_LINKS[market] || DUTY_LINKS.OTHER).name,
      sourceUrl: (DUTY_LINKS[market] || DUTY_LINKS.OTHER).url,
      publishedAt: tariff.referenceDate,
      action: '打开官方税则，按商品材质和用途归类。'
    }));
  }

  const sanctionItems = [item({
    level: 'medium',
    title: '交易对手与支付通道需要做制裁筛查',
    detail: '目的地市场本身不等于买家、收款行或物流中转国。高风险对手方包括俄罗斯、伊朗等，需单独筛查。',
    source: SANCTION_LINKS[0].name,
    sourceUrl: SANCTION_LINKS[0].url,
    publishedAt: referenceDate,
    action: '下单和收款前核对 OFAC 与欧盟制裁名单。'
  })];
  sanctionItems.push(item({
    level: 'info',
    title: '欧盟制裁地图',
    detail: '与美国清单对照使用，不能互相替代。',
    source: SANCTION_LINKS[1].name,
    sourceUrl: SANCTION_LINKS[1].url,
    publishedAt: referenceDate,
    action: '涉及欧盟买家或欧元结算时打开欧盟制裁地图。'
  }));

  const hotspots = (logistics.hotspots || []).filter(function (row) {
    return row.risk_level === 'high' || row.risk_level === 'medium';
  });
  const logisticsItems = hotspots.map(function (row) {
    return item({
      level: row.risk_level === 'high' ? 'high' : 'medium',
      title: row.name_zh || row.name,
      detail: (row.impact_description || '') + (row.alternative ? ' 替代：' + row.alternative + '。' : ''),
      source: '物流节点参考资料',
      sourceUrl: (logistics.freight_indices && logistics.freight_indices[0] && logistics.freight_indices[0].url) || 'https://en.sse.net.cn/indices/scfinew.jsp',
      publishedAt: '',
      action: '这是航线监控线索，不是今日运价。运价请打开指数页。'
    });
  });

  const platform = platforms.find(function (row) {
    return row.name && platformName.toLowerCase().indexOf(String(row.name).toLowerCase().split(' ')[0]) >= 0;
  }) || platforms.find(function (row) { return row.id === 'tiktok_shop'; });
  const platformItems = platform ? [item({
    level: 'medium',
    title: platform.name + ' 卖家规则入口',
    detail: '参考资料记录的关注点：' + (platform.topics || []).slice(0, 6).join('、') + '。这里没有抓取今日公告。',
    source: platform.name + ' 官方卖家入口',
    sourceUrl: platform.official_url,
    publishedAt: '',
    action: '到卖家中心核对类目禁限售、佣金和履约规则。'
  })] : [];

  const fxItems = [];
  (fx.high_volatility_currencies || []).filter(function (row) { return row.risk_level === 'high'; }).slice(0, 4).forEach(function (row) {
    fxItems.push(item({
      level: 'high',
      title: row.zh_name + '（' + row.currency + '）高波动',
      detail: row.notes || '',
      source: '汇率与支付参考资料',
      sourceUrl: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
      publishedAt: referenceDate,
      action: '报价加缓冲并缩短有效期。实时汇率不使用这份清单里的数字。'
    }));
  });
  (fx.payment_risk_countries || []).filter(function (row) { return row.risk_level === 'high'; }).slice(0, 3).forEach(function (row) {
    fxItems.push(item({
      level: 'high',
      title: row.zh_name + ' 收款风险',
      detail: row.payment_advice || '',
      source: '汇率与支付参考资料',
      sourceUrl: SANCTION_LINKS[0].url,
      publishedAt: referenceDate,
      action: '新客户先做信用和制裁审查，再决定预付或信用证。'
    }));
  });

  return {
    title: '风险雷达',
    market: market,
    platform: platformName,
    referenceDate: referenceDate,
    dataMode: 'reference',
    caveat: '雷达来自参考资料与官方来源，不是实时评分，也不替代法律、税务、海关或制裁意见。',
    categories: [
      { id: 'tariff', label: '关税', items: tariffItems },
      { id: 'sanctions', label: '制裁与合规', items: sanctionItems },
      { id: 'logistics', label: '物流', items: logisticsItems },
      { id: 'platform', label: '平台规则', items: platformItems },
      { id: 'fx', label: '汇率与支付', items: fxItems }
    ],
    freightIndices: (logistics.freight_indices || []).map(function (row) {
      return { name: row.name, url: row.url, description: row.description };
    }),
    live: liveStatus(!!opts.live)
  };
}

function liveStatus(requested) {
  let enabled = false;
  try { enabled = require('./ds-search').enabled(); } catch (error) { enabled = false; }
  if (!requested) {
    return { requested: false, status: 'skipped', note: '未请求实时检索。参考税率不会被搜索摘要替换。', items: [] };
  }
  if (!enabled) {
    return { requested: true, status: 'unconfigured', note: '未配置 DS_API_KEY，实时风险和关税变更保持空白。', items: [] };
  }
  return { requested: true, status: 'pending', note: '', items: [] };
}

async function attachLive(brief, domain) {
  if (!brief.live || !brief.live.requested || brief.live.status !== 'pending') return brief;
  try {
    const live = require('./tradehot').live;
    const result = await live.searchDomain(domain, { market: brief.market || '', category: brief.category || brief.categoryLabel || brief.query || '' });
    if (result && result.engine === 'disabled') {
      brief.live = { requested: true, status: 'unconfigured', note: '未配置 DS_API_KEY，实时风险和关税变更保持空白。', items: [] };
      return brief;
    }
    const items = (result && result.items) || [];
    brief.live = {
      requested: true,
      status: items.length ? 'ok' : (result && result.errors && result.errors.length ? 'failed' : 'empty'),
      note: items.length ? '实时检索只作为补充线索，参考税率和参考条目没有被覆盖。' : ((result && result.errors && result.errors[0] && result.errors[0].message) || '实时检索没有返回条目。'),
      items: items.slice(0, 6).map(function (row) {
        return {
          title: row.title || '',
          detail: row.summary || '',
          url: row.url || '',
          source: row.source || '网络来源',
          publishedAt: row.published_date || '',
          dataMode: 'live'
        };
      }).filter(function (row) { return row.title && row.url; })
    };
  } catch (error) {
    brief.live = { requested: true, status: 'failed', note: '实时检索失败：' + error.message, items: [] };
  }
  return brief;
}

async function radarWithLive(options) {
  const brief = radar(options);
  return attachLive(brief, 'fx');
}

async function tariffWithLive(options) {
  const brief = tariffLookup(options);
  return attachLive(brief, 'tariff');
}

module.exports = {
  radar: radar,
  tariffLookup: tariffLookup,
  radarWithLive: radarWithLive,
  tariffWithLive: tariffWithLive,
  matchCategory: matchCategory
};
