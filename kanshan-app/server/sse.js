/* 事件总线 + SSE 推送
 * 前端用 EventSource('/api/events') 订阅：技能步骤、回答回流、热点推送、工作台通知。
 * 断线重连由浏览器自动完成；服务端保留最近 50 条事件用于补发。
 */
'use strict';

class EventBus {
  constructor() {
    this.clients = new Set();
    this.history = [];
    this.seq = 0;
  }

  addClient(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(': connected\n\n');

    const client = { res: res, id: ++this.seq };
    this.clients.add(client);

    const lastEventId = Number(req.headers['last-event-id']);
    if (lastEventId) {
      this.history.filter(function (e) { return e.id > lastEventId; }).forEach(function (e) {
        res.write('id: ' + e.id + '\nevent: ' + e.type + '\ndata: ' + JSON.stringify(e.data) + '\n\n');
      });
    }

    const ping = setInterval(function () { res.write(': ping\n\n'); }, 25000);
    const cleanup = () => {
      clearInterval(ping);
      this.clients.delete(client);
    };
    req.on('close', cleanup);
    req.on('error', cleanup);
    return client;
  }

  /* 只发给某一个连接（例如新连接补发最近的热点） */
  send(client, type, data) {
    if (!client || !client.res) return;
    try {
      client.res.write('event: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n');
    } catch (e) { /* 连接已断开 */ }
  }

  emit(type, data) {
    const event = { id: ++this.seq, type: type, data: data, at: Date.now() };
    this.history.push(event);
    if (this.history.length > 50) this.history.shift();
    const frame = 'id: ' + event.id + '\nevent: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n';
    this.clients.forEach(function (client) {
      try { client.res.write(frame); } catch (e) { /* 客户端已断开，由 close 事件清理 */ }
    });
    return event;
  }

  get size() { return this.clients.size; }
}

module.exports = new EventBus();
