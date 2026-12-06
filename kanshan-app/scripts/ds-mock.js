/* 本地假 DeepSeek Search/Fetch 端点 —— 只用于联调接线，返回的全部是假数据。
 *
 * 用途：还没拿到 DS_API_KEY 时，先确认「实时检索 → 条目 → 报告」整条链路是通的，不花钱。
 *
 *   node scripts/ds-mock.js                       # 起在 127.0.0.1:8799
 *   DS_API_BASE_URL=http://127.0.0.1:8799 DS_API_KEY=test node server/index.js
 *   curl "http://localhost:4173/api/tradehot/live?market=US&category=宠物用品"
 *
 * 注意：这里的标题、数字、链接都是编的，只能出现在联调里，不要用它对客户演示。
 * 真实数据请填 DS_API_KEY 后直连 api.deepseek.com。
 */
'use strict';
const http = require('http');

const SITES = {
  'hts.usitc.gov': { name: 'USITC HTS', authority: 4 },
  'customs.gov.cn': { name: '中国海关总署', authority: 4 },
  'reuters.com': { name: 'Reuters', authority: 3 },
  'freightos.com': { name: 'Freightos', authority: 2 },
  'trade.gov': { name: 'Trade.gov', authority: 4 }
};

function pool(query) {
  const q = query.toLowerCase();
  const rows = [];
  if (q.includes('site:hts.usitc.gov') || q.includes('duty rate')) {
    rows.push({ site: 'hts.usitc.gov', title: 'HTS 9503.00.00 — Toys, duty rate 0%', snippet: 'Harmonized Tariff Schedule heading 9503 toys: general rate free. Chapter 95 notes updated 2026.', date: '2026-11-20T00:00:00Z' });
  }
  if (q.includes('tariff change') || q.includes('customs requirement')) {
    rows.push({ site: 'trade.gov', title: 'Section 301 exclusions expire for consumer goods', snippet: 'USTR announced that certain exclusions will lapse, raising effective duties. Importers should review entries before the deadline.', date: '2026-11-28T00:00:00Z' });
    rows.push({ site: 'reuters.com', title: 'US proposes higher tariffs on some consumer imports', snippet: 'The proposal would increase duties on selected categories; a public comment period follows.', date: '2026-11-26T00:00:00Z' });
  }
  if (q.includes('trade fair') || q.includes('exhibition')) {
    rows.push({ site: 'reuters.com', title: 'Global Pet Expo 2027 dates announced', snippet: 'The show runs March 10-12, 2027 at Orlando. Exhibitor registration opens in January.', date: '2026-11-15T00:00:00Z' });
  }
  if (q.includes('festival') || q.includes('sales event')) {
    rows.push({ site: 'reuters.com', title: 'Prime Day 2027 timing expected in July', snippet: 'Retailers plan inventory 90 days ahead of the July event.', date: '2026-11-10T00:00:00Z' });
  }
  if (q.includes('exchange rate') || q.includes('cny')) {
    rows.push({ site: 'reuters.com', title: 'USD/CNY forecast: yuan seen range-bound into 2027', snippet: 'Analysts expect the pair to trade between 7.05 and 7.25, with export settlement advised on rallies.', date: '2026-11-25T00:00:00Z' });
  }
  if (q.includes('payment risk') || q.includes('currency control')) {
    rows.push({ site: 'trade.gov', title: 'Country commercial guide: payment and FX controls', snippet: 'Local importers face documentation requirements; consider confirmed L/C for first orders.', date: '2026-10-30T00:00:00Z' });
  }
  if (q.includes('export vietnam') || q.includes('sourcing shift')) {
    rows.push({ site: 'reuters.com', title: 'Vietnam and Mexico gain share in consumer goods exports', snippet: 'Factory relocation continues as buyers diversify; lead times improve 2 weeks.', date: '2026-11-22T00:00:00Z' });
  }
  if (q.includes('freight rate') || q.includes('port congestion')) {
    rows.push({ site: 'freightos.com', title: 'Trans-Pacific spot rates climb on congestion', snippet: 'Port congestion in Asia adds 3-4 days; carriers announce peak season surcharge.', date: '2026-11-29T00:00:00Z' });
  }
  if (q.includes('clearance delay') || q.includes('strike')) {
    rows.push({ site: 'reuters.com', title: 'Customs officers announce strike at major port', snippet: 'Clearance delays expected; shipments rerouted to alternate gateways.', date: '2026-11-27T00:00:00Z' });
  }
  if (!rows.length) {
    rows.push({ site: 'reuters.com', title: 'Trade update for: ' + query.slice(0, 60), snippet: 'Generic mock result used to verify plumbing.', date: '2026-11-01T00:00:00Z' });
  }
  return rows.map(function (r, i) {
    const meta = SITES[r.site] || { name: r.site, authority: 1 };
    return {
      rerank_score: 2.6 - i * 0.3,
      title: r.title,
      url: 'https://' + r.site + '/mock/' + encodeURIComponent(r.title.slice(0, 24)),
      snippet: r.snippet.slice(0, 180),
      summary: r.snippet,
      content: '',
      site_name: meta.name,
      site_icon: null,
      date: r.date,
      authority: meta.authority
    };
  });
}

const server = http.createServer(function (req, res) {
  let body = '';
  req.on('data', function (c) { body += c; });
  req.on('end', function () {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: { message: 'missing api key', type: 'auth' } }));
    }
    let payload = {};
    try { payload = JSON.parse(body || '{}'); } catch (e) {}
    console.log('[mock] ' + req.url + ' q=' + (payload.query || payload.url || ''));
    if (req.url.indexOf('/v1/tools/search') === 0) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ results: pool(String(payload.query || '')) }));
    }
    if (req.url.indexOf('/v1/tools/fetch') === 0) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ url: payload.url, title: 'Mock page', content: '# Mock\n正文内容' }));
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'not found' } }));
  });
});

server.listen(8799, '127.0.0.1', function () {
  console.log('mock ds on 8799');
});
