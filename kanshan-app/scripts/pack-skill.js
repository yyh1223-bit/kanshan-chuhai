/* 政策 Skill 打包脚本
 * ---------------------------------------------------------------------
 * 把 skills/tradehot-policy/ 连同它依赖的数据源打成一个可独立分发的 zip，
 * 让别人不装本项目、只拿这个包也能把政策查询 Skill 装进自己的 Agent。
 *
 *   node scripts/pack-skill.js            → dist/tradehot-policy-skill.zip
 *   node scripts/pack-skill.js --out 路径 → 指定输出
 *
 * 零第三方依赖：用 Node 内置 zlib 手工写 zip（store 模式，不压缩）。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');

/* ---- CRC32（zip 目录项需要） ---- */
const CRC_TABLE = (function () {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0 ^ (-1);
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ CRC_TABLE[(c ^ buf[i]) & 0xFF];
  return (c ^ (-1)) >>> 0;
}

/* ---- 极简 zip 写入器（store 模式） ---- */
function buildZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;

  entries.forEach(function (entry) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);            // version needed
    local.writeUInt16LE(0x0800, 6);        // flags: UTF-8 name
    local.writeUInt16LE(0, 8);             // method: store
    local.writeUInt16LE(0, 10);            // mod time
    local.writeUInt16LE(0x21, 12);         // mod date (1996-01-01)
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, dataBuf);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0x21, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(dataBuf.length, 20);
    cd.writeUInt32LE(dataBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);

    offset += local.length + nameBuf.length + dataBuf.length;
  });

  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([Buffer.concat(chunks), centralBuf, end]);
}

/* ---- 组装包内容 ---- */
function collect() {
  const entries = [];
  const skillDir = path.join(ROOT, 'skills', 'tradehot-policy');

  /* Skill 本体 */
  ['SKILL.md', 'manifest.json'].forEach(function (name) {
    const file = path.join(skillDir, name);
    if (!fs.existsSync(file)) return;
    entries.push({ name: 'tradehot-policy/' + name, data: fs.readFileSync(file) });
  });

  /* 依赖的数据源（放进包内 data/，路径改成包内相对路径） */
  const dataDir = path.join(ROOT, 'data', 'tradehot');
  ['items.json', 'tariff_reference.json', 'rss_sources.json', 'user_config.json', 'trade_calendar.json'].forEach(function (name) {
    const file = path.join(dataDir, name);
    if (!fs.existsSync(file)) return;
    entries.push({ name: 'tradehot-policy/data/' + name, data: fs.readFileSync(file) });
  });

  /* 归一化适配层：装了包但没装本项目时，也能读懂上游 schema */
  const adapterFile = path.join(ROOT, 'server', 'vendor-adapter.js');
  if (fs.existsSync(adapterFile)) {
    entries.push({ name: 'tradehot-policy/lib/vendor-adapter.js', data: fs.readFileSync(adapterFile) });
  }

  /* 安装说明 */
  entries.push({
    name: 'tradehot-policy/INSTALL.md',
    data: Buffer.from(INSTALL_MD, 'utf8')
  });

  return entries;
}

const INSTALL_MD = `# 安装 · 看山出海政策查询 Skill

本包包含：

- \`SKILL.md\`         Skill 说明与调用契约
- \`manifest.json\`    机器可读清单（入口、数据、端点、护栏）
- \`data/*.json\`      政策与关税参考库、情报条目、RSS 源、用户偏好、日历
- \`lib/vendor-adapter.js\`  上游 tradehot-skill schema 归一化适配层

## 方式一：装进 Agent 的 skills 目录

解压后把 \`tradehot-policy/\` 整个目录复制到目标 Agent 的 skills 目录，例如：

\`\`\`bash
# Codex
unzip tradehot-policy-skill.zip -d "\$HOME/.codex/skills"

# Hermes Agent
unzip tradehot-policy-skill.zip -d "\$HOME/.hermes/skills/business"

# 通用
unzip tradehot-policy-skill.zip -d ~/.agents/skills
\`\`\`

装完刷新会话即可用自然语言触发：

- 美国宠物用品关税和认证要求
- TikTok Shop 最近有什么新规
- 德国包装法怎么注册

## 方式二：作为本项目内置技能

本项目 \`skills/tradehot-policy/\` 与本包内容一致，服务启动后自动生效，
无需额外安装。看山面板 → 出海问答 → 政策查询。

## 方式三：只取数据，自己接

\`data/\` 下 5 个 JSON 可以直接拷进自己的系统。上游仓库
（https://github.com/chnjames/tradehot-skill）的 \`sources/*.json\` 字段结构与本包不同，
用 \`lib/vendor-adapter.js\` 的 \`normalizeUserConfig\` / \`normalizeTariff\` /
\`normalizeCalendar\` 归一化后再用。

## 边界

关税、认证、制裁、出口管制、平台处罚等高风险事项，必须以目的国海关税则与官方原文为准。
本 Skill 只做线索整理与参考，不做合规裁定。
`;

function main() {
  const outArg = process.argv.indexOf('--out');
  const outDir = path.join(ROOT, 'dist');
  const outFile = outArg >= 0 ? path.resolve(process.argv[outArg + 1]) : path.join(outDir, 'tradehot-policy-skill.zip');

  const entries = collect();
  if (!entries.length) {
    console.error('没有找到可打包的文件');
    process.exit(1);
  }

  const zip = buildZip(entries);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, zip);

  console.log('政策 Skill 已打包：');
  console.log('  ' + outFile);
  console.log('  ' + (zip.length / 1024).toFixed(1) + ' KB · ' + entries.length + ' 个文件');
  entries.forEach(function (e) { console.log('   - ' + e.name + ' (' + e.data.length + ' B)'); });
}

main();
