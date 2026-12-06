/* 本地假知乎检索网关 —— 只用于验证「知乎优先」的接线，返回内容全部是假的。
 *
 * 真实环境请用知乎开放平台（developer.zhihu.com/profile 生成 Access Secret）。
 * 这里是为了在没有凭据时，也能确认：配置 ZHIHU_SEARCH_URL 后，
 * 助手的调研/风险管家、工作台的雷达与选品，是不是真的都先走知乎。
 *
 *   node scripts/zhihu-mock.js
 *   ZHIHU_SEARCH_URL="http://127.0.0.1:8798/search?q={q}&limit={limit}" PORT=4186 node server/index.js
 */
'use strict';
const http = require('http');
const url = require('url');

const PORT = Number(process.env.ZHIHU_MOCK_PORT || 8798);

function rows(query, count) {
  const q = String(query || '').slice(0, 40) || '跨境选品';
  const base = [
    ['做' + q + '出海，美国站选品踩过哪些坑？', '美西仓退货率高，主要是尺寸和电压描述不一致，listing 里必须写清楚。', '老周', 2180],
    [q + ' 在美国的真实需求到底有多大？', '旺季集中在 Q4，B 端采购和 C 端自用完全两条线，别混着算。', 'Amy', 1340],
    [q + ' 的认证要怎么准备？', 'FCC 与 FDA 是两套东西，看是否接触食品或人体，别一刀切。', '跨境法务小林', 960],
    ['为什么' + q + ' 差评集中在噪音？', '夜间放在卧室的用户占三成，噪音是关键决策点，68dB 以上直接退。', '西雅图住户 Ken', 780],
    ['从 1688 拿' + q + ' 的起订量和账期怎么谈？', '先要 3 家对照报价，样品费能抵货款就别急着压价。', '深圳供应链老陈', 1520]
  ];
  return base.slice(0, Math.max(1, Math.min(count || 5, base.length))).map((r, i) => ({
    id: 'zh_mock_' + i,
    title: r[0],
    excerpt: r[1],
    url: 'https://www.zhihu.com/question/000000' + i,
    author: { name: r[2] },
    votes: r[3],
    updated: new Date(Date.now() - i * 86400000).toISOString()
  }));
}

http.createServer(function (req, res) {
  const parsed = url.parse(req.url, true);
  if (parsed.pathname !== '/search') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'not found' }));
  }
  const q = parsed.query.q || '';
  const limit = Number(parsed.query.limit) || 5;
  console.log('[zhihu-mock] q=' + q + ' limit=' + limit);
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ data: { items: rows(q, limit) }, meta: { mode: 'live' } }));
}).listen(PORT, '127.0.0.1', function () {
  console.log('mock zhihu gateway on http://127.0.0.1:' + PORT + '/search?q={q}&limit={limit}');
});
