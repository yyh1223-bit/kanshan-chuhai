/* 看山出海 · 零依赖 Node HTTP 服务
 * ---------------------------------------------------------------------
 * 启动：node server/index.js   （或 npm start / start.bat）
 * 静态站 + 6 个核心业务接口 + 工作台资源接口 + SSE 事件流，单端口即可对外访问。
 */
'use strict';

const http = require('http');
const path = require('path');
const url = require('url');

const config = require('./config');
const httpUtil = require('./http');
const store = require('./store');
const sse = require('./sse');
const ai = require('./ai');
const zhihu = require('./zhihu');
const zhida = require('./zhihu-zhida');
const zhihuOAuth = require('./oauth');
const tradehot = require('./tradehot');
const compose = require('./compose');
const pet = require('./pet');
const hot = require('./hot');
const ratelimit = require('./ratelimit');
const inject = require('./inject');
const workflow = require('./workflow');
const market = require('./market');
const marketReports = require('./market-reports');
const dailyBrief = require('./daily-brief');
const dailyBriefLive = require('./daily-brief-live');
const riskGuard = require('./risk-guard');
const marketAccount = require('./market-account').createMarketAccount();

const { HttpError, json, ok, fail, readBody, serveStatic, noCacheHeaders } = httpUtil;

const STARTED_AT = Date.now();
const ROOT = config.root;

function rid(prefix) { return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }

/* ------------------------------- 6 个核心接口 ------------------------------- */

/* ① 技能执行（AI 编排统一入口）*/
async function handleSkill(req, res, skillId) {
  const body = await readBody(req);
  const requestId = body.requestId || rid('req');
  const rawSkill = skillId || 'chat';
  const skill = (rawSkill === '__chat' || rawSkill === 'chat') ? 'chat' : rawSkill;

  const steps = {
    research: ['理解品类与目标市场', '检索知乎相关回答与答主', '整理结论并标注来源身份', '检查哪些结论还缺人印证'],
    ask_local: ['理解你要验证什么', '匹配当地知友', '生成邀请'],
    ask_pro: ['理解问题领域', '匹配专业答主', '生成邀请'],
    ask_pick: ['理解你要问的方向', '检索知乎相关答主', '生成提问预填'],
    publish: ['汇总已印证的结论', '生成文章并引用答主', '整理成知识卡片'],
    policy: ['识别市场与品类', '拉取平台与官方政策', '标注生效时间与原文'],
    hot: ['拉取情报源', '去重与热度排序', '按关注偏好分组'],
    pet: ['读取看山状态', '执行互动', '记录日记'],
    __chat: ['理解你的问题', '选择下一步']
  }[skill] || ['处理中'];

  sse.emit('skill:start', { requestId: requestId, skill: skill, steps: steps });
  const onStep = function (index, text) {
    sse.emit('skill:step', { requestId: requestId, skill: skill, index: index, text: text || steps[index] || '' });
  };

  try {
    const payload = {
      text: body.text || '',
      data: body.data || null,
      files: Array.isArray(body.files) ? body.files.slice(0, 5) : [],
      context: body.context || {}
    };
    const result = await ai.orchestrate(skill, payload, { onStep: onStep });
    const meta = result._meta || {};
    sse.emit('skill:done', { requestId: requestId, skill: skill, engine: meta.engine, reportId: meta.reportId || null });
    ok(res, result, {
      requestId: requestId,
      engine: meta.engine || 'compose',
      status: meta.status || null,
      reportId: meta.reportId || null,
      claimsId: meta.claimsId || null,
      zhihu: meta.zhihuMode || (skill === 'chat' ? 'unused' : zhihu.mode()),
      ai: ai.available(),
      degraded: !!meta.degraded,
      reason: meta.reason || null,
      missingReport: !!meta.missingReport
    });
  } catch (error) {
    sse.emit('skill:error', { requestId: requestId, skill: skill, message: error.message });
    throw error instanceof HttpError ? error : new HttpError(502, 'SKILL_FAILED', '技能执行失败：' + error.message, true);
  }
}

/* ② 知乎内容检索 */
async function handleZhihuSearch(req, res, query) {
  const q = query.get('q') || query.get('query') || '';
  if (!q.trim()) throw new HttpError(400, 'MISSING_QUERY', '缺少查询词 q', false);
  const found = await zhihu.search(q, {
    market: query.get('market') || '',
    category: query.get('category') || '',
    limit: Math.min(20, Number(query.get('limit')) || 8),
    demo: query.get('demo') === '1'
  });
  ok(res, found.items, { mode: found.mode, status: found.status, note: found.note, count: found.items.length });
}

/* ③ 创建问人邀请 */
async function handleAskCreate(req, res) {
  const body = await readBody(req);
  const audience = body.audience === 'pro' ? 'pro' : 'local';
  const result = compose.askDraft({
    text: body.question || body.text || '',
    data: {
      region: body.region,
      claimRef: body.claimRef || null,
      claimText: body.claimText || null,
      reportId: body.reportId || null,
      task: body.task
    }
  }, audience);
  const ask = store.getAsk(result._meta.askId);
  sse.emit('ask:created', { ask: ask });
  ok(res, ask, { inviteURL: '/answer.html?ask=' + ask.id });
}

