/* 刘看山 · Gemini 中转（OpenAI 兼容）接入
 * ---------------------------------------------------------------------
 * 用途：让刘看山用上带联网搜索的 Gemini。中转站按 OpenAI Chat Completions 协议，
 *      只要在请求里带 web_search_options: {} 就会走 Google 搜索，
 *      返回的 annotations 里带 url_citation（可点开的来源）。
 * 为什么不用官方接口：官方 v1beta/interactions 的 google_search 在本机 key 上配额为 0，
 *      而这条中转的搜索是可用的；两套协议不通用，所以在服务端单独做一层适配。
 */
'use strict';

const config = require('./config');
const https = require('node:https');

/* 谷歌返回的是 grounding-api-redirect 跳转链接，真实站点藏在 302 后面。
 * 核查场景要把「模型声明的来源」和「检索真实返回的域名」对上，所以要先还原真实地址。
 * 只在本机有可用代理时才能解析（Google 域名直连不通）。 */
const RESOLVE_CACHE = new Map();
const RESOLVE_TTL = 10 * 60 * 1000;
let proxyAgent = null;

function resolveAgent() {
  if (proxyAgent !== null) return proxyAgent;
  const proxy = String(process.env.GEMINI_HTTPS_PROXY || process.env.RELAY_HTTPS_PROXY || '').trim();
  proxyAgent = proxy ? new https.Agent({ proxyEnv: { HTTPS_PROXY: proxy } }) : false;
  return proxyAgent;
}

function resolveOnce(url, hops) {
  const depth = hops || 0;
  return new Promise(function (resolve) {
    if (depth > 4) return resolve(url);
    let parsed;
    try { parsed = new URL(url); } catch (e) { return resolve(url); }
    if (!/^https?:$/.test(parsed.protocol)) return resolve(url);

    const cached = RESOLVE_CACHE.get(url);
    if (cached && Date.now() - cached.at < RESOLVE_TTL) return resolve(cached.url);

    const agent = resolveAgent();
    const req = https.request(url, {
      method: 'GET',
      agent: agent === false ? undefined : agent,
      timeout: 10000,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KanshanRiskCheck/1.0)' }
    }, function (res) {
      const location = res.headers && res.headers.location;
      res.resume();
      if (res.statusCode >= 300 && res.statusCode < 400 && location) {
        let next;
        try { next = new URL(location, url).toString(); } catch (e) { return resolve(url); }
        return resolveOnce(next, depth + 1).then(resolve);
      }
      RESOLVE_CACHE.set(url, { at: Date.now(), url: url });
      resolve(url);
    });
    req.on('timeout', function () { req.destroy(); resolve(url); });
    req.on('error', function () { resolve(url); });
    req.end();
  });
}

/* 分批还原（每批 4 条），避免同时打满代理导致超时后保留跳转链接 */
async function resolveCitations(citations) {
  const list = (citations || []).slice(0, 8);
  const finals = [];
  for (let i = 0; i < list.length; i += 4) {
    const part = await Promise.all(list.slice(i, i + 4).map(function (item) {
      if (!/vertexaisearch\.cloud\.google\.com|grounding-api-redirect/.test(item.url)) return Promise.resolve(item.url);
      return resolveOnce(item.url, 0);
    }));
    finals.push.apply(finals, part);
  }
  return citations.map(function (item, index) {
    if (index >= finals.length) return item;
    const url = finals[index];
    if (!url || url === item.url) return item;
    let host = '';
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (e) {}
    return { title: item.title || host, url: url, redirect: false, finalHost: host };
  });
}

function baseURL() {
  return String(process.env.RELAY_BASE_URL || '').trim().replace(/\/+$/, '');
}

function apiKey() {
  return String(process.env.RELAY_API_KEY || '').trim();
}

function model() {
  return String(process.env.RELAY_MODEL || 'gemini-3-flash').trim();
}

function enabled() {
  return Boolean(baseURL() && apiKey());
}

function chatURL() {
  const base = baseURL();
  return /\/v\d+$/.test(base) ? base + '/chat/completions' : base + '/v1/chat/completions';
}

