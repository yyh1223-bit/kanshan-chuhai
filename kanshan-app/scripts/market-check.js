'use strict';

const assert = require('node:assert/strict');
const { registry } = require('../server/market-sources');
process.env.MARKET_MODE = 'demo';
const market = require('../server/market');
const { calculate, mockCosts, productResearch } = require('../server/market-skills');

async function main() {
  const partial = registry({
    adapters: [
      { id: 'blocked', name: '超时源', group: '需求', status: () => 'pending', load: () => new Promise(() => {}) },
      { id: 'bad', name: '异常源', group: '电商', status: () => 'pending', load: () => { throw new Error('private server detail'); } },
      { id: 'working', name: '本地样例', group: '经验', status: () => 'demo',
        load: () => ({ items: [{ title: '独立样例', originalUrl: 'javascript:alert(1)', dataMode: 'mock' }] }) },
      { id: 'disabled', name: '停用源', group: '需求', status: () => 'demo', load: () => { throw new Error('should not run'); } }
    ],
    disabled: ['disabled'], timeout: 50
  });
  const split = await partial.collect();
  assert.equal(split.items.length, 1);
  assert.equal(split.items[0].originalUrl, null);
  assert.equal(split.sources.find((source) => source.id === 'bad').detail, '本次读取失败。');
  assert.equal(split.sources.find((source) => source.id === 'blocked').status, 'failed');
  assert.equal(split.sources.find((source) => source.id === 'disabled').status, 'disabled');
  assert(split.sources.find((source) => source.id === 'working').lastUpdatedAt);

  const demo = await market.radar({ opportunityId: 'quiet-fountain', sources: ['demo-demand'] });
  assert.equal(demo.opportunities.length, 1);
  assert.equal(demo.opportunities[0].sufficiency.independent, 1);
  assert.equal(demo.opportunities[0].sufficiency.label, '待验证假设');
  assert(demo.opportunities[0].evidence.every((item) => item.dataMode === 'mock' && item.originalUrl === null));
  assert.equal((await market.radar({ budget: 1, sources: ['demo-demand'] })).opportunities.length, 0);
  assert.equal((await market.radar({ sources: [] })).opportunities.length, 0);
  const cross = await market.radar({ sources: ['demo-domestic', 'demo-demand', 'demo-commerce', 'demo-supply'] });
  assert.deepEqual(cross.opportunities.map((item) => item.path).sort(), ['A', 'B', 'C', 'D', 'E']);
  assert(cross.opportunities.every((item) => item.sufficiency.realPlatforms === 0));

  const costs = Object.fromEntries(Object.entries(mockCosts).map(([id, value]) => [id, { value, source: 'estimate' }]));
  costs.purchase.source = 'quote';
  const totals = calculate(costs);
  assert.deepEqual(totals.totals, { cost: 24.56, commission: 2.56, profit: 7.44, breakeven: 23.92 });
  assert.equal(totals.rows.find((row) => row.id === 'purchase').source, 'quote');
  assert.equal(calculate({ ...costs, commission: { value: 100 } }).totals.breakeven, null);
  assert.equal(calculate({ ...costs, purchase: { value: '' } }).totals, null);

  const streamed = [];
  const result = await market.research({
    product: '静音宠物饮水机', market: 'US', platform: 'Amazon', opportunityId: 'quiet-fountain',
    costs, sources: ['demo-demand', 'demo-commerce', 'demo-supply'], requestId: 'smoke-market'
  }, (step) => streamed.push(step));
  assert.equal(result.report.verdict, '现有证据不足，需要继续验证');
  const fixtures = ['demand', 'commerce', 'supply', 'policy'].map((dataType, index) => ({
    id: dataType, adapter: dataType, platform: dataType, originalUrl: 'https://example.com/' + dataType,
    dataType, dataMode: 'real', scenarioId: 'quiet-fountain', stance: 'support'
  }));
  const verifiedInput = { product: '静音宠物饮水机', market: 'US', supply: '可小批量取样', budget: 220 };
  const reviewed = calculate(Object.fromEntries(Object.entries(mockCosts).map(([id, value]) =>
    [id, { value, source: 'user' }])));
  assert.equal(productResearch(verifiedInput, fixtures, totals).decisionCode, 'further_research');
  assert.equal(productResearch(verifiedInput, fixtures, reviewed).decisionCode, 'low_cost_test');
  assert.equal(productResearch(verifiedInput, fixtures, calculate({ ...costs, price: { value: 1 } })).decisionCode, 'not_suitable');
  assert.equal(result.report.actions.length, 3);
  assert(result.report.counterEvidence.length);
  assert(result.steps.some((step) => step.id === 'tiktok-shop' && step.status === 'skipped'));
  assert(streamed.every((step) => step.requestId === 'smoke-market'));
  assert(streamed.some((step) => step.status === 'running'));
  assert(result.steps.some((step) => step.id === 'demo-demand' && step.evidenceIds.length));
  const unrelated = await market.research({ product: '野营帐篷', market: 'US', platform: 'Amazon', sources: ['demo-demand'] });
  assert.equal(unrelated.report.evidence.length, 0);
  assert.equal(unrelated.report.charts, null);
  assert.equal(unrelated.costs.totals, null);
  await assert.rejects(market.research({ market: 'US', platform: 'Amazon', link: 'file:///etc/passwd' }), /商品链接/);
  await assert.rejects(market.radar(null), /需为对象/);
  console.log('PASS source isolation, provenance, opportunity paths, cost model, and research steps');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
