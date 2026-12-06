# 看山 · 出海问答（插件壳 v0.2）

知乎右下角「看山」悬浮窗里的「出海问答」模式：**有专业的人讲，有当地的人证。** 卖家做调研 → 每条结论标明谁说的 → 缺印证的一键问当地人或专业的人 → 回答实时回流、结论状态更新 → 发回知乎、沉淀成知识卡片。

**这个包是 UI 和交互框架**：界面和交互已经全部能跑通，技能目前返回演示数据。开发把「传输层」换成真实后端、把 `demo.js` 换成实时推送，界面就会自动渲染。

- 原生 JavaScript，**无需构建、无依赖**，四个 `<script>` 引入即可
- 用 Shadow DOM 隔离样式，挂到知乎任何页面都不会和页面样式互相干扰
- 双击 `index.html` 看卖家端；调试面板里点「打开回答者端」会在新标签页打开 `answer.html`，两边能实时互通（同一个浏览器内）

---

## 1. 目录

```
index.html              卖家端演示页 + 开发调试面板（事件日志、模拟回答）
answer.html             回答者端（手机网页）：收到邀请、是/否、拍照、补充一句
kanshan/styles.js       全部样式（设计变量在最上面 :host 里）
kanshan/shell.js        插件壳：悬浮按钮、面板、输入框、对话流、历史、推送、划词、注册表、事件、updateCard
kanshan/cards.js        通用结果卡片（摘要、表格、指标、草稿、来源、按钮……）
kanshan/cards-trust.js  可信度卡片：证据链结论 claims、问人 ask、知识卡片 knowledge
kanshan/skills.js       两个模式 + 四个技能（含演示数据 mock）
kanshan/demo.js         演示用的回答回流，接入后端后删除
assets/                 放看山形象图（需自行放入官方素材）
```

引入顺序固定：`styles.js → shell.js → cards.js → cards-trust.js → skills.js →（demo.js）`，然后调用 `Kanshan.mount()`。

## 2. 架构：一个壳 + 三种可插拔的东西

```
┌────────────── 插件壳 shell.js（不用改）──────────────┐
│ 悬浮按钮 / 面板 / 模式切换 / 输入框 / 执行步骤 / 历史 │
│ 推送气泡 / 划词工具条 / 反馈 / 复制 / 重新生成        │
└───────┬───────────────┬────────────────┬────────────┘
        │               │                │
   ① 模式 Pack      ② 技能 Skill      ③ 卡片 Card
   一组技能+首页     名称/图标/引导     后端返回 type，
   (通用 / 出海)     步骤文案/路由词     前端按 type 渲染
                         │
                    ④ 传输层 transport
                    默认：mock 演示数据
                    接入：调用你们的后端
```

**开发主要改 ④，后端主要对齐「返回格式」。** ①②③ 想加新的，用注册函数加，不需要改壳。

## 3. 接入真实后端

在 `mount` 时传入 `transport`。它收到技能 id 和请求内容，返回一个 Promise：

```js
Kanshan.mount({
  avatar: 'assets/kanshan.png',
  transport: async function (skillId, payload, { onStep, signal }) {
    const res = await fetch('/api/kanshan/skills/' + (skillId || 'chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: payload.text, data: payload.data, context: payload.context,
                             files: payload.files.map(f => ({ name: f.name, type: f.type, content: f.content })) }),
      signal                     // 用户点「停止」时会中断请求
    });
    if (!res.ok) throw new Error('服务暂时不可用（' + res.status + '）'); // 抛错 → 面板显示错误 + 重试按钮
    return res.json();           // 必须是下面第 5 节的「返回格式」
  }
});
```

**执行步骤进度（可选）**：技能定义里的 `steps` 会显示成"看山正在…"的步骤列表。后端如果是流式的，每进入一步调用一次 `onStep(序号)`，或 `onStep(序号, '新的步骤文案')` 改写文案；不调用也可以，结果返回时步骤会全部打勾。

**上传文件**：`payload.files[i].file` 是浏览器原生 `File` 对象，需要上传二进制（PDF、截图）时用 `FormData` 发送；文本类文件（.txt/.eml/.md/.csv/.json）壳已经读好放在 `content` 里。

## 4. 请求格式 payload

```js
{
  text: '用户输入的文字（或划词选中的文字）',
  files: [{ name, size, type, content?, file }],
  data: { source: 'selection' | 'page' | ... } | null,   // 联动按钮、划词、推送带过来的结构化参数
  context: {
    page: { title, url, selection },   // 当前知乎页面（页面感知）
    pack: 'export',                    // 当前模式
    sessionId: 's_xxx',
    history: [{ role: 'user'|'assistant', skill, text }]   // 本会话最近 10 条，用于多轮追问
  }
}
```

