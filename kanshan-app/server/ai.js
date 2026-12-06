/* AI 调用编排
 * ---------------------------------------------------------------------
 * 链路：意图路由 → 证据检索（知乎语料 + tradehot 情报）→ 提示词组装 → LLM 调用
 *       → 结构校验（只允许已注册的卡片类型）→ 失败降级到确定性编排器
 * 兼容任何 OpenAI Chat Completions 协议的网关；未配置时直接走 compose.js，
 * 因此「没有 API Key 也能演示完整闭环」，配了 Key 就是真实生成。
 */
'use strict';

const config = require('./config');
const compose = require('./compose');
const zhihu = require('./zhihu');
const zhida = require('./zhihu-zhida');
const relay = require('./relay');
const dsChat = require('./ds-chat');
const store = require('./store');

const ALLOWED_CARDS = [
  'claims', 'ask', 'knowledge', 'summary', 'metrics', 'table', 'sources',
  'draft', 'actions', 'notice', 'kv', 'score', 'risks', 'checklist', 'feed', 'prefs', 'policy', 'answerer_picker'
];

const SKILL_LABEL = {
  research: '出海调研', ask_local: '问当地人', ask_pro: '问专业的人', ask_pick: '一键发问',
  publish: '发回知乎', policy: '政策查询', hot: '外贸热点', pet: '看山小宠物', __chat: '通用对话'
};

function available() {
  return config.ai.enabled;
}

async function chat(messages, options) {
  const opts = options || {};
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
        temperature: opts.temperature === undefined ? config.ai.temperature : opts.temperature,
        max_tokens: opts.maxTokens || 2400,
        messages: messages,
        response_format: opts.json === false ? undefined : { type: 'json_object' }
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const text = await res.text().catch(function () { return ''; });
      throw new Error('LLM HTTP ' + res.status + ' ' + text.slice(0, 200));
    }
    const payload = await res.json();
    const content = payload.choices && payload.choices[0] && payload.choices[0].message && payload.choices[0].message.content;
    if (!content) throw new Error('LLM 返回为空');
    return content;
  } finally {
    clearTimeout(timer);
  }
}

function parseJSON(text) {
  const raw = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(raw); } catch (e) { /* 尝试截取第一个完整 JSON 对象 */ }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(raw.slice(start, end + 1));
  throw new Error('AI 输出不是合法 JSON');
}

/* 结构校验：删掉未注册的卡片类型，补齐必要字段 */
function validate(result) {
  if (!result || typeof result !== 'object') throw new Error('AI 输出结构不合法');
  const cards = Array.isArray(result.cards) ? result.cards : [];
  const clean = cards.filter(function (c) { return c && ALLOWED_CARDS.indexOf(c.type) >= 0; }).slice(0, 12);
  clean.forEach(function (card) {
    if ((card.type === 'claims' || card.type === 'ask' || card.type === 'knowledge') && !card.id) {
      card.id = card.type + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    }
    if (card.type === 'claims' && Array.isArray(card.items)) {
      card.items.forEach(function (item, i) {
        if (!item.id) item.id = 'c' + (i + 1);
        if (['verified', 'disputed', 'pending'].indexOf(item.status) < 0) item.status = 'pending';
        item.local = item.local || [];
        item.sources = item.sources || [];
      });
    }
  });
  return {
    reply: String(result.reply || '').slice(0, 600) || '已完成。',
    cards: clean,
    followups: Array.isArray(result.followups) ? result.followups.slice(0, 4) : []
  };
}

