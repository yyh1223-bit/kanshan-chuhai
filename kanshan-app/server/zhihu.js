/* 知乎内容接口适配层
 * ---------------------------------------------------------------------
 * 两种模式：
 *   live   配置 ZHIHU_SEARCH_URL 后，按 {q} / {limit} 模板请求知乎开放平台或自建检索服务
 *   sample 未配置时读 data/zhihu-sample.json（明确标注为示例语料）
 * 统一输出 item schema，编排层与卡片不需要知道来源差异：
 *   { id, title, excerpt, url, author:{name,identity,badge,provider}, topic, market, category, votes, updated }
 */
'use strict';

const fs = require('fs');
const path = require('path');
const config = require('./config');

const SAMPLE = JSON.parse(fs.readFileSync(path.join(config.root, 'data', 'zhihu-sample.json'), 'utf8'));
const BY_ID = new Map(SAMPLE.answerers.map(function (a) { return [a.id, a]; }));

const IDENTITY_RANK = { pro: 3, exp: 2, local: 1 };

function decorate(answer) {
  const author = BY_ID.get(answer.authorId) || { name: '知友', identity: 'exp', badge: '', provider: false };
  return {
    id: answer.id,
    title: answer.title,
    excerpt: answer.excerpt,
    url: answer.url,
    author: {
      name: author.name,
      identity: author.identity,
      badge: author.badge,
      provider: !!author.provider
    },
    topic: answer.topic || '',
    market: answer.market || '',
    category: answer.category || '',
    votes: answer.votes || 0,
    verdict: answer.verdict || null,
    updated: answer.updated || ''
  };
}

const TEXT_INDEX = SAMPLE.answers.map(function (a) {
  const author = BY_ID.get(a.authorId) || {};
  return {
    raw: a,
    text: [a.title, a.excerpt, a.topic, a.market, a.category, author.name, author.badge, (author.tags || []).join(' ')].join(' ').toLowerCase()
  };
});