/* ④ 回答者端拉取邀请 */
async function handleAskGet(req, res, askId) {
  const ask = store.getAsk(askId);
  if (!ask) throw new HttpError(404, 'ASK_NOT_FOUND', '邀请不存在或已过期', false);
  ok(res, ask);
}

/* ⑤ 提交回答（回流 + 结论对齐）*/
async function handleAnswerCreate(req, res, askId) {
  const body = await readBody(req);
  const ask = store.getAsk(askId);
  if (!ask) throw new HttpError(404, 'ASK_NOT_FOUND', '邀请不存在或已过期', false);

  const answer = {
    name: String(body.name || '知友').slice(0, 24),
    identity: body.identity === 'pro' ? 'pro' : 'local',
    badge: String(body.badge || '').slice(0, 24),
    verdict: body.verdict === 'disagree' ? 'disagree' : 'agree',
    text: String(body.text || '').slice(0, 500),
    photo: body.photo ? String(body.photo).slice(0, 400000) : null,
    provider: !!body.provider,
    at: Date.now()
  };

  store.addAnswer(askId, answer);
  const aligned = store.applyAnswer(askId, answer, 2);
  sse.emit('answer', { askId: askId, answer: answer, ask: ask });
  if (aligned) sse.emit('claim', { cardId: aligned.cardId, item: aligned.item });

  store.addNotification({
    type: 'answer',
    title: answer.name + ' 回答了「' + String(ask.question).slice(0, 24) + '」',
    body: answer.text || (answer.verdict === 'agree' ? '表示同意' : '表示不同意'),
    meta: { askId: askId, claimStatus: aligned ? aligned.item.status : null }
  });

  ok(res, { ask: ask, claim: aligned ? { cardId: aligned.cardId, item: aligned.item } : null }, { delivered: true });
}

/* ⑥ 事件流 */
function handleEvents(req, res) {
  const client = sse.addClient(req, res);
  // 新连接（首次连接，没有 Last-Event-ID）补发最近推送过的热点，便于演示推送管线
  if (!req.headers['last-event-id']) {
    setTimeout(async function () {
      let items = (store.hot && store.hot.recent) || [];
      if (!items.length) {
        try {
          const digest = await tradehot.digest('daily');
          items = digest.items.slice(0, 2).map(hot.toPush);
        } catch (error) {
          items = [];
        }
      }
      if (items.length) sse.send(client, 'hot', { items: items.slice(0, 2), replay: true, at: Date.now() });
    }, 1200).unref();
  }
}

/* ------------------------------- 工作台资源 ------------------------------- */
const RESOURCES = {
  'workbench/overview': 'overview',
  'projects': 'projects',
  'verification-tasks': 'tasks',
  'knowledge-cards': 'knowledge',
  'admin/members': 'members',
  'workbench/settings': 'settings'
};

async function handleResource(req, res, name, query) {
  if (name === 'notifications') {
    return ok(res, store.data.notifications || [], { unread: (store.data.notifications || []).filter(function (n) { return !n.read; }).length });
  }
  if (name.indexOf('workflows/') === 0) {
    const wf = workflow.get(name.slice('workflows/'.length));
    return ok(res, wf);
  }
  const key = RESOURCES[name];
  if (!key) throw new HttpError(404, 'UNKNOWN_RESOURCE', '未定义的资源：' + name, false);
  const demo = query && query.get('demo') === '1';
  if (!demo && key === 'overview') return ok(res, store.overview({ live: true }));
  let data = store.resource(key);
  if (!demo && (key === 'projects' || key === 'tasks')) {
    data = (data || []).filter(function (item) { return item && item.origin === 'live'; });
  }
  ok(res, data);
}

async function handleMutation(req, res, name, id, method) {
  if (name === 'notifications' && id === 'read-all') {
    (store.data.notifications || []).forEach(function (n) { n.read = true; });
    store.save();
    return ok(res, store.data.notifications);
  }
  if (name === 'notifications' && id && /\/read$/.test(req.url)) {
    const target = (store.data.notifications || []).find(function (n) { return n.id === id; });
    if (!target) throw new HttpError(404, 'NOT_FOUND', '通知不存在', false);
    target.read = true;
    store.save();
    return ok(res, target);
  }
  if (name === 'admin/members' && id === 'invite') {
    const body = await readBody(req);
    if (!body.email) throw new HttpError(400, 'INVALID_INPUT', '缺少邮箱', false);
    const member = {
      id: 'MBR-' + String(Date.now()).slice(-6),
      name: body.name || body.email.split('@')[0],
      email: body.email,
      role: body.role || 'researcher',
      status: 'invited',
      projects: 0,
      lastActive: '等待接受邀请',
      initials: (body.name || body.email).slice(0, 1).toUpperCase()
    };
    store.data.members = store.data.members || [];
    store.data.members.push(member);
    store.save();
    sse.emit('notification', { kind: 'member', member: member });
    return ok(res, member);
  }
  if (name === 'admin/members' && id) {
    const body = await readBody(req);
    const member = (store.data.members || []).find(function (m) { return m.id === id; });
    if (!member) throw new HttpError(404, 'MEMBER_NOT_FOUND', '未找到该成员', false);
    Object.assign(member, body.patch || body);
    store.save();
    return ok(res, member);
  }
  if (name === 'knowledge-cards' && id) {
    const body = await readBody(req);
    const card = (store.data.knowledge || []).find(function (k) { return k.id === id; });
    if (!card) throw new HttpError(404, 'KNOWLEDGE_NOT_FOUND', '未找到该知识卡片', false);
    card.subscribed = body.subscribed !== false;
    store.save();
    return ok(res, card);
  }
  throw new HttpError(404, 'UNKNOWN_MUTATION', '未定义的变更操作', false);
}

