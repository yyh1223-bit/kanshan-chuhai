/* DeepSeek 检索 + 生成（替代 Google 联网）
 * ---------------------------------------------------------------------
 * 为什么要有这一层：服务器上通常连不到 Google，官方 Gemini 的 google_search
 * 也用不了。项目本身已经有 DeepSeek 的搜索接口（/v1/tools/search），
 * 把它当作检索源、再用 DeepSeek 对话模型做归纳，就能在纯国内网络下给出
 * 「有来源、可点开」的回答。
 *
 * 与 relay.js 的区别：
 *   relay  = Gemini 中转，答案由谷歌检索支撑（需要外网）
 *   ds-chat = DeepSeek 检索 + 生成（国内可直连，部署首选）
 */
'use strict';

const config = require('./config');
const dsSearch = require('./ds-search');

function enabled() {
  return Boolean(config.ai.enabled && config.ds.enabled);
}

function clean(text, max) {
  return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, max || 400);
}

/* 只保留可点开的 http(s) 结果，并去掉重复 URL */
function normalizeResults(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : []).filter(function (item) {
    if (!item || !item.url) return false;
    if (!/^https?:\/\//i.test(item.url)) return false;
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  }).map(function (item) {
    return {
      title: clean(item.title, 140) || item.url,
      url: item.url,
      site: clean(item.site_name, 60),
      date: clean(item.date, 24),
      excerpt: clean(item.summary || item.snippet || item.content, 500)
    };
  });
}

async function gather(queries, options) {
  const opts = options || {};
  const list = (Array.isArray(queries) ? queries : [queries]).filter(Boolean).slice(0, opts.maxQueries || 3);
  const batches = [];
  for (let i = 0; i < list.length; i += 1) {
    try {
      const result = await dsSearch.search(list[i], { count: opts.count || 5 });
      batches.push(normalizeResults(result.results || result.items || result));
    } catch (error) {
      // 单条检索失败不阻断，记录在 meta 里由调用方决定怎么说
      batches.push([]);
    }
  }
  const merged = [];
  const seen = new Set();
  batches.forEach(function (items) {
    items.forEach(function (item) {
      if (seen.has(item.url)) return;
      seen.add(item.url);
      merged.push(item);
    });
  });
  return merged.slice(0, opts.limit || 8);
}

function evidenceBlock(items) {
  if (!items.length) return '【检索结果】本次检索没有返回可用来源。';
  return ['【检索结果】（只能引用下列链接，不要编造新的 URL）']
    .concat(items.map(function (item, index) {
      return '[' + index + '] ' + item.title
        + '\n站点：' + (item.site || '未知') + (item.date ? ' · ' + item.date : '')
        + '\n摘要：' + item.excerpt
        + '\n链接：' + item.url;
    }))
    .join('\n\n');
}

async function chat(messages, options) {
  const opts = options || {};
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, opts.timeout || 60000);
  try {
    const res = await fetch(config.ai.baseURL + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + config.ai.apiKey
      },
      body: JSON.stringify({
        model: config.ai.model,
        temperature: opts.temperature === undefined ? 0.3 : opts.temperature,
        max_tokens: opts.maxTokens || 2000,
        messages: messages,
        response_format: opts.json === false ? undefined : { type: 'json_object' }
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const body = await res.text().catch(function () { return ''; });
      const error = new Error('DS HTTP ' + res.status + ' ' + body.slice(0, 160));
      error.status = res.status;
      throw error;
    }
    const payload = await res.json();
    const content = payload.choices && payload.choices[0] && payload.choices[0].message && payload.choices[0].message.content;
    if (!content) throw new Error('DS 返回为空');
    return String(content);
  } finally {
    clearTimeout(timer);
  }
}

/* 统一的「检索 + 生成」入口
 * options.search: { queries: [...], count, limit } 或 false
 * 返回 { content, citations }
 */
async function complete(options) {
  const opts = options || {};
  const messages = (opts.messages || []).slice();
  let citations = [];

  if (opts.search) {
    const queries = opts.search.queries || [opts.search.query];
    citations = await gather(queries, {
      count: opts.search.count,
      limit: opts.search.limit,
      maxQueries: opts.search.maxQueries
    });
    const block = evidenceBlock(citations);
    const sysIndex = messages.findIndex(function (m) { return m.role === 'system'; });
    if (sysIndex >= 0) {
      messages[sysIndex] = { role: 'system', content: messages[sysIndex].content + '\n\n' + block };
    } else {
      messages.unshift({ role: 'system', content: block });
    }
  }

  const content = await chat(messages, {
    json: opts.json,
    temperature: opts.temperature,
    maxTokens: opts.maxTokens,
    timeout: opts.timeout
  });
  return { content: content, citations: citations };
}

function status() {
  return {
    enabled: enabled(),
    model: config.ai.model,
    search: config.ds.enabled,
    note: enabled()
      ? '检索走 DeepSeek /v1/tools/search，生成走 DeepSeek 对话，不依赖外网'
      : '需要同时配置 AI_* 与 DS_API_KEY'
  };
}

module.exports = {
  enabled: enabled,
  complete: complete,
  gather: gather,
  evidenceBlock: evidenceBlock,
  chat: chat,
  status: status
};
