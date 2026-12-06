# 看山 · 出海问答 —— 交付入口

**这是什么**：知乎「看山」悬浮窗里的「出海问答」模式。有专业的人讲，有当地的人证。
卖家做调研 → 每条结论标明谁说的 → 缺印证的一键问当地人或专业的人 → 回答实时回流、结论状态更新 → 发回知乎、沉淀成知识卡片。

**零依赖**：不需要 `npm install`，不需要 Python（Python 只在调用上游官方报告模板时可选）。

---

## 一、30 秒跑起来

```bash
# 方式 A：直接起服务（Windows / macOS / Linux 通用）
node server/index.js

# 方式 B：Windows 双击
start.bat

# 方式 C：macOS / Linux
./start.sh

# 方式 D：Docker
docker build -t kanshan-chuhai . && docker run -p 4173:4173 kanshan-chuhai
```

启动后打开：

| 页面 | 地址 | 说明 |
|---|---|---|
| 卖家端 | http://localhost:4173/ | 右下角「看山」悬浮窗 → 切到「出海问答」模式 |
| 工作台 | http://localhost:4173/workbench.html | 桌面管理工作台（加 `?live=1` 读真实接口） |
| 回答者端 | http://localhost:4173/answer.html | 收到邀请的人用的手机页（`?ask=<邀请ID>`） |
| 小宠物 | http://localhost:4173/pet | 刘看山，喂食 / 摸头 / 巡情报，状态持久化 |
| 接口自检 | http://localhost:4173/api/health | 返回全部子系统的实时状态 |

验收（另开一个终端）：

```bash
node server/selftest.js      # 端到端自检，覆盖 20+ 项
```

---

## 二、给别人访问

### 方式 A：局域网共享（同一 Wi-Fi）

服务默认监听 `0.0.0.0:4173`，别人用你的内网 IP 访问：

```bash
# 查内网 IP
ipconfig          # Windows
ifconfig | grep inet   # macOS / Linux
```

把 `http://<你的内网IP>:4173/` 发给对方即可，无需任何额外配置。

### 方式 B：公网部署

```bash
# 1. 传到服务器
scp -r . user@server:/opt/kanshan-chuhai

# 2. 启动
cd /opt/kanshan-chuhai && node server/index.js

# 3. Nginx 反代（注意关闭 SSE 缓冲，否则实时推送会卡住）
```

```nginx
server {
    listen 80;
    server_name your-domain.com;
    location / {
        proxy_pass http://127.0.0.1:4173;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection '';
        proxy_buffering off;          # SSE 必需
        proxy_read_timeout 300s;
        proxy_set_header Host $host;
    }
}
```

### 方式 C：WorkBuddy 一键发布

用 WorkBuddy 的「发布为应用」能力，把本目录作为单端口 HTTP 服务发布，直接拿到可分享的在线链接。

> 注意：上一轮发布过的链接 `https://kanshan-chuhai.app.workbuddy.host/?sharecode=WFGBFEUM36`
> 目前还是**第一轮的旧版本**，缺本轮新增的工作流执行器、上游整合、RSS 实时源与政策 Skill 分发包。
> 重新发布即可覆盖同一个应用、链接保持不变。

### 方式 D：拿分发包直接给别人

`dist/kanshan-chuhai.zip`（105 个文件 / 1.12 MB）解压即跑，无需 npm install：

```bash
unzip kanshan-chuhai.zip
cd kanshan-chuhai
node server/index.js
```

对方打开 http://localhost:4173/ 即可用全部功能。

---

## 三、配置（可选，不配也能跑）

复制 `.env.example` 为 `.env`，按需填写：

```bash
cp .env.example .env        # Windows: copy .env.example .env
```

