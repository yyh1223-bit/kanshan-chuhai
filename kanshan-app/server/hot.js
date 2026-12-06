/* 热点推送管线
 * ---------------------------------------------------------------------
 * 定时（HOT_INTERVAL_MIN，默认 30 分钟）拉取 tradehot 情报：
 *   RSS/官方源 → 标准化 → 去重 → 热度打分 → 与已推送集合比对
 *   → 新条目写通知 + SSE 广播「hot」→ 前端面板收起时弹气泡、红点
 * 也可 POST /api/hot/refresh 手动触发，用于演示与联调。
 */
'use strict';

const config = require('./config');
const tradehot = require('./tradehot');
const store = require('./store');
const sse = require('./sse');

let timer = null;
let lastRun = null;
let running = false;

function toPush(item) {
  return {
    id: item.id,
    tag: item.source_tier === 'platform' ? '平台政策' : item.source_tier === 'official' ? '官方公告' : '行业情报',
    title: item.title,
    summary: item.summary,
    heat: item.heat,
    risk: item.risk,
    market: item.market,
    source: item.source,
    dataMode: item.data_mode || 'sample',
    url: item.url,
    skill: item.risk === 'high' ? 'policy' : 'hot',
    payload: { text: item.title, data: { type: item.risk === 'high' ? 'risk' : 'daily', market: item.market } }
  };
}

async function refresh(options) {
  const opts = options || {};
  if (running) return { skipped: true, reason: '上一次推送还在进行中' };
  running = true;
  const startedAt = Date.now();
  try {
    const { items, rssSources } = await tradehot.collect(!!opts.fetchRss);
    const seen = new Set(store.hot.seen || []);
    const candidates = items.filter(function (item) {
      return item.heat >= config.hot.minScore && !seen.has(item.id);
    });
    const pushed = candidates.slice(0, opts.force ? config.hot.pushTop * 2 : config.hot.pushTop).map(toPush);

    if (pushed.length) {
      store.markHotSeen(pushed.map(function (p) { return p.id; }), pushed);
      pushed.forEach(function (item) {
        store.addNotification({
          type: 'hot',
          title: (item.dataMode === 'sample' ? '样本 · ' : '') + item.tag + ' · ' + item.title,
          body: item.summary,
          meta: { heat: item.heat, source: item.source }
        });
      });
      sse.emit('hot', { items: pushed, at: Date.now() });
    }

    lastRun = {
      at: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      scanned: items.length,
      pushed: pushed.length,
      rssSources: rssSources,
      intervalMin: config.hot.intervalMin,
      minScore: config.hot.minScore
    };
    return lastRun;
  } finally {
    running = false;
  }
}

function start() {
  if (timer) return;
  const ms = Math.max(1, config.hot.intervalMin) * 60 * 1000;
  timer = setInterval(function () {
    refresh().catch(function (error) { console.warn('[hot] 定时推送失败：' + error.message); });
  }, ms);
  if (timer.unref) timer.unref();
  if (config.hot.onBoot) {
    setTimeout(function () {
      refresh({ force: true }).catch(function (error) { console.warn('[hot] 首次推送失败：' + error.message); });
    }, 1500).unref();
  }
}

function status() {
  return { lastRun: lastRun, intervalMin: config.hot.intervalMin, minScore: config.hot.minScore, clients: sse.size };
}

module.exports = { refresh: refresh, start: start, status: status, toPush: toPush };
