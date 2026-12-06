/* DeepSeek 实时搜索客户端
 * ---------------------------------------------------------------------
 * 官方接口（2026-10 开放，2026-11-01 起按成功请求计费）：
 *   POST {DS_API_BASE_URL}/v1/tools/search   → { results: [ {title,url,snippet,summary,content,site_name,date,authority,rerank_score} ] }
 *   POST {DS_API_BASE_URL}/v1/tools/fetch    → { url, title, content }
 *
 * 本模块只做「一次 HTTP 调用」这件事：鉴权、超时、限流、缓存、错误归一化。
 * 业务语义（关税/日历/汇率/竞争国/物流）在 tradehot-live.js，不混在这里。
 *
 * 为什么必须限流 + 缓存：
 *   官方限制 5 QPS/端点，按成功请求 $0.75/千次计费。一次全量情报刷新会打出十几条 query，
 *   不缓存的话同一个人反复点「刷新」就是在反复烧钱。
 */
'use strict';

const config = require('./config');

const CACHE = new Map();          // key -> { at, value }
let serial = Promise.resolve();   // 串行队列：保证不会瞬时打满 QPS
let lastCallAt = 0;

const stats = {
  searches: 0,
  fetches: 0,
  cacheHits: 0,
  failures: 0,
  lastError: null,
  lastAt: null,
  startedAt: Date.now()
};

function enabled() {
  return Boolean(config.ds.enabled && config.ds.apiKey);
}

/* 结果缓存：同一条 query 在 TTL 内只真正请求一次 */
function getCached(key) {
  const hit = CACHE.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > config.ds.cacheTTL) {
    CACHE.delete(key);
    return null;
  }
  return hit.value;
}

function setCached(key, value) {
  CACHE.set(key, { at: Date.now(), value: value });
  // 简单上限，避免长跑实例内存单调增长
  if (CACHE.size > 500) {
    const oldest = Array.from(CACHE.entries()).sort(function (a, b) { return a[1].at - b[1].at; })[0];
    if (oldest) CACHE.delete(oldest[0]);
  }
}

function clearCache() {
  CACHE.clear();
}

/* 全局限速：按 QPS 留出间隔，所有调用共用一个时间轴 */
async function throttle() {
  const gap = Math.ceil(1000 / Math.max(1, config.ds.qps));
  const now = Date.now();
  const wait = Math.max(0, lastCallAt + gap - now);
  lastCallAt = now + wait;
  if (wait > 0) await new Promise(function (r) { setTimeout(r, wait); });
}

function enqueue(task) {
  const run = serial.then(task, task);
  serial = run.then(function () {}, function () {});
  return run;
}

function clip(text, max) {
  const s = String(text || '');
  return s.length <= max ? s : s.slice(0, max - 1) + '…';
}

