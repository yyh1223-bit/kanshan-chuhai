(() => {
  const offline = '无法连接本地看山服务，请先启动看山日报。';

  async function send(path, options = {}) {
    const { method = 'GET', headers, body, signal } = options;
    signal?.throwIfAborted();

    return new Promise((resolve, reject) => {
      const port = chrome.runtime.connect({ name: 'kanshan-request' });
      const abort = () => {
        port.disconnect();
        reject(signal.reason);
      };
      signal?.addEventListener('abort', abort, { once: true });
      port.onDisconnect.addListener(() => {
        signal?.removeEventListener('abort', abort);
        reject(new Error(offline));
      });
      port.onMessage.addListener(reply => {
        signal?.removeEventListener('abort', abort);
        port.disconnect();
        if (reply.error) reject(new Error(reply.error));
        else resolve(new Response(reply.body, { status: reply.status }));
      });
      port.postMessage({ path, method, headers, body });
    });
  }

  function events() {
    const stream = new EventTarget();
    let lastEventId = '';
    let closed = false;
    addEventListener('pagehide', event => {
      if (!event.persisted) closed = true;
    });

    function connect() {
      if (closed) return;
      const port = chrome.runtime.connect({ name: 'kanshan-events' });
      port.onMessage.addListener(message => {
        if (message.id) lastEventId = message.id;
        stream.dispatchEvent(new MessageEvent(message.type, { data: message.data }));
      });
      port.onDisconnect.addListener(() => {
        if (closed) return;
        stream.dispatchEvent(new Event('error'));
        setTimeout(connect, 4000);
      });
      port.postMessage({ lastEventId });
    }

    connect();
    return stream;
  }

  window.KanshanHostTransport = { fetch: send, events };
})();
