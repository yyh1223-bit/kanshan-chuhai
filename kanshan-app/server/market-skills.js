'use strict';

const { createHash } = require('node:crypto');
const { scenarios } = require('./market-samples');
const { clean, marketCode } = require('./market-sources');
const discovery = require('./market-discovery');

const paths = {
  A: '国内热点驱动', B: '海外需求驱动', C: '电商市场驱动', D: '供应链驱动', E: '个人经营驱动'
};
const platforms = ['TikTok Shop', 'Amazon', 'Shopee', 'Lazada', '其他'];
const costFields = [
  ['price', '预计售价'], ['purchase', '采购成本'], ['domestic', '国内物流'], ['international', '国际物流'],
  ['commission', '平台佣金（%）'], ['marketing', '营销成本'], ['tax', '税费'], ['returns', '退货及退款损耗']
];
const mockCosts = { price: 32, purchase: 8, domestic: 1, international: 6, commission: 8, marketing: 3, tax: 2, returns: 2 };

function number(value, max = 1000000) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= max ? Math.round(parsed * 100) / 100 : null;
}

function makeActions(product) {
  return [
    { id: 'demand', title: '验证目标用户需求', purpose: '识别可用来区分竞品的真实痛点。',
      steps: ['打开目标市场的竞品或公开消费讨论。', '记录出现场景、原话和出处，保留反向反馈。'],
      done: '至少记录 3 条可追溯反馈，并写出 1 个反例。', output: '场景、问题描述和不能确认的部分。' },
    { id: 'supply', title: '向三家供应商询价并确认起订量', purpose: '核实 ' + product + ' 是否能小批量测试。',
      steps: ['使用相同的商品规格询价。', '核对样品费、起订量、交期和补发条款。'],
      done: '取得 3 份可对照报价并选出 1 个可试样方案。', output: '真实报价、最小测试预算和供货风险。' },
    { id: 'cost', title: '复算两档售价并检查准入', purpose: '判断拿样前可接受的成本和风险。',
      steps: ['把确认过的采购、物流、佣金与退货损耗填写到成本表。', '核对目的国及经营平台的官方准入规则。'],
      done: '保存 2 套售价结果和相关的官方页面。', output: '单件盈亏平衡价与仍待确认的合规要求。' }
  ];
}

function scenarioEvidence(scenario, items) {
  return items.filter((item) => {
    if (item.scenarioId) return item.scenarioId === scenario.id;
    if (item.market !== scenario.market) return false;
    return scenario.domesticPattern.test(item.title + ' ' + item.summary);
  });
}

function evidenceLevel(items) {
  const independent = new Set(items.filter((item) => item.stance !== 'counter').map((item) => item.adapter)).size;
  const real = items.filter((item) => item.dataMode === 'real' && item.originalUrl && item.stance !== 'counter');
  const realPlatforms = new Set(real.map((item) => item.platform)).size;
  if (independent <= 1 || realPlatforms < 2) return {
    label: '待验证假设', independent, realPlatforms,
    detail: independent <= 1 ? '只有一个来源或没有匹配来源。' : '有多个来源线索，实际市场交叉验证仍不足。'
  };
  return { label: '已有多平台线索', independent, realPlatforms, detail: '仍需检查口径、时间、采样偏差与反证。' };
}