function tokens(query) {
  return String(query || '')
    .toLowerCase()
    .split(/[\s,，。·、/|()（）\[\]【】"“”'']+/)
    .filter(function (t) { return t.length >= 2; });
}

function scoreText(text, list) {
  let score = 0;
  list.forEach(function (t) { if (text.indexOf(t) >= 0) score += 1; });
  return score;
}

function searchSample(query, options) {
  const opts = options || {};
  const list = tokens(query);
  const scored = TEXT_INDEX.map(function (entry) {
    let score = scoreText(entry.text, list);
    if (opts.market && entry.raw.market === opts.market) score += 2;
    if (opts.category && entry.raw.category === opts.category) score += 2;
    return { entry: entry, score: score, votes: entry.raw.votes };
  }).filter(function (x) { return x.score > 0; });

  scored.sort(function (a, b) { return (b.score - a.score) || (b.votes - a.votes); });

  let picked = scored.slice(0, opts.limit || 8).map(function (x) { return x.entry.raw; });
  if (!picked.length) {
    // 没有命中关键词时退回全量按热度取前 N，保证演示链路不断
    picked = SAMPLE.answers.slice().sort(function (a, b) { return b.votes - a.votes; }).slice(0, opts.limit || 6);
  }
  return picked.map(decorate);
}

async function searchLive(query, options) {
  const opts = options || {};
  // 两条路：自建网关（URL 模板）/ 知乎开放平台官方检索（Access Secret）
  if (!config.zhihu.searchURL && config.zhihu.accessSecret) return searchOfficial(query, opts);

  const url = config.zhihu.searchURL
    .replace('{q}', encodeURIComponent(query))
    .replace('{limit}', String(opts.limit || 8));

  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, config.zhihu.timeout);
  try {
    const headers = { 'Accept': 'application/json' };
    if (config.zhihu.token) headers.Authorization = 'Bearer ' + config.zhihu.token;
    const res = await fetch(url, { headers: headers, signal: controller.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const payload = await res.json();
    return normalize(payload, opts);
  } finally {
    clearTimeout(timer);
  }
}

/* 知乎开放平台官方检索（developer.zhihu.com）。
 * 返回结构：{ Code, Data: { Items: [{ ContentID, Title, ContentText, Url, AuthorName, EditTime }] } }
 * 失败要显式抛错，让上层回退样本并标注，不能静默假装成实时结果。 */
function openPlatformHeaders(secret) {
  return {
    Authorization: 'Bearer ' + secret,
    'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };
}

/* 开放平台失败时常是 HTTP 200，业务码在 body。Code 与 code 都看。 */
function officialFailure(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const code = payload.Code !== undefined ? payload.Code : payload.code;
  if (code === undefined || code === 0 || code === '0') return null;
  return String(payload.Message || payload.message || ('Code ' + code));
}

function contentSearchURL(endpoint, params) {
  const url = new URL('https://developer.zhihu.com/api/v1/content/' + endpoint);
  url.search = new URLSearchParams(params).toString();
  return url;
}

async function searchOfficial(query, opts) {
  const url = contentSearchURL('zhihu_search', { Query: query, Count: String(Math.min(20, opts.limit || 8)) });

  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, config.zhihu.timeout);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        ...openPlatformHeaders(config.zhihu.accessSecret)
      }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const payload = await res.json();
    const failure = officialFailure(payload);
    if (failure) throw new Error('知乎开放平台拒绝：' + failure);
    const rows = payload && payload.Data && Array.isArray(payload.Data.Items) ? payload.Data.Items : null;
    if (!rows) throw new Error('知乎开放平台返回结构不符合预期');
    return rows.slice(0, opts.limit || 8).map(function (row, i) {
      const edited = Number(row.EditTime) || Number(row.CreateTime);
      const badgeText = String(row.AuthorBadgeText || '').replace(/<[^>]+>/g, '').trim();
      const authority = Number(row.AuthorityLevel);
      // 身份标：认证机构/官方号算「专业」，其余算「经验」；不轻易把普通账号标成专业
      const certified = /认证|机构|官方|媒体|政府|研究院|实验室|律所/.test(badgeText);
      return {
        id: String(row.ContentID || 'zh_' + i),
        title: String(row.Title || '').replace(/<\/?em>/gi, ''),
        excerpt: String(row.ContentText || '').replace(/<\/?em>/gi, '').replace(/\s+/g, ' ').trim(),
        url: String(row.Url || '').replace(/[?&]utm_[^&]*/g, '').replace(/\?$/, ''),
        author: {
          name: row.AuthorName || '知友',
          identity: certified ? 'pro' : 'exp',
          badge: badgeText || (authority >= 3 ? '权威来源' : ''),
          provider: certified
        },
        topic: '',                       // 官方检索不返回话题，留给上层按品类归类
        market: opts.market || '',
        category: opts.category || '',
        votes: Number(row.VoteUpCount) || 0,
        comments: Number(row.CommentCount) || 0,
        authority: Number.isFinite(authority) ? authority : null,
        contentType: row.ContentType || '',
        updated: edited > 0 ? new Date(edited * 1000).toISOString() : ''
      };
    });
  } finally {
    clearTimeout(timer);
  }
}

/* 兼容常见返回结构：数组 / {data:[]} / {data:{items:[]}} / {results:[]} */
function normalize(payload, opts) {
  let rows = payload;
  if (payload && !Array.isArray(payload)) {
    if (Array.isArray(payload.data)) rows = payload.data;
    else if (payload.data && Array.isArray(payload.data.items)) rows = payload.data.items;
    else if (Array.isArray(payload.results)) rows = payload.results;
    else if (Array.isArray(payload.items)) rows = payload.items;
    else rows = [];
  }
  return (rows || []).slice(0, (opts && opts.limit) || 8).map(function (r, i) {
    const author = r.author || r.authorInfo || {};
    const name = author.name || author.nickname || r.authorName || '知友';
    return {
      id: r.id || r.answerId || 'zh_live_' + i,
      title: r.title || r.questionTitle || r.name || '',
      excerpt: r.excerpt || r.summary || r.snippet || r.content || '',
      url: r.url || r.link || '',
      author: {
        name: name,
        identity: r.identity || (r.verified ? 'pro' : 'exp'),
        badge: author.badge || author.headline || r.badge || '',
        provider: !!r.provider
      },
      topic: r.topic || '',
      market: r.market || (opts && opts.market) || '',
      category: r.category || '',
      votes: r.votes || r.voteupCount || 0,
      updated: r.updated || r.updatedTime || ''
    };
  });
}

/* 最近一次检索的真实结果：配了凭据但鉴权失败时，status 里的 live 只是「已配置」，
 * lastRun 才反映「刚才到底拿到了什么」，排查时看这里。 */
const lastRun = { at: null, mode: null, items: 0, note: null };

/* 知乎开放平台对连续调用很敏感：实测连打 3 条会有 1~2 条被拒（回退样本后又被上层丢弃，
 * 表现为"结论数忽多忽少"）。这里做全局最小间隔，所有调用方共享同一条时间轴。 */
let lastCallAt = 0;
async function throttle() {
  const gap = config.zhihu.minInterval || 0;
  if (!gap) return;
  const wait = Math.max(0, lastCallAt + gap - Date.now());
  lastCallAt = Date.now() + wait;
  if (wait > 0) await new Promise(function (r) { setTimeout(r, wait); });
}

function recordRun(mode, items, note, status) {
  lastRun.at = new Date().toISOString();
  lastRun.mode = mode;
  lastRun.items = items.length;
  lastRun.note = note;
  lastRun.status = status;
}

/* 樣本語料只在明確的演示入口使用。即時路徑失敗、逾時、空結果或缺少憑證時，回傳真實狀態，不把樣本混進去。 */
async function search(query, options) {
  const opts = options || {};
  if (opts.demo === true) {
    const items = searchSample(query, options);
    const note = '演示入口使用內置樣本語料，不是即時知乎檢索';
    recordRun('sample', items, note, 'demo');
    return { mode: 'sample', status: 'demo', items: items, note: note };
  }
  if (!config.zhihu.live) {
    const note = '未設定 ZHIHU_ACCESS_SECRET 或 ZHIHU_SEARCH_URL，未使用樣本語料';
    recordRun('unconfigured', [], note, 'missing_credentials');
    return { mode: 'unconfigured', status: 'missing_credentials', items: [], note: note };
  }
  try {
    await throttle();
    const items = await searchLive(query, options);
    if (!items.length) {
      const note = '知乎檢索已執行，沒有可打開的來源';
      recordRun('live', items, note, 'empty');
      return { mode: 'live', status: 'empty', items: items, note: note };
    }
    const note = '來自已設定的知乎內容介面';
    recordRun('live', items, note, 'ok');
    return { mode: 'live', status: 'ok', items: items, note: note };
  } catch (error) {
    const timedOut = error.name === 'AbortError' || /aborted|timeout|Timeout/i.test(String(error.message || error.name || ''));
    const status = timedOut ? 'timeout' : 'error';
    const note = timedOut ? '知乎檢索逾時，沒有取得來源' : ('知乎檢索失敗：' + error.message);
    recordRun('failed', [], note, status);
    return { mode: 'failed', status: status, items: [], note: note, error: error.message };
  }
}

function answerers(audience, market) {
  return SAMPLE.answerers.filter(function (a) {
    if (audience === 'local') return a.identity === 'local';
    if (audience === 'pro') return a.identity === 'pro' || a.identity === 'exp';
    return true;
  }).filter(function (a) {
    if (!market) return true;
    return (a.tags || []).indexOf(market) >= 0 || a.badge.indexOf(market) >= 0;
  });
}

/* 估算可触达人数：真实环境应由后端按 IP 属地/活跃度查询 */
function reachEstimate(audience, market) {
  const base = audience === 'local' ? 1200 : 40;
  const factor = market === '美国' ? 1 : market === '德国' ? 0.45 : 0.6;
  return Math.round(base * factor);
}

/* 运行状态：给 /api/health 与工作台数据源面板用。
 * 明确区分「配了什么」和「现在是什么模式」，避免把样本语料当成真实检索。 */
function status() {
  const hasURL = Boolean(config.zhihu.searchURL);
  const hasSecret = Boolean(config.zhihu.accessSecret);
  return {
    mode: config.zhihu.live ? 'live' : 'unconfigured',
    channel: hasSecret ? 'open-platform' : hasURL ? 'custom-gateway' : 'none',
    hasSearchURL: hasURL,
    hasAccessSecret: hasSecret,
    note: config.zhihu.live
      ? (hasSecret ? '知乎開放平台官方檢索' : '自建檢索閘道')
      : '未設定知乎憑證。即時檢索不會改用樣本語料；樣本只留在演示入口。',
    hint: config.zhihu.live ? null
      : '到 developer.zhihu.com/profile 產生 Access Secret，寫入 .env 的 ZHIHU_ACCESS_SECRET 後重啟，才會切到真實檢索',
    lastRun: lastRun.at ? { at: lastRun.at, mode: lastRun.mode, items: lastRun.items, note: lastRun.note } : null
  };
}

/* 一键发问：按关键词检索知乎内容，聚合成「可被提问的候选答主」。
 * 知乎 OAuth 只有五项只读用户接口，没有「发提问」接口，所以这里只负责
 * 找出真实答主与其主页/代表作，真正把问题发出由前端打开知乎提问页预填完成。
 * 复用 searchOfficial（Access Secret 站内检索），按作者名去重，保留最高赞代表作。 */
async function searchAnswerers(query, options) {
  const opts = options || {};
  const limit = Math.min(20, Number(opts.limit) || 10);

  if (!config.zhihu.accessSecret) {
    // 无凭证时明确返回未配置，不伪造答主；前端据此提示去配置或看演示
    return { mode: 'unconfigured', status: 'missing_credentials', items: [], note: '未設定 ZHIHU_ACCESS_SECRET，無法檢索真實答主。' };
  }

  try {
    await throttle();
    const url = contentSearchURL('zhihu_search', { Query: query, Count: String(Math.min(20, limit * 2)) });
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, config.zhihu.timeout);
    let payload;
    try {
      const res = await fetch(url, { signal: controller.signal, headers: openPlatformHeaders(config.zhihu.accessSecret) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      payload = await res.json();
    } finally {
      clearTimeout(timer);
    }
    const failure = officialFailure(payload);
    if (failure) throw new Error('知乎开放平台拒绝：' + failure);
    const rows = payload && payload.Data && Array.isArray(payload.Data.Items) ? payload.Data.Items : null;
    if (!rows) throw new Error('知乎开放平台返回结构不符合预期');

    /* 按作者聚合：同一作者的多条内容合并，保留最高赞的一条当代表作 */
    const byAuthor = new Map();
    rows.forEach(function (row) {
      const name = String(row.AuthorName || '').trim();
      if (!name) return;
      const votes = Number(row.VoteUpCount) || 0;
      const prev = byAuthor.get(name);
      if (!prev || votes > prev.votes) {
        byAuthor.set(name, {
          name: name,
          urlToken: row.AuthorUrlToken || row.UrlToken || '',
          avatar: row.AuthorAvatar || '',
          headline: String(row.AuthorHeadline || row.AuthorBadgeText || '').replace(/<[^>]+>/g, '').trim(),
          votes: votes,
          bestTitle: String(row.Title || '').replace(/<\/?em>/gi, '').trim(),
          bestUrl: String(row.Url || '').replace(/[?&]utm_[^&]*/g, '').replace(/\?$/, ''),
          identity: /认证|机构|官方|媒体|政府|研究院|实验室|律所/.test(String(row.AuthorBadgeText || '')) ? 'pro' : 'exp'
        });
      }
    });

    const items = Array.from(byAuthor.values())
      .sort(function (a, b) { return b.votes - a.votes; })
      .slice(0, limit)
      .map(function (a) {
        return {
          name: a.name,
          identity: a.identity,
          badge: a.headline || '',
          votes: a.votes,
          homepage: a.urlToken ? ('https://www.zhihu.com/people/' + encodeURIComponent(a.urlToken)) : '',
          best: a.bestTitle ? { title: a.bestTitle, url: a.bestUrl } : null
        };
      });

    if (!items.length) {
      return { mode: 'live', status: 'empty', items: [], note: '檢索已執行，但沒有可聚合的答主。' };
    }
    return { mode: 'live', status: 'ok', items: items, note: '來自知乎開放平台站內檢索。' };
  } catch (error) {
    const timedOut = error.name === 'AbortError' || /aborted|timeout|Timeout/i.test(String(error.message || ''));
    const status = timedOut ? 'timeout' : 'error';
    return { mode: 'failed', status: status, items: [], note: timedOut ? '知乎檢索逾時。' : ('檢索答主失敗：' + error.message), error: error.message };
  }
}

async function hotTopics() {
  if (!config.zhihu.accessSecret) return { status: 'unconfigured', items: [] };
  try {
    const response = await fetch('https://developer.zhihu.com/api/v1/content/hot_list?Limit=20', {
      signal: AbortSignal.timeout(config.zhihu.timeout),
      headers: {
        Authorization: 'Bearer ' + config.zhihu.accessSecret,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        'Content-Type': 'application/json'
      }
    });
    if (!response.ok) return { status: 'failed', items: [] };
    const result = await response.json();
    if (result.Code !== 0 || !Array.isArray(result.Data?.Items)) return { status: 'failed', items: [] };
    return {
      status: 'ok',
      items: result.Data.Items.slice(0, 20).map((item) => ({
        title: String(item.Title || '').slice(0, 180),
        url: String(item.Url || '').slice(0, 500),
        summary: String(item.Summary || '').replace(/<[^>]+>/g, '').slice(0, 300)
      })).filter((item) => item.title && /^https:\/\/(?:www|zhuanlan)\.zhihu\.com\//.test(item.url))
    };
  } catch {
    return { status: 'failed', items: [] };
  }
}

module.exports = {
  openPlatformHeaders,
  officialFailure,
  contentSearchURL,
  hotTopics,
  search: search,
  searchSample: searchSample,
  searchAnswerers: searchAnswerers,
  answerers: answerers,
  reachEstimate: reachEstimate,
  status: status,
  meta: SAMPLE.meta,
  mode: function () { return config.zhihu.live ? 'live' : 'unconfigured'; }
};
