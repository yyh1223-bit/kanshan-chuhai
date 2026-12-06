/* 按 IP 的滑动窗口限流（内存实现，够单进程用）
 * ---------------------------------------------------------------------
 * 为什么需要：雷达/选品/情报简报会去调知乎开放平台和 DeepSeek，都是按次计费的。
 * 公网链接一旦发出去，没有这层护栏就等于把钱包挂在网上。
 *
 * 为什么不用「必须登录」：项目本身没有账号体系（Supabase 是可选），
 * 强制登录的结果不是更安全，而是所有匿名访客直接 503。
 */
'use strict';

const config = require('./config');

const buckets = new Map();

function clientKey(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = forwarded ? String(forwarded).split(',')[0] : (req.socket && req.socket.remoteAddress);
  return String(ip || 'unknown').trim();
}

/* scope 用来隔离不同接口的额度，避免一个接口把整份额度用光。
 * customLimit 为正数时覆盖默认额度：翻译这类「一页要发好几批、但服务端有缓存」的接口
 * 用一个更宽的桶，否则读一篇长文就会被自己的限流挡住。 */
function take(scope, req, customLimit) {
  const limit = customLimit > 0 ? customLimit : config.rate.limit;
  const windowMs = config.rate.windowMs;
  if (!limit || limit <= 0) return { allowed: true, limit: 0 };

  const key = scope + '|' + clientKey(req);
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || now > bucket.reset) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return { allowed: true, remaining: limit - 1, limit: limit };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((bucket.reset - now) / 1000)), limit: limit };
  }
  return { allowed: true, remaining: limit - bucket.count, limit: limit };
}

/* 定期清理过期桶，长跑实例不至于内存单调增长 */
const cleaner = setInterval(function () {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (now > bucket.reset) buckets.delete(key);
}, 60000);
if (cleaner.unref) cleaner.unref();

function status() {
  return { limit: config.rate.limit, windowMin: Math.round(config.rate.windowMs / 60000), buckets: buckets.size };
}

module.exports = { take, status, clientKey };
