/* HTML 注入层：在服务端托管原始页面时，追加新功能的脚本引用
 * ---------------------------------------------------------------------
 * 原始 UI 文件（index.html / answer.html / workbench.html）保持一个字节都不改，
 * 新功能通过注入 <script> 生效，只追加脚本、不动任何既有标签/样式/文案。
 *
 * KANSHAN_ENHANCE=off 可完全关闭注入，此时托管的就是最初的静态演示包。
 */
const fs = require('fs');
const path = require('path');

const ENABLED = String(process.env.KANSHAN_ENHANCE || 'on').toLowerCase() !== 'off';
const SKILLS_ANCHOR = '<script src="kanshan/skills.js"></script>';
const WORKBENCH_ANCHOR = '<script src="kanshan/workbench.js"></script>';
const BEFORE_SKILLS = [
  '<script src="kanshan/transport.js"></script>',
  '<script src="kanshan/enhance.js"></script>'
].join('\n  ');

function inject(page, html) {
  if (page === 'index.html' || page === 'workbench.html') {
    if (html.indexOf(SKILLS_ANCHOR) >= 0) {
      html = html.replace(SKILLS_ANCHOR, BEFORE_SKILLS + '\n  ' + SKILLS_ANCHOR);
    }
  }
  if (page === 'workbench.html' && html.indexOf(WORKBENCH_ANCHOR) >= 0) {
    // workbench-connect 只在 ?live=1 时切换数据层；workbench-live 把「运行工作流」
    // 接到真实的服务端执行器。两者都只做运行时接管，不改动原文件。
    html = html.replace(WORKBENCH_ANCHOR, '<script src="kanshan/workbench-connect.js"></script>\n  <script src="kanshan/workbench-live.js"></script>\n  ' + WORKBENCH_ANCHOR);
  }
  if (page === 'answer.html' && html.indexOf('</body>') >= 0) {
    html = html.replace('</body>', '<script src="kanshan/transport.js"></script>\n<script src="kanshan/answer-connect.js"></script>\n</body>');
  }
  if ((page === 'index.html' || page === 'workbench.html') && html.indexOf('</body>') >= 0) {
    // 全站内容翻译开关：只在展示层替换文本，原文保留在页面里，可随时切回
    html = html.replace('</body>', '<script src="kanshan/translate-toggle.js"></script>\n</body>');
  }
  return html;
}

function serve(root, urlPath, res) {
  if (!ENABLED) return false;
  if (!/\.html?$/i.test(urlPath)) return false;
  const file = path.join(root, path.normalize(urlPath));
  if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return false;

  const page = path.basename(file);
  let html;
  try { html = fs.readFileSync(file, 'utf8'); } catch (e) { return false; }
  let out = inject(page, html);
  if (page === 'workbench.html' && fs.existsSync(path.join(root, 'daily-brief/dist/index.html'))) {
    out = out.replace('</head>', '<meta name="kanshan-daily-brief" content="/daily-brief/">\n</head>');
  }
  const buffer = Buffer.from(out, 'utf8');
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': buffer.length,
    'Cache-Control': 'no-cache',
    'X-Kanshan-Enhance': '1'
  });
  res.end(buffer);
  return true;
}

module.exports = { serve: serve, inject: inject, enabled: ENABLED };
