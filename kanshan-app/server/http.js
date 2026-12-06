/* HTTP 小工具：JSON 响应、请求体解析、静态文件托管、统一错误。零依赖。 */
'use strict';

const fs = require('fs');
const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

class HttpError extends Error {
  constructor(status, code, message, retryable) {
    super(message || '请求失败');
    this.status = status || 500;
    this.code = code || 'INTERNAL_ERROR';
    this.retryable = retryable !== false;
  }
}

function json(res, status, payload, extraHeaders) {
  const body = JSON.stringify(payload);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  }, extraHeaders || {}));
  res.end(body);
}

function ok(res, data, meta) {
  json(res, 200, meta ? { data: data, meta: meta } : { data: data });
}

function fail(res, error) {
  const status = error && error.status ? error.status : 500;
  const code = error && error.code ? error.code : 'INTERNAL_ERROR';
  const retryable = error && error.retryable !== undefined ? error.retryable : status >= 500;
  json(res, status, { error: { code: code, message: error.message || '服务异常', retryable: retryable } });
}

function readBody(req, limit) {
  const max = limit || 8 * 1024 * 1024;
  return new Promise(function (resolve, reject) {
    let size = 0;
    const chunks = [];
    req.on('data', function (chunk) {
      size += chunk.length;
      if (size > max) {
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体过大', false));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', function () {
      if (!chunks.length) return resolve({});
      const raw = Buffer.concat(chunks).toString('utf8');
      try { resolve(JSON.parse(raw)); } catch (e) { reject(new HttpError(400, 'INVALID_JSON', '请求体不是合法 JSON', false)); }
    });
    req.on('error', reject);
  });
}

function readForm(req, limit) {
  return readBody(req, limit).catch(function () { return {}; });
}

function serveStatic(root, urlPath, res) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch (e) { decoded = urlPath; }
  const safe = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(root, safe);
  if (!file.startsWith(root)) {
    json(res, 403, { error: { code: 'FORBIDDEN', message: '非法路径', retryable: false } });
    return true;
  }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) return false;
  file = fs.realpathSync(file);
  const realRoot = fs.realpathSync(root);
  if (!file.startsWith(realRoot + path.sep) || file !== path.join(realRoot, safe)) return false;
  const ext = path.extname(file).toLowerCase();
  const stat = fs.statSync(file);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60'
  });
  fs.createReadStream(file).pipe(res);
  return true;
}

function noCacheHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS'
  };
}

module.exports = { MIME, HttpError, json, ok, fail, readBody, readForm, serveStatic, noCacheHeaders };
