/* 前端显示 ↔ 接口返回 一致性检查
 * ---------------------------------------------------------------------
 * 目的：确认工作台「机会雷达 / 选品研究」页面上渲染出来的条目，与后端接口返回的条目
 * 一一对应，没有被 workbench-data / market-samples 这类原始填充数据混进来。
 *
 * 做法：用本机 Chromium 打开真实页面，拦截页面自己的 fetch，把渲染用的那份响应抓下来，
 * 再把 DOM 里的标题与响应里的标题逐条比对。比「再请求一次接口」更严格——同一份数据。
 *
 * 用法：
 *   node scripts/ui-live-check.js                # 默认 http://127.0.0.1:4173
 *   UI_BASE=http://127.0.0.1:4180 node scripts/ui-live-check.js
 *
 * 依赖：本机有 Chromium（WorkBuddy 自带 ms-playwright 目录即可），不装任何 npm 包。
 */
'use strict';

const { spawn } = require('child_process');
const os = require('os');
const fs = require('fs');
const path = require('path');

const BASE = (process.env.UI_BASE || 'http://127.0.0.1:4173').replace(/\/$/, '');
const QUERY = process.env.UI_QUERY || '宠物饮水机';
const SHOTS = process.env.UI_SHOTS === '1';
// 发布到云端的分享链接需要 sharecode 才会下发访问 cookie，线上复测时用 UI_SHARE 传入
const SHARE = process.env.UI_SHARE || '';

let checks = 0;
let failed = 0;
function ok(label, condition, detail) {
  checks += 1;
  if (condition) console.log('  ✓ ' + label);
  else { failed += 1; console.log('  ✗ ' + label + (detail ? '  → ' + detail : '')); }
}

/* ---------- 找 Chromium ---------- */
function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const roots = [
    path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'
  ];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    if (fs.statSync(root).isFile()) return root;
    for (const dir of fs.readdirSync(root)) {
      if (!dir.startsWith('chromium')) continue;
      for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        const full = path.join(root, dir, rel);
        if (fs.existsSync(full)) return full;
      }
    }
  }
  return null;
}

/* ---------- 极简 CDP 客户端（Node 22 自带 WebSocket） ---------- */
class CDP {
  constructor(url) {
    this.id = 0;
    this.pending = new Map();
    this.ws = new WebSocket(url);
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (event) => reject(new Error('CDP 连接失败：' + (event.message || 'unknown'))));
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      const slot = msg.id && this.pending.get(msg.id);
      if (!slot) return;
      this.pending.delete(msg.id);
      if (msg.error) slot.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else slot.resolve(msg.result);
    });
  }
  async send(method, params) {
    await this.ready;
    const id = (this.id += 1);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  async eval(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      const desc = result.exceptionDetails.exception && result.exceptionDetails.exception.description;
      throw new Error(desc || result.exceptionDetails.text || '页面脚本异常');
    }
    return result.result.value;
  }
  close() { try { this.ws.close(); } catch (e) { /* 已关闭 */ } }
}

async function waitFor(fn, timeout, label) {
  const started = Date.now();
  for (;;) {
    let value;
    try { value = await fn(); } catch (e) { value = null; }
    if (value) return value;
    if (Date.now() - started > timeout) throw new Error('等待超时：' + label);
    await new Promise((r) => setTimeout(r, 250));
  }
}

