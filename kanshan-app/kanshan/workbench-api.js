/* =====================================================================
 * 看山出海工作台 · 数据服务层
 * 默认使用演示数据；配置 baseURL 后切换为真实 HTTP 服务。
 * 页面只依赖 get / mutate / setScenario，不直接读取演示数据。
 * ===================================================================== */
(function () {
  'use strict';

  const RESOURCE_PATHS = {
    overview: '/api/workbench/overview',
    projects: '/api/projects',
    tasks: '/api/verification-tasks',
    notifications: '/api/notifications',
    workflow: '/api/workflows/WF-RESEARCH-01',
    knowledge: '/api/knowledge-cards',
    members: '/api/admin/members',
    settings: '/api/workbench/settings'
  };

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function wait(ms, signal) {
    return new Promise(function (resolve, reject) {
      const timer = setTimeout(resolve, ms);
      if (signal) {
        signal.addEventListener('abort', function () {
          clearTimeout(timer);
          reject(new DOMException('请求已取消', 'AbortError'));
        }, { once: true });
      }
    });
  }

  function emptyValue(resource) {
    if (resource === 'overview') return null;
    if (resource === 'workflow') return { nodes: [], name: '暂无工作流', description: '' };
    if (resource === 'settings') return null;
    return [];
  }

  class ApiError extends Error {
    constructor(message, code, retryable, status) {
      super(message);
      this.name = 'ApiError';
      this.code = code || 'UNKNOWN_ERROR';
      this.retryable = retryable !== false;
      this.status = status || 0;
    }
  }

  class WorkbenchApi {
    constructor(data) {
      this.data = data;
      this.baseURL = '';
      this.scenario = 'success';
      this.latency = 520;
      this.token = '';
    }

    configure(options) {
      options = options || {};
      if (typeof options.baseURL === 'string') this.baseURL = options.baseURL.replace(/\/$/, '');
      if (typeof options.token === 'string') this.token = options.token;
      if (typeof options.latency === 'number') this.latency = options.latency;
    }

    setScenario(scenario) {
      if (['success', 'loading', 'empty', 'error'].indexOf(scenario) < 0) return;
      this.scenario = scenario;
    }

    async get(resource, options) {
      options = options || {};
      if (!RESOURCE_PATHS[resource]) throw new ApiError('未定义的数据资源：' + resource, 'UNKNOWN_RESOURCE', false);
      if (this.baseURL) {
        return this.request(RESOURCE_PATHS[resource], { method: 'GET', signal: options.signal });
      }

      const delay = this.scenario === 'loading' ? 2200 : this.latency;
      await wait(delay, options.signal);
      if (this.scenario === 'error') {
        throw new ApiError('数据服务暂时不可用，请稍后重试。', 'DEMO_SERVICE_ERROR', true, 503);
      }
      if (this.scenario === 'empty') return emptyValue(resource);
      return clone(this.data[resource]);
    }

    async request(path, options) {
      options = options || {};
      const headers = Object.assign({ 'Accept': 'application/json' }, options.headers || {});
      if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
      if (this.token) headers.Authorization = 'Bearer ' + this.token;

      let response;
      try {
        response = await fetch(this.baseURL + path, Object.assign({}, options, { headers: headers }));
      } catch (error) {
        if (error && error.name === 'AbortError') throw error;
        throw new ApiError('无法连接数据服务，请检查网络或接口地址。', 'NETWORK_ERROR', true);
      }

      let payload = null;
      try { payload = await response.json(); } catch (error) { /* 允许无 JSON 的 204 响应 */ }
      if (!response.ok) {
        const message = payload && payload.error && payload.error.message
          ? payload.error.message
          : '接口请求失败（HTTP ' + response.status + '）';
        throw new ApiError(message, payload && payload.error && payload.error.code, response.status >= 500 || response.status === 429, response.status);
      }
      return payload && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
    }

    async mutate(action, payload) {
      if (this.baseURL) {
        const mutations = {
          'notifications.readAll': ['/api/notifications/read-all', 'POST'],
          'notifications.read': ['/api/notifications/' + payload.id + '/read', 'POST'],
          'members.invite': ['/api/admin/members/invite', 'POST'],
          'members.update': ['/api/admin/members/' + payload.id, 'PATCH'],
          'knowledge.subscribe': ['/api/knowledge-cards/' + payload.id + '/subscription', 'PUT']
        };
        const mutation = mutations[action];
        if (!mutation) throw new ApiError('未定义的变更操作：' + action, 'UNKNOWN_MUTATION', false);
        return this.request(mutation[0], { method: mutation[1], body: JSON.stringify(payload) });
      }

      await wait(360);
      if (action === 'notifications.readAll') {
        this.data.notifications.forEach(function (item) { item.read = true; });
        return clone(this.data.notifications);
      }
      if (action === 'notifications.read') {
        const item = this.data.notifications.find(function (n) { return n.id === payload.id; });
        if (item) item.read = true;
        return clone(item);
      }
      if (action === 'members.invite') {
        const member = {
          id: 'MBR-' + String(Date.now()).slice(-6),
          name: payload.name,
          email: payload.email,
          role: payload.role,
          status: 'invited',
          projects: 0,
          lastActive: '等待接受邀请',
          initials: payload.name.slice(0, 1)
        };
        this.data.members.push(member);
        return clone(member);
      }
      if (action === 'members.update') {
        const member = this.data.members.find(function (m) { return m.id === payload.id; });
        if (!member) throw new ApiError('未找到该成员。', 'MEMBER_NOT_FOUND', false, 404);
        Object.assign(member, payload.patch || {});
        return clone(member);
      }
      if (action === 'knowledge.subscribe') {
        const card = this.data.knowledge.find(function (k) { return k.id === payload.id; });
        if (!card) throw new ApiError('未找到该知识卡片。', 'KNOWLEDGE_NOT_FOUND', false, 404);
        card.subscribed = !!payload.subscribed;
        return clone(card);
      }
      throw new ApiError('未定义的变更操作：' + action, 'UNKNOWN_MUTATION', false);
    }
  }

  window.KanshanWorkbenchApiError = ApiError;
  window.KanshanWorkbenchApi = new WorkbenchApi(window.KanshanWorkbenchData);
})();