function systemPrompt(skillId) {
  return [
    '你是知乎「看山」出海问答助手，正在执行技能：' + (SKILL_LABEL[skillId] || skillId) + '。',
    '产品原则：有专业的人讲，有当地的人证。每条结论都必须标明是谁说的、有没有当地人印证。',
    '只使用用户提供的证据材料，不要编造人名、数字、链接或官方政策；证据不足时如实说明并给出「去问人」的下一步。',
    '输出必须是单个 JSON 对象，结构为 {"reply": string, "cards": [...], "followups": [string]}。',
    '可用卡片类型与字段：',
    '- claims：{type,id,title,note?,items:[{id,topic,status:"verified|disputed|pending",statement,sources:[{name,identity:"pro|exp|local",badge,provider?,excerpt,url?}],local:[{name,identity:"local",badge,verdict:"agree|disagree",text}],updated}]}',
    '- metrics：{type,title,items:[{label,value,delta?,trend?:number[]}],note?}',
    '- policy：{type,title,items:[{region,title,status,statusTone?,effective?,summary,source?,url?}]}',
    '- feed：{type,title,items:[{tag,tone?,title,summary,time?,heat?,source?}]}',
    '- sources：{type,title,items:[{kind:"zhihu|gov|web|data",title,meta?,url?}]}',
    '- draft：{type,title,versions:[{label,text}]}',
    '- knowledge：{type,id,path:[],headline,statement,status,evidence,updated,contributors:[]}',
    '- actions：{type,items:[{label,skill?,text?,event?,toast?,primary?}]}（skill 仅可取 research/ask_local/ask_pro/publish/policy/hot）',
    '- notice：{type,tone:"info|warn|danger",text}',
    '写作要求：中文，结论一句话、可核对，避免营销腔；不要输出 Markdown 代码块以外的解释文字。'
  ].join('\n');
}

async function callLLM(skillId, payload, evidence) {
  const user = [
    '用户输入：' + (payload.text || '（无，点击即运行）'),
    '结构化参数：' + JSON.stringify(payload.data || {}),
    '当前页面：' + JSON.stringify((payload.context && payload.context.page) || {}),
    '',
    '证据材料（唯一可用事实来源）：',
    evidence
  ].join('\n');

  const content = await chat([
    { role: 'system', content: systemPrompt(skillId) },
    { role: 'user', content: user }
  ]);
  return validate(parseJSON(content));
}

function evidenceBlock(found, digest) {
  const lines = [];
  lines.push('【知乎内容】' + (found.mode === 'sample' ? '（内置样本语料，非实时）' : '（实时检索）'));
  found.items.forEach(function (i) {
    lines.push('- [' + i.author.identity + '] ' + i.author.name + '（' + i.author.badge + '）《' + i.title + '》：' + i.excerpt + ' | ' + i.url + ' | 赞 ' + i.votes + ' | ' + i.updated);
  });
  if (digest) {
    lines.push('');
    lines.push('【外贸情报 tradehot·' + digest.title + '】');
    digest.items.slice(0, 8).forEach(function (i) {
      lines.push('- [' + i.risk + '] ' + i.title + '：' + i.summary + ' | ' + i.source + ' | ' + i.url);
    });
  }
  return lines.join('\n');
}

function historyMessages(payload) {
  const history = payload && payload.context && Array.isArray(payload.context.history) ? payload.context.history : [];
  return history.slice(-10).map(function (item) {
    const role = item && item.role === 'assistant' ? 'assistant' : 'user';
    return { role: role, content: String((item && item.text) || '').slice(0, 2000) };
  }).filter(function (item) { return item.content; });
}