/* 只保留 http/https，并且把 Google 的 grounding 跳转链接标出来 */
function normalizeCitations(annotations) {
  const list = [];
  (Array.isArray(annotations) ? annotations : []).forEach(function (item) {
    const cit = item && (item.url_citation || item.urlCitation);
    if (!cit || !cit.url) return;
    const url = String(cit.url);
    if (!/^https?:\/\//i.test(url)) return;
    list.push({
      title: String(cit.title || '').slice(0, 120) || url.replace(/^https?:\/\//, '').slice(0, 60),
      url: url,
      redirect: /vertexaisearch\.cloud\.google\.com/.test(url)
    });
  });
  return list;
}

function historyMessages(payload) {
  const history = payload && payload.context && Array.isArray(payload.context.history) ? payload.context.history : [];
  return history.slice(-8).map(function (item) {
    return {
      role: item && item.role === 'assistant' ? 'assistant' : 'user',
      content: String((item && item.text) || '').slice(0, 1500)
    };
  }).filter(function (item) { return item.content; });
}

async function complete(options) {
  const opts = options || {};
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, opts.timeout || 60000);
  try {
    const body = {
      model: opts.model || model(),
      messages: opts.messages || [],
      temperature: opts.temperature === undefined ? 0.4 : opts.temperature,
      max_tokens: opts.maxTokens || 1200
    };
    if (opts.search) body.web_search_options = { search_context_size: 'high' };
    if (opts.json) body.response_format = { type: 'json_object' };

    const res = await fetch(chatURL(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey()
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    if (!res.ok) {
      const text = await res.text().catch(function () { return ''; });
      const error = new Error('RELAY HTTP ' + res.status + ' ' + text.slice(0, 200));
      error.status = res.status;
      throw error;
    }
    const payload = await res.json();
    const choice = payload && payload.choices && payload.choices[0];
    const message = (choice && choice.message) || {};
    let citations = normalizeCitations(message.annotations);
    if (opts.resolve && citations.length) citations = await resolveCitations(citations);
    return {
      content: String(message.content || '').trim(),
      citations: citations,
      model: payload.model || body.model,
      finish: choice && choice.finish_reason
    };
  } finally {
    clearTimeout(timer);
  }
}

/* 刘看山对话：默认带联网；用户明确说“不用搜”时不带，省一次检索 */
async function answer(payload) {
  const text = String((payload && payload.text) || '').trim().slice(0, 2000);
  if (!text) {
    return {
      reply: '請先寫下想問的問題。',
      cards: [],
      followups: [],
      _meta: { engine: 'relay', status: 'empty', model: model() }
    };
  }
  const noSearch = /不要(联网|搜索|查资料)|不用(联网|搜索)|只靠你自己的知识/.test(text);
  let result;
  try {
    result = await complete({
      messages: [
        {
          role: 'system',
          content: '你是知乎的「刘看山」，给做跨境电商的中国卖家回答出海问题。'
            + '用简体中文直接回答，先给结论，再给两三条能执行的建议。'
            + '涉及政策、税率、平台规则、汇率这类会变的信息，必须依据联网检索结果，并说明以官方原文为准。'
            + '不要编造人名、数字、链接；检索不到就说检索不到，并给出下一步核对方式。'
            + '不要输出 Markdown 表格，不要附加固定按钮话术。'
        },
        ...historyMessages(payload),
        { role: 'user', content: text }
      ],
      search: !noSearch
    });
  } catch (error) {
    return {
      reply: '模型暂时不可用：' + (error && error.message ? error.message : '请求失败'),
      cards: [{ type: 'notice', tone: 'warn', text: 'Gemini 中转调用失败，未生成回答。' }],
      followups: [],
      _meta: { engine: 'relay', status: 'error', model: model(), reason: String(error && error.message || '') }
    };
  }

  const cards = [];
  if (result.citations.length) {
    cards.push({
      type: 'sources',
      title: '联网来源',
      items: result.citations.slice(0, 6).map(function (item) {
        return { kind: 'web', title: item.title, meta: item.redirect ? 'Google 跳转' : '', url: item.url };
      })
    });
  }

  return {
    reply: result.content || '模型没有返回内容。',
    cards: cards,
    followups: [],
    _meta: {
      engine: 'relay',
      status: 'ok',
      model: result.model,
      grounded: result.citations.length > 0,
      citations: result.citations.length
    }
  };
}

function status() {
  return {
    configured: enabled(),
    baseURL: baseURL() || null,
    model: model(),
    search: true,
    note: enabled()
      ? '刘看山对话走 Gemini 中转，请求带 web_search_options，返回里的 url_citation 会渲染成来源卡片'
      : '未配置 RELAY_BASE_URL / RELAY_API_KEY，刘看山仍走知乎直答或通用模型'
  };
}

module.exports = { enabled: enabled, answer: answer, complete: complete, status: status, model: model };
