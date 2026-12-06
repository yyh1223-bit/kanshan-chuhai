/* 看山出海 · 运行时配置
 * 只读环境变量，零依赖解析项目根目录的 .env（存在时）。
 * 所有开关都有默认值：不配置任何变量也能启动，走「样本数据 + 本地确定性编排」。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  text.split(/\r?\n/).forEach(function (line) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eq = trimmed.indexOf('=');
    if (eq < 1) return;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  });
}

loadEnvFile(path.join(ROOT, '.env'));

function env(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function num(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const config = {
  root: ROOT,
  port: num('PORT', 4173),
  host: env('HOST', '127.0.0.1'),
  version: 'v1.0.0',

  /* AI 编排：任何 OpenAI 兼容网关都可以（DeepSeek / 通义 / 智谱 / Azure / 本地 vLLM） */
  ai: {
    baseURL: env('AI_BASE_URL', '').replace(/\/$/, ''),
    apiKey: env('AI_API_KEY', ''),
    model: env('AI_MODEL', ''),
    timeout: num('AI_TIMEOUT_MS', 45000),
    temperature: Number(env('AI_TEMPERATURE', 0.3))
  },

  /* 知乎内容接口：填了 ZHIHU_ACCESS_SECRET 走开放平台官方检索，填了 ZHIHU_SEARCH_URL 走自建网关，
   * 两者都没有就用内置样本语料（卡片会标注）。 */
  zhihu: {
    searchURL: env('ZHIHU_SEARCH_URL', ''),
    token: env('ZHIHU_ACCESS_TOKEN', ''),
    accessSecret: env('ZHIHU_ACCESS_SECRET', ''),
    timeout: num('ZHIHU_TIMEOUT_MS', 12000),
    /* 两次实时检索之间的最小间隔。实测连打 3 条会被拒，600ms 间隔才稳定；
     * 宁可多等 0.6 秒，也别让某一路检索静默失败（表现为结论数忽多忽少）。 */
    minInterval: num('ZHIHU_MIN_INTERVAL_MS', 600),
    appKey: env('ZHIHU_APP_KEY', ''),
    appSecret: env('ZHIHU_APP_SECRET', ''),
    /* 直答模型只接受开放平台文档中的三个值，默认快速回答。 */
    zhidaModel: env('ZHIHU_ZHIDA_MODEL', 'zhida-fast-1p5'),
    zhidaURL: env('ZHIHU_ZHIDA_URL', 'https://developer.zhihu.com/v1/chat/completions'),

    /* OAuth 2.0 是用户身份，不能代替上面的 Access Secret。
     * redirect_uri 没有默认值，必须和开放平台控制台登记的地址完全一致。 */
    oauth: {
      authorizeURL: env('ZHIHU_OAUTH_AUTHORIZE_URL', 'https://openapi.zhihu.com/authorize'),
      tokenURL: env('ZHIHU_OAUTH_TOKEN_URL', 'https://openapi.zhihu.com/access_token'),
      userURL: env('ZHIHU_OAUTH_USER_URL', 'https://openapi.zhihu.com/user'),
      appId: env('ZHIHU_OAUTH_APP_ID', env('ZHIHU_APP_ID', '')),
      appKey: env('ZHIHU_OAUTH_APP_KEY', env('ZHIHU_APP_KEY', '')),
      redirectUri: env('ZHIHU_OAUTH_REDIRECT_URI', ''),
      tokenFile: env('ZHIHU_OAUTH_TOKEN_FILE', 'data/zhihu-oauth.json')
    }
  },

  /* DeepSeek 实时搜索：关税 / 日历 / 汇率风险 / 竞争国 / 物流热点 五个知识库的实时源。
   * 走官方独立搜索接口 POST /v1/tools/search，与聊天模型解耦（不走工具调用，可控成本与并发）。
   * 不填 DS_API_KEY 时自动回退到内置参考库，功能不中断。 */
  ds: {
    baseURL: env('DS_API_BASE_URL', 'https://api.deepseek.com').replace(/\/$/, ''),
    apiKey: env('DS_API_KEY', env('AI_API_KEY', '')),
    searchPath: env('DS_SEARCH_PATH', '/v1/tools/search'),
    fetchPath: env('DS_FETCH_PATH', '/v1/tools/fetch'),
    timeout: num('DS_TIMEOUT_MS', 20000),
    count: Math.min(50, num('DS_RESULT_COUNT', 8)),
    qps: Math.min(5, num('DS_QPS', 4)),
    cacheTTL: num('DS_CACHE_TTL_MIN', 30) * 60000,
    maxPerRun: num('DS_MAX_QUERIES_PER_RUN', 12),
    autoLive: env('DS_AUTO_LIVE', 'true') !== 'false',
    minAuthority: Number(env('DS_MIN_AUTHORITY', -1))
  },

  /* tradehot 上游脚本（可选）：克隆后指向该目录即可复用官方 Python 管线 */
  tradehot: {
    vendorDir: path.resolve(ROOT, env('TRADEHOT_VENDOR_DIR', 'vendor/tradehot-skill')),
    rssEnabled: env('HOT_RSS_ENABLED', 'true') !== 'false',
    timeout: num('HOT_RSS_TIMEOUT_MS', 8000)
  },

  /* 热点推送管线 */
  hot: {
    intervalMin: num('HOT_INTERVAL_MIN', 30),
    pushTop: num('HOT_PUSH_TOP', 3),
    minScore: num('HOT_MIN_SCORE', 55),
    onBoot: env('HOT_ON_BOOT', 'true') !== 'false'
  },

  /* 成本护栏：会调用付费检索（知乎开放平台 / DeepSeek）的接口按 IP 限流。
   * 公网演示时用它替代「必须登录」——项目本身没有登录系统时，强制登录只会把功能锁死。 */
  rate: {
    limit: num('RATE_LIMIT_PER_WINDOW', 120),
    windowMs: num('RATE_LIMIT_WINDOW_MIN', 10) * 60000
  },

  store: {
    runtimeFile: env('RUNTIME_STORE', path.join(ROOT, 'data', 'runtime.json'))
  },

  /* 演示用：发出邀请后自动模拟回答的间隔（毫秒，0 关闭） */
  demoAutoAnswerMs: num('DEMO_AUTO_ANSWER_MS', 0),

  cors: env('CORS_ORIGIN', '*')
};

config.ai.enabled = Boolean(config.ai.baseURL && config.ai.apiKey && config.ai.model);
config.zhihu.live = Boolean(config.zhihu.searchURL || config.zhihu.accessSecret);
config.ds.enabled = Boolean(config.ds.apiKey);

module.exports = config;
