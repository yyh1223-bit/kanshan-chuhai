/* AI 建议工作流 · 服务端执行器
 * ---------------------------------------------------------------------
 * 此前「AI 工作流」页面的运行按钮只是前端 setInterval 动画：节点内容是种子数据，
 * 执行过程不落任何真实结果。这里把每个节点绑定到真实的技能执行：
 *
 *   input       → 解析目标（品类/市场/问题）           → compose.detectMarket/Category
 *   retrieve    → 检索专业内容（知乎语料/实时接口）      → zhihu.search
 *   synthesize  → 生成证据链结论 + 状态重算             → compose.buildClaims
 *   verify      → 生成待印证问题 + 邀请草稿             → compose.askDraft
 *   publish     → 生成知乎草稿 + 知识卡片               → compose.publish
 *
 * 每个节点真实执行、真实耗时、真实产出，都会写回节点状态并通过 SSE 广播。
 * 未配置 LLM 时同样可跑：走确定性编排器，输出仍是真实数据驱动。
 */
'use strict';

const compose = require('./compose');
const zhihu = require('./zhihu');
const tradehot = require('./tradehot');
const store = require('./store');
const sse = require('./sse');

/* 节点 → 真实执行体 */
const NODE_EXECUTORS = {
  input: async function (ctx) {
    const text = ctx.input || '';
    const market = compose.detectMarket(text);
    const category = compose.detectCategory(text);
    const questions = buildQuestions(category, market);
    return {
      output: questions.length + ' 个检索问题',
      detail: {
        market: market,
        category: category,
        questions: questions
      }
    };
  },

  retrieve: async function (ctx) {
    const market = ctx.state.market || compose.detectMarket(ctx.input || '');
    const category = ctx.state.category || compose.detectCategory(ctx.input || '');
    const found = await zhihu.search(ctx.input || '', { market: market, category: category, limit: 12 });
    const pros = found.items.filter(function (i) { return i.author.identity !== 'local'; });
    const locals = found.items.filter(function (i) { return i.author.identity === 'local'; });
    return {
      output: found.items.length + ' 条候选内容 · ' + pros.length + ' 位专业答主 · ' + locals.length + ' 条在地回答',
      detail: {
        mode: found.mode,
        note: found.note,
        contentCount: found.items.length,
        proCount: pros.length,
        localCount: locals.length,
        sources: found.items.slice(0, 8).map(function (i) {
          return { title: i.title, author: i.author.name, identity: i.author.identity, url: i.url };
        })
      }
    };
  },

  synthesize: async function (ctx) {
    const market = ctx.state.market || compose.detectMarket(ctx.input || '');
    const category = ctx.state.category || compose.detectCategory(ctx.input || '');
    const found = await zhihu.search(ctx.input || '', { market: market, category: category, limit: 12 });
    const claims = compose.buildClaims(found.items, ctx.threshold || 2);
    const claimsId = 'claims_wf_' + Date.now().toString(36);
    store.saveClaims(claimsId, claims);
    const report = store.saveReport({
      id: 'rpt_wf_' + Date.now().toString(36),
      claimsId: claimsId,
      title: (category || '調研') + ' · ' + (market || '未指定市場'),
      question: ctx.input || '',
      market: market || '',
      category: category || '',
      mode: found.mode,
      status: found.status || found.mode,
      note: found.note,
      sources: found.items.slice(0, 8).map(function (item) {
        return { title: item.title, url: item.url, author: item.author && item.author.name };
      }),
      claims: claims
    });
    ctx.state.reportId = report.id;

    const verified = claims.filter(function (c) { return c.status === 'verified'; }).length;
    const disputed = claims.filter(function (c) { return c.status === 'disputed'; }).length;
    const pending = claims.filter(function (c) { return c.status === 'pending'; }).length;

    ctx.state.claimsId = claimsId;
    ctx.state.claims = claims;

    return {
      output: claims.length + ' 条结论 · ' + verified + ' 条已印证 · ' + disputed + ' 条存疑 · ' + pending + ' 条待印证',
      detail: {
        claimsId: claimsId,
        verified: verified,
        disputed: disputed,
        pending: pending,
        claims: claims.map(function (c) {
          return { id: c.id, topic: c.topic, statement: c.statement, status: c.status, sourceCount: (c.sources || []).length };
        })
      }
    };
  },

  verify: async function (ctx) {
    const claims = ctx.state.claims || [];
    const need = claims.filter(function (c) { return c.status !== 'verified'; });
    if (!claims.length) {
      return { output: '沒有可印證的結論', detail: { created: 0, note: '檢索沒有形成結論，不會把空結果說成已全部印證' } };
    }
    if (!need.length) {
      return { output: '全部结论已印证，无需再邀请', detail: { created: 0, note: '所有结论均已达到印证阈值' } };
    }
    const created = [];
    for (const claim of need.slice(0, 2)) {
      const result = compose.askDraft({
        text: '关于「' + claim.statement + '」，你的实际体验是这样吗？',
        data: {
          region: ctx.state.market || '',
          claimText: claim.statement,
          claimRef: { card: ctx.state.claimsId, item: claim.id },
          reportId: ctx.state.reportId || null
        }
      }, 'local');
      created.push({
        askId: result._meta.askId,
        claimId: claim.id,
        statement: claim.statement,
        status: claim.status,
        inviteURL: '/answer.html?ask=' + result._meta.askId
      });
    }
    ctx.state.asks = created;
    return {
      output: '已生成 ' + created.length + ' 条问人邀请（待发送）',
      detail: { created: created.length, asks: created }
    };
  },

  publish: async function (ctx) {
    const result = compose.publish({ data: { claimsId: ctx.state.claimsId, reportId: ctx.state.reportId } });
    const draft = (result.cards || []).find(function (c) { return c.type === 'draft'; });
    const knowledge = (result.cards || []).find(function (c) { return c.type === 'knowledge'; });
    return {
      output: draft ? '知乎文章草稿（' + (draft.versions || []).length + ' 个版本）+ 知识卡片' : '已生成知识卡片',
      detail: {
        versions: draft ? (draft.versions || []).map(function (v) { return { label: v.label, chars: v.text.length }; }) : [],
        headline: knowledge ? knowledge.headline : '',
        knowledgeStatus: knowledge ? knowledge.status : ''
      }
    };
  }
};