`skillId` 为 `null` 表示用户自由输入且没匹配到技能，走通用对话。

## 5. 返回格式 result

```js
{
  reply: '一两句话的结论（显示在卡片上方）',
  cards: [ { type: 'score', ... }, { type: 'kv', ... } ],   // 按顺序渲染
  followups: [
    '追问文字',                                              // 点了用同一个技能继续问
    { label: '按钮文字', skill: 'policy', text: '发给技能的内容' }  // 点了跳到别的技能
  ]
}
```

也可以直接返回一个字符串，会当作 `reply`。

### 可信度卡片（`cards-trust.js`，出海问答的核心）

**`claims` 证据链结论**——调研报告的主体

```js
{ type: 'claims', id: 'claims_1', title: '调研结论', items: [{
    id: 'c2',
    statement: '差评里提得最多的是"噪音"',
    status: 'pending',                 // verified 已印证 | disputed 存疑 | pending 待印证
    topic: '用户痛点',                  // 可选，小标签
    sources: [{ name: '跨境数据分析师 老K', identity: 'pro', badge: '电商数据分析', provider: false, excerpt: '…', url: '…' }],
    local:   [{ name: 'Amy', identity: 'local', badge: '西雅图', verdict: 'agree', text: '…', photo: 'data:… 或图片地址', at: 1764000000000 }],
    updated: '2026-11-18',
    ask: { label: '问当地人', skill: 'ask_local', question: '你家的宠物饮水机吵吗？', region: '美国', audience: 'local' }  // 没印证时显示的按钮
}]}
```

- `identity`：`pro` 专业（蓝）、`exp` 经验（紫）、`local` 在地（绿）；`provider: true` 额外显示灰色「服务商」标。
- 结论上的「问当地人 / 问专业的人」按钮会带着 `claimRef: { card, item }` 去调用问人技能，回答回来后据此找到要更新的结论。

**`ask` 问人**——草稿 → 已发出 → 回答实时回流

```js
{ type: 'ask', id: 'ask_1', state: 'draft',    // draft 草稿（可改问题、选人群地区任务）| sent 已发出
  question: '你家的宠物饮水机吵吗？晚上能听到吗？',
  audience: 'local', region: '美国', task: 'yesno_photo',   // task: yesno_photo | price | text
  claimText: '差评里提得最多的是"噪音"', claimRef: { card: 'claims_1', item: 'c2' },
  estimate: '约 1,200 位……符合条件',     // 可选
  invited: 18, answers: [ /* 同 claims 的 local */ ] }
```

卖家点「发送邀请」→ 卡片变成已发出状态，并触发事件 `ask:send`（带完整的 ask 数据），**后端监听它去推送邀请**。

**`knowledge` 知识卡片**

```js
{ type: 'knowledge', id: 'kn_1', path: ['美国', '宠物用品', '饮水机'],
  headline: '静音是美国宠物饮水机最大的差异点', statement: '…', status: 'verified',
  evidence: '2 位专业来源 · 3 位在地印证', updated: '2026-11-25',
  contributors: [{ name: 'Lynn', identity: 'exp', badge: '美国站 6 年' }] }
```

按钮「订阅更新」「补充 / 纠错」分别触发 `knowledge:subscribe`、`knowledge:correct`。

### 通用卡片（`cards.js`）

| type | 用途 | 数据 |
|---|---|---|
| `summary` | 文字摘要 / 要点 | `title?, text?, bullets?: string[]` |
| `metrics` | 指标 + 迷你趋势线 | `title, items: [{ label, value, delta?: '+18%', trend?: number[] }], note?` |
| `table` | 表格（竞品） | `title, columns: string[], rows: any[][]`；单元格可为 `{ text, tone }` 标签或 `{ text, url }` 链接 |
| `sources` | 引用的知乎内容 | `title, items: [{ kind: 'zhihu'\|'gov'\|'web'\|'data', title, meta?, url? }]` |
| `draft` | 可编辑草稿，多版本切换，复制（发回知乎用） | `title, versions: [{ label, text }]` |
| `actions` | 按钮：调用技能，或只发事件 | `title?, items: [{ label, skill?, text?, event?, toast?, primary?, icon? }]` |
| `notice` | 提示条 | `tone: 'info'\|'warn'\|'danger', text` |
| `kv` `score` `risks` `checklist` `feed` `prefs` `policy` | v0.1 留下的通用卡片，以后扩展可用 | 见 `cards.js` 里每个函数上方的注释 |