| 变量 | 作用 | 不配的后果 |
|---|---|---|
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | 接入任意 OpenAI 兼容网关（DeepSeek / 通义 / 智谱 / vLLM） | 走确定性编排器，措辞固定但数据真实 |
| `ZHIHU_SEARCH_URL` / `ZHIHU_ACCESS_TOKEN` | 接入知乎开放平台或自建检索服务 | 用内置样本语料，卡片会标注「示例」 |
| `PORT` / `HOST` | 端口与监听地址 | `4173` / `0.0.0.0` |
| `CORS_ORIGIN` | 允许的跨域来源 | `*` |
| `HOT_INTERVAL_MIN` / `HOT_MIN_SCORE` | 热点推送频率与热度阈值 | `30` 分钟 / `55` |
| `TRADEHOT_VENDOR_DIR` | 上游仓库目录 | `vendor/tradehot-skill`（已内置） |
| `DS_API_KEY` | DeepSeek 实时搜索（关税/日历/汇率/竞争国/物流五库的实时源） | 回退内置参考库，报告仍可用 |
| `KANSHAN_ENHANCE` | `off` 关闭服务端注入 | `on`（注入只追加脚本，不动原有界面） |

---

## 四、目录结构

```
index.html              卖家端演示页 + 开发调试面板
answer.html             回答者端（手机网页）
workbench.html          桌面工作台
pet.html                刘看山小宠物
server/                 零依赖 Node 后端（23 个文件）
  index.js              单端口服务：静态托管 + 全部接口 + SSE
  ai.js                 AI 调用编排：意图路由 → 证据检索 → 提示词 → LLM → 结构校验 → 降级
  compose.js            确定性编排器（AI 不可用时的降级路径）
  workflow.js           AI 工作流服务端执行器
  tradehot.js           9 类情报报告管线 + RSS/JSON 源
  vendor-adapter.js     上游 tradehot-skill schema 归一化适配层
  ds-search.js          DeepSeek 搜索/抓取客户端：鉴权、限流、缓存、错误归一化
  tradehot-live.js      五个知识库的实时检索：检索式模板、日期抽取、风险分级
  zhihu.js              知乎检索：实时接口 / 样本语料双模式
  hot.js                热点推送调度
  pet.js                刘看山状态机
  store.js              运行时状态（落盘 data/runtime.json）
  sse.js                事件总线（支持 Last-Event-ID 补发）
  inject.js             服务端 HTML 注入层
  selftest.js           端到端自检
kanshan/                前端（原生 JS，11 个新增文件 + 原始 11 个文件）
skills/tradehot-policy/ 政策查询 Skill（SKILL.md + manifest.json）
data/tradehot/          情报数据源（关税、日历、条目、RSS、偏好）
vendor/tradehot-skill/  上游开源仓库（已内置，schema 经适配层归一化）
scripts/pack-skill.js   政策 Skill 打包脚本
scripts/live-check.js   五库实时检索自检（检索式 / 日期解析 / 真实调用）
dist/                   打包产物
```

---

## 五、原始界面没有被改动

`index.html`、`answer.html`、`workbench.html`、`kanshan/styles.js`、`kanshan/shell.js`、
`kanshan/cards.js`、`kanshan/cards-trust.js`、`kanshan/skills.js`、`kanshan/demo.js`
以及工作台相关文件保持原样——**一行样式、一个标签都没动**。

新功能全部以「新增文件 + 服务端注入」的方式追加：

| 做法 | 对原有界面的影响 |
|---|---|
| 新增 `server/`、`kanshan/transport.js`、`kanshan/enhance.js`、`kanshan/skills-extra.js`、`kanshan/answer-connect.js`、`kanshan/workbench-connect.js`、`pet.html` | 无（不加载时不产生任何效果） |
| 服务端注入 `server/inject.js` | 只在 HTML 末尾追加 `<script>`，DOM 结构、样式、文案全部不变 |
| 新技能 `skills-extra.js` | 原 4 个技能的图标、名称、顺序不动，只在末尾追加 3 个 |

想看最原始的纯静态包：