/* ---------- 打开页面 ---------- */
async function openPage(chromePath, url) {
  const port = 9400 + Math.floor(Math.random() * 300);
  const profile = path.join(os.tmpdir(), 'ks-ui-' + Date.now() + '-' + port);
  const proc = spawn(chromePath, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--hide-scrollbars', '--window-size=1440,1200',
    '--remote-debugging-port=' + port, '--user-data-dir=' + profile, 'about:blank'
  ], { stdio: 'ignore' });

  const version = await waitFor(async () => {
    const res = await fetch('http://127.0.0.1:' + port + '/json/version');
    return res.ok ? res.json() : null;
  }, 20000, 'Chromium 调试端口');

  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const page = targets.find((t) => t.type === 'page');
  const cdp = new CDP(page.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url });

  await waitFor(() => cdp.eval('document.readyState === "complete"'), 20000, '页面加载');
  if (SHARE) {
    // 云端分享链接首次访问要带 sharecode 才会写 cookie，否则子路径一律返回「链接不完整」。
    // 注意 URL 里有 #hash 时不能直接拼字符串，否则 sharecode 会被塞进 fragment 发不到服务端。
    const signed = new URL(url);
    signed.searchParams.set('sharecode', SHARE);
    await cdp.send('Page.navigate', { url: signed.href });
    await waitFor(() => cdp.eval('document.readyState === "complete"'), 20000, '带 sharecode 重新加载');
  }
  return {
    cdp,
    proc,
    profile,
    close() {
      cdp.close();
      try { proc.kill(); } catch (e) { /* 已退出 */ }
      setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* 忽略 */ } }, 500);
    },
    version
  };
}

/* 在页面里拦截 fetch，把渲染所用的那份响应抓下来 */
const HOOK = `(() => {
  window.__cap = [];
  const original = window.fetch;
  window.fetch = async function (...args) {
    const res = await original.apply(this, args);
    try {
      const clone = res.clone();
      const json = await clone.json();
      window.__cap.push({ url: String(args[0]), data: json.data || json });
    } catch (error) { /* 非 JSON 响应忽略 */ }
    return res;
  };
  return true;
})()`;

const SEED_HINT = '原始填充数据';