`tone` 统一取值：`danger`（红）、`warn`（橙）、`success`（绿）、`info`（蓝）、`muted`（灰）。未知的 `type` 不会让页面崩溃，会显示一条红色提示。

## 6. 四个技能

| 技能 id | 名称 | 输入 | 返回的卡片 |
|---|---|---|---|
| `research` | 出海调研 | 品类 + 目标市场 | `claims` 结论 → `metrics` 市场概况 → `table` 竞品 → `sources` 引用 → `actions`（发回知乎） |
| `ask_local` | 问当地人 | 要确认的问题（或从结论按钮带入） | `ask`（草稿状态） |
| `ask_pro` | 问专业的人 | 同上 | `ask`（草稿状态，audience 为 pro） |
| `publish` | 发回知乎 | 无需输入（点开即运行） | `draft`（知乎文章 / 知乎提问）→ `knowledge` → `actions`（发布，触发 `publish:zhihu`） |

`research` 和 `publish` 的结果较长，完成后面板会自动展开成大面板（技能定义里的 `expand: true`）。

## 7. 实时回流：回答怎么回到卖家这边

```
卖家点「发送邀请」 ──ask:send 事件──▶ 后端 ──推送──▶ 回答者（知乎邀请 / answer.html）
                                                        │ 提交回答
卖家界面实时更新 ◀── Kanshan.deliverAnswer(askId, answer) ◀── 后端（WebSocket）
```

接后端时只需要两处：

```js
// 1. 把邀请交给后端
Kanshan.on('ask:send', ({ ask }) => socket.send(JSON.stringify({ type: 'invite', ask })));

// 2. 收到回答时交给前端（会更新「问人」卡片和对应结论，并按规则改状态）
socket.onmessage = e => { const d = JSON.parse(e.data); if (d.type === 'answer') Kanshan.deliverAnswer(d.askId, d.answer); };
```

`deliverAnswer` 现在写在 `demo.js` 里（演示时用 BroadcastChannel 在同一浏览器的两个标签页间传消息）。接后端时把 `demo.js` 删掉，把里面的 `deliver` 函数挪到你们的代码里即可。状态规则：一致的回答 ≥ `verifyThreshold`（默认 2）且没有不同意见 → 已印证；既有一致又有不同 → 存疑。

也可以直接用底层方法：`Kanshan.updateCard(cardId, patch或函数)` 更新任意卡片，`Kanshan.getCard(cardId)` 读取。

## 8. API

| 方法 | 说明 |
|---|---|
| `Kanshan.mount(options)` | 挂载。options 见下表 |
| `Kanshan.open() / close() / toggle()` | 打开、收起面板 |
| `Kanshan.run(skillId, payload)` | 直接执行一个技能（会自动打开面板） |
| `Kanshan.selectSkill(skillId)` | 只选中技能，等用户输入 |
| `Kanshan.updateCard(id, patch)` / `getCard(id)` | 更新 / 读取某张卡片（实时回流用） |
| `Kanshan.deliverAnswer(askId, answer)` | 收到一条回答（`demo.js` 提供） |
| `Kanshan.push({ tag, title, summary, skill?, payload?, pack? })` | 推送通知：面板关着时弹气泡 + 红点；点「查看」会切到 `pack` 并执行 `skill` |
| `Kanshan.setPack(packId)` | 切换模式（`general` / `export`） |
| `Kanshan.newSession()` / `stop()` / `setExpanded(bool)` / `getState()` | 新对话 / 停止生成 / 大面板 / 状态快照 |
| `Kanshan.on(event, fn)` / `off` | 监听事件，`'*'` 监听全部 |
| `Kanshan.registerPack / registerSkill / registerCard` | 扩展 |

**mount 参数**

| 参数 | 默认 | 说明 |
|---|---|---|
| `avatar` | `null` | 看山形象图地址；不填显示「看山」文字占位圆 |
| `defaultPack` | `'export'`（演示页设为 `'general'`） | 默认模式 |
| `transport` | 演示数据 | 见第 3 节 |
| `router` | 关键词匹配 | `(text, ctx) => skillId \| null` |
| `verifyThreshold` | `2` | 几位一致算「已印证」 |
| `demoAutoAnswer` | 不开 | 演示用：发出邀请后每隔多少毫秒模拟一条回答；`0` 关闭 |
| `selectionActions` | — | 划词按钮，演示页为「调研这个话题 / 问当地人 / 问看山」 |
| `position` `selectionToolbar` `pageContext` `persist` `disclaimer` | — | 同 v0.1 |