/* 根据品类与市场生成检索问题（真实检索词，供 retrieve 使用） */
function buildQuestions(category, market) {
  const base = [
    market + '站 ' + category + '类目审核与合规要求',
    market + ' ' + category + ' 用户差评里最常提到的问题',
    market + ' ' + category + ' 主流品牌定价区间',
    market + ' ' + category + ' 物流时效与退货成本'
  ];
  return base;
}

function cloneWorkflow(workflow) {
  return JSON.parse(JSON.stringify(workflow || { nodes: [] }));
}

function nodeStatusLabel(status) {
  return { done: '已完成', active: '执行中', pending: '待执行', failed: '失败', skipped: '已跳过' }[status] || status;
}

/* 执行一个工作流：逐节点真实执行，广播步骤事件，返回带真实结果的副本 */
async function run(workflowId, options) {
  const opts = options || {};
  const source = opts.workflow || store.data.workflow || { nodes: [] };
  if (!source.nodes || !source.nodes.length) {
    const error = new Error('没有可执行的工作流定义');
    error.status = 404;
    throw error;
  }

  const workflow = cloneWorkflow(source);
  workflow.id = workflow.id || workflowId || 'WF-RESEARCH-01';
  workflow.runId = 'run_' + Date.now().toString(36);
  workflow.status = 'running';
  workflow.startedAt = Date.now();
  workflow.input = opts.input || workflow.input || '宠物智能饮水机 · 美国';
  workflow.threshold = opts.threshold || 2;

  const state = {};
  const results = [];
  const runnable = workflow.nodes.filter(function (n) { return NODE_EXECUTORS[n.id]; });

  sse.emit('workflow:start', { runId: workflow.runId, workflowId: workflow.id, nodes: workflow.nodes.length });

  for (const node of workflow.nodes) {
    const executor = NODE_EXECUTORS[node.id];
    if (!executor) {
      node.status = 'skipped';
      node.statusLabel = nodeStatusLabel('skipped');
      node.note = '该节点为人工环节，由用户在面板中完成';
      continue;
    }
    node.status = 'active';
    node.statusLabel = nodeStatusLabel('active');
    sse.emit('workflow:step', { runId: workflow.runId, workflowId: workflow.id, nodeId: node.id, status: 'active' });

    const startedAt = Date.now();
    try {
      const result = await executor({ input: workflow.input, state: state, threshold: workflow.threshold });
      node.status = 'done';
      node.statusLabel = nodeStatusLabel('done');
      node.output = result.output;
      node.detail = result.detail;
      node.durationMs = Date.now() - startedAt;
      node.finishedAt = Date.now();
      results.push({ nodeId: node.id, title: node.title, output: result.output, detail: result.detail });
    } catch (error) {
      node.status = 'failed';
      node.statusLabel = nodeStatusLabel('failed');
      node.output = '执行失败：' + error.message;
      node.durationMs = Date.now() - startedAt;
      results.push({ nodeId: node.id, title: node.title, error: error.message });
    }
    sse.emit('workflow:step', {
      runId: workflow.runId, workflowId: workflow.id, nodeId: node.id,
      status: node.status, output: node.output, durationMs: node.durationMs
    });
  }

  workflow.status = 'running';
  const failed = results.filter(function (r) { return r.error; });
  workflow.status = failed.length ? 'partial' : 'done';
  workflow.finishedAt = Date.now();
  workflow.durationMs = workflow.finishedAt - workflow.startedAt;
  workflow.results = results;
  workflow.runSummary = {
    total: workflow.nodes.length,
    done: workflow.nodes.filter(function (n) { return n.status === 'done'; }).length,
    failed: failed.length,
    skipped: workflow.nodes.filter(function (n) { return n.status === 'skipped'; }).length
  };

  sse.emit('workflow:done', {
    runId: workflow.runId, workflowId: workflow.id,
    status: workflow.status, summary: workflow.runSummary
  });

  // 最近一次运行结果落盘，便于工作台页面直接读取真实产出
  store.data.workflowRun = workflow;
  store.save();

  return workflow;
}

