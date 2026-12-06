/* 搜索接口总盘点
 * ---------------------------------------------------------------------
 * 逐条打每个「会去搜东西」的接口，记录：状态、耗时、模式（live/sample/off）、
 * 条目数，以及**知乎有没有参与**——项目的主线是「以知乎自身搜索为主」，
 * 任何一个搜索出口如果拿不到知乎内容，都得在表里暴露出来。
 *
 * 用法：
 *   node scripts/search-audit.js                       # 默认 http://127.0.0.1:4173
 *   BASE=https://xxx.app.workbuddy.host SHARE=xxxx node scripts/search-audit.js
 */
'use strict';

const BASE = (process.env.BASE || 'http://127.0.0.1:4173').replace(/\/$/, '');
const SHARE = process.env.SHARE || '';
const Q = { product: '宠物饮水机', market: 'US', category: '宠物用品' };

let cookie = '';

async function call(method, path, body) {
  const url = BASE + path;
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const started = Date.now();
  let status = 0;
  let text = '';
  try {
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    status = res.status;
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    text = await res.text();
  } catch (error) {
    return { status: 0, ms: Date.now() - started, error: error.message };
  }
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* 非 JSON */ }
  return { status, ms: Date.now() - started, json, size: text.length };
}

/* 在返回里找「知乎参与的证据」。知乎条目的真实特征有三类：
 *   1. 作者身份 identity = pro / exp / local（知乎卡片专有）
 *   2. 平台 / 来源 / 适配器名带「知乎」
 *   3. 链接指向 zhihu.com
 * 只看这些，绝不拿任意 "mode":"live" 当证据——市场接口自己也带 mode:live，会误判。 */
const ZHIHU_IDENTITY = new Set(['pro', 'exp', 'local']);

function zhihuEvidence(json) {
  let items = 0;
  const walk = (node) => {
    if (!node) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node !== 'object') return;
    const label = [node.adapter, node.platform, node.source, node.attribution].filter(Boolean).join(' ');
    const hit = /知乎|zhihu/i.test(label) ||
      ZHIHU_IDENTITY.has(node.identity) ||
      /zhihu\.com/i.test(String(node.url || node.originalUrl || ''));
    if (hit) items += 1;
    Object.keys(node).forEach((key) => walk(node[key]));
  };
  walk(json && (json.data || json));

  // 内核接口单独看它自己的模式标注
  const meta = (json && json.meta) || {};
  const mode = meta.mode || (json && json.data && json.data.mode) || '';
  const state = items > 0 ? (mode === 'sample' ? 'sample' : 'items') : 'absent';
  return { state, items, mode };
}

function countItems(json) {
  if (!json) return 0;
  const data = json.data || json;
  if (Array.isArray(data)) return data.length;
  if (Array.isArray(data.items)) return data.items.length;
  if (Array.isArray(data.cards)) return data.cards.reduce((n, c) => n + ((c.items || []).length), 0);
  if (Array.isArray(data.signals)) return data.signals.length;
  if (Array.isArray(data.sections)) return data.sections.reduce((n, s) => n + ((s.items || []).length), 0);
  if (data.report && Array.isArray(data.report.evidence)) return data.report.evidence.length;
  if (data.run && Array.isArray(data.run.steps)) return data.run.steps.length;
  return 0;
}

const CASES = [
  { name: '知乎检索（助手内核）', method: 'GET', path: '/api/zhihu/search?q=' + encodeURIComponent(Q.product) },
  { name: '助手 · 出海调研', method: 'POST', path: '/api/kanshan/skills/research', body: { text: Q.product + ' 美国', data: { market: Q.market, category: Q.category } } },
  { name: '助手 · 出海风险管家', method: 'POST', path: '/api/kanshan/skills/policy', body: { text: '美国宠物用品关税和认证', data: { market: Q.market, category: Q.category } } },
  { name: '助手 · 外贸热点', method: 'POST', path: '/api/kanshan/skills/hot', body: { text: '今日外贸热点', data: { type: 'daily' } } },
  { name: '政策接口（工作台）', method: 'GET', path: '/api/policy?market=US&category=' + encodeURIComponent(Q.category) },
  { name: '情报简报 · 风险雷达', method: 'GET', path: '/api/hot/digest?type=risk&market=US&category=' + encodeURIComponent(Q.category) },
  { name: '五库实时检索', method: 'GET', path: '/api/tradehot/live?market=US&category=' + encodeURIComponent(Q.category) },
  { name: '机会雷达', method: 'POST', path: '/api/market/radar', body: { query: Q.product, market: Q.market } },
  { name: '选品研究', method: 'POST', path: '/api/market/research', body: { product: Q.product, market: Q.market, platform: 'Amazon' } },
  { name: '研究工作流', method: 'POST', path: '/api/workflows/WF-RESEARCH-01/run', body: { input: Q.product + ' · 美国' } }
];

(async function main() {
  console.log('\n搜索接口盘点  ' + BASE);
  if (SHARE) {
    const warm = await call('GET', '/?sharecode=' + encodeURIComponent(SHARE));
    console.log('  分享链接预热：' + warm.status);
  }
  const rows = [];
  for (const item of CASES) {
    const res = await call(item.method, item.path, item.body);
    const zh = zhihuEvidence(res.json);
    rows.push({ name: item.name, status: res.status, ms: res.ms, count: countItems(res.json), zh, error: res.error });
    const flag = res.status === 200 ? '✓' : '✗';
    console.log('  ' + flag + ' ' + item.name.padEnd(18, '　') +
      String(res.status).padStart(4) + '  ' + String(res.ms + 'ms').padStart(7) +
      '  条目 ' + String(countItems(res.json)).padStart(3) +
      '  知乎 ' + zh.state + (zh.items ? '(' + zh.items + ' 条)' : ''));
  }

  const zhihuLive = rows.filter((r) => r.zh.state === 'items' || r.zh.state === 'live').length;
  const zhihuSample = rows.filter((r) => r.zh.state === 'sample').length;
  const zhihuAbsent = rows.filter((r) => r.zh.state === 'absent').length;
  console.log('\n汇总：' + rows.length + ' 个入口 · 知乎有内容 ' + zhihuLive +
    ' · 知乎样本 ' + zhihuSample + ' · 完全没碰知乎 ' + zhihuAbsent);
  const noZhihu = rows.filter((r) => r.zh.state === 'absent');
  if (noZhihu.length) {
    console.log('没有拿到知乎内容的入口：');
    noZhihu.forEach((r) => console.log('  - ' + r.name + '（条目 ' + r.count + '）'));
  }
  const failed = rows.filter((r) => r.status !== 200);
  if (failed.length) {
    console.log('调用失败：');
    failed.forEach((r) => console.log('  - ' + r.name + ' ' + r.status + ' ' + (r.error || '')));
  }
  console.log('');
  process.exit(failed.length ? 1 : 0);
})();