async function runRadar(chromePath) {
  console.log('\n[1] 机会雷达 workbench.html?live=1#radar');
  const page = await openPage(chromePath, BASE + '/workbench.html?live=1#radar');
  try {
    await waitFor(() => page.cdp.eval('Boolean(document.querySelector(".market-radar-form"))'), 20000, '雷达表单');
    await page.cdp.eval(HOOK);

    await page.cdp.eval(`(() => {
      const form = document.querySelector('.market-radar-form');
      const input = form.querySelector('input[name="query"]');
      input.value = ${JSON.stringify(QUERY)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      form.requestSubmit();
      return true;
    })()`);

    // 别用「有卡片就算好了」：页面初始会先渲染一次空查询结果，会在 fetch 回来、
    // 还没重新渲染的间隙被误判为完成。改成等状态文案出现，再留一点渲染时间。
    await waitFor(async () => {
      const captured = await page.cdp.eval('window.__cap.filter(c => c.url.includes("/api/market/radar")).length');
      const message = await page.cdp.eval('(document.querySelector("[data-market-message]") || {}).textContent || ""');
      return captured > 0 && /个候选方向/.test(message);
    }, 60000, '雷达结果渲染');
    await new Promise((r) => setTimeout(r, 400));

    const snapshot = await page.cdp.eval(`(() => {
      const text = (el) => (el ? el.textContent.trim().replace(/\\s+/g, ' ') : '');
      const cards = Array.from(document.querySelectorAll('.market-opportunity')).map((card) => text(card.querySelector('h2')));
      const evidence = Array.from(document.querySelectorAll('.market-evidence')).map((card) => {
        const tags = Array.from(card.querySelectorAll('.market-tag')).map(text);
        const link = card.querySelector('a[href]');
        return { title: text(card.querySelector('strong')), tags, href: link ? link.getAttribute('href') : null };
      });
      const caps = window.__cap.filter((c) => c.url.includes('/api/market/radar'));
      const last = caps[caps.length - 1];
      return {
        cards, evidence,
        signals: (last.data.signals || []).map((s) => ({ title: s.title, dataMode: s.dataMode, adapter: s.adapter, platform: s.platform, url: s.originalUrl })),
        opportunities: (last.data.opportunities || []).map((o) => ({ name: o.name, mode: o.mode, evidence: (o.evidence || []).map((e) => e.title) })),
        mode: last.data.mode
      };
    })()`);

    if (SHOTS) {
      const shot = await page.cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(__dirname, '..', 'dist', 'ui-radar.png'), Buffer.from(shot.data, 'base64'));
    }

    const signalTitles = new Set(snapshot.signals.map((s) => s.title));
    const oppNames = new Set(snapshot.opportunities.map((o) => o.name));
    const byTitle = new Map(snapshot.signals.map((s) => [s.title, s]));

    ok('接口返回信号 ' + snapshot.signals.length + ' 条', snapshot.signals.length > 0);
    ok('页面渲染机会 ' + snapshot.cards.length + ' 个', snapshot.cards.length === snapshot.opportunities.length,
      'DOM ' + snapshot.cards.length + ' / 接口 ' + snapshot.opportunities.length);
    ok('页面上的机会名称全部来自接口', snapshot.cards.every((name) => oppNames.has(name)),
      snapshot.cards.filter((name) => !oppNames.has(name)).join(' / '));

    ok('页面渲染资料 ' + snapshot.evidence.length + ' 条', snapshot.evidence.length > 0);
    const foreign = snapshot.evidence.filter((row) => !signalTitles.has(row.title));
    ok('页面上的每条资料都能在接口响应里找到', foreign.length === 0,
      foreign.slice(0, 3).map((row) => row.title).join(' / '));

    const modeWrong = snapshot.evidence.filter((row) => {
      const match = byTitle.get(row.title);
      if (!match) return false;
      const expect = match.dataMode === 'real' ? '真实来源' : match.dataMode === 'mock' ? '模拟数据' : '样本数据';
      return !row.tags.includes(expect);
    });
    ok('数据模式标签与接口 dataMode 一致（真实来源 / 样本 / 模拟）', modeWrong.length === 0,
      modeWrong.slice(0, 3).map((row) => row.title + ' → ' + row.tags.join(',')).join(' / '));

    const fake = snapshot.signals.filter((s) => s.dataMode !== 'real');
    ok('接口没有混入 sample / mock 条目', fake.length === 0, fake.slice(0, 3).map((s) => s.title).join(' / '));

    const demoAdapter = snapshot.signals.filter((s) => /^demo-/.test(String(s.adapter || '')));
    ok('接口没有 demo-* 演示来源', demoAdapter.length === 0, demoAdapter.map((s) => s.adapter).join(','));

    const noLink = snapshot.evidence.filter((row) => !row.href || !/^https?:/i.test(row.href));
    ok('每条资料都带原始链接', noLink.length === 0, noLink.slice(0, 2).map((row) => row.title).join(' / '));

    const adapters = Array.from(new Set(snapshot.signals.map((s) => s.adapter)));
    console.log('    接口来源：' + adapters.join(' / ') + '；页面 ' + snapshot.evidence.length + ' 条资料来自这些来源');
    return { snapshot, adapters };
  } finally {
    page.close();
  }
}

