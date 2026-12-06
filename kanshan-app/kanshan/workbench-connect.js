/* 工作台接真实数据（可选，默认不开启，保证界面与最初完全一致）
 * ---------------------------------------------------------------------
 * 由 server/index.js 在托管 workbench.html 时注入，位置在 workbench.js 之前。
 * 只有显式加上 ?live=1 才会把数据服务层的 baseURL 指向同源后端；
 * 不加参数时页面仍读 kanshan/workbench-data.js 里的演示数据，渲染结果与最初一致。
 *
 *   /workbench.html          原样演示（默认）
 *   /workbench.html?live=1   读服务端 /api/workbench/* 等真实接口
 */
(function () {
  'use strict';
  if (window.KANSHAN_ENHANCE === 'off') return;
  if (!/^https?:$/.test(location.protocol)) return;
  if (!/[?&]live=1\b/.test(location.search)) return;
  const api = window.KanshanWorkbenchApi;
  if (!api) return;
  api.baseURL = location.origin;
  api.latency = 0;
  const label = document.querySelector('.wb-connection span');
  if (label) label.textContent = '已配置工作台接口';
  fetch('/api/projects').then(function (res) { return res.json(); }).then(function (body) {
    const count = Array.isArray(body && body.data) ? body.data.length : 0;
    const badge = document.querySelector('[data-page="projects"] .wb-nav-count');
    if (badge) badge.textContent = String(count);
  }).catch(function () {});
})();