function wantsZhida(payload) {
  const data = (payload && payload.data) || {};
  if (data.zhida === true || data.engine === 'zhida') return true;
  const url = payload && payload.context && payload.context.page && payload.context.page.url || '';
  return /[?&]live=1(?:&|#|$)/.test(String(url));
}

function zhidaResult(result) {
  const note = result.note || '';
  return {
    reply: result.ok ? result.reply : note,
    cards: result.ok ? [] : [{ type: 'notice', tone: 'warn', text: '知乎直答狀態：' + (result.status || 'error') + '。' + note }],
    followups: [],
    _meta: {
      engine: result.ok ? 'zhida' : (result.status === 'missing_credentials' || result.status === 'invalid_model' ? 'unconfigured' : 'failed'),
      status: result.status,
      model: result.model || null,
      modelLabel: result.modelLabel || null,
      reason: result.ok ? null : note
    }
  };
}

/* 刘看山 · DeepSeek 检索 + 生成：不依赖外网，部署到国内服务器的默认通道 */
async function dsAnswerFor(payload) {
  const text = String((payload && payload.text) || '').trim().slice(0, 2000);
  if (!text) {
    return { reply: '請先寫下想問的問題。', cards: [], followups: [], _meta: { engine: 'ds', status: 'empty' } };
  }
  const noSearch = /不要(联网|搜索|查资料)|不用(联网|搜索)|只靠你自己的知识/.test(text);
  try {
    const out = await dsChat.complete({
      messages: [
        {
          role: 'system',
          content: '你是知乎的「刘看山」，给做跨境电商的中国卖家回答出海问题。用简体中文，先给结论再给两三条可执行建议。'
            + '涉及政策、税率、平台规则、汇率这类会变的信息，必须依据【检索结果】，并说明以官方原文为准。'
            + '只允许引用【检索结果】里出现的链接；检索不到就说检索不到，不要编造人名、数字或网址。'
            + '不要输出 Markdown 表格，不要附加固定按钮话术。'
        },
        ...historyMessages(payload),
        { role: 'user', content: text }
      ],
      search: noSearch ? false : { queries: [text], count: 6, limit: 8 },
      json: false,
      temperature: 0.4,
      maxTokens: 1200
    });
    const cards = [];
    if (out.citations.length) {
      cards.push({
        type: 'sources',
        title: '检索来源',
        items: out.citations.slice(0, 6).map(function (item) {
          return { kind: 'web', title: item.title, meta: item.site || '', url: item.url };
        })
      });
    }
    return {
      reply: String(out.content || '').trim() || '模型没有返回内容。',
      cards: cards,
      followups: [],
      _meta: { engine: 'ds', status: 'ok', model: config.ai.model, grounded: out.citations.length > 0, citations: out.citations.length }
    };
  } catch (error) {
    return {
      reply: '模型暂时不可用：' + (error && error.message ? error.message : '请求失败'),
      cards: [],
      followups: [],
      _meta: { engine: 'ds', status: 'error', reason: String(error && error.message || '') }
    };
  }
}
async function answerChat(payload) {
  const text = String((payload && payload.text) || '').replace(/^\s*[（(]\s*\d+\+?\s*[）)]\s*/, '').trim();
  if (wantsZhida(payload)) {
    /* 刘看山的「实时」对话：优先走 Gemini 中转（带联网检索、返回原文链接）。
     * KANSHAN_CHAT_ENGINE=zhida 可以强制退回知乎直答；
     * 中转报错时，如果知乎直答配了凭据，自动退回直答，不把错误甩给用户。 */
    const engine = String(process.env.KANSHAN_CHAT_ENGINE || '').toLowerCase();
    if ((engine === 'ds' || engine === 'deepseek') && dsChat.enabled()) {
      const answered = await dsAnswerFor(payload);
      if (answered && answered._meta && answered._meta.status !== 'error') return answered;
    }
    if (relay.enabled() && engine !== 'zhida') {
      const relayed = await relay.answer(payload);
      if (!relayed || !relayed._meta || relayed._meta.status !== 'error') return relayed;
      if (!config.zhihu.accessSecret) return relayed;
    }

    const data = (payload && payload.data) || {};
    const messages = historyMessages(payload).concat([{ role: 'user', content: text || '' }]).filter(function (item) { return item.content; });
    const result = await zhida.complete({ messages: messages, model: data.zhidaModel, stream: false });
    return zhidaResult(result);
  }
  if (!text) {
    return {
      reply: '請先寫下想問的問題。',
      cards: [],
      followups: [],
      _meta: { engine: 'unconfigured', status: 'empty', model: null }
    };
  }
  if (!available()) {
    return {
      reply: '通用對話模型尚未啟用，所以這則沒有生成回答。',
      cards: [{
        type: 'notice', tone: 'warn',
        text: '模型狀態：未啟用。請在服務端設定 AI_BASE_URL、AI_API_KEY、AI_MODEL 後重啟。出海調研、問當地人、查政策不是這則提問的回答。'
      }],
      followups: [],
      _meta: { engine: 'unconfigured', status: 'missing_model', model: null, reason: 'missing AI_BASE_URL / AI_API_KEY / AI_MODEL' }
    };
  }
  try {
    const content = await chat([
      { role: 'system', content: '你是知乎「劉看山」。用繁體中文直接回答使用者的問題，並接住追問。不要把問題改寫成出海調研話術，也不要附加固定的「出海調研、問當地人、查政策」按鈕。若使用者要求只回答數字，就只回答數字。' },
      ...historyMessages(payload),
      { role: 'user', content: text }
    ], { json: false, temperature: 0.2, maxTokens: 800 });
    return {
      reply: String(content || '').trim().slice(0, 4000) || '模型沒有返回內容。',
      cards: [],
      followups: [],
      _meta: { engine: 'llm', status: 'ok', model: config.ai.model }
    };
  } catch (error) {
    const timedOut = error.name === 'AbortError' || /aborted|timeout|Timeout/i.test(String(error.message || ''));
    return {
      reply: timedOut ? '通用對話模型逾時，這則沒有生成回答。' : '通用對話模型呼叫失敗，這則沒有生成回答。',
      cards: [{
        type: 'notice', tone: 'warn',
        text: (timedOut ? '模型狀態：逾時。' : '模型狀態：失敗。') + String(error.message || '').slice(0, 180)
      }],
      followups: [],
      _meta: { engine: 'failed', status: timedOut ? 'timeout' : 'error', model: config.ai.model, reason: error.message, degraded: false }
    };
  }
}

function stampReport(result, reportId, claimsId) {
  (result.cards || []).forEach(function (card) {
    if (card.type === 'claims') card.reportId = reportId;
    if (card.type === 'actions') {
      (card.items || []).forEach(function (action) {
        if (action.skill === 'publish' || action.skill === 'ask_local' || action.skill === 'ask_pro') {
          action.data = Object.assign({}, action.data, { reportId: reportId, claimsId: claimsId });
        }
      });
    }
  });
  result._meta = Object.assign({}, result._meta, { reportId: reportId, claimsId: claimsId });
  return result;
}

/* 模型路徑如果自己沒有建立報告，用同一輪檢索補上一份，避免結論卡和工作台各看各的。 */
function bindResearchReport(payload, result, found) {
  if (result && result._meta && result._meta.reportId && store.getReport(result._meta.reportId)) return result;
  const data = (payload && payload.data) || {};
  const claimsCard = (result.cards || []).find(function (card) { return card.type === 'claims'; });
  let claims = claimsCard && Array.isArray(claimsCard.items) ? claimsCard.items : [];
  let claimsId = (claimsCard && claimsCard.id) || ('claims_' + Date.now().toString(36));
  if (!claims.length && found && found.items && found.items.length) {
    claims = compose.buildClaims(found.items, 2);
  }
  store.saveClaims(claimsId, claims);
  const reportId = data.reportId || ('rpt_' + Date.now().toString(36));
  const report = store.saveReport({
    id: reportId,
    claimsId: claimsId,
    title: (data.category || '調研') + ' · ' + (data.market || '未指定市場'),
    question: payload.text || '',
    market: data.market || '',
    category: data.category || '',
    mode: found && found.mode,
    status: found && (found.status || found.mode),
    note: found && found.note,
    sources: ((found && found.items) || []).slice(0, 8).map(function (item) {
      return { title: item.title, url: item.url, author: item.author && item.author.name };
    }),
    claims: claims
  });
  if (claimsCard) claimsCard.items = claims;
  else result.cards = [{ type: 'claims', id: claimsId, title: '調研結論', reportId: report.id, items: claims }].concat(result.cards || []);
  return stampReport(result, report.id, claimsId);
}

/* 技能 → 证据 + 提示词的真实编排 */
async function orchestrate(skillId, payload, ctx) {
  const context = ctx || {};
  const onStep = context.onStep || function () {};
  const skill = skillId || 'chat';

  if (skill === 'chat' || skill === '__chat') {
    onStep(0);
    const answered = await answerChat(payload || {});
    onStep(1);
    return answered;
  }

  /* publish 是排版与报告隔离任务，不靠文本检索：
   * 交给确定性编排器，避免空 query 打到真实知乎接口（官方返回 Query is required），
   * 也保证草稿始终绑定原报告编号，不会被模型写成通用写作指导。 */
  if (skill === 'publish') return compose.publish(payload);

  /* 一键发问：纯检索，不走 LLM。按关键词聚合真实答主，前端负责打开提问页预填。 */
  if (skill === 'ask_pick') {
    onStep(0);
    const text = String((payload && payload.text) || '').trim();
    if (!text) {
      return {
        reply: '先告訴我想找誰問，例如：宠物饮水机 美国',
        cards: [],
        followups: [],
        _meta: { engine: 'compose', status: 'empty' }
      };
    }
    const foundPick = await zhihu.searchAnswerers(text, { limit: 10 });
    onStep(1);
    const picked = compose.askPick(payload, foundPick);
    onStep(2);
    return Object.assign(picked, {
      _meta: {
        engine: 'compose',
        zhihuMode: foundPick.mode,
        status: foundPick.status,
        count: foundPick.items.length,
        note: foundPick.note
      }
    });
  }

  onStep(0);
  const data = (payload && payload.data) || {};
  const found = await zhihu.search(payload.text || '', {
    market: data.market || compose.detectMarket(payload.text || ''),
    category: data.category || compose.detectCategory(payload.text || ''),
    limit: 8,
    demo: data.demo === true || data.source === 'demo'
  });
  onStep(1);

  if (!available()) {
    const result = await fallback(skill, payload, { found: found });
    onStep(2);
    const merged = Object.assign(result, { _meta: Object.assign({ engine: 'compose' }, result._meta || {}, { zhihuMode: found.mode, status: found.status }) });
    return skill === 'research' ? bindResearchReport(payload, merged, found) : merged;
  }

  try {
    onStep(2);
    const digest = ['policy', 'hot'].indexOf(skill) >= 0 ? await require('./tradehot').digest('daily') : null;
    const result = await callLLM(skill, payload, evidenceBlock(found, digest));
    onStep(3);
    result.cards.forEach(function (card) {
      if (card.type === 'claims' && card.id) store.saveClaims(card.id, card.items || []);
    });
    const merged = Object.assign(result, { _meta: { engine: 'llm', model: config.ai.model, zhihuMode: found.mode, status: found.status || 'ok' } });
    return skill === 'research' ? bindResearchReport(payload, merged, found) : merged;
  } catch (error) {
    console.warn('[ai] 调用失败，降级确定性编排：' + error.message);
    const result = await fallback(skill, payload, { found: found });
    const merged = Object.assign(result, { _meta: Object.assign({}, result._meta, { engine: result._meta && result._meta.engine || 'compose', degraded: true, reason: error.message, zhihuMode: found.mode, status: found.status }) });
    return skill === 'research' ? bindResearchReport(payload, merged, found) : merged;
  }
}

async function fallback(skillId, payload, hints) {
  const h = hints || {};
  switch (skillId) {
    case 'research': return compose.research(payload, { verifyThreshold: 2 });
    case 'ask_local': return compose.askDraft(payload, 'local');
    case 'ask_pro': return compose.askDraft(payload, 'pro');
    case 'publish': return compose.publish(payload);
    case 'policy': return compose.policy(payload);
    case 'hot': return compose.hot(payload);
    case 'pet': return require('./pet').answer(payload);
    default: return compose.chat(payload);
  }
}

module.exports = { available: available, orchestrate: orchestrate, chat: chat, answerChat: answerChat, validate: validate, systemPrompt: systemPrompt, SKILL_LABEL: SKILL_LABEL };
