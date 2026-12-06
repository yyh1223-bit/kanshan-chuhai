/* 知乎直答。官方文档：POST https://developer.zhihu.com/v1/chat/completions
 * 模型只使用文档记载的三个档位，不猜测其他 id。
 * 鉴权与知乎搜索相同：Bearer Access Secret + 秒级 X-Request-Timestamp。
 */
'use strict';

const config = require('./config');
const zhihu = require('./zhihu');

const MODELS = {
  'zhida-fast-1p5': '快速回答',
  'zhida-thinking-1p5': '深度思考',
  'zhida-agent': '智能思考'
};

function models() {
  return Object.keys(MODELS).map(function (id) {
    return { id: id, label: MODELS[id] };
  });
}

function resolveModel(requested) {
  const value = String(requested || config.zhihu.zhidaModel || 'zhida-fast-1p5').trim();
  if (!Object.prototype.hasOwnProperty.call(MODELS, value)) {
    const error = new Error('直答模型未记载：' + value + '。只接受 ' + Object.keys(MODELS).join('、') + '。');
    error.code = 'invalid_model';
    throw error;
  }
  return value;
}

function status() {
  let model = null;
  let modelError = null;
  try { model = resolveModel(config.zhihu.zhidaModel); } catch (error) { modelError = error.message; }
  return {
    configured: Boolean(config.zhihu.accessSecret) && !modelError,
    model: model,
    modelLabel: model ? MODELS[model] : null,
    modelError: modelError,
    url: config.zhihu.zhidaURL,
    models: models()
  };
}

function buildBody(messages, model, stream) {
  return { model: model, messages: messages, stream: stream === true };
}

function failureMessage(payload) {
  return zhihu.officialFailure(payload);
}

function readAnswer(payload) {
  const choice = payload && payload.choices && payload.choices[0];
  const message = choice && (choice.message || choice.delta) || {};
  const content = String(message.content || '').trim();
  const reasoning = String(message.reasoning_content || '').trim();
  return { content: content, reasoning: reasoning, finishReason: choice && choice.finish_reason || '' };
}

async function complete(input, deps) {
  const options = input || {};
  const fetchImpl = (deps && deps.fetch) || fetch;
  if (!config.zhihu.accessSecret) {
    return {
      ok: false,
      status: 'missing_credentials',
      engine: 'zhida',
      reply: '',
      note: '直答未設定 ZHIHU_ACCESS_SECRET，沒有改用樣本回答。'
    };
  }
  let model;
  try { model = resolveModel(options.model); }
  catch (error) {
    return { ok: false, status: 'invalid_model', engine: 'zhida', reply: '', note: error.message };
  }
  const messages = Array.isArray(options.messages) ? options.messages.filter(function (item) {
    return item && item.role && item.content;
  }).map(function (item) {
    return { role: String(item.role), content: String(item.content).slice(0, 4000) };
  }) : [];
  if (!messages.length) {
    return { ok: false, status: 'empty', engine: 'zhida', reply: '', note: '直答沒有收到問題。' };
  }
  const stream = options.stream === true;
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, config.zhihu.timeout || 12000);
  try {
    const response = await fetchImpl(config.zhihu.zhidaURL, {
      method: 'POST',
      headers: zhihu.openPlatformHeaders(config.zhihu.accessSecret),
      body: JSON.stringify(buildBody(messages, model, stream)),
      signal: controller.signal
    });
    if (stream) {
      if (!response.ok) {
        const text = await response.text().catch(function () { return ''; });
        return { ok: false, status: 'error', engine: 'zhida', model: model, reply: '', note: '直答 HTTP ' + response.status + ' ' + text.slice(0, 180) };
      }
      return { ok: true, status: 'streaming', engine: 'zhida', model: model, modelLabel: MODELS[model], response: response };
    }
    const text = await response.text();
    let payload = null;
    try { payload = text ? JSON.parse(text) : null; } catch (error) { payload = null; }
    if (!response.ok) {
      return { ok: false, status: 'error', engine: 'zhida', model: model, reply: '', note: '直答 HTTP ' + response.status + ' ' + text.slice(0, 180) };
    }
    const rejected = failureMessage(payload);
    if (rejected) {
      return { ok: false, status: 'rejected', engine: 'zhida', model: model, reply: '', note: '知乎直答拒絕：' + rejected };
    }
    const answer = readAnswer(payload);
    if (!answer.content) {
      return { ok: false, status: 'empty', engine: 'zhida', model: model, reply: '', note: '直答沒有返回內容。' };
    }
    return {
      ok: true,
      status: 'ok',
      engine: 'zhida',
      model: model,
      modelLabel: MODELS[model],
      reply: answer.content,
      reasoning: answer.reasoning
    };
  } catch (error) {
    const timedOut = error.name === 'AbortError' || /aborted|timeout|Timeout/i.test(String(error.message || ''));
    return {
      ok: false,
      status: timedOut ? 'timeout' : 'error',
      engine: 'zhida',
      reply: '',
      note: timedOut ? '直答逾時，沒有生成回答。' : ('直答呼叫失敗：' + error.message)
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { MODELS: MODELS, models: models, resolveModel: resolveModel, status: status, buildBody: buildBody, complete: complete };