/* ------------------------------- 路由 ------------------------------- */
async function route(req, res) {
  const parsed = url.parse(req.url, true);
  const pathname = decodeURIComponent(parsed.pathname);
  const query = new URLSearchParams(parsed.query);
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    res.writeHead(204, noCacheHeaders(config.cors));
    return res.end();
  }

  if (!pathname.startsWith('/api/')) {
    if (method !== 'GET' && method !== 'HEAD') {
      return json(res, 405, { error: { code: 'METHOD_NOT_ALLOWED', message: '仅支持 GET', retryable: false } });
    }
    if (pathname === '/daily-brief') {
      res.writeHead(308, { Location: '/daily-brief/' });
      return res.end();
    }
    if (pathname === '/daily-brief/' && query.get('embedded') !== '1') {
      res.writeHead(302, { Location: '/workbench.html?live=1#radar', 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (pathname === '/daily-brief/' || /^\/daily-brief\/assets\/[A-Za-z0-9_.-]+\.(?:css|js)$/.test(pathname)) {
      const distDir = path.join(ROOT, 'daily-brief', 'dist');
      const file = pathname === '/daily-brief/' ? '/index.html' : pathname.slice('/daily-brief'.length);
      if (pathname === '/daily-brief/') {
        const fs = require('fs');
        const indexPath = path.join(distDir, 'index.html');
        const assetsDir = path.join(distDir, 'assets');
        if (fs.existsSync(indexPath)) {
          let html = fs.readFileSync(indexPath, 'utf8');
          if (fs.existsSync(assetsDir)) {
            const files = fs.readdirSync(assetsDir);
            const jsFile = files.find((f) => f === 'daily-brief.js') || files.find((f) => f.endsWith('.js'));
            const cssFile = files.find((f) => f === 'daily-brief.css') || files.find((f) => f.endsWith('.css'));
            if (jsFile) html = html.replace(/\/daily-brief\/assets\/[A-Za-z0-9_.-]+\.js/g, '/daily-brief/assets/' + jsFile);
            if (cssFile) html = html.replace(/\/daily-brief\/assets\/[A-Za-z0-9_.-]+\.css/g, '/daily-brief/assets/' + cssFile);
          }
          const injectTranslate = '<script src="/kanshan/translate-toggle.js"></script>\n</body>';
          if (html.indexOf('</body>') >= 0) html = html.replace('</body>', injectTranslate);
          const buf = Buffer.from(html, 'utf8');
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
          return res.end(buf);
        }
      }
      if (serveStatic(distDir, file, res)) return;
    }
    let target = pathname;
    if (target === '/') target = '/index.html';
    if (target === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (target === '/pet' || target === '/pet/') target = '/pet.html';
    if (target === '/workbench' || target === '/workbench/') target = '/workbench.html';
    if (['/index', '/answer'].includes(target)) target += '.html';
    const publicPages = ['/index.html', '/answer.html', '/pet.html', '/workbench.html', '/acceptance.html'];
    const publicAsset = /^\/(?:assets|kanshan)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:css|js|mjs|json|svg|png|gif|jpe?g|webp|ico|woff2)$/.test(target);
    if (publicPages.includes(target) || publicAsset) {
      // 原始 HTML 不做任何改动，新功能由注入层追加脚本。
      if (inject.serve(ROOT, target, res)) return;
      if (serveStatic(ROOT, target, res)) return;
    }
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('<meta charset="utf-8"><title>404</title><body style="font:16px/1.7 -apple-system,sans-serif;padding:40px"><h1>404</h1><p>没有找到这个页面。回 <a href="/">首页</a> 或 <a href="/workbench.html">工作台</a>。</p></body>');
  }

  const segments = pathname.replace(/^\/api\//, '').split('/').filter(Boolean);

  /* 会触发付费检索的接口：按 IP 限流，公网演示时用来替代「必须登录」。
   * 只掐真正会出去搜的动作，GET 元信息不受影响。 */
  const billable =
    (segments[0] === 'daily-brief' && ['generate', 'live'].includes(segments[1]) && method === 'POST') ||
    (segments[0] === 'risk' && segments[1] === 'check' && method === 'POST') ||
    (segments[0] === 'market' && method === 'POST' && ['radar', 'research', 'discover', 'daily-report', 'selection-report'].includes(segments[1])) ||
    (segments[0] === 'kanshan' && segments[1] === 'skills' && method === 'POST' && segments.length > 2) ||
    (segments[0] === 'zhihu' && segments[1] === 'zhida' && method === 'POST') ||
    (segments[0] === 'tradehot' && segments[1] === 'live') ||
    (segments[0] === 'hot' && segments[1] === 'digest') ||
    (segments[0] === 'translate' && method === 'POST') ||
    (segments[0] === 'workflows' && method === 'POST');
  if (billable) {
    const gate = ratelimit.take(segments[0], req, segments[0] === 'translate' ? 600 : 0);
    if (!gate.allowed) {
      throw new HttpError(429, 'RATE_LIMITED',
        '请求过于频繁，请约 ' + gate.retryAfter + ' 秒后再试（每个 IP 每窗口 ' + gate.limit + ' 次）。', true);
    }
  }

  /* 健康检查与运行信息 */
  if (segments[0] === 'health') {
    return ok(res, {
      status: 'ok',
      version: config.version,
      uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
      ai: { enabled: ai.available(), model: ai.available() ? config.ai.model : null },
      zhihu: zhihu.status(),
      zhida: zhida.status(),
      oauth: { configured: zhihuOAuth.configured(), missing: zhihuOAuth.missingFields() },
      tradehot: {
        vendor: tradehot.vendorActive(),
        vendorDir: tradehot.vendorDir(),
        python: tradehot.upstreamPython(),
        types: tradehot.REPORT_TYPES,
        knowledgeItems: tradehot.vendorKnowledgeItems().length
      },
      ds: tradehot.ds.status(),
      hot: hot.status(),
      rate: ratelimit.status(),
      workflow: workflow.capabilities(),
      sseClients: sse.size,
      store: { asks: Object.keys(store.asks).length, claims: Object.keys(store.claims).length, reports: Object.keys(store.reports).length }
    });
  }

  if (segments[0] === 'events') return handleEvents(req, res);

  if (segments[0] === 'daily-brief') {
    if (segments.length === 1 && method === 'GET') {
      const date = dailyBrief.requestedDate(query.get('date'));
      try {
        const issue = dailyBrief.read(date);
        return json(res, 200, { ok: true, endpoint: 'GET /api/daily-brief', cachedForBeijingDate: true, issue });
      } catch (err) {
        if (err && err.code === 'BRIEF_NOT_FOUND' && date === dailyBrief.today()) {
          const publication = await dailyBrief.generate(date);
          return json(res, 200, {
            ok: true, endpoint: 'GET /api/daily-brief', cachedForBeijingDate: !publication.regenerated, issue: publication.issue
          });
        }
        throw err;
      }
    }
    if (segments.length === 2 && segments[1] === 'dates' && method === 'GET') {
      const todayBeijing = dailyBrief.today();
      const dates = Array.from(new Set([todayBeijing, ...dailyBrief.dates()]));
      return json(res, 200, { ok: true, timezone: 'Asia/Shanghai', todayBeijing, dates });
    }
    if (segments.length === 2 && segments[1] === 'live' && method === 'POST') {
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
        throw new HttpError(415, 'JSON_REQUIRED', '请以 JSON 提交联网请求。', false);
      }
      const body = await readBody(req, 4000);
      const date = dailyBrief.requestedDate(body?.beijingDate);
      if (date !== dailyBrief.today()) {
        throw new HttpError(400, 'LIVE_BRIEF_TODAY_ONLY', '联网补充适用于今天的期次。', false);
      }
      return ok(res, await dailyBriefLive.lookup(body?.topic, date));
    }
    if (segments.length === 2 && segments[1] === 'generate' && method === 'POST') {
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
        throw new HttpError(415, 'JSON_REQUIRED', '请以 JSON 提交日报生成请求。', false);
      }
      const body = await readBody(req, 4000);
      const date = dailyBrief.requestedDate(body?.beijingDate);
      const publication = await dailyBrief.generate(date);
      return json(res, 200, {
        ok: true, endpoint: 'POST /api/daily-brief/generate', ...publication,
        message: publication.regenerated ? date + ' 期已发布。' : date + ' 期已发布，已读取原版。'
      });
    }
  }

  if (segments[0] === 'market' && segments.length === 2) {
    const action = segments[1];
    if (action === 'report-settings' && method === 'GET') return ok(res, marketReports.settings());
    if (['daily-report', 'selection-report'].includes(action) && method === 'POST') {
      const body = await readBody(req, 4000);
      const input = action === 'selection-report' ? marketReports.selection(body) : null;
      return ok(res, await marketReports.generate(input));
    }
    if (action === 'sources' && method === 'GET') return ok(res, market.sourceOptions());
    if (action === 'session' && method === 'GET') return ok(res, await marketAccount.status(req));
    if (action === 'sign-in' && method === 'POST') return ok(res, await marketAccount.signIn(req, res));
    if (action === 'sign-out' && method === 'POST') return ok(res, marketAccount.signOut(req, res));
    if (action === 'reports' && method === 'GET') return ok(res, await marketAccount.list(req));
    if (action === 'delete-report' && method === 'POST') return ok(res, await marketAccount.remove(req));
    if (['radar', 'research', 'discover'].includes(action) && method === 'POST') {
      const body = await readBody(req, 24000);
      const save = action === 'research' && body?.save === true;
      if (save) marketAccount.verifyWriteOrigin(req);
      // 对外监听时，有凭证的搜索只对已登录用户开放。
      const usesConfiguredSearch = Boolean(process.env.ZHIHU_ACCESS_SECRET || config.zhihu.live) &&
        (action === 'discover' || ((action === 'radar' ? body?.query : body?.product) &&
          (!Array.isArray(body?.sources) || body.sources.some((id) => ['zhihu', 'zhihu-global'].includes(id)))));
      const loopbackOnly = !process.env.K_SERVICE && ['127.0.0.1', '::1', 'localhost'].includes(config.host);
      // 只有真的接了登录系统（Supabase 已配置）才要求登录：
      // 没配账号体系却强制登录，结果不是更安全，而是匿名访客一律 503。
      const account = save || (usesConfiguredSearch && !loopbackOnly && marketAccount.configured)
        ? await marketAccount.user(req) : null;
      if (action === 'radar') return ok(res, await market.radar(body));
      if (action === 'discover') return ok(res, await market.discover(body));
      const study = await market.research(body, (event) => sse.emit('market:step', event));
      if (save && study.mode === 'live') {
        try { study.savedReportId = await marketAccount.save(account, study); }
        catch (error) { study.saveError = '研究已完成，但报告保存失败。请确认 Supabase 迁移和网络。'; }
      }
      return ok(res, study);
    }
  }

  if (segments[0] === 'kanshan' && segments[1] === 'skills') {
    if (method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', '请用 POST', false);
    return handleSkill(req, res, segments[2] || null);
  }

  if (segments[0] === 'zhihu' && segments[1] === 'zhida' && method === 'POST') {
    const body = await readBody(req);
    const result = await zhida.complete({
      messages: body.messages,
      model: body.model,
      stream: body.stream === true
    });
    if (result.response) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Powered-By': 'kanshan-chuhai' });
      if (result.response.body && result.response.body.pipe) result.response.body.pipe(res);
      else res.end();
      return;
    }
    if (!result.ok) {
      const httpStatus = result.status === 'invalid_model' ? 400 : result.status === 'missing_credentials' ? 503 : result.status === 'timeout' ? 504 : 502;
      return fail(res, { status: httpStatus, code: result.status || 'zhida_failed', message: result.note || '直答沒有完成', retryable: result.status === 'timeout' || result.status === 'error' });
    }
    return ok(res, {
      reply: result.reply,
      reasoning: result.reasoning || '',
      model: result.model || null,
      modelLabel: result.modelLabel || null
    }, { engine: 'zhida', status: result.status, note: result.note || null });
  }

  /* 知乎 OAuth 用户登录。Access Secret 仍只代表应用，不能用这里的用户 token 代替。
   *   GET  /api/zhihu/oauth/start     跳转知乎授权页
   *   GET  /api/zhihu/oauth/callback  接收授权码
   *   GET  /api/zhihu/oauth/status    当前授权状态
   *   POST /api/zhihu/oauth/run-all   读五项用户数据
   *   POST / DELETE /api/zhihu/oauth/logout */
  if (segments[0] === 'zhihu' && segments[1] === 'oauth') {
    const action = segments[2] || '';
    if (action === 'start' && method === 'GET') return zhihuOAuth.start(req, res);
    if (action === 'callback' && method === 'GET') return zhihuOAuth.callback(req, res, query);
    if (action === 'status' && method === 'GET') return ok(res, await zhihuOAuth.status(req, res));
    if (action === 'run-all' && method === 'POST') {
      const result = await zhihuOAuth.runAll(req, res);
      return ok(res, result, { mode: 'oauth' });
    }
    if (action === 'logout' && (method === 'POST' || method === 'DELETE')) {
      return ok(res, zhihuOAuth.logout(req, res));
    }
    throw new HttpError(404, 'NOT_FOUND', '未知的知乎授权操作', false);
  }

  if (segments[0] === 'zhihu' && segments[1] === 'search') {
    if (method !== 'GET') throw new HttpError(405, 'METHOD_NOT_ALLOWED', '请用 GET', false);
    return handleZhihuSearch(req, res, query);
  }

  if (segments[0] === 'zhihu' && segments[1] === 'answerers') {
    if (method !== 'GET') throw new HttpError(405, 'METHOD_NOT_ALLOWED', '请用 GET', false);
    const q = query.get('q') || query.get('query') || '';
    if (!q.trim()) throw new HttpError(400, 'MISSING_QUERY', '缺少查询词 q', false);
    const found = await zhihu.searchAnswerers(q, { limit: Math.min(20, Number(query.get('limit')) || 10) });
    ok(res, found.items, { mode: found.mode, status: found.status, note: found.note, count: found.items.length });
  }

  if (segments[0] === 'reports') {
    if (segments.length === 1 && method === 'GET') return ok(res, store.listReports());
    if (segments.length === 2 && method === 'GET') {
      const report = store.getReport(segments[1]);
      if (!report) throw new HttpError(404, 'REPORT_NOT_FOUND', '找不到這份報告', false);
      const claims = report.claimsId ? store.getClaims(report.claimsId) : report.claims;
      return ok(res, Object.assign({}, report, { claims: claims || report.claims || [] }));
    }
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', '不支持的報告操作', false);
  }

  if (segments[0] === 'asks') {
    if (segments.length === 1) {
      if (method === 'POST') return handleAskCreate(req, res);
      if (method === 'GET') return ok(res, store.listAsks());
    }
    if (segments.length === 2 && method === 'GET') return handleAskGet(req, res, segments[1]);
    if (segments.length === 2 && (method === 'PATCH' || method === 'PUT')) {
      const body = await readBody(req);
      const ask = store.getAsk(segments[1]);
      if (!ask) throw new HttpError(404, 'ASK_NOT_FOUND', '邀请不存在或已过期', false);
      ['question', 'audience', 'region', 'task'].forEach(function (key) {
        if (body[key] !== undefined) ask[key] = body[key];
      });
      if (body.reportId && !ask.reportId) ask.reportId = body.reportId;
      const issued = store.issueInvite(ask.id);
      sse.emit('ask:invited', { ask: issued, linkStatus: 'generated', deliveryStatus: 'not_delivered' });
      return ok(res, issued, {
        inviteURL: issued.inviteURL,
        linkStatus: 'generated',
        deliveryStatus: 'not_delivered',
        note: '連結已產生。知乎邀請發送介面尚未接通，實際投遞人數為 0。'
      });
    }
    if (segments.length === 3 && segments[2] === 'answers' && method === 'POST') return handleAnswerCreate(req, res, segments[1]);
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', '不支持的邀请操作', false);
  }

  if (segments[0] === 'hot') {
    if (segments[1] === 'digest') {
      const digest = await tradehot.digest(query.get('type') || 'daily', {
        market: query.get('market'), platform: query.get('platform'), hsCode: query.get('hs'),
        category: query.get('category'), refreshRss: query.get('rss') === '1', days: Number(query.get('days')) || undefined,
        // live=1 强制联网实时检索，live=0 只用参考库；不传则看 DS 配置与 DS_AUTO_LIVE
        live: query.get('live') === null ? undefined : query.get('live') === '1',
        domains: query.get('domains') ? String(query.get('domains')).split(',').map(function (d) { return d.trim(); }).filter(Boolean) : null,
        maxQueries: Number(query.get('maxQueries')) || 0
      });
      return ok(res, digest);
    }
    if (segments[1] === 'refresh') {
      const result = await hot.refresh({ force: true, fetchRss: true });
      return ok(res, result);
    }
    if (segments[1] === 'status') return ok(res, hot.status());
    throw new HttpError(404, 'NOT_FOUND', '未知的热点接口', false);
  }

  /* 工作流：读取定义 / 真实执行 / 能力清单 */
  if (segments[0] === 'workflows') {
    const id = segments[1] || 'WF-RESEARCH-01';
    if (segments.length === 1 && method === 'GET') return ok(res, workflow.get(id));
    if (segments.length === 2 && method === 'GET') return ok(res, workflow.get(id));
    if (segments.length === 3 && segments[2] === 'run' && method === 'POST') {
      const body = await readBody(req);
      const result = await workflow.run(id, { input: body.input, threshold: body.threshold });
      return ok(res, result, { runId: result.runId, status: result.status });
    }
    if (segments.length === 2 && method === 'POST') {
      const body = await readBody(req);
      const result = await workflow.run(id, { input: body.input, threshold: body.threshold });
      return ok(res, result, { runId: result.runId, status: result.status });
    }
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', '不支持的工作流操作', false);
  }

  if (segments[0] === 'workflow') {
    if (segments[1] === 'capabilities' && method === 'GET') return ok(res, workflow.capabilities());
    throw new HttpError(404, 'NOT_FOUND', '未知的工作流接口', false);
  }

  /* 上游 tradehot Python 管线（真实调用上游 run_pipeline.py） */
  if (segments[0] === 'tradehot') {
    if (segments[1] === 'upstream' && method === 'POST') {
      const body = await readBody(req);
      const type = body.type || 'daily';
      if (tradehot.REPORT_TYPES.indexOf(type) < 0) throw new HttpError(400, 'INVALID_TYPE', '不支持的报告类型：' + type, false);
      const result = await tradehot.upstreamReport(type, body);
      if (!result) throw new HttpError(503, 'VENDOR_MISSING', '未检测到上游仓库，请先克隆 tradehot-skill 到 vendor/tradehot-skill', false);
      if (!result.markdown) {
        // 上游 Python 管线失败（缺 Python 等）：真正回退到内置同构报告，而不是返回空白。
        const fallback = await tradehot.digest(type, {
          platform: body.platform, market: body.market, hsCode: body.hs, category: body.category, days: body.days
        });
        return ok(res, {
          type: type,
          engine: 'builtin-fallback',
          upstreamError: result.error || null,
          markdown: fallback.markdown || null,
          note: '上游 Python 管线执行失败，已回退到内置同构报告。'
        });
      }
      return ok(res, { type: type, engine: result.engine, markdown: result.markdown, command: result.command });
    }
    if (segments[1] === 'upstream' && method === 'GET') {
      const type = query.get('type') || 'daily';
      const result = await tradehot.upstreamReport(type, {
        platform: query.get('platform'), market: query.get('market'),
        hsCode: query.get('hs'), category: query.get('category'), days: query.get('days')
      });
      if (!result) throw new HttpError(503, 'VENDOR_MISSING', '未检测到上游仓库，请先克隆 tradehot-skill 到 vendor/tradehot-skill', false);
      return ok(res, Object.assign({ type: type }, result));
    }
    if (segments[1] === 'sources' && method === 'GET') {
      return ok(res, {
        vendorActive: tradehot.vendorActive(),
        vendorDir: tradehot.vendorDir(),
        python: tradehot.upstreamPython(),
        reportTypes: tradehot.REPORT_TYPES,
        knowledgeItems: tradehot.vendorKnowledgeItems().length,
        tariffItems: tradehot.tariffRef.items.length,
        calendarEvents: tradehot.calendar.events.length,
        ds: tradehot.ds.status(),
        liveDomains: tradehot.live.DOMAINS.map(function (d) {
          return { domain: d, label: tradehot.live.DOMAIN_META[d].label };
        })
      });
    }
    /* 五个知识库的实时检索：GET /api/tradehot/live?domain=tariff&market=US&category=宠物用品 */
    if (segments[1] === 'live') {
      const domain = query.get('domain') || '';
      const ctx = {
        market: query.get('market') || '',
        category: query.get('category') || '',
        question: query.get('q') || null,
        noCache: query.get('nocache') === '1',
        maxQueries: Number(query.get('maxQueries')) || 0
      };
      if (domain && domain !== 'all') {
        const result = await tradehot.live.searchDomain(domain, ctx);
        return ok(res, result, { ds: tradehot.ds.status().enabled });
      }
      if (query.get('queries') === '1') {
        // 只回检索式，不花钱：调 prompt/调试时先看要打哪些 query
        const plan = tradehot.live.DOMAINS.map(function (d) {
          return { domain: d, label: tradehot.live.DOMAIN_META[d].label, queries: tradehot.live.queriesFor(d, ctx).map(function (q) { return { query: q.q, purpose: q.purpose, count: q.count }; }) };
        });
        return ok(res, { enabled: tradehot.ds.status().enabled, plan: plan });
      }
      const result = await tradehot.live.collect(ctx);
      return ok(res, result);
    }
    if (segments[1] === 'cache' && method === 'DELETE') {
      tradehot.ds.clearCache();
      return ok(res, { cleared: true, ds: tradehot.ds.status() });
    }
    throw new HttpError(404, 'NOT_FOUND', '未知的 tradehot 接口', false);
  }

  if (segments[0] === 'policy') {
    const result = await compose.policy({ text: query.get('q') || '', data: { market: query.get('market'), category: query.get('category'), platform: query.get('platform') } });
    return ok(res, result);
  }

  /* 出海风险管家：实时联网合规核查（不入历史库）+ 用户个人核查清单持久化 */
  if (segments[0] === 'risk') {
    if (segments[1] === 'status' && method === 'GET') {
      return ok(res, riskGuard.status());
    }
    if (segments[1] === 'radar' && method === 'GET') {
      const tradeBrief = require('./trade-brief');
      const input = {
        market: query.get('market') || 'US',
        category: query.get('category') || query.get('product') || '',
        product: query.get('product') || '',
        hs: query.get('hs') || '',
        platform: query.get('platform') || '',
        live: query.get('live') === '1'
      };
      return ok(res, input.live ? await tradeBrief.radarWithLive(input) : tradeBrief.radar(input));
    }
    if (segments[1] === 'tariff' && method === 'GET') {
      const tradeBrief = require('./trade-brief');
      const input = {
        market: query.get('market') || 'US',
        category: query.get('category') || query.get('product') || '',
        product: query.get('product') || '',
        hs: query.get('hs') || '',
        live: query.get('live') === '1'
      };
      return ok(res, input.live ? await tradeBrief.tariffWithLive(input) : tradeBrief.tariffLookup(input));
    }
    if (segments[1] === 'check' && method === 'POST') {
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
        throw new HttpError(415, 'JSON_REQUIRED', '请以 JSON 提交风险核查请求。', false);
      }
      const body = await readBody(req, 16000);
      return ok(res, await riskGuard.runCheck(body));
    }
    if (segments[1] === 'checklist') {
      if (segments.length === 2 && method === 'GET') {
        return ok(res, riskGuard.listChecklist());
      }
      if (segments.length === 2 && method === 'POST') {
        const body = await readBody(req, 16000);
        return ok(res, riskGuard.addChecklistItem(body));
      }
      if (segments.length === 3 && (method === 'PATCH' || method === 'PUT')) {
        const body = await readBody(req, 16000);
        return ok(res, riskGuard.updateChecklistItem(segments[2], body));
      }
      if (segments.length === 3 && method === 'DELETE') {
        return ok(res, riskGuard.deleteChecklistItem(segments[2]));
      }
      throw new HttpError(405, 'METHOD_NOT_ALLOWED', '不支持的核查清单操作。', false);
    }
    throw new HttpError(404, 'NOT_FOUND', '未知的风险管家接口。', false);
  }

  if (segments[0] === 'translate') {
    const translate = require('./translate');
    if (segments.length === 1 && method === 'GET') return ok(res, translate.status());
    if (segments.length === 1 && method === 'POST') {
      const body = await readBody(req, 60000);
      const texts = Array.isArray(body && body.texts) ? body.texts : [];
      if (!texts.length) throw new HttpError(400, 'TEXTS_REQUIRED', '请提供 texts 数组。', false);
      const translations = await translate.translate(texts, { target: body.target });
      return ok(res, { translations: translations, target: 'zh' });
    }
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', '不支持的翻译接口操作。', false);
  }

  if (segments[0] === 'pet') {
    if (segments.length === 1 && method === 'GET') return ok(res, pet.summary());
    if (segments[1] === 'interact' && method === 'POST') {
      const body = await readBody(req);
      const result = pet.interact(body.action || body.type, body);
      if (result.error) throw new HttpError(400, result.error.code, result.error.message, false);
      return ok(res, result);
    }
    throw new HttpError(404, 'NOT_FOUND', '未知的小宠物接口', false);
  }

  if (segments[0] === 'opensource') {
    return ok(res, {
      tradehot: {
        upstream: 'https://github.com/chnjames/tradehot-skill',
        vendorActive: tradehot.vendorActive(),
        vendorDir: tradehot.vendorDir(),
        reportTypes: tradehot.REPORT_TYPES,
        python: tradehot.upstreamPython(),
        knowledgeItems: tradehot.vendorKnowledgeItems().length,
        note: tradehot.vendorActive()
          ? '已接入上游仓库：sources/*.json 经归一化适配层合并读取，run_pipeline.py 可通过 POST /api/tradehot/upstream 调用'
          : '未检测到上游仓库，使用内置同构数据与管线（item schema 与上游一致）'
      },
      runtime: { node: process.version }
    });
  }

  /* 工作台：GET 资源 */
  if (method === 'GET') {
    const name = segments.join('/');
    if (name === 'notifications' || RESOURCES[name] || name.indexOf('workflows/') === 0) {
      return handleResource(req, res, name, query);
    }
  }

  /* 工作台：变更 */
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    if (segments[0] === 'notifications') return handleMutation(req, res, 'notifications', segments[1], method);
    if (segments[0] === 'admin' && segments[1] === 'members') return handleMutation(req, res, 'admin/members', segments[2], method);
    if (segments[0] === 'knowledge-cards' && segments[1]) return handleMutation(req, res, 'knowledge-cards', segments[1], method);
  }

  throw new HttpError(404, 'NOT_FOUND', '接口不存在：' + method + ' ' + pathname, false);
}

