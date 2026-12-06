#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1 || ! node -e "require('node:sqlite')" >/dev/null 2>&1; then
  echo "请安装 Node.js 24 LTS，再重新打开终端。https://nodejs.org/en/download"
  exit 1
fi

export HOST=127.0.0.1
export PORT=4173
export KANSHAN_OPEN_BROWSER=1

echo "正在启动看山出海演示。请保持这个窗口打开。"
echo "工作台 http://localhost:4173/workbench.html#radar"
exec node server/index.js