function opportunityDiscovery(input, items) {
  const market = marketCode(input.market);
  const budget = number(input.budget);
  const query = clean(input.query, 100).toLowerCase();
  const requested = clean(input.opportunityId, 80);
  const supply = clean(input.supply, 300);
  return scenarios.flatMap((scenario) => {
    if (requested && scenario.id !== requested) return [];
    if (market && market !== scenario.market) return [];
    if (input.platform && input.platform !== scenario.platform) return [];
    if (input.category && input.category !== scenario.category) return [];
    if (input.path && input.path !== scenario.path) return [];
    if (budget !== null && budget < scenario.budget) return [];
    const evidence = scenarioEvidence(scenario, items);
    const tailored = supply ? '已记录供货条件。请用现有资源核对候选商品的规格和最小下单量。'
      : input.stage === 'existing' ? '可以比较现有供货资源和内容能力；实际店铺数据未读取。'
        : scenario.path === 'E' ? '这是已有店铺情境示例；当前可先做用户访谈。'
          : '可从目标用户访谈和小批量询价开始，先测关键假设。';
    if (query && !scenario.pattern.test(query) && ![scenario.product, scenario.category, scenario.audience].some((part) => part.toLowerCase().includes(query))) return [];
    if (!evidence.length) return [];
    return [{
      id: scenario.id, name: scenario.product, market: scenario.market, category: scenario.category, platform: scenario.platform,
      audience: scenario.audience, path: scenario.path, pathLabel: paths[scenario.path], concept: scenario.concept,
      minimumBudget: scenario.budget, budgetSource: '模拟试样预算', mode: 'mock', risk: scenario.risk, fit: tailored,
      domestic: evidence.find((item) => item.dataType === 'domestic')?.title ||
        '尚未核验真实国内热度，先对照公开行业材料和国内供货样品。',
      evidence, sufficiency: evidenceLevel(evidence), action: makeActions(scenario.product)[0]
    }];
  });
}

function liveOpportunities(input, items, terms = discovery.search(input).terms) {
  const name = clean(input.query, 100);
  const market = marketCode(input.market);
  if (!name || !market || (input.path && input.path !== 'B')) return [];
  /* 知乎站内经验（experience）与全网公开网页（web_signal）都能当机会证据；
   * 只认 web_signal 会把知乎本身挡在门外，与「以知乎为主」直接冲突。 */
  const evidence = uniqueLinks(items.filter((item) => item.dataMode === 'real' &&
    (item.dataType === 'web_signal' || item.dataType === 'experience') &&
    discovery.mentions(item, terms))).slice(0, 6);
  if (!evidence.length) return [];
  const id = 'live-' + createHash('sha256').update(JSON.stringify([name, market])).digest('hex').slice(0, 20);
  if (input.opportunityId && input.opportunityId !== id) return [];
  return [{
    id, name, market, category: clean(input.category, 80), platform: clean(input.platform, 40),
    audience: '待确认目标人群', path: 'B', pathLabel: '公开网页线索', mode: 'live',
    concept: '从相关评测、使用讨论和产品资料核查实际需求。', minimumBudget: null, budgetSource: '待实际询价',
    risk: '网页匹配无法确认销量、需求强度、目标地区或供货条件。',
    fit: '先核实使用场景与实际报价，再判断是否适合你的经营条件。',
    domestic: '待补国内产业及供应链证据。', evidence,
    sufficiency: { label: '待验证假设', detail: '找到 ' + evidence.length + ' 条相关公开网页。请核对原文是否适用于目标市场。' },
    action: makeActions(name)[0]
  }];
}

function linkKey(item) {
  if (!item.originalUrl) return '';
  const url = new URL(item.originalUrl);
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_')) url.searchParams.delete(key);
  return url.href;
}

function uniqueLinks(items) {
  const seen = new Set();
  return items.filter((item) => {
    const address = linkKey(item);
    if (!address || seen.has(address)) return false;
    seen.add(address);
    return true;
  });
}

function findScenario(input) {
  return scenarios.find((scenario) =>
    (!input.opportunityId || input.opportunityId === scenario.id) &&
    (!input.market || input.market === scenario.market) && scenario.pattern.test(input.product));
}

function money(value) { return (Math.round(value * 100) || 0) / 100; }

