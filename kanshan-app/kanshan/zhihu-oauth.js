/* 数据与接口页上的知乎用户登录。不存放密钥，只调用本机 /api/zhihu/oauth。 */
(function () {
  'use strict';

  function text(value) {
    return String(value == null ? '' : value);
  }

  function escapeHtml(value) {
    return text(value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  async function readJson(url, options) {
    const response = await fetch(url, Object.assign({ headers: { Accept: 'application/json' } }, options || {}));
    const payload = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      const message = payload.error && payload.error.message ? payload.error.message : ('HTTP ' + response.status);
      throw new Error(message);
    }
    return payload.data || payload;
  }

  function paintMessage(root, html) {
    root.innerHTML = html;
  }

  async function paint() {
    const root = document.getElementById('zhihu-oauth');
    if (!root) return;
    const flag = new URLSearchParams(location.search).get('zhihu_oauth');
    let state;
    try {
      state = await readJson('/api/zhihu/oauth/status');
    } catch (error) {
      paintMessage(root, '<h2>知乎用户登录</h2><p class="wb-oauth-note">授权状态没有读到：' + escapeHtml(error.message) + '</p>');
      return;
    }
    const profile = state.profile && state.profile.name ? state.profile.name : '';
    const missing = Array.isArray(state.missing) && state.missing.length ? state.missing.join('、') : '';
    const banner = flag === 'ok' ? '知乎已把浏览器送回工作台。' : flag === 'error' ? '这次授权没有完成。' : '';
    const statusLine = !state.configured
      ? '登录还没配置。缺少 ' + missing + '。回调地址必须和开放平台控制台登记的完全一致，知乎通常要求公网 HTTPS。服务默认仍只监听本机。'
      : state.authorized
        ? '已授权' + (profile ? '：' + profile : '') + '。用户 token 不能代替 Access Secret。'
        : '尚未授权。这是用户身份，和检索、热榜、直答用的 Access Secret 不是同一套。';
    const secretLine = state.accessSecretConfigured
      ? '应用 Access Secret 已配置。授权后可以读取五项用户数据。'
      : '还没有 ZHIHU_ACCESS_SECRET。即使完成用户登录，五项用户数据也不会当成成功。';
    const rows = (state.interfaces || []).map(function (item) {
      return '<div class="wb-oauth-row"><span>' + escapeHtml(item.name) + '</span><code>' + escapeHtml(item.endpoint) + '</code></div>';
    }).join('');
    paintMessage(root,
      '<h2>知乎用户登录</h2>' +
      (banner ? '<p class="wb-oauth-note">' + escapeHtml(banner) + '</p>' : '') +
      '<p class="wb-oauth-note">' + escapeHtml(statusLine) + '</p>' +
      '<p class="wb-oauth-note">' + escapeHtml(secretLine) + '</p>' +
      (state.error && state.error.message ? '<p class="wb-oauth-note">' + escapeHtml(state.error.message) + '</p>' : '') +
      '<div class="wb-oauth-actions">' +
      '<a class="wb-button wb-button-primary" href="/api/zhihu/oauth/start">前往知乎登录</a>' +
      '<button class="wb-button wb-button-secondary" type="button" data-oauth="run"' + (state.authorized ? '' : ' disabled') + '>读取我的创作、关注和收藏</button>' +
      '<button class="wb-button wb-button-ghost" type="button" data-oauth="logout"' + (state.authorized ? '' : ' disabled') + '>退出登录</button>' +
      '</div>' +
      '<div class="wb-oauth-list" data-oauth-results>' + rows + '</div>');
  }

  document.addEventListener('click', function (event) {
    const button = event.target.closest('[data-oauth]');
    if (!button || button.disabled) return;
    event.preventDefault();
    const action = button.getAttribute('data-oauth');
    const root = document.getElementById('zhihu-oauth');
    button.disabled = true;
    const done = function () { button.disabled = false; };
    if (action === 'logout') {
      readJson('/api/zhihu/oauth/logout', { method: 'POST' }).then(paint).then(done, function (error) {
        if (root) root.insertAdjacentHTML('beforeend', '<p class="wb-oauth-note">' + escapeHtml(error.message) + '</p>');
        done();
      });
      return;
    }
    readJson('/api/zhihu/oauth/run-all', { method: 'POST' }).then(function (result) {
      const box = root && root.querySelector('[data-oauth-results]');
      if (!box) return;
      const results = result.results || [];
      box.innerHTML = results.map(function (item) {
        const tone = item.status === 'success' ? 'is-success' : item.status === 'error' ? 'is-error' : '';
        return '<div class="wb-oauth-row ' + tone + '"><span>' + escapeHtml(item.name) + '</span><span>' + escapeHtml(item.status) + (item.message ? ' · ' + item.message : '') + '</span></div>';
      }).join('') || '<p class="wb-oauth-note">没有返回五项结果。</p>';
      if (result.ok === false && result.code) {
        box.insertAdjacentHTML('afterbegin', '<p class="wb-oauth-note">' + escapeHtml(result.code) + '</p>');
      }
    }).then(done, function (error) {
      if (root) root.insertAdjacentHTML('beforeend', '<p class="wb-oauth-note">' + escapeHtml(error.message) + '</p>');
      done();
    });
  });

  window.KanshanZhihuOAuth = { paint: paint };
})();
