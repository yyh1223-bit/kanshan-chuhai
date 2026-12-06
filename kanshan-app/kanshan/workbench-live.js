/* 工作台接真实工作流执行器（不改动 workbench.html / workbench.js 任何一行）
 * ---------------------------------------------------------------------
 * 由 server/index.js 在托管 workbench.html 时注入。
 *
 * 原 workbench.js 的「运行工作流」按钮只做前端 setInterval 动画（节点内容是种子数据），
 * 这里在 ?live=1 模式下接管这个按钮：改为调用真实的服务端执行器
 *   POST /api/workflows/WF-RESEARCH-01/run
 * 执行过程中按节点真实状态渲染进度（通过 SSE 的 workflow:step 事件），
 * 完成后把真实产出（结论条数、邀请数、草稿版本数）显示到运行状态面板。
 *
 * 不加 ?live=1 时本文件完全不生效，页面保持最初的演示行为。
 */
(function () {
  'use strict';
  if (window.KANSHAN_ENHANCE === 'off') return;
  if (!/^https?:$/.test(location.protocol)) return;
  if (!/[?&]live=1\b/.test(location.search)) return;

  const API = window.KanshanWorkbenchApi;
  if (!API) return;

  /* 运行状态面板的补充样式：随脚本注入，不改动 workbench.css */
  (function injectStyle() {
    if (document.getElementById('kanshan-workflow-live-style')) return;
    const style = document.createElement('style');
    style.id = 'kanshan-workflow-live-style';
    style.textContent = [
      '.wb-run-line{display:flex;gap:8px;align-items:baseline;padding:5px 0;border-bottom:1px dashed var(--wb-line,rgba(0,0,0,.08));font-size:12px;line-height:1.6}',
      '.wb-run-line:last-child{border-bottom:0}',
      '.wb-run-line strong{flex:0 0 auto;color:var(--wb-text,#121212);font-weight:600}',
      '.wb-run-line span{flex:1 1 auto;color:var(--wb-sub,#646a77)}',
      '.wb-run-status[data-tone="error"]{color:#d93025}',
      '.wb-run-status[data-tone="done"]{color:#1a7f37}',
      '.wb-flow-node.is-failed{border-color:#d93025}',
      '.wb-flow-node.is-skipped{opacity:.6}'
    ].join('');
    document.head.appendChild(style);
  })();

  let running = false;
  let lastRun = null;

  /* ---------- 调用真实执行器 ---------- */
  async function runWorkflow() {
    if (running) return;
    running = true;
    const task = { runId: 'workbench-live' };
    let completed = false;
    window.Kanshan.emit('workflow:start', task);
    paint('正在启动服务端执行器…', 'active');
    try {
      const res = await fetch('/api/workflows/WF-RESEARCH-01/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: '宠物智能饮水机 · 美国' })
      });
      const payload = await res.json().catch(function () { return null; });
      if (!res.ok) {
        const message = (payload && payload.error && payload.error.message) || ('HTTP ' + res.status);
        paint('执行失败：' + message, 'error');
        return;
      }
      lastRun = payload.data;
      paintSummary(lastRun);
      completed = lastRun.status === 'done';
    } catch (error) {
      paint('无法连接服务端：' + error.message, 'error');
    } finally {
      running = false;
      window.Kanshan.emit(completed ? 'workflow:done' : 'workflow:error', task);
    }
  }

  /* ---------- SSE：实时推进节点状态 ---------- */
  function connectStream() {
    try {
      const es = window.KanshanTransport?.connect();
      es?.addEventListener('workflow:step', function (event) {
        if (!running) return;
        try {
          const data = JSON.parse(event.data);
          const title = nodeTitle(data.nodeId);
          if (data.status === 'active') paint('正在执行：' + title + '…', 'active');
          else if (data.status === 'done') paint('已完成：' + title + ' — ' + (data.output || ''), 'done');
        } catch (e) { /* 忽略解析错误 */ }
      });
    } catch (e) { /* SSE 不可用时不影响手动执行 */ }
  }

  function nodeTitle(nodeId) {
    const TITLES = {
      input: '明确调研目标',
      retrieve: '检索专业内容',
      synthesize: '生成证据链结论',
      verify: '邀请在地与专业印证',
      publish: '沉淀并发布知识'
    };
    return TITLES[nodeId] || nodeId;
  }

  /* ---------- 把结果写进已有的运行状态面板 ---------- */
  function findRunPanel() {
    const panels = document.querySelectorAll('.wb-run-panel');
    return panels.length ? panels[panels.length - 1] : null;
  }

  function paint(text, tone) {
    const panel = findRunPanel();
    if (!panel) return;
    let status = panel.querySelector('.wb-run-status');
    if (!status) {
      const host = panel.querySelector('.wb-run-log');
      if (!host) return;
      status = document.createElement('div');
      status.className = 'wb-run-status';
      host.parentNode.insertBefore(status, host);
    }
    status.textContent = text;
    status.setAttribute('data-tone', tone || 'info');
  }

  function paintSummary(wf) {
    const panel = findRunPanel();
    if (!panel) return;
    const results = (wf && wf.results) || [];
    const summary = wf && wf.runSummary ? wf.runSummary : {};

    const lines = results.map(function (r) {
      return '<div class="wb-run-line"><strong>' + escapeHtml(r.title) + '</strong><span>' +
        escapeHtml(r.error ? ('失败：' + r.error) : (r.output || '')) + '</span></div>';
    }).join('');

    let log = panel.querySelector('.wb-run-log');
    if (!log) {
      const status = panel.querySelector('.wb-run-status');
      if (!status) return;
      log = document.createElement('div');
      log.className = 'wb-run-log';
      status.parentNode.insertBefore(log, status.nextSibling);
    }
    log.innerHTML = lines;

    paint('本次流程执行完成 · ' + (summary.done || 0) + '/' + (summary.total || 0) + ' 节点成功 · 用时 ' +
      (wf && wf.durationMs ? wf.durationMs : 0) + 'ms', 'done');

    // 同步节点卡片上的状态与真实产出
    applyNodeStates(wf);
  }

  function applyNodeStates(wf) {
    if (!wf || !wf.nodes) return;
    const nodes = document.querySelectorAll('.wb-flow-node');
    wf.nodes.forEach(function (node, index) {
      const el = nodes[index];
      if (!el) return;
      el.classList.remove('is-pending', 'is-active', 'is-done', 'is-failed');
      el.classList.add('is-' + (node.status === 'done' ? 'done' : node.status));
      const state = el.querySelector('.wb-node-state');
      if (state) {
        const labels = { done: '已完成', active: '执行中', pending: '待执行', failed: '失败', skipped: '已跳过' };
        state.lastChild.textContent = labels[node.status] || node.status;
      }
    });
  }

  function escapeHtml(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------- 接管按钮点击 ---------- */
  document.addEventListener('click', function (event) {
    const target = event.target;
    if (!target || !target.closest) return;
    const button = target.closest('[data-action="run-workflow"]');
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    runWorkflow();
  }, true);

  connectStream();

  window.KanshanWorkflowLive = {
    run: runWorkflow,
    get lastRun() { return lastRun; }
  };
})();