**事件**（埋点、存数据、对接后端）

`ask:send`（发出邀请，**后端必接**）`ask:more`（再邀请）`publish:zhihu`（点发布，**后端必接**）`knowledge:subscribe` `knowledge:correct` `card:update` `source:click` `feedback` `skill:start` `skill:done` `skill:error` `open` `close` `expand` `pack:change` `session:new` `skill:select` `push` `action` `draft:copy` `history:clear`

## 9. 扩展

**加一个技能**：`Kanshan.registerSkill({ id, name, icon, color, bg, desc, placeholder, steps, keywords, expand?, autoRun? })`，再把 id 加进 `skills.js` 里出海模式的 `skills` 数组。

**加一种卡片**：`Kanshan.registerCard('type', function (card, api) { return api.h('div', …) })`。`api` 里有 `h` `icon` `run` `copy` `snack` `emit` `save` `rerender`（卡片自己改了数据后重画）。

**换主题**：改 `styles.js` 顶部 `:host` 里的变量。身份标颜色在 `.ks-id-badge.is-*`。

**换看山形象**：官方素材放进 `assets/`，`mount({ avatar: 'assets/kanshan.png' })`。

## 10. 挂到知乎页面

1. **知乎前端直接引入**：按顺序引入 js，调用 `Kanshan.mount()`。
2. **浏览器扩展（黑客松演示最快）**：`content_scripts` 的 `matches: ["https://www.zhihu.com/*"]`，`js` 按顺序列出文件，再加一个写 `Kanshan.mount({...})` 的 `init.js`。
3. **油猴脚本**：把文件内容按顺序拼进一个脚本，末尾加 `Kanshan.mount()`。

插件自己在 `<body>` 末尾建 `#kanshan-root`（Shadow DOM），不依赖页面结构。回答者端在正式版里复用知乎原生「邀请回答」，`answer.html` 只是演示和交互参考。

## 11. 交互规则（设计约定）

- **入口**：默认是看山原来的通用模式；页面在聊出海时，右下角气泡提示「试试出海问答」，点「查看」切到出海模式。也可以从标题下拉手动切换。
- **小面板 400×680**：提问、发起问人、收回答提醒；**大面板**：调研报告和发回知乎完成后自动展开，右上角可还原。
- **结论卡**：状态 → 结论一句话 → 来源（名字 + 身份标 + 原话）→ 印证人（头像，点开看每条回答）→ 更新日期 + 问人按钮。存疑的结论默认展开双方说法。
- **问人**：问题可直接改；问谁、地区、任务三组单选；规则提示固定显示；发出后显示脉冲点、邀请人数、收到条数，回答从上往下插入。
- **回流**：结论刷新时绿色闪一下；面板开着时底部轻提示，收着时右下角气泡 + 红点。
- **回答者端**：一屏完成——问题、他想验证什么、为什么邀请你 → 是/否大按钮 → 拍照（可选）→ 补充一句（可选）→ 提交；提交后显示「已送达」和在地观察员进度。
- **键盘、划词、历史**：同 v0.1。

## 12. 注意

- `skills.js` 和 `demo.js` 里所有人名、数字、引用、知乎回答标题**都是虚构的演示内容**。结果上方的橙色「演示数据」标记在接入 `transport` 后自动消失。
- 「当地人不能被卖家付费」「服务商不能印证自己的回答」两条规则需要后端在匹配回答者时执行，前端只做提示。
- 回答里的照片在演示中以压缩后的图片数据传输；正式版应先上传到图床，只传地址。

---

## 13. 桌面工作台（workbench.html）

`workbench.html` 是在原插件壳上扩展的桌面管理工作台，直接打开即可运行；也可以在当前目录启动任意静态 HTTP 服务后访问。

- **业务页面**：工作台、调研项目、印证任务、知识卡片、AI 工作流、团队与权限、数据与接口。
- **真实交互**：新建调研和问人会调用原有 `Kanshan.run()`，打开右下角看山面板；通知中心、项目筛选、CSV 导出、成员邀请/角色/状态、知识订阅和工作流运行演示均可操作。
- **服务层**：页面只访问 `KanshanWorkbenchApi`，不直接读取演示对象。`workbench-api.js` 同时支持 mock 与真实 HTTP，配置 `baseURL` 后统一切换。
- **状态验收**：进入「数据与接口 → 状态预览」，可切换成功、加载、空数据、错误四种状态；所有业务页共享骨架屏、空状态、错误说明和重试逻辑。联调时也可用 `?page=projects&scenario=empty` 或 `#workflow` 直达指定页面与状态。
- **通知接口**：`GET /api/notifications` 用于初始加载；真实环境可通过 WebSocket 接收回答后调用 `Kanshan.deliverAnswer()`，并同步刷新通知中心。

