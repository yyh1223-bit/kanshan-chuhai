/* 全站「全中文主体」开关
 * ---------------------------------------------------------------------
 * 规则：
 *   1. 页面上以英文为主的文本，替换成简体中文，正文只留中文；
 *   2. 链接保持原样（href 不动），点开仍是英文原文；
 *   3. 折叠区里的「查看英文原标题」、代码块、输入框一律不碰；
 *   4. 再点一次按钮，恢复英文原文。
 *
 * 为什么用「替换文本节点」而不是「原文+译文对照」：
 *   产品要求正文全中文。只改 Text 节点的值、不动 DOM 结构和 href，
 *   React 重渲染最多把英文写回来，观察器会用缓存立刻再替换一次，不会破坏页面。
 */
(function () {
  'use strict';
  if (window.__kanshanTranslateToggle) return;
  window.__kanshanTranslateToggle = true;

  var LS_ON = 'kanshan.translate.on';
  var LS_CACHE = 'kanshan.translate.cache.v1';
  var BATCH = 24;
  var MAX_CACHE = 800;
  var MAX_TEXT = 500;
  var SKIP_TAGS = {
    SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, CODE: 1, PRE: 1, KBD: 1, SAMP: 1,
    TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, CANVAS: 1, SVG: 1, IFRAME: 1,
    TITLE: 1
  };

  var cache = loadCache();
  var originals = new Map();   // 文本节点 -> 英文原文
  var on = false;
  var busy = false;
  var timer = null;

  try { on = localStorage.getItem(LS_ON) === '1'; } catch (e) { on = false; }
  if (/[?&]kst=1(?:&|#|$)/.test(location.search)) on = true;

  function loadCache() {
    try {
      var raw = JSON.parse(localStorage.getItem(LS_CACHE) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (e) { return {}; }
  }

  function saveCache() {
    try {
      var keys = Object.keys(cache);
      if (keys.length > MAX_CACHE) {
        keys.slice(0, keys.length - MAX_CACHE).forEach(function (k) { delete cache[k]; });
      }
      localStorage.setItem(LS_CACHE, JSON.stringify(cache));
    } catch (e) { /* 配额满就放弃本地缓存 */ }
  }

  function eligible(text) {
    var value = String(text || '').replace(/\s+/g, ' ').trim();
    if (value.length < 3 || value.length > MAX_TEXT) return false;
    var latin = (value.match(/[A-Za-z]/g) || []).length;
    if (latin < 4) return false;
    var cjk = (value.match(/[\u4e00-\u9fa5]/g) || []).length;
    if (cjk && cjk >= latin * 0.5) return false;      // 已经以中文为主
    if (/^https?:\/\/\S+$/i.test(value)) return false; // 纯链接不翻，保留可点
    if (!/[A-Za-z]{2,}/.test(value)) return false;
    return true;
  }

  function collectNodes() {
    var out = [];
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS[parent.tagName]) return NodeFilter.FILTER_REJECT;
        if (parent.closest('[data-no-translate]')) return NodeFilter.FILTER_REJECT;
        if (parent.closest('details')) return NodeFilter.FILTER_REJECT;  // 「查看英文原标题」保持英文
        if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;
        if (originals.has(node)) return NodeFilter.FILTER_REJECT;
        return eligible(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    while (walker.nextNode()) out.push(walker.currentNode);
    return out;
  }

  function apply(node, value) {
    if (!node || !node.parentNode) return;
    if (!originals.has(node)) originals.set(node, node.nodeValue);
    var leading = /^\s*/.exec(node.nodeValue)[0];
    var trailing = /\s*$/.exec(node.nodeValue)[0];
    node.nodeValue = leading + value + trailing;
  }

  function run() {
    if (!on || busy) return;
    var nodes = collectNodes();
    if (!nodes.length) { if (!originals.size) setStatus('当前没有需要翻译的英文内容'); return; }

    var todo = [];
    var cached = 0;
    nodes.forEach(function (node) {
      var text = node.nodeValue.replace(/\s+/g, ' ').trim();
      var hit = cache[text];
      if (hit) { apply(node, hit); cached += 1; }
      else todo.push({ node: node, text: text });
    });

    if (!todo.length) { if (cached) setStatus('正文已是中文'); return; }

    busy = true;
    setBusy(true);
    var chunks = [];
    for (var i = 0; i < todo.length; i += BATCH) chunks.push(todo.slice(i, i + BATCH));

    var done = cached;
    chunks.reduce(function (chain, chunk) {
      return chain.then(function () {
        return fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ texts: chunk.map(function (item) { return item.text; }), target: 'zh' })
        }).then(function (res) {
          if (!res.ok) throw new Error('translate HTTP ' + res.status);
          return res.json();
        }).then(function (payload) {
          var list = (payload && payload.data && payload.data.translations) || [];
          chunk.forEach(function (item, index) {
            var value = list[index];
            if (typeof value === 'string' && value && value !== item.text) {
              cache[item.text] = value;
              apply(item.node, value);
              done += 1;
            }
          });
          setStatus('转换中 ' + done + '/' + (cached + todo.length));
        });
      });
    }, Promise.resolve()).then(function () {
      saveCache();
      setStatus(done ? '已转为中文 ' + done + ' 处' : '正文已是中文');
    }).catch(function (error) {
      setStatus('翻译暂不可用：' + (error && error.message ? error.message : '请求失败'));
    }).then(function () {
      busy = false;
      setBusy(false);
    });
  }

  function restore() {
    var count = 0;
    originals.forEach(function (original, node) {
      if (node && node.parentNode && typeof original === 'string') { node.nodeValue = original; count += 1; }
    });
    originals.clear();
    setStatus(count ? '已恢复英文原文' : '当前没有译文');
  }

  /* ---------- 界面 ---------- */
  var style = document.createElement('style');
  style.textContent = [
    '.kst-btn{position:fixed;right:20px;bottom:92px;z-index:2147483000;display:inline-flex;align-items:center;gap:6px;',
    'padding:7px 13px;border-radius:999px;border:1px solid rgba(15,23,42,.14);background:#fff;color:#0f172a;',
    'font:12.5px/1.2 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;',
    'box-shadow:0 6px 18px rgba(15,23,42,.14);transition:transform .15s ease,box-shadow .15s ease}',
    '.kst-btn:hover{transform:translateY(-1px);box-shadow:0 10px 24px rgba(15,23,42,.18)}',
    '.kst-btn[data-on="1"]{background:#0b57d0;border-color:#0b57d0;color:#fff}',
    '.kst-btn[data-busy="1"]{opacity:.75;cursor:progress}',
    '.kst-dot{width:6px;height:6px;border-radius:50%;background:#22c55e}',
    '.kst-btn[data-on="1"] .kst-dot{background:#fff}',
    '.kst-status{position:fixed;right:20px;bottom:66px;z-index:2147483000;max-width:280px;padding:4px 10px;',
    'border-radius:8px;background:rgba(15,23,42,.86);color:#fff;font:11.5px/1.5 -apple-system,sans-serif;',
    'opacity:0;transition:opacity .2s ease;pointer-events:none}',
    '.kst-status[data-show="1"]{opacity:1}'
  ].join('');
  (document.head || document.documentElement).appendChild(style);

  var button = document.createElement('button');
  button.className = 'kst-btn';
  button.type = 'button';
  button.setAttribute('data-no-translate', '');
  button.innerHTML = '<span class="kst-dot"></span><span class="kst-label"></span>';
  document.body.appendChild(button);

  var status = document.createElement('div');
  status.className = 'kst-status';
  status.setAttribute('data-no-translate', '');
  document.body.appendChild(status);

  var label = button.querySelector('.kst-label');
  var statusTimer = null;

  function setStatus(text) {
    status.textContent = text;
    status.setAttribute('data-show', '1');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { status.setAttribute('data-show', '0'); }, 2800);
  }

  function setBusy(value) {
    button.setAttribute('data-busy', value ? '1' : '0');
  }

  function paint() {
    button.setAttribute('data-on', on ? '1' : '0');
    label.textContent = on ? '显示英文' : '全中文';
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  button.addEventListener('click', function () {
    on = !on;
    try { localStorage.setItem(LS_ON, on ? '1' : '0'); } catch (e) {}
    paint();
    if (on) run();
    else restore();
  });

  paint();

  /* React 重渲染会把英文写回来，这里监听新增节点后用缓存补一次，不发请求 */
  var observer = new MutationObserver(function (records) {
    if (!on) return;
    var relevant = false;
    for (var i = 0; i < records.length; i += 1) {
      if (records[i].addedNodes && records[i].addedNodes.length) { relevant = true; break; }
    }
    if (!relevant) return;
    clearTimeout(timer);
    timer = setTimeout(run, 600);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  if (on) setTimeout(run, 900);
})();