```bash
KANSHAN_ENHANCE=off node server/index.js
```

或直接双击 `index.html`（`file://` 打开永远不会加载新增脚本）。

---

## 六、开源整合：tradehot-skill

上游仓库：https://github.com/chnjames/tradehot-skill （**已内置在 `vendor/`**）

上游的 `sources/*.json` 与本项目内部 schema **并不同构**（例如上游用 `focus_markets: ["United States"]`、
本项目用 `markets: ["US"]`；上游关税是 `entries[].markets{US:{...}}` 嵌套结构）。
`server/vendor-adapter.js` 负责归一化，并把上游数据与内置数据**合并**（不是覆盖），
因此上游条目与内置条目能共存在同一份报告里。上游独有的汇率风险、竞争国、物流热点
三个知识库也会自动转成标准情报条目参与热度打分。

- 上游 Python 管线（自带 189 项测试全通过）：`POST /api/tradehot/upstream`，生成上游官方模板的 Markdown 报告
- 数据源状态：`GET /api/tradehot/sources`

若需重新拉取上游：

```bash
git clone --depth 1 https://github.com/chnjames/tradehot-skill.git vendor/tradehot-skill
# 网络受限时用 tarball
curl -L -o th.tar.gz https://codeload.github.com/chnjames/tradehot-skill/tar.gz/refs/heads/main
mkdir -p vendor && tar xzf th.tar.gz -C vendor && mv vendor/tradehot-skill-main vendor/tradehot-skill
```

---

## 七、政策 Skill 独立分发

```bash
node scripts/pack-skill.js
# → dist/tradehot-policy-skill.zip
```

包含 `SKILL.md`、`manifest.json`、5 份数据源、归一化适配层与 `INSTALL.md`，
可单独装进 Codex / Hermes / 任意 Agent 的 skills 目录，不依赖本项目。

---

## 八、五个知识库接 DeepSeek 实时搜索

关税、外贸日历、汇率风险、竞争国、物流热点原先都是**静态参考库**（`data/tradehot/*.json` + 上游 `vendor/sources/*.json`），
内容是「上一次整理时的快照」。现在这五块都可以走 **DeepSeek 官方搜索接口**取当日结果：

```
POST {DS_API_BASE_URL}/v1/tools/search
{ "query": "site:hts.usitc.gov pet products duty rate", "count": 6, "need_content": false }
→ { "results": [ { title, url, snippet, summary, date, site_name, authority, rerank_score } ] }
```

这里用的是**独立搜索接口**，不是聊天模型的 `deepseek_web_search` 工具调用 —— 这样检索式、条数、时间窗全在自己手里，
成本可算、并发可控，也不受模型一次只跑几步的限制。

### 怎么用

```bash
# .env 里填 Key（不填就继续用参考库，功能不中断）
DS_API_KEY=sk-xxxx

# 五个库一起实时检索
curl "http://localhost:4173/api/tradehot/live?market=US&category=宠物用品"

# 单个库
curl "http://localhost:4173/api/tradehot/live?domain=fx&market=US"

# 先看要打哪些检索式（不花钱）
curl "http://localhost:4173/api/tradehot/live?queries=1&market=US&category=宠物用品"

# 报告里强制联网 / 强制只用参考库
curl "http://localhost:4173/api/hot/digest?type=tariff&market=US&live=1"
curl "http://localhost:4173/api/hot/digest?type=tariff&live=0"

# 自检（不联网也能跑，验证检索式与日期解析）
node scripts/live-check.js
node scripts/live-check.js --live
```

还没拿到 Key 又想看链路是否通？用内置假端点（返回的是假数据，只做联调）：

```bash
node scripts/ds-mock.js                                              # 另开一个终端
DS_API_BASE_URL=http://127.0.0.1:8799 DS_API_KEY=test node server/index.js
curl "http://localhost:4173/api/tradehot/live?market=US&category=宠物用品"
```

### 每个库搜什么