### 工作台文件

```
workbench.html                 桌面工作台入口
kanshan/workbench.css          工作台设计变量与组件样式
kanshan/workbench-data.js      演示数据（全部为虚构内容）
kanshan/workbench-api.js       HTTP / mock 服务层、统一错误与变更操作
kanshan/workbench.js           页面渲染、筛选、通知、管理和流程交互
```

### 真实服务约定

默认资源路径包括 `GET /api/workbench/overview`、`GET /api/projects`、`GET /api/verification-tasks`、`GET /api/notifications`、`GET /api/workflows/WF-RESEARCH-01`、`GET /api/knowledge-cards`、`GET /api/admin/members`。成功响应可使用 `{ data, meta }` 包裹，也可以直接返回业务数据；错误响应建议采用 `{ error: { code, message, retryable } }`。

生产环境不建议在浏览器保存高权限密钥，应由同源 BFF 或后端服务完成鉴权与转发。设计稿公开预览未包含完整图层标注和看山官方形象素材；若需逐像素验收，还需提供 Figma Dev Mode 导出、设计 Token、图标 SVG 和品牌图片。

---

## 14. 服务端与接口（v0.2 追加）

本包现在自带一个零依赖 Node 后端，**不需要 `npm install`**：

```bash
node server/index.js        # 起服务 → http://localhost:4173/
node server/selftest.js     # 端到端自检（20+ 项）
```

### 14.1 六个核心接口

| # | 方法与路径 | 说明 |
|---|---|---|
| ① | `POST /api/kanshan/skills/:id` | 技能执行统一入口（`:id` 为 research / ask_local / ask_pro / publish / policy / hot / pet，留空为通用对话） |
| ② | `GET /api/zhihu/search?q=` | 知乎内容检索，`live` 走已配置接口、`sample` 走内置语料，失败自动回退 |
| ③ | `POST /api/asks` | 创建问人邀请，返回邀请 ID 与 `inviteURL` |
| ④ | `GET /api/asks/:id` | 回答者端拉取邀请（`answer.html?ask=<id>` 用它） |
| ⑤ | `POST /api/asks/:id/answers` | 提交回答，回流并按规则重算结论状态 |
| ⑥ | `GET /api/events` | SSE 事件流（技能步骤、回答回流、结论刷新、热点推送、工作流进度） |

### 14.2 工作台与情报接口

| 路径 | 说明 |
|---|---|
| `GET /api/workbench/overview`、`/api/projects`、`/api/verification-tasks`、`/api/knowledge-cards`、`/api/admin/members`、`/api/workbench/settings`、`/api/notifications` | 工作台资源 |
| `GET /api/workflows/WF-RESEARCH-01` | 工作流定义 + 最近一次真实运行结果 |
| `POST /api/workflows/WF-RESEARCH-01/run` | **真实执行**工作流（服务端执行器，非前端动画） |
| `GET /api/workflow/capabilities` | 工作流节点与技能绑定关系 |
| `GET /api/hot/digest?type=` | 9 类情报报告：`daily` `weekly` `platform` `market` `hs` `risk` `opportunity` `tariff` `calendar` |
| `POST /api/hot/refresh` | 手动触发热点推送（抓取 → 去重 → 打分 → 通知 + SSE） |
| `GET /api/policy?market=&category=` | 政策与关税准入（结构化，不含 AI 改写） |
| `GET /api/opensource`、`GET /api/tradehot/sources` | 开源整合状态、数据源统计 |
| `POST /api/tradehot/upstream` | 调用上游 `tradehot-skill` 的 Python 管线生成官方模板报告 |
| `GET /api/pet`、`POST /api/pet/interact` | 刘看山小宠物 |

### 14.3 AI 建议工作流（服务端执行器）

`server/workflow.js` 把工作流的 5 个节点绑到真实技能执行，每一步都真实耗时、真实产出，
并通过 SSE 广播 `workflow:start` / `workflow:step` / `workflow:done`：

