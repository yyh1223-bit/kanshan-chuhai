/* 知乎 OAuth 2.0 授权（Authorization Code）
 * ---------------------------------------------------------------------
 * 两套凭证别混：
 *   ZHIHU_ACCESS_SECRET  应用身份 → 站内检索 / 热榜 / 直答
 *   ZHIHU_OAUTH_APP_ID + ZHIHU_OAUTH_APP_KEY  用户身份 → 代表用户读写
 * OAuth token 顶不了 Access Secret，反之亦然。
 * 五项用户数据要两者同时具备。
 *
 * 知乎错误常走 HTTP 200 + body.code / body.Code，不认业务码就会把失败当成功。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

const runtime = { fetch: null };
const stateOwner = new Map();
const sessions = new Map();

const INTERFACES = [
  { id: 'contents', name: '我的创作', endpoint: '/api/v1/user/contents', query: { ContentType: 'all', Offset: '0', Limit: '1', SortField: 'ts', SortOrder: 'desc' } },
  { id: 'followees', name: '我的关注', endpoint: '/api/v1/user/followees', query: { Offset: '0', Limit: '1' } },
  { id: 'favlists', name: '收藏夹', endpoint: '/api/v1/user/favlists', query: { Limit: '1' } },
  { id: 'favlist_contents', name: '收藏内容', endpoint: '/api/v1/user/favlist_contents', query: { Limit: '1' }, needsFavToken: true },
  { id: 'collections', name: '近期收藏', endpoint: '/api/v1/user/collections', query: { Limit: '1' } }
];

function cfg() {
  return config.zhihu.oauth || {};
}

function tokenFile() {
  return path.resolve(config.root, cfg().tokenFile || 'data/zhihu-oauth.json');
}

function currentFetch() {
  return runtime.fetch || fetch;
}

/* 知乎错误体：{"code":401,"data":"..."} 或 {"Code":20001,"Message":"..."} */
function zhihuError(body) {
  if (!body || typeof body !== 'object') return null;
  const raw = body.code !== undefined ? body.code : body.Code;
  const code = Number(raw);
  if (!Number.isFinite(code)) return null;
  if (code === 0 || code === 200 || code === 20000) return null;
  const detail = body.data || body.Data || body.message || body.Message || '';
  return { code: code, message: String(typeof detail === 'object' ? JSON.stringify(detail) : detail).slice(0, 300) };
}

function readToken() {
  try {
    const saved = JSON.parse(fs.readFileSync(tokenFile(), 'utf8'));
    return saved && saved.access_token ? saved : null;
  } catch (e) { return null; }
}

function writeToken(payload, user) {
  const now = Date.now();
  const expiresIn = Number(payload.expires_in) || 0;
  const saved = {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token || null,
    token_type: payload.token_type || 'Bearer',
    scope: payload.scope || null,
    expires_in: expiresIn,
    obtainedAt: now,
    expiresAt: expiresIn ? now + expiresIn * 1000 : null,
    user: user || null
  };
  const file = tokenFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(saved, null, 2), { mode: 0o600 });
  return saved;
}

function clearToken() {
  try { fs.unlinkSync(tokenFile()); } catch (e) { /* 本来就没有 */ }
}

function remaining(saved) {
  if (!saved || !saved.expiresAt) return null;
  return Math.max(0, Math.round((saved.expiresAt - Date.now()) / 1000));
}

async function postForm(payload) {
  const url = cfg().tokenURL || 'https://openapi.zhihu.com/access_token';
  const body = new URLSearchParams(payload).toString();
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 20000);
  try {
    const res = await currentFetch()(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body,
      signal: controller.signal
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* 非 JSON */ }
    if (!res.ok) throw new Error('token 接口 HTTP ' + res.status + '：' + text.slice(0, 160));
    if (!data) throw new Error('token 接口返回非 JSON：' + text.slice(0, 160));
    const err = zhihuError(data);
    if (err) throw new Error('知乎拒绝（code ' + err.code + '）：' + err.message);
    if (!data.access_token) throw new Error('未返回 access_token：' + text.slice(0, 160));
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function getUser(token) {
  const url = cfg().userURL || 'https://openapi.zhihu.com/user';
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 15000);
  try {
    const res = await currentFetch()(url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: controller.signal });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* 非 JSON */ }
    if (!res.ok) throw new Error('用户接口 HTTP ' + res.status);
    if (!data) throw new Error('用户接口返回非 JSON');
    const err = zhihuError(data);
    if (err) throw new Error('用户接口拒绝：' + err.message);
    const row = data.data && typeof data.data === 'object' ? data.data : data;
    return {
      id: String(row.id || row.uid || row.url_token || ''),
      name: String(row.name || row.nickname || ''),
      avatar: String(row.avatar_url || row.avatar || ''),
      headline: String(row.headline || '')
    };
  } finally {
    clearTimeout(timer);
  }
}