| 库 | 检索式构造 | 落到报告的哪 |
|---|---|---|
| 关税与准入 | `site:<目的国海关站> <品类英文> duty rate` + `<市场> <品类> import tariff change after:<12 个月前>` + 认证要求 | `type=tariff` 里**置顶**单独成区「实时检索 · 关税与准入变更」，参考税率表排在其后，数字不被覆盖 |
| 外贸日历 | `<市场> <品类> trade fair <展会年> dates` + `<市场> shopping festival <展会年> official date` + 中文展会词 | `type=calendar` 末尾追加「实时检索 · 展会与大促节点」 |
| 汇率风险 | `<本币> CNY exchange rate forecast` + `<市场> importer payment risk currency control` | 进条目池，`category=支付` |
| 竞争国 | `<品类英文> export Vietnam India Mexico <年> growth` + `sourcing shift <市场>` | 进条目池，`category=跨境` |
| 物流热点 | `<市场> shipping freight rate port congestion` + `customs clearance delay strike` | 进条目池，`category=物流` |

### 三条硬规矩（写死在 `server/tradehot-live.js` 里）

1. **参考库不被覆盖。** 税率、HS、法定日期这类硬数字仍来自 `tariff_reference.json` / `trade_calendar.json`；
   搜索结果只补「变更与公告」，在报告里单独成区并标注「需复核官方原文」。
2. **没有来源的结果直接丢。** 每条必须带 `url`，并展示站点、发布时间、`authority`；摘要里抠不出日期就写 `null`，不猜。
3. **全挂也不影响出报告。** 搜索超时/断网/Key 失效时，`live.failed` 逐条记录原因，报告退回参考库继续生成（HTTP 仍 200）。

### 质量闸门（真实数据联调后补的）

`site:hts.usitc.gov` 实测会返回一堆无关税号页（"Ring terminals""Potentiometers"），物流源会返回栏目页。
所以 `server/tradehot-live.js` 里加了两道过滤：

- `isNavigational()`：丢掉站内检索页 / 列表页（`/search?`、`/reststop/`、`/category/` 等）和纯税号碎片标题；
- 海关/税则官网的页面**必须提到品类词**，否则不引用（实测 `zoll.de` 会返回"责任查找器"）。

被过滤掉的条数在 `live.domains[].filtered` 里如实上报，不静默丢弃。
另外引擎没给发布时间时，`published_date` 只是抓取日，会标 `date_estimated=true`，Markdown 里显示「日期未知」。

### 搜索主线：以知乎自身检索为主

产品定位是「有专业的人讲，有当地的人证」，所以知乎是主来源，DeepSeek 与 tradehot 只做补充。
判断这件事只有一个开关：`ZHIHU_ACCESS_SECRET`。

| 状态 | 表现 |
|---|---|
| 未配置 | 全站知乎走内置样本语料；`/api/health` 的 `zhihu.mode=sample` 且带 `hint`；风险管家与调研卡片顶部有提示条，回复前缀标「样本语料」 |
| 已配置 | `zhihu.channel=open-platform`，助手调研 / 风险管家 / 外贸热点 / 雷达 / 选品全部走真实知乎检索 |

`GET /api/health` 里的 `zhihu.lastRun` 会记录**最近一次真实结果**：配了凭据但鉴权失败时，
`mode` 仍是 live（只是"已配置"），`lastRun.mode` 会变成 sample 并带上失败原因——排查先看这里。

一次把所有搜索入口盘一遍：

```bash
node scripts/search-audit.js                       # 逐条打接口，标出「知乎有没有参与」
BASE=https://xxx.app.workbuddy.host SHARE=xxx node scripts/search-audit.js
```

没有知乎凭据也想验证"知乎真的排第一"？用内置假网关（返回假数据，只做联调）：

