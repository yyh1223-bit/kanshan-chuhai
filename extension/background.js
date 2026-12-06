const zhihuOrigins = new Set(['https://www.zhihu.com', 'https://zhihu.com']);
const hostScripts = chrome.runtime.getManifest().content_scripts[0].js;

async function updatePanel(tab) {
  if (tab.id === undefined) return;

  const enabled = Boolean(tab.url && zhihuOrigins.has(new URL(tab.url).origin));
  try {
    await chrome.sidePanel.setOptions({ tabId: tab.id, path: 'sidepanel.html', enabled });
  } catch (error) {
    console.warn('无法设置日报侧栏', error.message);
  }
}

async function showPet(tab, restore) {
  if (tab.id === undefined || !tab.url || !zhihuOrigins.has(new URL(tab.url).origin)) return;
  const target = { tabId: tab.id };
  try {
    const [{ result: mounted }] = await chrome.scripting.executeScript({
      target,
      func: open => {
        const restore = globalThis.restoreKanshanPet;
        return typeof restore === 'function' && (!open || restore());
      },
      args: [restore]
    });
    if (!mounted) {
      await chrome.scripting.executeScript({ target, files: hostScripts });
      if (restore) {
        await chrome.scripting.executeScript({ target, func: () => globalThis.restoreKanshanPet?.() });
      }
    }
    await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch (error) {
    if (!restore) return;
    console.warn('无法在知乎页面显示小刘看山', error.message);
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' }).catch(() => {});
  }
}

async function initialize() {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(tab => Promise.all([updatePanel(tab), showPet(tab, false)])));
}

chrome.runtime.onInstalled.addListener(initialize);
chrome.runtime.onStartup.addListener(initialize);
chrome.action.onClicked.addListener(tab => showPet(tab, true));
chrome.tabs.onUpdated.addListener((_tabId, change, tab) => {
  if (change.url || change.status === 'complete') updatePanel(tab);
});

/* 线上服务地址。本地调试时把这两行改回 http://127.0.0.1:4173 。 */
const localServer = 'https://kanshan.rgsga.xyz';
const workbenchServer = 'https://kanshan.rgsga.xyz';

function waitForWorkbench(tabId) {
  return new Promise((resolve, reject) => {
    function finish(error) {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      if (error) reject(error);
      else resolve();
    }
    function onUpdated(id, change) {
      if (id === tabId && change.status === 'complete') finish();
    }
    function onRemoved(id) {
      if (id === tabId) finish(new Error('工作台标签页已关闭。'));
    }
    const timer = setTimeout(() => finish(new Error('工作台加载超时，请重试。')), 12000);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
    chrome.tabs.get(tabId).then(tab => {
      if (tab.status === 'complete') finish();
    }, finish);
  });
}

async function openWorkbench(message) {
  const url = new URL(message.url);
  if (url.origin !== workbenchServer || url.pathname !== '/workbench.html') {
    throw new Error('工作台地址无效。');
  }
  let health;
  try { health = await fetch(workbenchServer + '/api/health', { signal: AbortSignal.timeout(3000) }); }
  catch { throw new Error('请先双击「启动看山日报.command」，再打开工作台。'); }
  if (!health.ok || health.headers.get('x-powered-by') !== 'kanshan-chuhai') {
    throw new Error('本地看山服务未就绪，请先启动看山日报。');
  }

  const report = message.report;
  if (report && (url.searchParams.get('result') !== report.id || !/^m_[a-z0-9]+$/i.test(report.id) ||
    report.status !== 'done' || !report.result)) throw new Error('这份报告还未准备好。');

  const tab = await chrome.tabs.create({ url: url.href });
  if (!report) return;

  await waitForWorkbench(tab.id);
  const [{ result: stored }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [url.href, report],
    func: (expectedUrl, report) => {
      if (location.href !== expectedUrl) return false;
      sessionStorage.setItem('kanshan.workbench.report:' + report.id, JSON.stringify(report));
      window.dispatchEvent(new Event('kanshan:workbench-report'));
      return true;
    }
  });
  if (!stored) throw new Error('报告未传到工作台，请重试。');
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type !== 'kanshan-open-workbench' || !zhihuOrigins.has(sender.origin) || sender.frameId !== 0) return;
  openWorkbench(message).then(() => reply({ ok: true }), error => reply({ error: error.message }));
  return true;
});

const apiRoutes = {
  GET: /^\/api\/(?:health|zhihu\/search|zhihu\/answerers|hot\/digest|pet|asks(?:\/[a-z0-9_-]+)?)$/i,
  POST: /^\/api\/(?:kanshan\/skills\/[a-z0-9_]+|hot\/refresh|pet\/interact|asks\/[a-z0-9_-]+\/answers)$/i,
  PATCH: /^\/api\/asks\/[a-z0-9_-]+$/i
};

async function readEvents(port, lastEventId, signal) {
  const headers = { Accept: 'text/event-stream' };
  if (/^\d+$/.test(lastEventId)) headers['Last-Event-ID'] = lastEventId;
  const response = await fetch(localServer + '/api/events', { headers, signal });
  if (!response.ok || !response.body) return;

  port.postMessage({ type: 'open' });
  let pending = '';
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    pending += chunk;
    let boundary;
    while ((boundary = pending.indexOf('\n\n')) !== -1) {
      const frame = pending.slice(0, boundary);
      pending = pending.slice(boundary + 2);
      const type = /^event: (.+)$/m.exec(frame)?.[1];
      const data = /^data: (.+)$/m.exec(frame)?.[1];
      const id = /^id: (\d+)$/m.exec(frame)?.[1];
      if (type && data) port.postMessage({ type, data, id });
    }
  }
}

chrome.runtime.onConnect.addListener(port => {
  if (!['kanshan-request', 'kanshan-events'].includes(port.name)) return;
  if (!zhihuOrigins.has(port.sender?.origin) || port.sender.frameId !== 0) {
    port.disconnect();
    return;
  }

  const controller = new AbortController();
  const { signal } = controller;
  port.onDisconnect.addListener(() => controller.abort());

  async function handle(message) {
    port.onMessage.removeListener(handle);
    if (port.name === 'kanshan-events') {
      try { await readEvents(port, message.lastEventId, signal); }
      catch { /* The page reconnects when the port closes. */ }
      finally { if (!signal.aborted) port.disconnect(); }
      return;
    }

    try {
      const url = new URL(message.path, localServer);
      if (url.origin !== localServer || !apiRoutes[message.method]?.test(url.pathname)) {
        port.postMessage({ error: '此接口不适用于知乎页面。' });
        return;
      }
      const response = await fetch(url, {
        method: message.method,
        headers: message.headers,
        body: message.body,
        signal,
        redirect: 'error',
        credentials: 'omit'
      });
      port.postMessage({ status: response.status, body: await response.text() });
    } catch {
      if (!signal.aborted) port.postMessage({ error: '无法连接本地看山服务，请先启动看山日报。' });
    }
  }
  port.onMessage.addListener(handle);
});