| 节点 | 真实执行体 | 产出 |
|---|---|---|
| `input` 明确调研目标 | `compose.detectMarket` / `detectCategory` | 品类、市场、4 个检索问题 |
| `retrieve` 检索专业内容 | `zhihu.search` | 候选内容数、专业答主数、在地回答数、来源列表 |
| `synthesize` 生成证据链结论 | `compose.buildClaims` + `store.saveClaims` | 结论条数、已印证/存疑/待印证分布 |
| `verify` 邀请在地与专业印证 | `compose.askDraft` | 真实生成的问人邀请（含 `inviteURL`） |
| `publish` 沉淀并发布知识 | `compose.publish` | 知乎草稿版本、知识卡片 |

```bash
curl -X POST http://localhost:4173/api/workflows/WF-RESEARCH-01/run \
  -H 'Content-Type: application/json' -d '{"input":"宠物智能饮水机 · 美国"}'
```

### 14.4 AI 调用编排

`server/ai.js` 的链路：**意图路由 → 证据检索（知乎语料 + tradehot 情报）→ 提示词组装
→ LLM 调用 → 结构校验（卡片类型白名单 + 字段补齐 + 最多 12 张卡）→ 失败降级**。

兼容任何 OpenAI Chat Completions 协议的网关（DeepSeek / 通义 / 智谱 / vLLM / Azure）。
未配置 Key 时自动走 `server/compose.js` 的确定性编排器——**没有 API Key 也能跑通完整闭环**，
配了 Key 就是真实生成。返回结果的 `_meta.engine` 标明本次用的是 `llm` 还是 `compose`。

### 14.5 开源项目整合（tradehot-skill）

上游仓库 https://github.com/chnjames/tradehot-skill 已内置在 `vendor/tradehot-skill`。

上游 `sources/*.json` 与本项目内部 schema **并不同构**，`server/vendor-adapter.js` 负责归一化
（市场/品类中英文双向映射、`entries[].markets{}` 展平、日历字段改名），并把上游数据与内置数据
**合并**而非覆盖。上游独有的 `fx_risk.json`、`competitors.json`、`logistics_hotspots.json`
会自动转成标准情报条目参与热度打分（当前 28 条）。

上游自带的 Python 管线（189 项测试全通过）可通过 `POST /api/tradehot/upstream` 调用，
生成的 Markdown 报告按上游官方模板输出。

### 14.6 政策 Skill 独立分发

```bash
node scripts/pack-skill.js     # → dist/tradehot-policy-skill.zip
```

包含 `SKILL.md`、`manifest.json`、5 份数据源、归一化适配层与 `INSTALL.md`，
可单独装进任意 Agent 的 skills 目录。

### 14.7 完整目录

```
index.html / answer.html / workbench.html / pet.html    原始界面（未改动）
server/           23 个文件：服务、编排、工作流、情报、实时检索、宠物、SSE、注入、自检
kanshan/          前端：原始 11 个 + 新增 7 个（transport/enhance/skills-extra/answer-connect/workbench-connect 等）
skills/           政策查询 Skill
data/tradehot/    情报数据源（条目、关税、日历、RSS 源、偏好）
vendor/           上游 tradehot-skill 仓库
scripts/          Skill 打包脚本
dist/             打包产物
```

完整启动说明、对外访问方式（局域网 / Nginx / 一键发布）与已知边界见 **`START-HERE.md`**。

### 14.8 五个知识库的实时检索（DeepSeek）

关税、外贸日历、汇率风险、竞争国、物流热点原来读的是静态参考库，现在可接 DeepSeek 官方搜索接口取当日结果，
链路是 `tradehot.digest → tradehot-live.collect → ds-search.search → POST /v1/tools/search`：

| 文件 | 职责 |
|---|---|
| `server/ds-search.js` | 鉴权、超时、QPS 队列、结果缓存、429/503 退避重试、错误归一化（网络/超时/HTTP 分开报） |
| `server/tradehot-live.js` | 五域检索式模板（市场官方站点 + 品类英文 + `after:` 时间窗）、结果→情报条目、日期抽取、风险分级 |

```bash
GET  /api/tradehot/live?market=US&category=宠物用品       # 五域一起检索
GET  /api/tradehot/live?domain=fx&market=US               # 单域
GET  /api/tradehot/live?queries=1                         # 只看检索式，不花钱
GET  /api/hot/digest?type=tariff&live=1                   # 报告强制联网
DELETE /api/tradehot/cache                                # 清结果缓存
node scripts/live-check.js [--live]                       # 自检
node scripts/ui-live-check.js                             # 前端显示↔接口返回一致性（真实浏览器）
```

