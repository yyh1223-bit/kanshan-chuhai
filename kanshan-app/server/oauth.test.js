/* 知乎用户登录：缺配置、授权地址、业务错误。不访问知乎，不写真实 token。 */
'use strict';

process.env.ZHIHU_OAUTH_APP_ID = '';
process.env.ZHIHU_OAUTH_APP_KEY = '';
process.env.ZHIHU_OAUTH_REDIRECT_URI = '';
process.env.ZHIHU_APP_ID = '';
process.env.ZHIHU_APP_KEY = '';

const fs = require('fs');
const os = require('os');
const path = require('path');
const config = require('./config');
const oauth = require('./oauth');

const tokenDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanshan-oauth-'));
config.zhihu.oauth.tokenFile = path.join(tokenDir, 'zhihu-oauth.json');

let failed = 0;
function line(ok, label) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + label);
  if (!ok) failed += 1;
}

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    headersSent: false,
    setHeader: function (name, value) { this.headers[name] = value; },
    writeHead: function (status, headers) { this.statusCode = status; Object.assign(this.headers, headers || {}); },
    end: function (body) { this.body = body || ''; this.headersSent = true; }
  };
}

function mockReq(url) {
  return { url: url || '/api/zhihu/oauth/start', headers: {} };
}

line(oauth.missingFields().join(',') === 'ZHIHU_OAUTH_APP_ID,ZHIHU_OAUTH_APP_KEY,ZHIHU_OAUTH_REDIRECT_URI', '三项都空时列出缺少的字段');
line(oauth.configured() === false, '缺回调地址时不算已配置');
line(oauth.zhihuError({ code: 0 }) === null && oauth.zhihuError({ code: 200 }) === null && oauth.zhihuError({ Code: 20000 }) === null, '0、200、20000 不算业务失败');
line(oauth.zhihuError({ code: 401, data: 'denied' }).message === 'denied', 'HTTP 200 的 code 401 是失败');
line(oauth.zhihuError({ Code: 20001, Message: 'Authorization failed' }).code === 20001, '大写 Code 同样视为失败');

const missingPage = mockRes();
oauth.start(mockReq(), missingPage);
line(missingPage.statusCode === 200 && missingPage.body.indexOf('ZHIHU_OAUTH_REDIRECT_URI') >= 0, '未配置时说明回调必须与控制台一致');

config.zhihu.oauth.appId = 'unit-oauth-app';
config.zhihu.oauth.appKey = 'unit-oauth-key';
config.zhihu.oauth.redirectUri = 'https://example.test/api/zhihu/oauth/callback';
line(oauth.configured() === true && oauth.missingFields().length === 0, '三项齐备才算已配置');

const started = mockRes();
oauth.start(mockReq(), started);
const location = started.headers.Location || '';
const authorize = new URL(location);
line(started.statusCode === 302 && authorize.origin + authorize.pathname === 'https://openapi.zhihu.com/authorize', '登录跳到官方授权页');
line(authorize.searchParams.get('app_id') === 'unit-oauth-app' && authorize.searchParams.get('response_type') === 'code', '授权请求带 app_id 和 code');
line(authorize.searchParams.get('redirect_uri') === 'https://example.test/api/zhihu/oauth/callback' && location.indexOf('unit-oauth-key') < 0, '回调原样带上，且不把 App Key 放进网址');

(async function main() {
  const secretBefore = config.zhihu.accessSecret;
  config.zhihu.accessSecret = '';
  let called = false;
  oauth.runtime.fetch = async function () { called = true; throw new Error('不应访问网络'); };
  const loggedOut = await oauth.runAll(mockReq(), mockRes());
  line(loggedOut.code === 'LOGIN_REQUIRED' && called === false, '没登录不会去读五项数据');

  const session = 'oauth_test_session_01';
  const req = mockReq('/api/zhihu/oauth/run-all');
  req.headers['x-kanshan-session'] = session;
  const callbackRes = mockRes();
  oauth.runtime.fetch = async function (url) {
    called = true;
    if (String(url).indexOf('access_token') >= 0) {
      return { ok: true, text: async function () { return JSON.stringify({ code: 401, data: 'bad code' }); } };
    }
    throw new Error('token 失败后不应再请求用户资料');
  };
  await oauth.callback(req, callbackRes, new URLSearchParams('code=abc'));
  line(callbackRes.statusCode === 302 && callbackRes.headers.Location.indexOf('zhihu_oauth=error') >= 0, '换 token 被拒绝时回到错误状态');
  line(!fs.existsSync(config.zhihu.oauth.tokenFile), '失败的授权不落盘 token');

  oauth.runtime.fetch = async function (url) {
    if (String(url).indexOf('access_token') >= 0) {
      return { ok: true, text: async function () { return JSON.stringify({ access_token: 'unit-user-token', expires_in: 3600, token_type: 'bearer' }); } };
    }
    return { ok: true, text: async function () { return JSON.stringify({ code: 200, data: { id: 'u1', name: '测试用户' } }); } };
  };
  const okRes = mockRes();
  await oauth.callback(req, okRes, new URLSearchParams('code=ok-code'));
  const view = await oauth.status(req, okRes);
  const dumped = JSON.stringify(view);
  line(okRes.headers.Location.indexOf('zhihu_oauth=ok') >= 0 && view.authorized === true && view.profile.name === '测试用户', '授权成功后状态可见');
  line(dumped.indexOf('unit-user-token') < 0 && dumped.indexOf('unit-oauth-key') < 0, '状态接口不回传 token 或 App Key');

  config.zhihu.accessSecret = '';
  const blocked = await oauth.runAll(req, mockRes());
  line(blocked.code === 'ACCESS_SECRET_MISSING', '只有用户 token 时不把五项数据当成成功');

  config.zhihu.accessSecret = 'unit-access-secret';
  let seenHeaders = null;
  oauth.runtime.fetch = async function (url, init) {
    seenHeaders = init.headers;
    return { ok: true, text: async function () { return JSON.stringify({ code: 401, data: 'scope denied' }); } };
  };
  const rejected = await oauth.runAll(req, mockRes());
  line(seenHeaders && seenHeaders.Authorization === 'Bearer unit-access-secret' && seenHeaders['X-OAuth-Token'] === 'unit-user-token', '五项数据同时带 Access Secret 和用户 token');
  line(rejected.ok === true && rejected.results.every(function (item) { return item.status === 'error' || item.status === 'empty'; }), '业务拒绝不会标成成功');
  line(rejected.results.some(function (item) { return item.message === 'scope denied'; }), '拒绝原因留在结果里');

  oauth.logout(req, mockRes());
  const after = await oauth.status(req, mockRes());
  line(after.authorized === false && !fs.existsSync(config.zhihu.oauth.tokenFile), '退出后清掉授权');
  config.zhihu.accessSecret = secretBefore;

  console.log(failed ? '\nOAuth 测试失败\n' : '\nOAuth 测试通过\n');
  process.exitCode = failed ? 1 : 0;
})().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
