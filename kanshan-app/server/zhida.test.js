/* 直答与全网搜索的请求形状。使用假密钥和注入的 fetch，不访问知乎。 */
'use strict';

process.env.ZHIHU_ACCESS_SECRET = 'unit-test-secret';
process.env.ZHIHU_ZHIDA_MODEL = 'zhida-fast-1p5';

const zhida = require('./zhihu-zhida');
const zhihu = require('./zhihu');
const config = require('./config');
const ai = require('./ai');

let failed = 0;
function line(ok, label) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + label);
  if (!ok) failed += 1;
}

const globalURL = zhihu.contentSearchURL('global_search', { Query: '海水为什么咸' });
line(globalURL.origin + globalURL.pathname === 'https://developer.zhihu.com/api/v1/content/global_search', '全网搜索使用官方路径');
line(globalURL.searchParams.get('Query') === '海水为什么咸' && !globalURL.searchParams.has('Count'), '全网搜索只提交 Query');

const headers = zhihu.openPlatformHeaders('unit-test-secret');
line(headers.Authorization === 'Bearer unit-test-secret' && /^\d{10}$/.test(headers['X-Request-Timestamp']), '签名使用 Bearer 与秒级时间戳');
line(zhihu.officialFailure({ Code: 20001, Message: 'Authorization failed' }) === 'Authorization failed', 'HTTP 200 的业务错误码不算成功');

(async function main() {
  config.zhihu.accessSecret = '';
  const missing = await zhida.complete({ messages: [{ role: 'user', content: '你好' }] }, { fetch: async function () { throw new Error('不应发出请求'); } });
  line(missing.status === 'missing_credentials' && missing.reply === '', '缺少密钥时不返回样本回答');
  config.zhihu.accessSecret = 'unit-test-secret';

  const invalid = await zhida.complete({ model: 'guess-model', messages: [{ role: 'user', content: '你好' }] }, { fetch: async function () { throw new Error('不应发出请求'); } });
  line(invalid.status === 'invalid_model', '未记载的模型不会发出请求');

  let captured = null;
  const rejected = await zhida.complete({ messages: [{ role: 'user', content: '你好' }] }, { fetch: async function (url, init) {
    captured = { url: url, init: init };
    return { ok: true, text: async function () { return JSON.stringify({ code: 20001, message: 'Authorization failed' }); } };
  } });
  const body = JSON.parse(captured.init.body);
  line(captured.url === 'https://developer.zhihu.com/v1/chat/completions', '直答打到官方 chat/completions');
  line(body.model === 'zhida-fast-1p5' && body.stream === false && body.messages[0].content === '你好', '请求体包含 model、messages、stream');
  line(captured.init.headers.Authorization === 'Bearer unit-test-secret', '直答沿用 Access Secret');
  line(rejected.status === 'rejected' && rejected.reply === '', '业务拒绝不会当成回答');

  const ok = await zhida.complete({ model: 'zhida-agent', messages: [{ role: 'user', content: '只回答数字' }] }, { fetch: async function () {
    return { ok: true, text: async function () { return JSON.stringify({ choices: [{ message: { role: 'assistant', content: '10', reasoning_content: '加法' } }] }); } };
  } });
  line(ok.ok && ok.reply === '10' && ok.model === 'zhida-agent' && ok.reasoning === '加法', '非流式回答读 content');

  const plain = await ai.answerChat({ text: '解释为什么海水是咸的' });
  line(!process.env.AI_API_KEY || plain._meta.engine !== 'zhida', '没有 live=1 时不把通用对话改成直答');

  const previousFetch = global.fetch;
  global.fetch = async function () {
    return { ok: true, text: async function () { return JSON.stringify({ choices: [{ message: { content: '直答测试' } }] }); } };
  };
  const live = await ai.answerChat({
    text: '你好',
    context: { page: { url: 'http://127.0.0.1:4173/workbench.html?live=1#mentor' } }
  });
  global.fetch = previousFetch;
  line(live._meta.engine === 'zhida' && live.reply === '直答测试', '工作台 live=1 的问答走直答');

  console.log(failed ? '\n直答测试失败\n' : '\n直答测试通过\n');
  process.exitCode = failed ? 1 : 0;
})().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