设计约束：结果必须带 `url`（否则丢弃）；`source_tier` 按站点类型判定，政府/海关站才算 `official`，
新闻站即使 `authority=3` 也只算 `industry`；税率与法定日期不被搜索摘要覆盖；搜索整层失败时报告退回参考库，
`live.failed` 逐条记录原因。默认缓存 30 分钟、单次 12 条查询、QPS 4，用来压住 $0.75/千次的调用成本。

同一套 Key 也接进了机会雷达与选品研究：`server/market-sources.js` 的 `deepseek` 来源会发两条查询
（中文需求口吻 + 英文法规口吻），所以即使知乎、Google、Trends 都没配，雷达和选品也能拿到带原文链接的当日结果。

### 14.9 搜索主线：知乎优先

`server/zhihu.js` 支持两条 live 通道，优先级相同、按配置自动选：

| 配置 | 通道 | 说明 |
|---|---|---|
| `ZHIHU_ACCESS_SECRET` | open-platform | 知乎开放平台官方检索（`developer.zhihu.com/api/v1/content/zhihu_search`） |
| `ZHIHU_SEARCH_URL` | custom-gateway | 自建网关，支持 `{q}` / `{limit}` 占位符 |
| 都不配 | sample | 内置样本语料，卡片与 `/api/health` 都会标注 |

调用链上的顺序统一为 **知乎 → 知乎全网 → DeepSeek → tradehot**：
风险管家第一张卡是「知乎上怎么说」，调研结论由知乎条目聚合，雷达与选品的证据列表知乎排第一。
`GET /api/health` 的 `zhihu.lastRun` 记录最近一次真实结果——配了凭据但鉴权失败时，
`mode` 仍是 live（"已配置"），`lastRun.mode` 会变 sample 并带原因。

付费检索接口（雷达 / 选品 / 技能 / 简报 / 五库 / 工作流）按 IP 限流（`RATE_LIMIT_PER_WINDOW`，默认 120 次/10 分钟）。
这条护栏替代了原来「配了凭据就强制登录」的逻辑——项目没接账号体系时，强制登录只会让匿名访客 503。

```bash
node scripts/search-audit.js                    # 10 个入口逐一实测，标出知乎有没有参与
node scripts/zhihu-mock.js                      # 假知乎网关，验证"有凭据时知乎排第一"
```

## 15. 动态刘看山悬浮宠物

启动服务后，在卖家端或工作台右下角可以看到原素材里的透明 GIF。点击刘看山可打开或关闭原助手。按住宠物拖动即可调整位置，刷新后会记住位置。点宠物旁的「⋯」可以运球、静音提醒、收起或隐藏。收起和隐藏后分别通过「展开看山」和「恢复看山」返回。

运行助手技能或连到后端的工作台工作流时，宠物会播放电脑动画，完成后显示提醒。静音只关闭气泡，普通的助手通知仍按原规则保留。闲置约 45 秒后会晃悠一次，约 2 分钟后进入瞌睡，移动鼠标或按键可唤醒。系统启用「减少动态效果」时显示原素材的静止画面。

六段动画和角色参考图位于 [assets/pet](assets/pet/README.md)。`kanshan/pet-state.js` 管理动画状态，`kanshan/pet.js` 连接助手事件和宠物交互。集成到其它页面时按顺序加载这两个脚本，再调用已有的 `Kanshan.mount()`。如需使用原悬浮入口，可传入 `pet: false`。

## 16. V2.0 功能入口

在卖家端点击右下角的刘看山，可以从六个功能卡片进入同一个工作台，也可以在助手输入框直接提问。调研、外贸热点、政策查询和知乎草稿在助手中显示摘要，完整结果在工作台中通过既有卡片展示。原技能仍可通过「原有快捷技能」或输入 `/` 找到。助手左上角的首页和历史按钮可切回入口或旧会话。

通过 `workbench.html?live=1#overview` 打开已配置原有项目接口的工作台。六个子页分别为 `#radar`、`#research`、`#mentor`、`#shop`、`#risk`、`#sharing`。创业项目沿用此前的项目页与接口，行动管理入口位于 AI 出海导师。导师的行动计划与 TikTok 店铺指标明确标为模拟数据；目前没有店铺授权或个性化导师服务。

## 17. 出海机会雷达与选品研究

通过 `workbench.html?live=1#radar` 打开机会雷达，展开「数据源状态与筛选」查看各来源。默认读取真实来源，tradehot 可读取公开政策。知乎站内和全网搜索需要服务端配置 `ZHIHU_ACCESS_SECRET`。公开政策单独展示，匹配商品关键词的网页只作为待验证线索。

