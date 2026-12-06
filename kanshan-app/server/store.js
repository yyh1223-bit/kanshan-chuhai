/* 运行时数据层
 * - seed：工作台演示数据（data/seed/workbench.json）
 * - runtime：问人邀请、结论印证状态、小宠物、通知已读等可变状态，落盘到 data/runtime.json
 * 单进程内存优先，写入去抖 300ms；生产可替换为数据库，接口不变。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const config = require('./config');

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}

class Store {
  constructor() {
    const seedFile = path.join(config.root, 'data', 'seed', 'workbench.json');
    this.seed = readJSON(seedFile, {
      overview: null, projects: [], tasks: [], notifications: [],
      workflow: { nodes: [] }, knowledge: [], members: [], settings: null
    });
    this.data = JSON.parse(JSON.stringify(this.seed));

    const runtime = readJSON(config.store.runtimeFile, null) || {};
    this.priorRuntime = runtime;
    for (const name of ['projects', 'tasks', 'notifications', 'knowledge', 'members']) {
      const entries = new Map((this.data[name] || []).map((item) => [item.id, item]));
      const legacy = runtime.legacyFixtures?.[name] || [];
      for (const item of [...legacy, ...(runtime[name] || [])]) {
        if (item && item.id) entries.set(item.id, item);
      }
      this.data[name] = Array.from(entries.values());
    }
    this.asks = runtime.asks || {};
    this.claims = runtime.claims || {};
    this.reports = runtime.reports || {};
    this.activities = runtime.activities || [];
    this.pet = runtime.pet || null;
    this.hot = runtime.hot || { seen: [], pushedAt: 0 };
    this.savedAt = runtime.savedAt || null;
    this.restoreLive('projects', runtime.liveProjects);
    this.restoreLive('tasks', runtime.liveTasks);
    this.tagSamples();

    this.timer = null;
  }

  restoreLive(name, items) {
    if (!Array.isArray(items)) return;
    items.forEach((item) => {
      if (!item || !item.id) return;
      item.origin = 'live';
      const index = (this.data[name] || []).findIndex((row) => row.id === item.id);
      if (index >= 0) this.data[name][index] = item;
      else this.data[name].unshift(item);
    });
  }

  tagSamples() {
    ['projects', 'tasks', 'notifications', 'knowledge', 'members'].forEach((name) => {
      (this.data[name] || []).forEach((item) => {
        if (item && !item.origin) item.origin = 'sample';
      });
    });
  }

  liveList(name) {
    return (this.data[name] || []).filter((item) => item && item.origin === 'live');
  }

  /* ---------- 工作台资源 ---------- */
  resource(name) {
    if (name === 'overview') return this.overview();
    return this.data[name];
  }

  overview(options) {
    const liveOnly = !!(options && options.live);
    const base = JSON.parse(JSON.stringify(this.data.overview || {}));
    const projects = (this.data.projects || []).filter((item) => !liveOnly || item.origin === 'live');
    const tasks = (this.data.tasks || []).filter((item) => !liveOnly || item.origin === 'live');
    const pending = projects.reduce(function (sum, p) {
      return sum + ((p.stats && p.stats.pending) || 0);
    }, 0);
    const answers = tasks.reduce(function (sum, t) { return sum + (t.received || 0); }, 0);
    base.metrics = (base.metrics || []).map(function (m) {
      if (m.id === 'projects') return Object.assign({}, m, { value: projects.filter(function (p) { return p.status !== 'done'; }).length });
      if (m.id === 'pending') return Object.assign({}, m, { value: pending });
      if (m.id === 'answers') return Object.assign({}, m, { value: answers });
      if (m.id === 'knowledge') return Object.assign({}, m, { value: (this.data.knowledge || []).length });
      return m;
    }, this);
    base.servedBy = 'kanshan-api';
    base.generatedAt = new Date().toISOString();
    base.source = liveOnly ? 'live' : 'mixed';
    if (liveOnly) {
      base.projects = projects.slice(0, 6);
      base.activities = this.activities.slice(0, 6);
      base.activitiesLabel = this.activities.length ? '即時回流' : '尚無回流';
      base.workflowNote = projects.length ? '以下工作流會跟著你剛建立的報告走。' : '發起調研後，工作流會綁到那一份報告。';
    }
    return base;
  }

  addNotification(payload) {
    const item = Object.assign({
      id: 'NTF-' + Date.now().toString(36),
      type: 'answer',
      title: '新通知',
      body: '',
      time: '刚刚',
      read: false,
      at: Date.now()
    }, payload);
    this.data.notifications = this.data.notifications || [];
    this.data.notifications.unshift(item);
    this.save();
    return item;
  }

  /* ---------- 问人邀请 ---------- */
  createAsk(ask) {
    this.asks[ask.id] = ask;
    this.save();
    return ask;
  }

  getAsk(id) { return this.asks[id] || null; }

  listAsks() {
    return Object.keys(this.asks).map((id) => this.asks[id]).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  }

  addAnswer(askId, answer) {
    const ask = this.asks[askId];
    if (!ask) return null;
    ask.answers = ask.answers || [];
    ask.answers.push(answer);
    ask.state = 'sent';
    ask.updatedAt = Date.now();
    this.save();
    return ask;
  }

  /* ---------- 结论印证 ---------- */
  saveClaims(cardId, items) {
    this.claims[cardId] = items;
    this.save();
    return items;
  }

  getClaims(cardId) { return this.claims[cardId] || null; }

  getReport(id) { return this.reports[id] || null; }

  reportByClaims(claimsId) {
    return Object.keys(this.reports).map((id) => this.reports[id]).find((report) => report && report.claimsId === claimsId) || null;
  }

  listReports() {
    return Object.keys(this.reports).map((id) => this.reports[id]).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  /* 同一份報告編號同時寫進 projects，工作台項目列表才找得到。 */
  saveReport(report) {
    const now = Date.now();
    const prev = this.reports[report.id] || {};
    const next = Object.assign({}, prev, report, {
      id: report.id,
      origin: 'live',
      updatedAt: now,
      createdAt: report.createdAt || prev.createdAt || now
    });
    this.reports[next.id] = next;
    if (next.claimsId) this.claims[next.claimsId] = next.claims || this.claims[next.claimsId] || [];
    const project = this.projectFromReport(next);
    const index = (this.data.projects || []).findIndex((item) => item.id === next.id);
    if (index >= 0) this.data.projects[index] = Object.assign({}, this.data.projects[index], project);
    else this.data.projects.unshift(project);
    this.save();
    return next;
  }

  projectFromReport(report) {
    const claims = report.claims || this.claims[report.claimsId] || [];
    const verified = claims.filter((item) => item.status === 'verified').length;
    const disputed = claims.filter((item) => item.status === 'disputed').length;
    const pending = claims.filter((item) => item.status !== 'verified').length;
    const answers = (report.answerCount || 0);
    const progress = claims.length ? Math.round((verified / claims.length) * 100) : 0;
    return {
      id: report.id,
      reportId: report.id,
      origin: 'live',
      title: report.title || '未命名調研',
      category: report.category || '未指定品類',
      market: report.market || '未指定市場',
      owner: '本機',
      status: !claims.length ? 'in_progress' : pending ? 'verifying' : 'completed',
      progress: progress,
      updatedAt: new Date(report.updatedAt || Date.now()).toISOString().slice(0, 16).replace('T', ' '),
      summary: report.note || report.question || '',
      question: report.question || '',
      claimsId: report.claimsId,
      retrieval: report.status || report.mode || '',
      stats: { claims: claims.length, verified: verified, disputed: disputed, pending: pending, answers: answers },
      claims: claims.map((item) => ({
        id: item.id,
        topic: item.topic,
        status: item.status,
        statement: item.statement,
        source: (item.sources && item.sources[0] && item.sources[0].name) || '',
        identity: (item.sources && item.sources[0] && item.sources[0].identity) || '',
        evidence: (item.sources && item.sources[0] && item.sources[0].excerpt) || '',
        local: (item.local || []).length ? (item.local.length + ' 則回流') : '還沒有回流',
        updated: item.updated || '',
        sources: item.sources || [],
        url: item.sources && item.sources[0] && item.sources[0].url
      }))
    };
  }

  ensureTask(ask) {
    if (!ask || !ask.id) return null;
    const report = ask.reportId ? this.getReport(ask.reportId) : null;
    const task = {
      id: ask.id,
      askId: ask.id,
      origin: 'live',
      reportId: ask.reportId || null,
      projectId: ask.reportId || null,
      project: report ? report.title : '未綁定報告',
      question: ask.question || '',
      claim: ask.claimText || '',
      audience: ask.audience || 'local',
      region: ask.region || '',
      task: ask.task || 'text',
      invited: ask.delivered || 0,
      delivered: ask.delivered || 0,
      linkStatus: ask.linkStatus || 'pending',
      deliveryStatus: ask.deliveryStatus || 'not_delivered',
      inviteURL: ask.inviteURL || ('/answer.html?ask=' + encodeURIComponent(ask.id)),
      answers: (ask.answers || []).length,
      received: (ask.answers || []).length,
      status: ask.linkStatus === 'generated' ? 'collecting' : 'pending',
      createdAt: new Date(ask.createdAt || Date.now()).toISOString().slice(0, 16).replace('T', ' ')
    };
    const index = (this.data.tasks || []).findIndex((item) => item.id === ask.id);
    if (index >= 0) this.data.tasks[index] = Object.assign({}, this.data.tasks[index], task);
    else this.data.tasks.unshift(task);
    if (ask.reportId && report) {
      report.asks = Array.from(new Set([].concat(report.asks || [], ask.id)));
      this.reports[report.id] = report;
    }
    this.save();
    return this.data.tasks.find((item) => item.id === ask.id);
  }

  issueInvite(askId) {
    const ask = this.getAsk(askId);
    if (!ask) return null;
    ask.state = 'link_ready';
    ask.linkStatus = 'generated';
    ask.deliveryStatus = 'not_delivered';
    ask.invited = 0;
    ask.delivered = 0;
    ask.inviteURL = '/answer.html?ask=' + encodeURIComponent(ask.id);
    ask.updatedAt = Date.now();
    this.ensureTask(ask);
    return ask;
  }

  /* 按规则重算结论状态：一致 ≥ 阈值且无异议 → verified；有分歧 → disputed；否则 pending。
   * 沒有對應結論時，仍然更新原任務和原報告。 */
  applyAnswer(askId, answer, threshold) {
    const ask = this.getAsk(askId);
    if (!ask) return null;
    let aligned = null;
    if (ask.claimRef && this.claims[ask.claimRef.card]) {
      const items = this.claims[ask.claimRef.card];
      const item = items.find(function (c) { return c.id === ask.claimRef.item; });
      if (item) {
        item.local = item.local || [];
        const isSelfProvider = answer.provider && item.sources && item.sources.some(function (s) { return s.provider && s.name === answer.name; });
        if (!isSelfProvider) {
          const existed = item.local.findIndex(function (a) { return a.name === answer.name && a.identity === answer.identity; });
          if (existed >= 0) item.local[existed] = answer;
          else item.local.push(answer);
        }
        const agree = item.local.filter(function (a) { return a.verdict === 'agree'; }).length;
        const disagree = item.local.filter(function (a) { return a.verdict === 'disagree'; }).length;
        item.status = (agree >= (threshold || 2) && disagree === 0) ? 'verified' : (disagree > 0 && agree > 0) ? 'disputed' : 'pending';
        item.updated = new Date().toISOString().slice(0, 10);
        aligned = { cardId: ask.claimRef.card, item: item };
      }
    }

    const task = (this.data.tasks || []).find((item) => item.id === ask.id || item.askId === ask.id);
    if (task) {
      task.answers = (ask.answers || []).length;
      task.received = task.answers;
      task.status = aligned ? aligned.item.status : 'collecting';
      task.lastAnswer = { name: answer.name, text: answer.text, verdict: answer.verdict, at: answer.at || Date.now() };
      task.origin = 'live';
    }
    this.activities.unshift({
      name: answer.name,
      identity: answer.identity,
      verdict: answer.verdict,
      text: answer.text || (answer.verdict === 'agree' ? '表示同意' : '表示不同意'),
      time: '剛剛',
      origin: 'live',
      reportId: ask.reportId || null,
      askId: ask.id
    });
    this.activities = this.activities.slice(0, 20);

    const reportId = ask.reportId || (ask.claimRef && this.reportByClaims(ask.claimRef.card) && this.reportByClaims(ask.claimRef.card).id);
    if (reportId && this.reports[reportId]) {
      const report = this.reports[reportId];
      if (ask.claimRef && this.claims[ask.claimRef.card]) report.claims = this.claims[ask.claimRef.card];
      report.answerCount = (this.data.tasks || []).filter((item) => item.reportId === reportId).reduce((sum, item) => sum + (item.answers || 0), 0);
      report.updatedAt = Date.now();
      this.saveReport(report);
    } else {
      this.save();
    }
    return aligned;
  }

  /* ---------- 小宠物 ---------- */
  setPet(pet) { this.pet = pet; this.save(); return pet; }
  getPet() { return this.pet; }

  /* ---------- 热点去重 ---------- */
  markHotSeen(ids, recent) {
    const seen = new Set(this.hot.seen || []);
    (ids || []).forEach(function (id) { seen.add(id); });
    this.hot.seen = Array.from(seen).slice(-400);
    if (recent && recent.length) this.hot.recent = recent.slice(0, 5);
    this.hot.pushedAt = Date.now();
    this.save();
  }

  /* ---------- 落盘 ---------- */
  save() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const payload = {
        ...this.priorRuntime,
        asks: this.asks,
        claims: this.claims,
        reports: this.reports,
        activities: this.activities,
        liveProjects: this.liveList('projects'),
        liveTasks: this.liveList('tasks'),
        pet: this.pet,
        hot: this.hot,
        notifications: this.data.notifications,
        knowledge: this.data.knowledge,
        members: this.data.members,
        savedAt: new Date().toISOString()
      };
      delete payload.projects;
      delete payload.tasks;
      try {
        fs.mkdirSync(path.dirname(config.store.runtimeFile), { recursive: true });
        fs.writeFileSync(config.store.runtimeFile, JSON.stringify(payload, null, 2));
      } catch (e) {
        console.warn('[store] 落盘失败：' + e.message);
      }
    }, 300);
    if (this.timer.unref) this.timer.unref();
  }
}

module.exports = new Store();
