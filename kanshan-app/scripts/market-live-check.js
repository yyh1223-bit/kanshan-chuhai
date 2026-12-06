'use strict';

const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { test } = require('node:test');
const { registry } = require('../server/market-sources');
const { calculate, liveOpportunities, productResearch } = require('../server/market-skills');
const { search, createDiscovery } = require('../server/market-discovery');
const { createMarketAccount } = require('../server/market-account');

test('live market discards sample rows and separates policy context from opportunities', async () => {
  const adapter = {
    id: 'tradehot', name: '公开资料', status: () => 'pending',
    load: () => ({ status: 'connected', items: [
      { title: '不应出现的样本', originalUrl: 'https://example.org/sample', dataMode: 'sample' },
      { title: '缺少链接', dataMode: 'real' },
      { title: '真实政策测试响应', originalUrl: 'https://example.org/rule', dataMode: 'real', dataType: 'policy' }
    ] })
  };
  const { items } = await registry({ mode: 'live', adapters: [adapter] }).collect();
  assert.equal(items.length, 1);
  assert.equal(items[0].dataMode, 'real');
  assert.deepEqual(liveOpportunities({ query: '真实政策', market: 'US' }, items), []);
  const query = { query: '水壶', market: 'US' };
  const { items: web } = await registry({ mode: 'live', adapters: [{
    ...adapter, id: 'zhihu-global',
    load: () => ({ items: [{ title: '水壶使用评测', originalUrl: 'https://example.org/review', dataMode: 'real', dataType: 'web_signal' }] })
  }] }).collect();
  assert.equal(liveOpportunities(query, web)[0].sufficiency.label, '待验证假设');
  const report = productResearch({ product: '水壶', market: 'US' }, items.concat(web), calculate(), true);
  assert.equal(report.decisionCode, 'needs_evidence');
  assert.equal(report.charts, null);
});

test('starter search works without a product and only promotes matching real results', async () => {
  const plan = search({ query: '想做亚马逊的美国宠物用品', market: 'US' });
  assert.equal(plan.product, '宠物用品');
  assert.match(plan.queries['zhihu-global'], /pet supplies United States/);
  let calls = 0;
  const collect = async ({ query }) => {
    calls++;
    return {
      sources: [{ id: 'zhihu-global', available: true, execution: 'done' }],
      items: [
        { id: 'fixture', adapter: 'zhihu-global', dataMode: 'real', dataType: 'web_signal',
          originalUrl: 'https://store.example.org/item', title: 'Generic catalog', summary: '' },
        { id: 'mock', adapter: 'zhihu-global', dataMode: 'mock', dataType: 'web_signal',
          originalUrl: 'https://store.example.org/demo', title: query, summary: '' },
        ...(query === '桌面理线夹' ? [
          { id: 'review', adapter: 'zhihu-global', dataMode: 'real', dataType: 'web_signal',
            originalUrl: 'https://review.example.org/clips', title: 'Testing cord clips on a desk', summary: '' },
          { id: 'copy', adapter: 'zhihu-global', dataMode: 'real', dataType: 'web_signal',
            originalUrl: 'https://review.example.org/clips?utm_source=test', title: 'Testing cord clips', summary: '' }
        ] : [])
      ]
    };
  };
  const discover = createDiscovery(collect, liveOpportunities);
  const [first, second] = await Promise.all([discover({}), discover({ market: 'US', goal: 'small' })]);
  assert.deepEqual(first, second);
  assert.equal(calls, 3);
  assert.equal(first.opportunities.length, 1);
  assert.equal(first.opportunities[0].name, '桌面理线夹');
  assert.equal(first.opportunities[0].evidence.length, 1);
  const report = productResearch({ product: '桌面理线夹', market: 'US' }, (await collect({ query: '桌面理线夹' })).items.filter((row) => row.dataMode === 'real'), calculate(), true);
  assert.deepEqual(report.evidence.map((item) => item.id), ['review']);
  assert.deepEqual(report.searchLeads.map((item) => item.id), ['fixture']);
});

test('Supabase report calls require a verified session and use the signed-in token', async () => {
  const origin = 'https://app.example.org';
  const account = createMarketAccount({
    url: 'https://example.supabase.co', key: 'sb_publishable_unit_test', publicOrigin: origin,
    async fetcher(resource, options) {
      const url = new URL(resource);
      assert.equal(url.origin, 'https://example.supabase.co');
      assert.equal(options.headers.apikey, 'sb_publishable_unit_test');
      if (url.pathname === '/auth/v1/token') {
        assert.equal(url.searchParams.get('grant_type'), 'password');
        return Response.json({ access_token: 'unit.test.token', expires_in: 3600, user: { email: 'user@example.org' } });
      }
      assert.equal(options.headers.Authorization, 'Bearer unit.test.token');
      if (url.pathname === '/auth/v1/user') return Response.json({ id: 'from-auth', email: 'user@example.org' });
      assert.equal(url.pathname, '/rest/v1/market_research_reports');
      if (options.method === 'POST') {
        const payload = JSON.parse(options.body);
        assert.deepEqual(Object.keys(payload), ['document']);
        assert.deepEqual(payload.document.references, []);
        return Response.json([{ id: 'saved' }]);
      }
      return Response.json([]);
    }
  });
  const req = (body, headers) => Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    headers: { origin, 'content-type': 'application/json', ...headers }
  });
  const res = { setHeader: (key, value) => { res[key] = value; } };
  await assert.rejects(() => account.list(req({})), { status: 401 });
  await assert.rejects(() => account.signIn(req({}, { origin: 'https://other.example.org' }), res), { status: 403 });
  await account.signIn(req({ email: 'user@example.org', password: 'unit test only' }), res);
  assert.match(res['Set-Cookie'], /HttpOnly; SameSite=Strict; Max-Age=3600; Secure$/);
  const signedIn = req({}, { cookie: 'kanshan_market_session=unit.test.token' });
  assert.equal((await account.status(signedIn)).email, 'user@example.org');
  assert.equal(await account.save(await account.user(signedIn), {
    input: { product: '水壶' }, costs: calculate(),
    report: { evidence: [{ adapter: 'zhihu', summary: '不得随报告写入来源摘要' }] }
  }), 'saved');
  assert.deepEqual(await account.list(signedIn), { reports: [] });
  await assert.rejects(() => account.remove(req({ id: '735ffe59-61dc-4c0f-9cb5-faf9bcbaeef1' },
    { cookie: 'kanshan_market_session=unit.test.token' })), { status: 404 });
});
