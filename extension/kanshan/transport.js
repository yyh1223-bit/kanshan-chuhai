/* 传输层：把插件壳接到 server/ 的真实接口
 * ---------------------------------------------------------------------
 * - 通过 http(s) 打开页面时自动启用；直接双击 file:// 打开时回退到 skills.js 里的演示数据
 * - 统一入口 POST /api/kanshan/skills/:skillId，返回 { reply, cards, followups }
 * - EventSource('/api/events') 接收：技能步骤、回答回流、结论状态、热点推送
 * 前端只需要在 mount 时传 transport: KanshanTransport.http()，并在启动时 connect()。
 */
(function () {
  'use strict';

  const adapter = window.KanshanHostTransport;
  const send = adapter ? adapter.fetch : (...args) => fetch(...args);

  const stepHandlers = new Map();
  let source = null;
  let connected = false;
  const listeners = { status: [] };

  function isHttp() {
    return location.protocol === 'http:' || location.protocol === 'https:';
  }

  function apiURL(path) {
    return path;
  }

  async function request(path, options) {
    const res = await send(apiURL(path), Object.assign({
      headers: Object.assign({ 'Content-Type': 'application/json' }, (options && options.headers) || {})
    }, options || {}));
    let payload = null;
    try { payload = await res.json(); } catch (e) { /* 允许空响应 */ }
    if (!res.ok) {
      const message = (payload && payload.error && payload.error.message) || ('服务暂时不可用（' + res.status + '）');
      const error = new Error(message);
      error.code = payload && payload.error && payload.error.code;
      error.retryable = payload && payload.error ? payload.error.retryable : true;
      throw error;
    }
    return payload && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload : payload;
  }

  /* 技能执行：与 README 第 3 节的 transport 契约一致 */
  function http() {
    return async function (skillId, payload, ctx) {
      const options = ctx || {};
      const requestId = 'req_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      if (options.onStep) stepHandlers.set(requestId, options.onStep);

      try {
        const res = await send(apiURL('/api/kanshan/skills/' + (skillId || 'chat')), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestId: requestId,
            text: payload.text,
            data: payload.data,
            context: payload.context,
            files: (payload.files || []).map(function (f) { return { name: f.name, size: f.size, type: f.type, content: f.content }; })
          }),
          signal: options.signal
        });
        const body = await res.json().catch(function () { return null; });
        if (!res.ok) {
          const message = (body && body.error && body.error.message) || ('服务暂时不可用（' + res.status + '）');
          throw new Error(message);
        }
        const result = body && body.data ? body.data : body;
        if (result) {
          if (result._meta) result._meta.transport = 'http';
          result.meta = Object.assign({}, result.meta, body && body.meta);
        }
        return result;
      } finally {
        stepHandlers.delete(requestId);
      }
    };
  }

  function emitStatus(status, detail) {
    listeners.status.forEach(function (fn) { try { fn(status, detail); } catch (e) {} });
  }

  function onStatus(fn) {
    listeners.status.push(fn);
    return function () {
      const i = listeners.status.indexOf(fn);
      if (i >= 0) listeners.status.splice(i, 1);
    };
  }

  function sharedEvents() {
    if (typeof EventSource === 'undefined') return null;
    if (typeof BroadcastChannel === 'undefined' || !navigator.locks) return new EventSource('/api/events');

    // Local workbench tabs share a single HTTP/1.1 connection for server events.
    const names = ['skill:step', 'market:step', 'workflow:step', 'answer', 'claim', 'hot', 'ask:created'];
    const stream = new EventTarget();
    const key = 'kanshan.local-events.v1';
    let release;

    function start() {
      const channel = new BroadcastChannel(key);
      const lifetime = new AbortController();
      let native;
      let connectionStatus;

      function dispatch(message) {
        stream.dispatchEvent(new MessageEvent(message.type, { data: message.data }));
      }

      channel.onmessage = ({ data }) => {
        if (data?.type === 'join') {
          if (connectionStatus) channel.postMessage({ type: connectionStatus });
        } else if (data && (data.type === 'open' || data.type === 'error' || names.includes(data.type))) {
          dispatch(data);
        }
      };
      channel.postMessage({ type: 'join' });

      navigator.locks.request(key, { signal: lifetime.signal }, async () => {
        if (lifetime.signal.aborted) return;
        native = new EventSource('/api/events');
        for (const type of ['open', 'error', ...names]) {
          native.addEventListener(type, event => {
            if (type === 'open' || type === 'error') connectionStatus = type;
            const message = { type, data: event.data };
            dispatch(message);
            channel.postMessage(message);
          });
        }
        await new Promise(resolve => lifetime.signal.addEventListener('abort', resolve, { once: true }));
      }).catch(error => {
        if (error.name !== 'AbortError') stream.dispatchEvent(new Event('error'));
      });

      release = () => {
        native?.close();
        lifetime.abort();
        channel.close();
      };
    }

    addEventListener('pagehide', () => release());
    addEventListener('pageshow', event => { if (event.persisted) start(); });
    start();
    return stream;
  }

  function connect() {
    if (!isHttp()) return null;
    if (source) return source;
    source = adapter ? adapter.events() : sharedEvents();
    if (!source) return null;

    source.addEventListener('open', function () { connected = true; emitStatus('online'); });
    source.addEventListener('error', function () { connected = false; emitStatus('offline'); });

    source.addEventListener('skill:step', function (event) {
      const data = JSON.parse(event.data);
      const handler = stepHandlers.get(data.requestId);
      if (handler) handler(data.index, data.text);
    });

    source.addEventListener('market:step', function (event) {
      window.Kanshan?.emit('market:step', JSON.parse(event.data));
    });

    source.addEventListener('answer', function (event) {
      const data = JSON.parse(event.data);
      if (window.Kanshan && typeof Kanshan.deliverAnswer === 'function') {
        Kanshan.deliverAnswer(data.askId, data.answer);
      }
      if (typeof window.KanshanWorkbenchReload === 'function') window.KanshanWorkbenchReload();
    });

    source.addEventListener('claim', function (event) {
      const data = JSON.parse(event.data);
      if (!window.Kanshan) return;
      const card = Kanshan.getCard(data.cardId);
      if (!card || !card.items) return;
      const items = card.items.map(function (item) { return item.id === data.item.id ? data.item : item; });
      Kanshan.updateCard(data.cardId, { items: items });
    });

    source.addEventListener('hot', function (event) {
      const data = JSON.parse(event.data);
      (data.items || []).forEach(function (item, index) {
        setTimeout(function () {
          if (window.Kanshan) {
            Kanshan.push({
              tag: item.dataMode === 'real' ? item.tag : '样本 · ' + item.tag,
              title: item.title,
              summary: item.summary,
              skill: item.skill,
              payload: item.payload,
              pack: 'export'
            });
          }
        }, index * 900);
      });
    });

    source.addEventListener('ask:created', function (event) {
      const data = JSON.parse(event.data);
      try { localStorage.setItem('kanshan.invite', JSON.stringify(data.ask)); } catch (e) {}
    });

    return source;
  }

  function status() {
    return { http: isHttp(), connected: connected };
  }

  /* 轻量接口封装，页面按需调用 */
  const api = {
    health: function () { return request('/api/health').then(function (r) { return r.data; }); },
    zhihuSearch: function (q, options) {
      const params = new URLSearchParams(Object.assign({ q: q }, options || {}));
      return request('/api/zhihu/search?' + params.toString()).then(function (r) { return r; });
    },
    zhihuAnswerers: function (q, options) {
      const params = new URLSearchParams(Object.assign({ q: q }, options || {}));
      return request('/api/zhihu/answerers?' + params.toString()).then(function (r) { return r; });
    },
    hotDigest: function (type, params) {
      const search = new URLSearchParams(Object.assign({ type: type || 'daily' }, params || {}));
      return request('/api/hot/digest?' + search.toString()).then(function (r) { return r.data; });
    },
    refreshHot: function () { return request('/api/hot/refresh', { method: 'POST', body: '{}' }).then(function (r) { return r.data; }); },
    pet: function () { return request('/api/pet').then(function (r) { return r.data; }); },
    petInteract: function (action) {
      return request('/api/pet/interact', { method: 'POST', body: JSON.stringify({ action: action }) }).then(function (r) { return r.data; });
    },
    asks: function () { return request('/api/asks').then(function (r) { return r.data; }); },
    ask: function (id) { return request('/api/asks/' + encodeURIComponent(id)).then(function (r) { return r.data; }); },
    answer: function (id, answer) {
      return request('/api/asks/' + encodeURIComponent(id) + '/answers', { method: 'POST', body: JSON.stringify(answer) }).then(function (r) { return r.data; });
    }
  };

  window.KanshanTransport = {
    isHttp: isHttp,
    http: http,
    connect: connect,
    onStatus: onStatus,
    status: status,
    api: api,
    listenSteps: function (id, fn) { stepHandlers.set(id, fn); }
  };
})();
