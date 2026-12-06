/* 内容翻译服务
 * ---------------------------------------------------------------------
 * 用途：把页面上出现的英文商品名、海外来源标题、核查结论译成简体中文，
 *      前端「译成中文 / 显示原文」开关调用这里。
 * 设计原则：
 *   1. 只翻文本，不改数据：译文是展示层缓存，原文永远保留在页面里。
 *   2. 有缓存：同一段文本 7 天内只请求一次模型；前端另有本地缓存。
 *   3. 不猜：模型返回条数对不上、解析失败、模型未配置时，返回原文而不是半截译文。
 */
'use strict';

const config = require('./config');

const CACHE = new Map();               // key -> { at, text }
const TTL = 7 * 24 * 60 * 60 * 1000;   // 7 天
const MAX_ITEMS = 40;                  // 单次最多 40 条，防止超长请求
const MAX_TEXT = 800;                  // 单条最长 800 字
const MAX_CACHE = 3000;

function enabled() {
  return Boolean(config.ai.enabled);
}

function keyOf(text, target) {
  return target + '\u0000' + text;
}

function getCached(text, target) {
  const hit = CACHE.get(keyOf(text, target));
  if (!hit) return null;
  if (Date.now() - hit.at > TTL) { CACHE.delete(keyOf(text, target)); return null; }
  return hit.text;
}

function setCached(text, target, value) {
  if (CACHE.size >= MAX_CACHE) {
    const oldest = CACHE.keys().next().value;
    if (oldest) CACHE.delete(oldest);
  }
  CACHE.set(keyOf(text, target), { at: Date.now(), text: value });
}

/* 已经基本是中文的串不再送模型（省一半费用） */
function mostlyChinese(text) {
  const cjk = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  return cjk > 0 && cjk >= latin * 0.5;
}

function clean(text) {
  return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

async function callModel(items) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, config.ai.timeout || 45000);
  try {
    const res = await fetch(config.ai.baseURL + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + config.ai.apiKey
      },
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.1,
        max_tokens: Math.min(4000, 80 + items.length * 120),
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: '你是专业的中英翻译。把用户给的每一条字符串翻译成简体中文：'
              + '品牌名、型号、数字、单位、URL 保持原样；不添加解释；不合并或拆分条目；'
              + '遇到已经是中文的条目原样返回。'
              + '只输出 JSON 对象 {"items": ["译文1", "译文2", ...]}，条数和顺序必须与输入完全一致。'
          },
          { role: 'user', content: JSON.stringify({ items: items }) }
        ]
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const body = await res.text().catch(function () { return ''; });
      throw new Error('translate HTTP ' + res.status + ' ' + body.slice(0, 120));
    }
    const payload = await res.json();
    const content = payload.choices && payload.choices[0] && payload.choices[0].message && payload.choices[0].message.content;
    if (!content) throw new Error('translate empty');
    const raw = String(content).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(raw);
    const out = parsed && parsed.items;
    if (!Array.isArray(out) || out.length !== items.length) throw new Error('translate shape mismatch');
    return out.map(function (value, index) {
      const text = clean(value);
      return text || items[index];
    });
  } finally {
    clearTimeout(timer);
  }
}

/* 返回与输入等长的数组；无法翻译的条目回填原文 */
async function translate(texts, options) {
  const opts = options || {};
  const target = opts.target === 'en' ? 'en' : 'zh';
  const list = (Array.isArray(texts) ? texts : []).slice(0, MAX_ITEMS).map(clean);
  const result = list.slice();

  if (!enabled()) {
    const error = new Error('模型未启用，无法翻译');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }

  const pending = [];
  list.forEach(function (text, index) {
    if (!text) return;
    if (target === 'zh' && mostlyChinese(text)) return;
    const cached = getCached(text, target);
    if (cached) { result[index] = cached; return; }
    pending.push(index);
  });
  if (!pending.length) return result;

  const payload = pending.map(function (index) { return list[index]; });
  const translated = await callModel(payload);
  pending.forEach(function (index, offset) {
    const value = translated[offset];
    if (value && value !== list[index]) {
      result[index] = value;
      setCached(list[index], target, value);
    }
  });
  return result;
}

function status() {
  return {
    enabled: enabled(),
    target: 'zh',
    cacheSize: CACHE.size,
    maxPerRequest: MAX_ITEMS,
    note: enabled() ? '译文由当前 AI_MODEL 生成，只作用于展示层，原文始终保留' : '未配置通用模型，翻译不可用'
  };
}

module.exports = { translate: translate, status: status, enabled: enabled };
