'use strict';

const { HttpError, readBody } = require('./http');
const { clean } = require('./market-sources');

const cookieName = 'kanshan_market_session';
const signedOut = () => new HttpError(401, 'MARKET_LOGIN_REQUIRED', '请先登录研究工作台。', false);
const unavailable = () => new HttpError(503, 'MARKET_DATABASE_UNAVAILABLE', '研究数据库暂不可用，请确认 Supabase 配置和迁移。');

function createMarketAccount({
  url = process.env.SUPABASE_URL, key = process.env.SUPABASE_PUBLISHABLE_KEY,
  publicOrigin = process.env.MARKET_PUBLIC_ORIGIN, fetcher = fetch
} = {}) {
  let base;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password && parsed.href === parsed.origin + '/') base = parsed.origin;
  } catch (error) { /* no database configured */ }
  const configured = Boolean(base && key?.startsWith('sb_publishable_'));
  const secure = Boolean(publicOrigin?.startsWith('https://') || process.env.K_SERVICE);
  const reports = '/rest/v1/market_research_reports';

  function sessionToken(req) {
    return (req.headers.cookie || '').match(/(?:^|;\s*)kanshan_market_session=([A-Za-z0-9._-]+)/)?.[1];
  }

  function setSession(res, token, maxAge) {
    res.setHeader('Set-Cookie', cookieName + '=' + token + '; Path=/api/market; HttpOnly; SameSite=Strict; Max-Age=' +
      maxAge + (secure ? '; Secure' : ''));
  }

  async function upstream(resource, { token, body, method = 'GET', prefer } = {}) {
    if (!configured) throw unavailable();
    try {
      const headers = { apikey: key, Accept: 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      if (body) headers['Content-Type'] = 'application/json';
      if (prefer) headers.Prefer = prefer;
      return await fetcher(base + resource, { method, headers, redirect: 'error', signal: AbortSignal.timeout(8000),
        ...(body && { body: JSON.stringify(body) }) });
    } catch (error) { throw unavailable(); }
  }

  function verifyWriteOrigin(req) {
    const localOrigin = ['localhost', '127.0.0.1', '[::1]'].some((host) => {
      const requestHost = req.headers.host || '';
      return requestHost === host || requestHost.startsWith(host + ':');
    }) ? 'http://' + req.headers.host : null;
    const expected = publicOrigin || (!secure && localOrigin);
    if (!expected || req.headers.origin !== expected || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      throw new HttpError(403, 'MARKET_ORIGIN_FORBIDDEN', '请从工作台页面发起此操作。', false);
    }
  }

  async function user(req, optional = false) {
    const token = sessionToken(req);
    if (optional && (!configured || !token)) return null;
    if (!configured) throw unavailable();
    if (!token) throw signedOut();
    const response = await upstream('/auth/v1/user', { token });
    if (response.status === 401 || response.status === 403) {
      if (optional) return null;
      throw signedOut();
    }
    if (!response.ok) throw unavailable();
    const account = await response.json().catch(() => null);
    if (!account?.id) throw unavailable();
    return { token, email: account.email || '' };
  }

  async function status(req) {
    const account = await user(req, true);
    return { configured, email: account?.email || null };
  }

  async function signIn(req, res) {
    verifyWriteOrigin(req);
    const body = await readBody(req, 4096);
    const email = clean(body?.email, 254);
    const password = body?.password;
    if (!email.includes('@') || typeof password !== 'string' || password.length < 1 || password.length > 256) {
      throw new HttpError(400, 'MARKET_INVALID_LOGIN', '请输入测试账号的邮箱和密码。', false);
    }
    const response = await upstream('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
    if (response.status === 429) throw new HttpError(429, 'MARKET_LOGIN_RATE_LIMIT', '登录尝试过多，请稍后再试。');
    if ([400, 401, 403, 422].includes(response.status)) {
      throw new HttpError(401, 'MARKET_LOGIN_FAILED', '登录失败。请核对邮箱、密码和账号状态。', false);
    }
    if (!response.ok) throw unavailable();
    const session = await response.json().catch(() => null);
    if (!/^[\w.-]+$/.test(session?.access_token || '') || !Number.isInteger(session.expires_in) || session.expires_in <= 0) throw unavailable();
    setSession(res, session.access_token, Math.min(session.expires_in, 3600));
    return { configured, email: session.user?.email || email };
  }

  async function list(req) {
    const { token } = await user(req);
    const response = await upstream(reports + '?select=id,created_at,document&order=created_at.desc,id.desc&limit=20', { token });
    if (!response.ok) throw unavailable();
    const rows = await response.json().catch(() => null);
    if (!Array.isArray(rows)) throw unavailable();
    return { reports: rows };
  }

  async function remove(req) {
    verifyWriteOrigin(req);
    const { token } = await user(req);
    const id = (await readBody(req, 1024))?.id;
    if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
      throw new HttpError(400, 'MARKET_INVALID_REPORT', '研究报告编号无效。', false);
    }
    const response = await upstream(reports + '?id=eq.' + id, { method: 'DELETE', token, prefer: 'return=representation' });
    if (!response.ok) throw unavailable();
    const removed = await response.json().catch(() => null);
    if (!Array.isArray(removed)) throw unavailable();
    if (!removed.length) throw new HttpError(404, 'MARKET_REPORT_NOT_FOUND', '没有找到这份报告。', false);
    return { removed: true };
  }

  async function save(account, study) {
    const { input, report, costs } = study;
    const document = {
      product: input.product, market: input.market, platform: input.platform, budget: input.budget,
      verdict: report.verdict, basis: report.basis, fit: report.fit, costs,
      actions: report.actions, gaps: report.gaps,
      references: report.evidence.filter((item) => item.adapter === 'tradehot' && item.evidenceType === 'official_notice')
        .slice(0, 8).map((item) => ({ title: item.title, originalUrl: item.originalUrl }))
    };
    const response = await upstream(reports + '?select=id', { token: account.token, body: { document }, method: 'POST', prefer: 'return=representation' });
    if (!response.ok) throw unavailable();
    const rows = await response.json().catch(() => null);
    if (!rows?.[0]?.id) throw unavailable();
    return rows[0].id;
  }

  function signOut(req, res) {
    verifyWriteOrigin(req);
    setSession(res, '', 0);
    return { configured, email: null };
  }

  return { configured, status, signIn, signOut, user, list, remove, save, verifyWriteOrigin };
}

module.exports = { createMarketAccount };