async function postJSON(pathname, body) {
  const url = config.ds.baseURL + pathname;
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, config.ds.timeout);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + config.ds.apiKey
      },
      body: JSON.stringify(body)
    });
    const text = await res.text();
    let payload = null;
    try { payload = text ? JSON.parse(text) : null; } catch (e) { /* 非 JSON 响应 */ }
    if (!res.ok) {
      const detail = (payload && (payload.error && (payload.error.message || payload.error.type))) || clip(text, 200) || ('HTTP ' + res.status);
      const error = new Error('DeepSeek 搜索失败（' + res.status + '）：' + detail);
      error.status = res.status;
      error.code = 'DS_HTTP_' + res.status;
      throw error;
    }
    if (!payload) throw new Error('DeepSeek 搜索返回内容不是 JSON');
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeout = new Error('DeepSeek 搜索超时（' + config.ds.timeout + 'ms）');
      timeout.code = 'DS_TIMEOUT';
      throw timeout;
    }
    // Node 的 fetch 只抛 "fetch failed"，真正原因在 error.cause 里（ECONNREFUSED / ENOTFOUND…）
    if (/fetch failed|network/i.test(error.message) && !error.code) {
      const cause = error.cause && (error.cause.code || error.cause.message);
      const netErr = new Error('无法连接 DeepSeek 搜索端点（' + (cause || error.message) + '）：' + url);
      netErr.code = 'DS_NETWORK';
      throw netErr;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/* 归一化一条搜索结果：官方字段原样保留 + 补一个 host 方便按站点聚合 */
function normalizeResult(row) {
  let host = '';
  try { host = new URL(row.url).host; } catch (e) { host = ''; }
  const date = row.date && Number.isFinite(Date.parse(row.date)) ? new Date(row.date).toISOString() : null;

  /* site_name 偶尔会串进标题（"Footwear Tariff from Sai Pet Products … | CalcMyTariff"），
   * 这种值当来源展示会很难看，长度异常或带竖线的直接用域名兜底。 */
  let siteName = String(row.site_name || '').trim();
  if (!siteName || siteName.length > 40 || /[|｜]/.test(siteName)) siteName = host;

  return {
    title: String(row.title || '').trim(),
    url: String(row.url || '').trim(),
    snippet: String(row.snippet || '').trim(),
    summary: String(row.summary || '').trim(),
    content: String(row.content || ''),
    site_name: siteName,
    site_icon: row.site_icon || null,
    date: date,
    authority: Number.isFinite(row.authority) ? Number(row.authority) : -1,
    rerank_score: Number.isFinite(row.rerank_score) ? Number(row.rerank_score) : 0,
    host: host
  };
}

/* 单条 query 搜索（带缓存与限流）
 * opts: { count, needContent, oriQuestion, ttlMs, noCache, purpose } */
async function search(query, opts) {
  const options = opts || {};
  if (!enabled()) {
    const error = new Error('未配置 DS_API_KEY，实时搜索未启用');
    error.code = 'DS_DISABLED';
    throw error;
  }
  const q = clip(String(query || '').replace(/\s+/g, ' ').trim(), 128);
  if (!q) {
    const error = new Error('搜索词为空');
    error.code = 'DS_EMPTY_QUERY';
    throw error;
  }
  const count = Math.min(50, Math.max(1, Number(options.count) || config.ds.count));
  const needContent = options.needContent === true;
  const key = q + '|' + count + '|' + (needContent ? 'c' : 's');

  const cached = options.noCache ? null : getCached(key);
  if (cached) {
    stats.cacheHits += 1;
    return Object.assign({}, cached, { cached: true });
  }

  return enqueue(async function () {
    // 入队后可能已被别的并发请求填过缓存，再查一次省一次计费
    const second = options.noCache ? null : getCached(key);
    if (second) {
      stats.cacheHits += 1;
      return Object.assign({}, second, { cached: true });
    }

    await throttle();
    stats.lastAt = new Date().toISOString();
    try {
      let payload = null;
      let attempt = 0;
      for (;;) {
        stats.searches += 1;
        try {
          payload = await postJSON(config.ds.searchPath, {
            query: q,
            count: count,
            need_content: needContent,
            ori_question: options.oriQuestion ? clip(options.oriQuestion, 128) : null
          });
          break;
        } catch (error) {
          // 429/503 是限流或临时不可用，退避后重试一次即可；其余错误不重试，避免白烧计费
          const retryable = error.status === 429 || error.status === 503;
          if (retryable && attempt === 0) {
            attempt += 1;
            await new Promise(function (r) { setTimeout(r, 500); });
            await throttle();
            continue;
          }
          throw error;
        }
      }
      const raw = Array.isArray(payload.results) ? payload.results : [];
      const value = {
        query: q,
        count: count,
        purpose: options.purpose || null,
        results: raw.map(normalizeResult).filter(function (r) { return r.title && r.url; }),
        cached: false,
        at: new Date().toISOString()
      };
      setCached(key, value);
      return value;
    } catch (error) {
      stats.failures += 1;
      stats.lastError = { at: new Date().toISOString(), query: q, code: error.code || null, message: error.message };
      throw error;
    }
  });
}

/* 抓取单个网页正文（Markdown）。用于需要读官方原文的场景，比搜索更贵也更慢，默认不自动调用。 */
async function fetchPage(url, opts) {
  const options = opts || {};
  if (!enabled()) {
    const error = new Error('未配置 DS_API_KEY，网页抓取未启用');
    error.code = 'DS_DISABLED';
    throw error;
  }
  const key = 'fetch|' + url;
  const cached = getCached(key);
  if (cached) {
    stats.cacheHits += 1;
    return Object.assign({}, cached, { cached: true });
  }
  return enqueue(async function () {
    await throttle();
    stats.fetches += 1;
    try {
      const payload = await postJSON(config.ds.fetchPath, { url: url });
      const value = {
        url: payload.url || url,
        title: String(payload.title || '').slice(0, 300),
        content: String(payload.content || ''),
        cached: false,
        at: new Date().toISOString()
      };
      if (!options.noCache) setCached(key, value);
      return value;
    } catch (error) {
      stats.failures += 1;
      stats.lastError = { at: new Date().toISOString(), url: url, code: error.code || null, message: error.message };
      throw error;
    }
  });
}

function status() {
  return {
    enabled: enabled(),
    baseURL: config.ds.baseURL,
    searchPath: config.ds.searchPath,
    fetchPath: config.ds.fetchPath,
    qps: config.ds.qps,
    cacheTTLMin: Math.round(config.ds.cacheTTL / 60000),
    cacheSize: CACHE.size,
    maxQueriesPerRun: config.ds.maxPerRun,
    autoLive: config.ds.autoLive,
    stats: {
      searches: stats.searches,
      fetches: stats.fetches,
      cacheHits: stats.cacheHits,
      failures: stats.failures,
      lastError: stats.lastError,
      lastAt: stats.lastAt
    },
    note: enabled()
      ? 'DeepSeek 实时搜索已启用：按成功请求 $0.75/千次计费（官方价，以账单为准），QPS 上限 5'
      : '未配置 DS_API_KEY：五个知识库回退到内置参考库（关税/日历/汇率/竞争国/物流）'
  };
}

module.exports = {
  enabled: enabled,
  search: search,
  fetchPage: fetchPage,
  status: status,
  clearCache: clearCache
};
