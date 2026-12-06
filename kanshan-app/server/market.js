'use strict';

const { HttpError } = require('./http');
const { registry, clean, marketCode, markets, publicURL } = require('./market-sources');
const skills = require('./market-skills');
const discovery = require('./market-discovery');

const mode = process.env.MARKET_MODE === 'demo' ? 'demo' : 'live';
const live = mode === 'live';
const sources = registry({ mode, disabled: (process.env.MARKET_DISABLED_SOURCES || '').split(',').map((id) => id.trim()) });

const discoverLive = discovery.createDiscovery(sources.collect, skills.liveOpportunities);

function sourceOptions() {
  return { mode, sources: sources.list(), markets, platforms: skills.platforms, paths: skills.paths,
    categories: live ? [] : ['宠物用品', '旅行收纳', '家居办公'],
    goals: live ? discovery.goals : {}, costFields: skills.costFields, mockCosts: live ? {} : skills.mockCosts };
}

function validateBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'INVALID_MARKET_BODY', '请求参数需为对象。', false);
  }
  if (body.sources !== undefined && (!Array.isArray(body.sources) || body.sources.length > 32 ||
      body.sources.some((id) => typeof id !== 'string'))) {
    throw new HttpError(400, 'INVALID_MARKET_SOURCES', '数据源需为来源编号列表。', false);
  }
  if (body.budget != null && body.budget !== '' && skills.number(body.budget) === null) {
    throw new HttpError(400, 'INVALID_MARKET_BUDGET', '试样预算需为 0 至 1000000 USD。', false);
  }
}

async function radar(body = {}) {
  validateBody(body);
  const { query, market, category, sources: selected } = body;
  const selectedMarket = marketCode(market) || (live && query ? 'US' : '');
  const plan = discovery.search({ query, market: selectedMarket });
  const gathered = await sources.collect({
    sources: selected, query: live ? plan.product : clean(query, 100) || '跨境电商 选品 供应链', market: selectedMarket,
    queries: live ? plan.queries : undefined, category: clean(category, 80)
  });
  return {
    mode, opportunities: live ? skills.liveOpportunities({ ...body, query: plan.product, market: selectedMarket }, gathered.items, plan.terms) : skills.opportunityDiscovery(body, gathered.items),
    signals: live ? gathered.items : [], sources: gathered.sources, skill: 'opportunity-discovery',
    categories: sourceOptions().categories,
    refreshedAt: new Date().toISOString()
  };
}

function discover(body) {
  validateBody(body);
  if (!live) throw new HttpError(503, 'DISCOVERY_LIVE_REQUIRED', '起步选品需要启用真实数据来源。', false);
  if (body.market && !Object.hasOwn(markets, marketCode(body.market))) {
    throw new HttpError(400, 'INVALID_MARKET', '请选择支持的目标市场。', false);
  }
  return discoverLive(body);
}

function inputs(body) {
  const input = {
    product: clean(body.product, 120), link: publicURL(clean(body.link, 2000)),
    imageName: clean(body.imageName, 180), market: marketCode(body.market), platform: clean(body.platform, 40),
    budget: skills.number(body.budget), supply: clean(body.supply, 500),
    opportunityId: clean(body.opportunityId, 80), stage: body.stage === 'existing' ? 'existing' : 'starting'
  };
  if (body.link && !input.link) throw new HttpError(400, 'INVALID_MARKET_LINK', '商品链接需使用有效的 HTTP 或 HTTPS 地址。', false);
  if (!input.product && !input.link && !input.imageName) throw new HttpError(400, 'MISSING_MARKET_PRODUCT', '请填写商品名称、链接或选择商品图片。', false);
  if (!Object.hasOwn(markets, input.market)) throw new HttpError(400, 'INVALID_MARKET', '请选择目标市场。', false);
  if (!skills.platforms.includes(input.platform)) throw new HttpError(400, 'INVALID_PLATFORM', '请选择经营平台。', false);
  return input;
}

async function research(body = {}, send = () => {}) {
  validateBody(body);
  const input = inputs(body);
  const requestId = clean(body.requestId, 80);
  const steps = new Map();
  function step(id, label, status, summary, evidenceIds = []) {
    const detail = { id, label, status, summary, evidenceIds };
    steps.set(id, detail);
    send({ requestId, id, label, status });
  }

  step('input', '录入研究范围', 'done',
    input.imageName ? '已记录本地图片名称，本阶段未识图。' : '目标市场、平台与商品上下文已确认。');
  const scenario = live ? null : skills.findScenario(input);
  const plan = discovery.search({ query: input.product, market: input.market });
  if (live) input.product = plan.product;
  const gathered = await sources.collect({
    queries: live ? plan.queries : undefined, query: input.product, market: input.market, category: scenario?.category || '', sources: body.sources
  }, (item) => {
    const label = (item.status === 'demo' ? '读取样本 · ' : '读取 · ') + item.name;
    step(item.id, label, item.execution, item.execution === 'running' ? '' : item.detail || '读取 ' + item.count + ' 条。');
  });
  for (const source of gathered.sources) {
    if (!steps.has(source.id)) {
      step(source.id, source.name, 'skipped', !source.available ? '未配置、未获授权或已在服务端停用。' : '当前未选择此来源。');
    }
  }

  step('costs', '测算单件成本与盈亏平衡', 'running', '');
  const costs = skills.calculate(body.costs);
  step('costs', '测算单件成本与盈亏平衡', costs.totals ? 'done' : 'skipped',
    costs.totals ? '按输入值计算，保留每项参数口径。' : '缺少参数：' + costs.missing.join('、'));
  step('analysis', '调用选品规则并生成行动', 'running', '');
  const report = skills.productResearch(input, gathered.items, costs, live);
  gathered.sources.forEach((source) => {
    const record = steps.get(source.id);
    record.evidenceIds = report.evidence.filter((item) => item.adapter === source.id).map((item) => item.id);
  });
  step('analysis', '调用选品规则并生成行动', 'done', report.basis, report.evidence.map((item) => item.id));
  return { input, report, costs, sources: gathered.sources, steps: Array.from(steps.values()), mode, skill: 'product-research' };
}

module.exports = { sourceOptions, radar, discover, research };