async function runResearch(chromePath) {
  console.log('\n[2] 选品研究 workbench.html?live=1#research');
  const page = await openPage(chromePath, BASE + '/workbench.html?live=1#research');
  try {
    await waitFor(() => page.cdp.eval('Boolean(document.querySelector(".market-research-form"))'), 20000, '选品表单');
    await page.cdp.eval(HOOK);

    await page.cdp.eval(`(() => {
      const form = document.querySelector('.market-research-form');
      const product = form.querySelector('input[name="product"]');
      product.value = ${JSON.stringify(QUERY)};
      product.dispatchEvent(new Event('input', { bubbles: true }));
      const platform = form.querySelector('select[name="platform"]');
      platform.value = 'Amazon';
      form.requestSubmit();
      return true;
    })()`);

    await waitFor(async () => {
      const n = await page.cdp.eval('window.__cap.filter(c => c.url.includes("/api/market/research")).length');
      const rendered = await page.cdp.eval('document.querySelectorAll(".market-evidence").length');
      return n > 0 && rendered > 0;
    }, 90000, '选品报告渲染');
    await new Promise((r) => setTimeout(r, 400));

    const snapshot = await page.cdp.eval(`(() => {
      const text = (el) => (el ? el.textContent.trim().replace(/\\s+/g, ' ') : '');
      const evidence = Array.from(document.querySelectorAll('.market-evidence')).map((card) => {
        const tags = Array.from(card.querySelectorAll('.market-tag')).map(text);
        const link = card.querySelector('a[href]');
        return { title: text(card.querySelector('strong')), tags, href: link ? link.getAttribute('href') : null };
      });
      const caps = window.__cap.filter((c) => c.url.includes('/api/market/research'));
      const last = caps[caps.length - 1];
      const report = last.data.report || {};
      return {
        evidence,
        verdict: report.verdict || '',
        evidenceIds: (report.evidence || []).map((e) => e.title),
        leadIds: (report.searchLeads || []).map((e) => e.title),
        mode: last.data.mode
      };
    })()`);

    if (SHOTS) {
      const shot = await page.cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      fs.writeFileSync(path.join(__dirname, '..', 'dist', 'ui-research.png'), Buffer.from(shot.data, 'base64'));
    }

    const apiTitles = new Set(snapshot.evidenceIds.concat(snapshot.leadIds));
    ok('接口返回结论：' + (snapshot.verdict || '—'), Boolean(snapshot.verdict));
    ok('页面渲染资料 ' + snapshot.evidence.length + ' 条', snapshot.evidence.length > 0);
    const foreign = snapshot.evidence.filter((row) => !apiTitles.has(row.title));
    ok('页面上的每条资料都能在接口响应里找到（证据或待核对线索）', foreign.length === 0,
      foreign.slice(0, 3).map((row) => row.title).join(' / '));
    const sampleTag = snapshot.evidence.filter((row) => row.tags.includes('样本数据') || row.tags.includes('模拟数据'));
    ok('选品页没有样本 / 模拟数据标签', sampleTag.length === 0, sampleTag.slice(0, 3).map((row) => row.title).join(' / '));
    const noLink = snapshot.evidence.filter((row) => !row.href || !/^https?:/i.test(row.href));
    ok('每条资料都带原始链接', noLink.length === 0, noLink.slice(0, 2).map((row) => row.title).join(' / '));
    return snapshot;
  } finally {
    page.close();
  }
}

/* 看山助手：确认走的是 transport 真接口，而不是 skills.js 里的演示卡片 */
async function runAssistant(chromePath) {
  console.log('\n[3] 看山助手 index.html（出海调研）');
  const page = await openPage(chromePath, BASE + '/');
  try {
    await waitFor(() => page.cdp.eval('typeof Kanshan !== "undefined" && typeof Kanshan.run === "function"'), 20000, '看山挂载');
    await page.cdp.eval(HOOK);

    await page.cdp.eval(`(async () => {
      try { await Kanshan.run('research', { text: ${JSON.stringify(QUERY + ' 美国')} }); }
      catch (error) { window.__runError = String((error && error.message) || error); }
      return true;
    })()`);

    await waitFor(async () => {
      const n = await page.cdp.eval('window.__cap.filter(c => c.url.includes("/api/kanshan/skills/")).length');
      const len = await page.cdp.eval(`(() => {
        const host = document.querySelector('#kanshan-root');
        return host && host.shadowRoot ? host.shadowRoot.textContent.length : 0;
      })()`);
      return n > 0 && len > 200;
    }, 60000, '助手卡片渲染');
    await new Promise((r) => setTimeout(r, 400));

    const snapshot = await page.cdp.eval(`(() => {
      const host = document.querySelector('#kanshan-root');
      const text = host && host.shadowRoot ? host.shadowRoot.textContent.replace(/\\s+/g, ' ') : '';
      const caps = window.__cap.filter((c) => c.url.includes('/api/kanshan/skills/'));
      const last = caps[caps.length - 1];
      const data = last.data || {};
      return {
        text,
        url: last.url,
        reply: data.reply || '',
        engine: (data._meta || {}).engine || '',
        transport: (data._meta || {}).transport || '',
        cardCount: (data.cards || []).length,
        runError: window.__runError || null
      };
    })()`);

    ok('请求打到了 /api/kanshan/skills/research（走 transport，不是本地演示）',
      /\/api\/kanshan\/skills\/research/.test(snapshot.url || ''), snapshot.url);
    // 注意：transport 层的 _meta.transport 是解析后补在对象上的，响应体里看不到，
    // 能证明「走后端」的是请求地址 + 服务端编排引擎（compose / llm）。
    ok('结论由服务端编排生成（engine=' + (snapshot.engine || '?') + '）',
      snapshot.engine === 'compose' || snapshot.engine === 'llm', snapshot.engine || '无 _meta.engine');
    ok('接口生成 ' + snapshot.cardCount + ' 张卡片（engine=' + (snapshot.engine || '?') + '）', snapshot.cardCount > 0);
    ok('页面出现了接口返回的结论文案', Boolean(snapshot.reply) && snapshot.text.indexOf(snapshot.reply.slice(0, 10)) >= 0,
      '未找到「' + snapshot.reply.slice(0, 16) + '…」');
    ok('页面没有出现演示数据角标', snapshot.text.indexOf('演示数据') < 0);
    ok('页面没有出现 skills.js 里的虚构人名（老K / Lynn / Amy）',
      !/老K|Lynn|Amy/.test(snapshot.text), (snapshot.text.match(/老K|Lynn|Amy/g) || []).join(','));
    if (snapshot.runError) console.log('    运行提示：' + snapshot.runError);
    return snapshot;
  } finally {
    page.close();
  }
}

