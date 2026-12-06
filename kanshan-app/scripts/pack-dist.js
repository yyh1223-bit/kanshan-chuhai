/* 完整项目分发包打包脚本
 * ---------------------------------------------------------------------
 * 把整个项目打成一份可直接发给别人的 zip，解压即跑：
 *   unzip kanshan-chuhai.zip && cd kanshan-chuhai && node server/index.js
 *
 *   node scripts/pack-dist.js
 *   node scripts/pack-dist.js --out 路径
 */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const PREFIX = 'kanshan-chuhai';

/* ---------- 排除项 ---------- */
const EXCLUDE_DIRS = ['.git', 'node_modules', '__MACOSX', '.vscode', '.idea'];
const EXCLUDE_FILES = ['.DS_Store', 'Thumbs.db'];

function shouldExclude(relPath, name, isDir) {
  if (EXCLUDE_DIRS.indexOf(name) >= 0) return true;
  if (EXCLUDE_FILES.indexOf(name) >= 0) return true;
  if (name.endsWith('.log')) return true;
  // 上游仓库的运行产物
  if (relPath.indexOf('vendor/tradehot-skill/examples/pipeline_') === 0) return true;
  if (relPath.indexOf('vendor/tradehot-skill/examples/generated_') === 0) return true;
  if (relPath.indexOf('__pycache__') >= 0) return true;
  if (relPath === 'vendor/tradehot-skill/.git') return true;
  return false;
}

function walk(dir, rel) {
  const out = [];
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  entries.forEach(function (entry) {
    const name = entry.name;
    const relPath = rel ? rel + '/' + name : name;
    const abs = path.join(dir, name);
    if (shouldExclude(relPath, name, entry.isDirectory())) return;
    if (entry.isDirectory()) {
      out.push.apply(out, walk(abs, relPath));
    } else if (entry.isFile()) {
      out.push({ abs: abs, rel: relPath, size: fs.statSync(abs).size });
    }
  });
  return out;
}

/* ---------- CRC32 ---------- */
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

/* ---------- zip 写入器（deflate 压缩） ---------- */
function buildZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;

  entries.forEach(function (entry) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const raw = entry.data;
    const deflated = zlib.deflateRawSync(raw, { level: 9 });
    // 压缩后反而更大时退回 store
    const useDeflate = deflated.length < raw.length;
    const dataBuf = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, dataBuf);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0x21, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(dataBuf.length, 20);
    cd.writeUInt32LE(raw.length, 24);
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

function main() {
  const outArg = process.argv.indexOf('--out');
  const outFile = outArg >= 0
    ? path.resolve(process.argv[outArg + 1])
    : path.join(ROOT, 'dist', 'kanshan-chuhai.zip');

  const files = walk(ROOT, '');
  const entries = files.map(function (f) {
    return { name: PREFIX + '/' + f.rel, data: fs.readFileSync(f.abs) };
  });

  const zip = buildZip(entries);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, zip);

  const totalRaw = files.reduce(function (s, f) { return s + f.size; }, 0);
  console.log('完整分发包已生成：');
  console.log('  ' + outFile);
  console.log('  ' + files.length + ' 个文件 · 原始 ' + (totalRaw / 1024 / 1024).toFixed(2) + ' MB → 压缩后 ' + (zip.length / 1024 / 1024).toFixed(2) + ' MB');
  console.log('  解压后：cd ' + PREFIX + ' && node server/index.js');
}

main();