```bash
node scripts/zhihu-mock.js
PORT=4186 ZHIHU_SEARCH_URL="http://127.0.0.1:8798/search?q={q}&limit={limit}" node server/index.js
BASE=http://127.0.0.1:4186 node scripts/search-audit.js
```

### 前端显示 ↔ 接口返回 一致性检查
搜索接上之后，最怕的是「接口对了，页面没显示」或者「页面混进演示数据」。用真实浏览器跑一遍：

```bash
node scripts/ui-live-check.js                          # 默认 http://127.0.0.1:4173
UI_QUERY="旅行压缩收纳包" node scripts/ui-live-check.js  # 换关键词复测
```

它用本机 Chromium 打开三个真实页面（雷达 / 选品 / 看山助手），**拦截页面自己的 fetch**，
把渲染所用的那份响应抓下来，再把 DOM 里的标题与响应里的标题逐条比对（不是再请求一次接口，是同一份数据）。
23 项断言覆盖：机会名称与资料标题是否都能在响应里找到、数据模式标签是否与 `dataMode` 一致、
是否混入 sample/mock/demo 来源、每条是否带原始链接、页面是否出现 `skills.js` 的虚构人名与演示角标、
以及 `market-samples` 里 22 条演示标题是否零命中。不装任何 npm 包，只要能找到 Chromium。

### 同一套 Key 也接进了雷达与选品

`server/market-sources.js` 里注册了 `deepseek` 来源（雷达/选品的数据源清单里可见）：

```
中文query：宠物饮水机 美国 市场 需求 竞争 2026
英文query：宠物饮水机 美国 regulation import compliance 2026
```

接入前，雷达与选品只有 tradehot 一路有数据（知乎 / Google / Trends 全部「未配置」），选品研究证据是 0 条。
接入后（以「宠物饮水机 · 美国」为例）：雷达 36 条信号、1 条机会；选品报告 4 条相关证据 / 3 条线索，结论「值得进一步研究」。

注意证据口径：**live 模式下所有来源都必须命中商品词才算证据**，不相关的条目降级成「待验证线索」。
早先 tradehot 是短路进证据的，Federal Register 的全量订阅（钢轮、电信医保公告）会把证据刷满、把真正相关的网页挤到末尾。
可用 `POST /api/market/radar` 的 `sources` 字段单独关掉 DS 源。

### 成本与限流

| 控制 | 默认值 | 说明 |
|---|---|---|
| QPS | 4（官方上限 5） | 全局限速队列，不会瞬间打满 |
| 单次查询预算 | 12 条 | 五域各 2~3 条，超出记 `BUDGET_EXCEEDED` 并跳过 |
| 结果缓存 | 30 分钟 | 同一检索式 30 分钟内只真正请求一次；重复刷新报告几乎不花钱 |
| 计费 | $0.75 / 千次成功请求 | 一次全量五域 ≈ 12 次调用 ≈ $0.009；有缓存时接近 0 |

`GET /api/health` 的 `ds` 字段能直接看到已调用次数、缓存命中、失败明细；
`DELETE /api/tradehot/cache` 清缓存（调试检索式时用）。

---

## 九、已知边界

| 项 | 说明 |
|---|---|
| 无鉴权 | 任何人可读改工作台数据与成员列表。**公网部署前必须加登录或反向代理鉴权** |
| 样本数据 | 未配知乎凭据时用内置样本语料，卡片已标注，但对外演示须说明 |
| 单进程存储 | `data/runtime.json` 落盘，多实例部署会不一致；高并发应换数据库 |
| 政策/税率 | 均为参考值，必须复核官方原文；卡片强制带 `notice` |
| 实时检索结果 | 搜索摘要不等于法规原文，`authority` 低的条目需人工复核；日历日期来自摘要抽取，标 `event_date_guess` |
| 小宠物形象 | 当前为自绘 SVG，不是官方素材；对外发布前替换为品牌图（`assets/`） |
| 无外部推送 | 热点只在本项目内通知，未接飞书 / 企业微信 webhook |
