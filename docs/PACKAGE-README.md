# 看山出海 · 最终交付包（2026-12-07）

知乎黑客松 S3「看山出海」的可运行交付包。**零依赖 Node 服务**，解压即跑，不需要 `npm install`。

## 包里有什么

```
kanshan-chuhai-20261207/
├── kanshan-app/                  ← 后端 + 全部前端页面（解压到服务器 C:\kanshan\kanshan-app）
│   ├── server/                   Node 服务（零依赖，含 DS 实时检索 / 知乎检索 / 风险管家 / 翻译）
│   ├── kanshan/                  前端脚本（刘看山悬浮窗、工作台、风险雷达、翻译开关）
│   ├── daily-brief/              出海日报（已有构建产物 dist/，无需再 build）
│   ├── data/                     运行时数据（首次启动自动生成 runtime.json）
│   ├── .env                      已按线上服务器配好的密钥与开关（明文，勿外传）
│   ├── start.bat                 本机/服务器前台启动
│   ├── start-daemon.bat          开机自启调用的后台启动（日志写 C:\kanshan\app.log）
│   └── install-autostart.ps1     安装开机自启计划任务（管理员 PowerShell 运行）
├── extension/                    ← 知乎插件（Chrome MV3，已指向 https://kanshan.rgsga.xyz）
├── screenshots/                  ← 10 张真机回归截图
├── materials/                    ← 产品定位与功能说明书.docx
├── README.md                     本文件
├── DEPLOY.md                     服务器部署与替换步骤（上传云端后照这个做）
└── HANDOVER.md                   功能清单、密钥说明与已知限制
```

## 一分钟跑起来（本机验证）

```bash
cd kanshan-app
node --experimental-sqlite server/index.js
```

> `--experimental-sqlite` 是给 Node 22.13 之前的版本用的（日报用 `node:sqlite`）。22.13 及以上可以不加，加了也无害。

要求 Node ≥ 22（日报用 `node:sqlite`）。Windows 也可以直接双击 `kanshan-app\start.bat`。

| 页面 | 地址 |
|---|---|
| 卖家端（刘看山悬浮窗） | http://127.0.0.1:4173/index.html?live=1 |
| 出海工作台 | http://127.0.0.1:4173/workbench.html?live=1 |
| 风险管家 | http://127.0.0.1:4173/workbench.html?live=1#risk |
| 出海日报 | http://127.0.0.1:4173/daily-brief/?embedded=1 |
| 回答者端 | http://127.0.0.1:4173/answer.html?ask=<邀请ID> |
| 刘看山小宠物 | http://127.0.0.1:4173/pet |
| 接口自检 | http://127.0.0.1:4173/api/health |

## 线上地址（隧道已常驻）

- https://kanshan.rgsga.xyz —— Cloudflare 隧道指向服务器 `localhost:4173`，cloudflared 已装成 Windows 服务并开机自启。
- 上传新代码 → 启动 Node → 该地址即从 502 变成 200。

## 评委体验路径（建议写进提交说明）

1. 打开 https://kanshan.rgsga.xyz/index.html?live=1 ，右下角出现刘看山悬浮窗；
2. 提问「宠物饮水机在美国要过什么认证」，看每条结论后面的来源身份标注；
3. 点「问当地人」生成邀请 → 复制 `answer.html?ask=...` 链接，用手机打开答题 → 卖家端实时回流；
4. 进「出海工作台」看风险雷达、关税与合规清单，以及一键发问的候选答主；
5. 安装 `extension/` 目录（chrome://extensions → 加载已解压的扩展程序），在知乎文章页看悬浮窗形态。

## ⚠️ 安全提醒

`.env` 里是**明文密钥**（DeepSeek、知乎 Access Secret / App Key、Kalodata、Gemini 中转）。只走私下渠道传，不要进公开仓库或公开网盘；提交结束后建议把这几个 key 轮换一遍。