function calculate(costs = {}) {
  const rows = costFields.map(([id, label]) => {
    const field = costs?.[id] || {};
    return {
      id, label, value: number(field.value, id === 'commission' ? 100 : 1000000),
      source: ['user', 'quote', 'estimate'].includes(field.source) ? field.source : 'estimate'
    };
  });
  const values = Object.fromEntries(rows.map((row) => [row.id, row.value]));
  const missing = rows.filter((row) => row.value === null);
  if (missing.length) return { currency: 'USD', rows, missing: missing.map((row) => row.label), totals: null };
  const fixed = rows.filter((row) => !['price', 'commission'].includes(row.id)).reduce((sum, row) => sum + row.value, 0);
  const fee = values.commission / 100;
  const commission = values.price * fee;
  const breakeven = fee < 1 ? Math.ceil(fixed / (1 - fee) * 100 - 1e-9) / 100 : null;
  return {
    currency: 'USD', rows, missing: [],
    totals: { cost: money(fixed + commission), commission: money(commission), profit: money(values.price - fixed - commission), breakeven }
  };
}

const sections = [
  ['市场需求', ['demand', 'web_signal'], '搜索趋势、季节性和购买意愿还需核验。'],
  ['消费者分析', ['demand'], '先收集真实使用场景、购买动机、痛点和反向反馈。'],
  ['竞争分析', ['commerce'], '核对目标平台的实际价格、卖点、差评与竞争强度。'],
  ['商品分析', ['commerce', 'demand'], '用样品验证规格、性能、质量要求和组合差异。'],
  ['供应链分析', ['supply'], '补供应商报价、起订量、交期和一件代发条件。'],
  ['营销与内容', ['commerce'], '先拟两个卖点的测试脚本，再评估展示效果。'],
  ['行业经验与风险', ['experience', 'policy', 'industry'], '检查经验适用条件和最新的官方准入、知识产权、库存及物流风险。'],
  ['个人适配度', [], '根据预算、经验、现有供应链和店铺定位核查。']
];