/* 把内置演示数据里的标题捞出来，确认一个都没出现在页面上 */
function seedTitles() {
  try {
    const samples = require('../server/market-samples');
    const titles = new Set();
    ['demo-domestic', 'demo-demand', 'demo-commerce', 'demo-supply'].forEach((id) => {
      (samples.rowsFor(id) || []).forEach((row) => { if (row.title) titles.add(String(row.title).trim()); });
    });
    (samples.scenarios || []).forEach((row) => { if (row.product) titles.add(String(row.product).trim()); });
    return Array.from(titles);
  } catch (error) {
    return [];
  }
}

(async function main() {
  const chromePath = findChrome();
  if (!chromePath) {
    console.error('未找到 Chromium。设置 CHROME_PATH 指向 chrome.exe 后重试。');
    process.exit(2);
  }
  console.log('\n前端显示 ↔ 接口返回 一致性检查');
  console.log('  地址：' + BASE + '　关键词：' + QUERY + '\n  Chromium：' + chromePath);

  const radar = await runRadar(chromePath);
  const research = await runResearch(chromePath);
  const assistant = await runAssistant(chromePath);

  console.log('\n[4] 原始填充数据是否侵占页面');
  const seeds = seedTitles();
  const shown = radar.snapshot.evidence.map((row) => row.title)
    .concat(research.evidence.map((row) => row.title))
    .concat(radar.snapshot.cards);
  const hits = seeds.filter((title) => shown.some((text) => text && text.indexOf(title) >= 0));
  ok('演示数据标题 ' + seeds.length + ' 条，页面命中 0 条', hits.length === 0, hits.slice(0, 5).join(' / '));
  ok('两个市场页都在 live 模式', radar.snapshot.mode === 'live' && research.mode === 'live',
    radar.snapshot.mode + ' / ' + research.mode);
  ok('助手走了后端而不是本地演示数据',
    /\/api\/kanshan\/skills\//.test(assistant.url || '') && (assistant.engine === 'compose' || assistant.engine === 'llm'),
    assistant.url + ' / engine=' + (assistant.engine || '?'));

  console.log('\n' + (failed ? '✗ ' + failed + ' / ' + checks + ' 项未通过' : '✓ 全部通过（' + checks + ' 项）') + '\n');
  process.exit(failed ? 1 : 0);
})().catch((error) => {
  console.error('\n检查异常：' + error.message + '\n');
  process.exit(1);
});