const server = http.createServer(function (req, res) {
  const started = Date.now();
  res.setHeader('X-Powered-By', 'kanshan-chuhai');
  Promise.resolve()
    .then(function () { return route(req, res); })
    .catch(function (error) {
      if (res.headersSent) { try { res.end(); } catch (e) {} return; }
      fail(res, error);
    })
    .finally(function () {
      if (!res.headersSent) return;
      const ms = Date.now() - started;
      if (process.env.LOG_REQUESTS === 'true') console.log(req.method + ' ' + req.url + ' → ' + res.statusCode + ' (' + ms + 'ms)');
    });
});

server.on('clientError', function (err, socket) {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

server.listen(config.port, config.host, function () {
  hot.start();
  const base = 'http://localhost:' + config.port;
  console.log('');
  console.log('  看山 · 出海问答 ' + config.version);
  console.log('  ─────────────────────────────────────────────');
  console.log('  卖家端      ' + base + '/');
  console.log('  工作台      ' + base + '/workbench.html');
  console.log('  回答者端    ' + base + '/answer.html');
  console.log('  看山小宠物  ' + base + '/pet');
  console.log('  接口自检    ' + base + '/api/health');
  console.log('  ─────────────────────────────────────────────');
  console.log('  AI 编排     ' + (ai.available() ? '已启用（' + config.ai.model + '）' : '未配置，走确定性编排'));
  console.log('  知乎接口    ' + (zhihu.mode() === 'live' ? '即時檢索' : '未設定憑證（樣本只在演示入口）'));
  console.log('  tradehot    ' + (tradehot.vendorActive() ? '上游仓库已接入' : '内置同构管线'));
  console.log('  热点推送    每 ' + config.hot.intervalMin + ' 分钟，阈值 ' + config.hot.minScore);
  console.log('');
  if (process.env.KANSHAN_OPEN_BROWSER === '1') {
    const url = 'http://localhost:' + config.port + '/workbench.html?live=1#radar';
    const opener = process.platform === 'darwin' ? ['/usr/bin/open', [url]]
      : process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]] : null;
    if (opener) require('child_process').execFile(...opener, function (error) {
      if (error) console.log('请在 Chrome 中打开 ' + url);
    });
  }
});

process.on('SIGINT', function () {
  console.log('\n再见。');
  process.exit(0);
});