function productResearch(input, items, costs, live = false) {
  const scenario = live ? undefined : findScenario(input);
  const { terms } = discovery.search({ query: input.product, market: input.market });
  /* live 模式下所有来源一视同仁：证据必须与商品词相关。
   * 原来 tradehot 是直接短路进证据的，结果 Federal Register 的全量公告（钢轮、电信）把证据刷满，
   * 真正与商品相关的网页反而被压到后面。现在不相关的统一降级成「待验证线索」。 */
  const realItems = uniqueLinks(items.filter((item) => item.dataMode === 'real' && item.originalUrl));
  const relevant = live ? realItems.filter((item) => discovery.mentions(item, terms))
    : scenario ? scenarioEvidence(scenario, items) : items.filter((item) =>
    item.dataMode === 'real' && item.dataType === 'experience' && item.market === input.market
  );
  const matched = new Set(relevant.map(linkKey));
  /* 线索用更宽的口径：中文词再放宽到词头两字（"宠物饮水机" → "宠物"），
   * 否则 Federal Register 那种全量公告会把线索列表刷成钢轮、电信医保等无关条目。 */
  const leadTerms = [...new Set(terms.concat(terms
    .filter((term) => /\p{Script=Han}/u.test(term) && term.length > 3)
    .map((term) => term.slice(0, 2))))];
  const searchLeads = live ? realItems
    .filter((item) => !matched.has(linkKey(item)) && discovery.mentions(item, leadTerms))
    .sort((a, b) => (b.dataType === 'policy' ? 1 : 0) - (a.dataType === 'policy' ? 1 : 0))
    .slice(0, 8) : [];
  const product = input.product || '这个商品';
  /* live 模式原来固定返回「待验证假设」，导致即使拿到 4 个独立站点也判「证据不足」。
   * 这里沿用 mock 模式的口径：独立来源 >1 且可追溯站点 ≥2 才算「已有多平台线索」。 */
  const liveConfirmed = relevant.filter((item) => item.dataMode === 'real' && item.originalUrl);
  const livePlatforms = new Set(liveConfirmed.map((item) => item.platform)).size;
  const sufficient = live ? {
    // 独立性看站点，不看适配器：DeepSeek 一个适配器也会返回 4 个互不相干的网站
    label: livePlatforms >= 2 ? '已有多平台线索' : '待验证假设',
    independent: livePlatforms, realPlatforms: livePlatforms,
    detail: livePlatforms >= 2
      ? '来自 ' + livePlatforms + ' 个可追溯站点，仍需结合商品规格、市场和原文核实口径与时效。'
      : '可追溯来源不足两个，政策资料与网页线索都还需核实。'
  } : evidenceLevel(relevant);
  const overBudget = scenario && input.budget !== null && input.budget < scenario.budget;
  const negativeProfit = costs.totals && costs.totals.profit < 0;
  // Readiness depends on attributable evidence and reviewed inputs; demo rows never qualify.
  const confirmed = relevant.filter((item) => item.dataMode === 'real' && item.originalUrl);
  const sufficientTypes = ['demand', 'commerce', 'supply', 'policy'].every((type) =>
    confirmed.some((item) => item.dataType === type && item.stance !== 'counter'));
  const reviewedCosts = costs.totals && costs.rows.every((row) => row.source !== 'estimate');
  let decisionCode = 'needs_evidence';
  let verdict = '现有证据不足，需要继续验证';
  let basis = live ? (relevant.some((item) => item.adapter !== 'tradehot')
    ? '已找到与商品相关的资料，仍需核实真实购买需求、竞品和供应链。'
    : '本次检索尚未找到足以判断该商品的直接证据。')
    : '现有线索不足以支持市场判断。样本与模拟数据用于演示流程。';
  if (negativeProfit) {
    decisionCode = 'not_suitable';
    verdict = '按当前参数，暂时不适合';
    basis = '当前填写的售价低于成本测算所需水平。请核实每项输入再判断。';
  } else if (sufficient.realPlatforms >= 2) {
    if (sufficientTypes && reviewedCosts && input.budget !== null && !overBudget && input.supply &&
        costs.totals.profit > 0 && !confirmed.some((item) => item.stance === 'counter')) {
      decisionCode = 'low_cost_test';
      verdict = '适合低成本测试';
      basis = '资料与已填写参数支持先试样。实际投放前须核验准入、履约和退货条件。';
    } else {
      decisionCode = 'further_research';
      verdict = '值得进一步研究';
      basis = '目前有多平台可追溯线索，仍需补齐报价、准入或对照证据。';
    }
  }
  const fit = overBudget ? '预算低于该演示方向的试样假设。可先访谈和询价，暂缓进货。'
    : input.supply ? '已记录你提交的供应链资源。先核对可拿样规格、报价和交付条件。'
      : '供应链条件尚未填写。先询价，并保留不同起订量的方案。';
  return {
    decisionCode, verdict, basis, fit, sufficiency: sufficient, evidence: relevant,
    searchLeads, counterEvidence: relevant.filter((item) => item.stance === 'counter').map((item) => item.id),
    assumptions: ['当前预算按 USD 填写。', live ? '公开政策条目属于市场背景，是否适用于该商品仍需核验。'
      : '样本与模拟数据仅演示流程。', '仅对填写的成本参数计算，售后、税率和合规仍需核实。'],
    gaps: ['目标平台可核验的成交与评价', '供应商正式报价、起订量与交期', '最新官方准入和履约规则'],
    sections: sections.map(([label, kinds, next]) => ({
      label, next: label === '个人适配度' ? fit : next,
      evidenceIds: relevant.filter((item) => kinds.includes(item.dataType)).slice(0, 4).map((item) => item.id)
    })),
    charts: scenario?.trend && relevant.some((item) => item.adapter === 'demo-demand') ? {
      mode: 'mock', trend: scenario.trend,
      prices: relevant.some((item) => item.adapter === 'demo-commerce') ? scenario.prices : []
    } : null,
    risks: scenario ? [scenario.risk] : ['核实知识产权、商品安全、目标平台准入和库存周转风险。'],
    actions: makeActions(product)
  };
}

module.exports = { paths, platforms, costFields, mockCosts, number, calculate, findScenario, opportunityDiscovery, liveOpportunities, productResearch };