function sessionOf(req, res) {
  const headerId = readHeaderSession(req);
  const urlId = readUrlSession(req);
  const cookieId = readCookie(req);
  let id = headerId || urlId || cookieId;
  let current = id ? sessions.get(id) : null;
  if (!current) {
    id = headerId || urlId || crypto.randomBytes(24).toString('base64url');
    current = { id: id, state: null, token: null, expiresAt: null, profile: null, stateVerified: null, error: null };
    sessions.set(id, current);
    if (!headerId && res && !res.headersSent) {
      try {
        res.setHeader('Set-Cookie', 'zhihu_oauth_session=' + id + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800');
      } catch (e) { /* 已发送 */ }
    }
  }
  return current;
}

function readHeaderSession(req) {
  const raw = req.headers['x-kanshan-session'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && /^[A-Za-z0-9_-]{16,64}$/.test(String(value).trim()) ? String(value).trim() : null;
}

function readUrlSession(req) {
  try {
    const parsed = new URL(req.url, 'http://127.0.0.1');
    const value = (parsed.searchParams.get('session') || '').trim();
    return /^[A-Za-z0-9_-]{16,64}$/.test(value) ? value : null;
  } catch (e) { return null; }
}

function readCookie(req) {
  const raw = String(req.headers.cookie || '').split(';').map(function (part) { return part.trim(); }).find(function (part) { return part.startsWith('zhihu_oauth_session='); });
  if (!raw) return null;
  const value = decodeURIComponent(raw.slice(raw.indexOf('=') + 1));
  return /^[A-Za-z0-9_-]{16,64}$/.test(value) ? value : null;
}

function configured() {
  const current = cfg();
  return Boolean(current.appId && current.appKey && current.redirectUri);
}

function missingFields() {
  const current = cfg();
  return [
    ['ZHIHU_OAUTH_APP_ID', current.appId],
    ['ZHIHU_OAUTH_APP_KEY', current.appKey],
    ['ZHIHU_OAUTH_REDIRECT_URI', current.redirectUri]
  ].filter(function (item) { return !item[1]; }).map(function (item) { return item[0]; });
}

function cfgReady(res) {
  if (configured()) return true;
  const hint = missingFields().join('、');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end('<meta charset="utf-8"><title>知乎登录未配置</title>' +
    '<body style="font:16px/1.8 -apple-system,sans-serif;padding:40px;max-width:680px">' +
    '<h2>知乎登录还没配置好</h2>' +
    '<p>缺少：<code>' + hint + '</code></p>' +
    '<p>在 <code>workbench/.env</code> 里补上这三项后重启服务。不要把真实值写进仓库。</p>' +
    '<p><code>ZHIHU_OAUTH_REDIRECT_URI</code> 必须与知乎开放平台登记的地址完全一致，否则授权页会报 Invalid Redirect URI。知乎通常要求公网 HTTPS 回调。</p>' +
    '<p>这套是用户身份，不能代替 <code>ZHIHU_ACCESS_SECRET</code>。</p>' +
    '<p><a href="/workbench.html#settings">回到工作台</a></p></body>');
  return false;
}

function start(req, res) {
  if (!cfgReady(res)) return;
  const current = sessionOf(req, res);
  const oauth = cfg();
  current.state = crypto.randomBytes(24).toString('base64url');
  current.error = null;
  stateOwner.set(current.state, current.id);
  const url = new URL(oauth.authorizeURL || 'https://openapi.zhihu.com/authorize');
  url.searchParams.set('redirect_uri', oauth.redirectUri);
  url.searchParams.set('app_id', oauth.appId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('state', current.state);
  res.writeHead(302, { Location: url.toString(), 'Cache-Control': 'no-store' });
  res.end();
}

async function callback(req, res, query) {
  const returnedState = query.get('state');
  const byState = returnedState ? sessions.get(stateOwner.get(returnedState)) : null;
  const current = byState || sessionOf(req, res);
  const code = query.get('authorization_code') || query.get('code');
  const oauth = cfg();

  if (!code) {
    if (returnedState) stateOwner.delete(returnedState);
    current.error = { code: 'CODE_MISSING', message: '回调缺少 authorization_code' };
    return redirectBack(res, 'error');
  }
  if (returnedState && current.state && returnedState !== current.state) {
    stateOwner.delete(returnedState);
    current.error = { code: 'STATE_MISMATCH', message: 'state 校验失败' };
    return redirectBack(res, 'error');
  }

  try {
    const payload = await postForm({
      app_id: oauth.appId,
      app_key: oauth.appKey,
      grant_type: 'authorization_code',
      redirect_uri: oauth.redirectUri,
      code: code
    });
    let profile = null;
    try { profile = await getUser(payload.access_token); } catch (e) { profile = { error: e.message }; }
    current.token = payload.access_token;
    current.expiresAt = Number(payload.expires_in) ? Date.now() + Number(payload.expires_in) * 1000 : null;
    current.stateVerified = Boolean(returnedState);
    current.state = null;
    current.error = null;
    current.profile = profile;
    if (returnedState) stateOwner.delete(returnedState);
    writeToken(payload, profile);
    return redirectBack(res, 'ok');
  } catch (error) {
    current.error = { code: 'TOKEN_FAILED', message: error.message };
    if (returnedState) stateOwner.delete(returnedState);
    return redirectBack(res, 'error');
  }
}

function redirectBack(res, status) {
  res.writeHead(302, { Location: '/workbench.html?zhihu_oauth=' + status + '#settings', 'Cache-Control': 'no-store' });
  res.end();
}

async function status(req, res) {
  const current = sessionOf(req, res);
  const saved = readToken();
  const left = remaining(saved);
  const oauth = cfg();
  if (!current.token && saved && (left === null || left > 0)) {
    current.token = saved.access_token;
    current.expiresAt = saved.expiresAt;
    current.profile = saved.user || null;
  }
  if (current.expiresAt && current.expiresAt <= Date.now()) {
    current.token = null;
    current.error = { code: 'TOKEN_EXPIRED', message: '授权已过期，请重新登录。' };
  }
  return {
    configured: configured(),
    missing: missingFields(),
    callbackConfigured: Boolean(oauth.redirectUri),
    authorized: Boolean(current.token),
    appId: oauth.appId || null,
    redirectUri: oauth.redirectUri || null,
    profile: current.profile,
    stateVerified: current.stateVerified,
    expiresInSec: current.token ? left : null,
    error: current.error,
    interfaces: INTERFACES.map(function (item) { return { id: item.id, name: item.name, endpoint: item.endpoint }; }),
    accessSecretConfigured: Boolean(config.zhihu.accessSecret)
  };
}

async function runAll(req, res) {
  const current = sessionOf(req, res);
  if (!current.token) {
    const saved = readToken();
    if (saved && saved.access_token && (!saved.expiresAt || saved.expiresAt > Date.now())) current.token = saved.access_token;
  }
  if (!current.token) {
    return { ok: false, code: 'LOGIN_REQUIRED', results: INTERFACES.map(function (item) { return { id: item.id, name: item.name, status: 'error', item: null, message: '请先完成知乎授权' }; }) };
  }
  const secret = config.zhihu.accessSecret;
  if (!secret) {
    return { ok: false, code: 'ACCESS_SECRET_MISSING', results: INTERFACES.map(function (item) { return { id: item.id, name: item.name, status: 'error', item: null, message: '缺少开放平台 Access Secret。用户 token 不能代替它。' }; }) };
  }

  const results = [];
  let favToken = null;
  for (const def of INTERFACES) {
    if (def.needsFavToken && !favToken) {
      results.push({ id: def.id, name: def.name, status: 'empty', item: null, message: '账号没有可用于测试的收藏夹。' });
      continue;
    }
    const query = Object.assign({}, def.query);
    if (def.needsFavToken) query.FavlistUrlToken = String(favToken);
    const url = 'https://developer.zhihu.com' + def.endpoint + '?' + new URLSearchParams(query).toString();
    try {
      const controller = new AbortController();
      const timer = setTimeout(function () { controller.abort(); }, 20000);
      let payload;
      try {
        const response = await currentFetch()(url, {
          headers: {
            Authorization: 'Bearer ' + secret,
            'X-OAuth-Token': current.token,
            'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
            Accept: 'application/json'
          },
          signal: controller.signal
        });
        const text = await response.text();
        try { payload = JSON.parse(text); } catch (e) { throw new Error('返回非 JSON：' + text.slice(0, 120)); }
        if (!response.ok) throw new Error('HTTP ' + response.status);
      } finally {
        clearTimeout(timer);
      }
      const err = zhihuError(payload);
      if (err) throw new Error(err.message);
      const items = payload && payload.Data && Array.isArray(payload.Data.Items) ? payload.Data.Items : [];
      const item = items[0] || null;
      if (def.id === 'favlists' && item && item.UrlToken) favToken = item.UrlToken;
      results.push({ id: def.id, name: def.name, status: item ? 'success' : 'empty', item: item, message: item ? null : '接口成功但没有数据。' });
    } catch (error) {
      results.push({ id: def.id, name: def.name, status: 'error', item: null, message: error.message });
    }
  }
  return { ok: true, results: results };
}

function logout(req, res) {
  const current = sessionOf(req, res);
  current.token = null;
  current.expiresAt = null;
  current.profile = null;
  current.state = null;
  current.error = null;
  clearToken();
  return { authorized: false };
}

module.exports = {
  runtime: runtime,
  configured: configured,
  missingFields: missingFields,
  zhihuError: zhihuError,
  start: start,
  callback: callback,
  status: status,
  runAll: runAll,
  logout: logout,
  INTERFACES: INTERFACES
};