在 `workbench.html?live=1#research` 点击「帮我找选品方向」，从真实公开网页筛出有证据的起步方向。选中后会带入商品和市场。手上已有商品时可展开「已有商品，直接研究」，按需录入预算和成本。报告展示实际执行状态、查到的证据、成本测算和验证行动。使用 Supabase 配置报告历史后，登录可保存研究以及查看自己的历史。创业项目的验证任务与雷达收藏仍保存在当前浏览器。图片只做本机预览，商品链接只作研究输入。

雷达和选品报告中的英文来源可以通过桌面 Chrome 或 Edge 的本地英译中显示为「机器译文」。如果浏览器需要下载语言包，点「启用中文翻译」。译文卡片可展开「查看原文」，来源链接和日期照常可查。

按 [真实数据接入手册](LIVE_SETUP.md) 配置 Supabase 和知乎开放平台。执行 `node --test scripts/market-live-check.js` 验证真实来源口径和报告接口；`node scripts/market-check.js` 运行旧阶段的演示回归检查。

## Gemini 日报与 Kalodata 选品

预览这两页需用 Node 服务启动。运行 `npm start`，打开工作台的「出海机会雷达」或「智能选品与商业研究」。没有凭证时，页面可以生成带有明确标记的示例报告。

接真实数据时，从 `.env.example` 复制一份 `.env`，在服务端填写以下配置。

- `GEMINI_API_KEY` 使用你的 Gemini Developer API Key。默认模型由 `GEMINI_MODEL` 指定。
- `GEMINI_HTTPS_PROXY` 可选，用于本机经已有代理访问 Gemini，需使用 Node 24.5 或更新版本。
- `ZHIHU_ACCESS_SECRET` 用于日报读取知乎官方热榜。未配置时，Gemini 可检索公开知乎讨论，页面会标明热榜状态。
- `KALODATA_API_KEY` 使用你的 Kalodata Open API Key。下载 [Kalodata Skill](https://github.com/sailtonight/kalodata-skill) 到 `vendor/kalodata-skill`，或将 `KALODATA_CLI_PATH` 指向已下载的 `skills/kalodata/scripts/kalo.py`。联调用的上游版本是 `f449f36f9f521f091dd0d4492096fed9291721e8`。
- CLI 需要 Python 3.11 或以上。系统默认 Python 版本较低时，用 `KALODATA_PYTHON` 指定解释器路径。

首版商品榜单覆盖 TikTok Shop 美国站，统计周期为近 7 天，币种为美元。试样预算用于报告里的验证建议。Gemini Google Search 报告按次生成，跟随原始引用和搜索建议展示。Kalodata 榜单在服务内缓存 15 分钟。旧版市场研究页面可通过 `?market-legacy=1#research` 或 `?market-legacy=1#radar` 打开。

## 新版出海机会日报

使用 Node.js 24 启动项目。打开 `/daily-brief/`，或从原工作台进入「出海机会雷达」。旧版雷达可通过 `/workbench.html?market-legacy=1#radar` 打开。

项目压缩包已经包含日报前端的构建产物。修改 React 页面后，执行：

```sh
npm --prefix daily-brief ci
npm --prefix daily-brief run build
npm start
```

- `GET /api/daily-brief?date=YYYY-MM-DD` 读取已发布期次，日期按北京时间解释。
- `POST /api/daily-brief/generate` 首次发布今天的期次。重复提交返回原版。历史日期仅提供已发布期次。
- `GET /api/daily-brief/dates` 返回今天和数据库内的历史日期。
- SQLite 默认存放在 `data/daily-brief.sqlite`。可用 `DAILY_BRIEF_DB` 指定持久化路径。日报和来源随期次保存。用户手动添加的待办及完成状态存在当前浏览器。
- 持久化日报使用 Kalodata、欧洲央行汇率、tradehot 公共资讯及已配置的知乎热榜。Gemini 把独立收集的材料整理成商家行动。Gemini Google Search 的联网结果用于原有按次报告，不写入新版日报库。
- Amazon 榜位、平台动态及营销案例需要可核查的独立数据源。未接入的栏目显示缺失状态。Kalodata 商品销量、销售额或价格缺失时显示空值。
- 今天的「平台动态」和「营销 Trend」提供 Gemini 联网补充。按钮调用 `POST /api/daily-brief/live`，主题为 `platform` 或 `marketing`。结果仅显示在当前页面，并附可核查的网页引用及搜索建议。已发布的 SQLite 期次保持原版。