/* 读取工作流定义 + 最近一次运行结果 */
function get(workflowId) {
  const base = store.data.workflow || { nodes: [] };
  const workflow = cloneWorkflow(base);
  workflow.id = base.id || workflowId || 'WF-RESEARCH-01';
  const lastRun = store.data.workflowRun;
  workflow.lastRun = lastRun && lastRun.id === workflow.id ? {
    runId: lastRun.runId,
    status: lastRun.status,
    finishedAt: lastRun.finishedAt,
    durationMs: lastRun.durationMs,
    summary: lastRun.runSummary,
    results: (lastRun.results || []).map(function (r) {
      return { nodeId: r.nodeId, title: r.title, output: r.output, error: r.error || null };
    })
  } : null;
  workflow.runnable = Object.keys(NODE_EXECUTORS);
  return workflow;
}

/* 工作流可用的技能（供前端展示与联调） */
function capabilities() {
  return {
    executors: Object.keys(NODE_EXECUTORS),
    skills: {
      retrieve: 'zhihu.search',
      synthesize: 'compose.buildClaims',
      verify: 'compose.askDraft',
      publish: 'compose.publish'
    },
    tradehot: tradehot.REPORT_TYPES,
    aiEnabled: require('./ai').available(),
    zhihuMode: zhihu.mode()
  };
}

module.exports = { run: run, get: get, capabilities: capabilities, NODE_EXECUTORS: NODE_EXECUTORS };
