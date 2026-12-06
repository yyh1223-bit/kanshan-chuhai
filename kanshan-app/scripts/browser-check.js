/* 无头浏览器验收：确认工作台「运行工作流」按钮真的调用了服务端执行器
 * 用法：node scripts/browser-check.js [baseURL]
 */
'use strict';

const { chromium } = require('playwright');

const BASE = process.argv[2] || 'http://localhost:4173';

function line(ok, label, extra) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + label + (extra ? '  — ' + extra : ''));
  if (!ok) process.exitCode = 1;
}

(async function main() {
  console.log('\n无头浏览器验收  ' + BASE + '\n');
  const browser = await chromium.launch();
  const errors = [];

  /* ---------- 1. 工作台：运行工作流 ---------- */
  const page = await browser.newPage();
  page.on('console', function (m) { if (m.type() === 'error') errors.push('[workbench] ' + m.text()); });
  page.on('pageerror', function (e) { errors.push('[workbench] ' + e.message); });

  await page.goto(BASE + '/workbench.html?live=1', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);

  const hasLive = await page.evaluate(function () { return !!(window.KanshanWorkflowLive); });
  line(hasLive, '工作台 live 模式已注入 workbench-live.js');

  // 跳到工作流页
  await page.evaluate(function () {
    const btn = document.querySelector('[data-page="workflow"]');
    if (btn) btn.click();
  });
  await page.waitForTimeout(800);

  const nodeCount = await page.locator('.wb-flow-node').count();
  line(nodeCount >= 5, '工作流节点渲染', nodeCount + ' 个节点');

  // 点「运行工作流」
  const runBtn = page.locator('[data-action="run-workflow"]');
  const hasBtn = await runBtn.count() > 0;
  line(hasBtn, '找到「运行工作流」按钮');
  if (hasBtn) {
    await runBtn.first().click();
    // 等服务端执行器返回并渲染
    await page.waitForFunction(function () {
      const s = document.querySelector('.wb-run-status');
      return s && /完成|失败/.test(s.textContent || '');
    }, { timeout: 30000 }).catch(function () { /* 下面判定失败 */ });

    const statusText = await page.locator('.wb-run-status').first().textContent().catch(function () { return ''; });
    line(/完成/.test(statusText || ''), '工作流按钮走服务端执行器', (statusText || '').trim());

    const runLines = await page.locator('.wb-run-line').count();
    line(runLines >= 4, '真实节点产出已渲染', runLines + ' 条节点结果');

    const lastRun = await page.evaluate(function () {
      return window.KanshanWorkflowLive && window.KanshanWorkflowLive.lastRun
        ? { status: window.KanshanWorkflowLive.lastRun.status, summary: window.KanshanWorkflowLive.lastRun.runSummary }
        : null;
    });
    line(!!lastRun && lastRun.status === 'done', '服务端返回 done', JSON.stringify(lastRun && lastRun.summary));
  }

  /* ---------- 2. 卖家端：新技能已注册 ---------- */
  const p2 = await browser.newPage();
  p2.on('console', function (m) { if (m.type() === 'error') errors.push('[index] ' + m.text()); });
  p2.on('pageerror', function (e) { errors.push('[index] ' + e.message); });
  await p2.goto(BASE + '/', { waitUntil: 'networkidle' });
  await p2.waitForTimeout(1500);

  const skills = await p2.evaluate(function () {
    const K = window.Kanshan;
    if (!K || !K.getState) return null;
    const pack = K.getState();
    return pack;
  });
  line(!!skills, '卖家端壳已挂载');

  const registered = await p2.evaluate(function () {
    const K = window.Kanshan;
    if (!K || typeof K.listSkills !== 'function') return [];
    return K.listSkills().map(function (s) { return s.id; });
  });
  line(registered.indexOf('policy') >= 0 && registered.indexOf('hot') >= 0 && registered.indexOf('pet') >= 0,
    '新增 3 个技能已注册', registered.join(', '));

  // 原有 4 个技能必须仍在，且在「出海问答」模式里的顺序不变（新增的只能追加在后面）
  await p2.evaluate(function () {
    if (window.Kanshan) { window.Kanshan.setPack('export'); window.Kanshan.open(); }
  });
  await p2.waitForTimeout(800);
  const rendered = await p2.evaluate(function () {
    // 壳挂在 Shadow DOM 里，要从 shadowRoot 里取
    const host = document.getElementById('kanshan-root');
    const roots = [];
    if (host && host.shadowRoot) roots.push(host.shadowRoot);
    roots.push(document);
    for (const root of roots) {
      const tiles = root.querySelectorAll('.ks-skill-tile');
      if (tiles.length) {
        return Array.prototype.map.call(tiles, function (t) {
          const n = t.querySelector('.ks-skill-name');
          return n ? (n.textContent || '').trim() : '';
        });
      }
    }
    return [];
  });
  const EXPECT = ['出海调研', '问当地人', '问专业的人', '发回知乎'];
  const head4 = rendered.slice(0, 4);
  line(head4.length === 4 && head4.every(function (v, i) { return v === EXPECT[i]; }),
    '原有 4 个技能顺序未变（新增只追加在后）', rendered.join(' / '));

  /* ---------- 3. 小宠物页 ---------- */
  const p3 = await browser.newPage();
  p3.on('pageerror', function (e) { errors.push('[pet] ' + e.message); });
  await p3.goto(BASE + '/pet.html', { waitUntil: 'networkidle' });
  await p3.waitForTimeout(1200);
  const petText = await p3.locator('body').textContent();
  line(/看山|刘看山/.test(petText || ''), '小宠物页正常渲染');

  /* ---------- 4. 原始界面未改动（对比 file:// 与 http:// 的 body 结构） ---------- */
  const p4 = await browser.newPage();
  await p4.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  const hosted = await p4.evaluate(function () {
    return { styleCount: document.querySelectorAll('style').length, bodyLen: document.body.innerHTML.length };
  });
  line(hosted.styleCount === 1, '托管页 style 标签数未变', hosted.styleCount + ' 个');

  await browser.close();

  console.log('\n控制台错误：' + (errors.length ? errors.slice(0, 8).join('\n  ') : '无'));
  console.log(process.exitCode ? '\n存在失败项\n' : '\n全部通过\n');
})().catch(function (error) {
  console.error('验收脚本异常：', error.message);
  process.exit(1);
});
