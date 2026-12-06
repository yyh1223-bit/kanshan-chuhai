# 看山出海 · Going Global AI

> 从两部手机的价格差，到知乎社区里的 AI 出海决策搭档。
>
> 一款深度嵌入知乎网页的 AI 出海创业与商业决策 Agent —— 以「刘看山」为交互搭档，把知乎里沉睡的一线外贸经验，变成普通年轻人迈出第一步的行动清单。

<p>
  <img alt="license" src="https://img.shields.io/badge/license-MIT-blue">
  <img alt="node" src="https://img.shields.io/badge/node-%E2%89%A522-339933">
  <img alt="chrome" src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4">
  <img alt="deps" src="https://img.shields.io/badge/dependencies-0-success">
  <img alt="hackathon" src="https://img.shields.io/badge/%E7%9F%A5%E4%B9%8E%E9%BB%91%E5%AE%A2%E6%9D%BE-S3%20%E6%B9%BE%E5%8C%BA%E5%85%B1%E5%88%9B%E5%AD%A3-0084FF">
</p>

**参赛信息**：知乎黑客松 S3「湾区共创季」· AI × 出海赛道 · 产品形态：知乎网页嵌入式浏览器插件 · 交互载体：刘看山 IP

---

## 一、这是什么

两个港澳高校的学生，加一个内地学生，在双城往来的茶桌上看到这样一幕：

左边手机里，海外 TikTok 上一条 15 秒的居家宠物小物件视频正在刷屏，标价 **39.99 美金**；右边是国内产业带报价单，一模一样的结构，出厂价 **6.8 元人民币**，工厂就在两小时车程外的珠三角。

看起来是触手可及的暴利机会。但身边一位凑了 8000 元试水跨境电商的同学，最后被尾程体积重运费吞掉全部毛利，又因一条未排查的外观专利预警导致链接一夜下架，两百件货堆在宿舍角落。

最讽刺的是：他的浏览器收藏夹里，静静躺着 40 多篇知乎《跨境选品避坑指南》。**每一条让他亏钱的坑，知乎上的外贸老兵早就写得明明白白。**

横在中国供应链与海外真实需求之间的，从来不是地理距离，而是小微创业者跨不过去的**决策能力鸿沟**：

| 痛点 | 现实表现 |
|---|---|
| 看得见热点，算不清风险 | 把国内爆款直接等同于海外商机，在侵权、关税、MOQ、隐性物流成本上反复踩坑 |
| 存得下干货，迈不出第一步 | 收藏了几十篇实战长文，真要掏钱测品时依然两眼一抹黑 |
| 问得到人，找不到人 | 知道该问行家，但不知道谁是行家、怎么开口 |

**看山出海**不把用户拉出知乎。它以浏览器插件悬浮在知乎原生阅读场景里，让沉睡在社区中的专业经验被唤醒、被结构化，并在用户卡壳时「一键发问」触达真实的知乎答主。

---

## 二、界面一览

| 刘看山悬浮窗（知乎文章页） | 出海工作台 · 风险管家 |
|---|---|
| ![悬浮窗](screenshots/fulltest-01-zhida.png) | ![风险雷达](screenshots/fulltest-03-risk-radar-default.png) |

| 十维商业研究报告 | 出海日报 |
|---|---|
| ![研究报告](screenshots/fulltest-02-research.png) | ![出海日报](screenshots/fulltest-08-daily-brief.png) |

更多真机回归截图见 [`screenshots/`](screenshots/)。

---

## 三、核心功能

围绕「不离开知乎原生浏览场景就能完成决策闭环」设计，四大交互视图 + 八大功能模块：

| # | 模块 | 能力 | 优先级 |
|---|---|---|---|
| 1 | **出海机会雷达** | 关联知乎热榜/问答与海外社媒、搜索、TikTok Shop 趋势，生成带资源门槛与证据等级的「机会卡片」 | P0 |
| 2 | **商业机会深度研究** | 从需求、竞争、盈利、供应链、合规等 10 个维度输出报告，给出「值得研究 / 适合低成本测试 / 暂不适合 / 信息不足」四级结论 | P0 |
| 3 | **AI 出海导师** | 维护用户资源画像，覆盖「探索—验证—测品—起步—拓展」七阶段路线，拆解带验收标准的下一步行动 | P0 |
| 4 | **一键发问** | 按关键词聚合知乎真实答主（身份、获赞、代表作），预填问题并 @ 答主；回答通过邀请链接回流，实时更新报告印证状态 | P0（核心创新） |
| 5 | **TikTok Shop 数据助手** | 官方只读授权读取店铺在售商品、流量转化与热销趋势，结合知乎经验给出关联新品建议 | P1 |
| 6 | **出海风险管家** | 关税 / 认证 / 平台规则 / 汇率 / 日历风险五库实时检索，每条结论附官方原文链接 | P0/P1 |
| 7 | **知乎阅读伴随与问答** | 浏览知乎内容时实时提炼商业价值与时效，调用结构化经验库与专家 Skills 做有出处的问答 | P1 |
| 8 | **知识沉淀与社区回流** | 汇总已印证结论生成草稿，规范引用并 @ 参与答主，经用户审核后回流知乎 | P1 |

### 三个设计原则

1. **场景原生伴随** —— 插件悬浮在知乎页面内，消除「看帖—查表—问 AI」的多端割裂。
2. **经验结构化驱动** —— 把资深卖家的隐性判断提炼为结构化经验规则与专家 Skills，拒绝「国内爆款 = 海外商机」的粗暴映射。
3. **人机协同与克制** —— 不承诺「稳赚不赔」，检索不到就说检索不到；遇到一线实操盲区，交给真人答主印证。

---

## 四、技术架构

```mermaid
flowchart TB
    subgraph L1["① 用户交互层"]
        A1["Chrome MV3 插件<br/>刘看山悬浮窗 / 侧边工作台"]
        A2["工作台页面<br/>机会雷达 · 研究报告 · 风险管家"]
        A3["回答者端 answer.html<br/>手机可开"]
    end

    subgraph L2["② Agent 调度层"]
        B1["意图识别路由"]
        B2["多步任务规划"]
        B3["风险护栏 / 证据分级校验"]
    end

    subgraph L3["③ 经验决策层"]
        C1["结构化经验库<br/>13 字段规则"]
        C2["专家 Skills<br/>商机 / 选品 / 路线 / 风险"]
        C3["四级理性结论<br/>不承诺爆款"]
    end

    subgraph L4["④ 数据工具层"]
        D1["知乎开放平台<br/>站内检索 / 热榜 / 直答 / OAuth"]
        D2["DeepSeek 实时检索<br/>关税 / 汇率 / 日历 / 物流"]
        D3["tradehot-skill 上游<br/>公开政策与竞品数据"]
        D4["Kalodata / 成本计算器"]
    end

    subgraph L5["⑤ 记忆反馈层"]
        E1["用户资源画像"]
        E2["调研与测品状态机"]
        E3["经验卡片沉淀"]
    end

    L1 --> L2 --> L3 --> L4
    L4 --> L5
    L5 -.反馈.-> L3
```

**关键工程取舍**

- **零依赖后端**：`kanshan-app/server/` 只用 Node 内置模块，`npm install` 都不需要，解压即跑。
- **凭据职责分离**：App Key 只驻留服务端换取令牌，绝不下发浏览器；用户 OAuth token 只在服务端内存流转，不写前端、不写日志、不进仓库。
- **证据分级**：强制区分「官方规则 / 行业方法论 / 个人经验案例 / AI 推断」，每条结论带来源身份标注（认证 / 普通 / 机构）。
- **检索失败不编**：拿不到数据时返回 `missing_credentials` 或 `builtin-fallback`，而不是用样本语料冒充实时结果。
- **回答回流双通道**：HTTP + SSE 走公网（评委用手机也能答），BroadcastChannel 仅作同浏览器兜底。

---

## 五、快速开始

### 环境要求

- Node.js **≥ 22**（出海日报使用 `node:sqlite`）
- Chrome / Edge（安装插件时需要）
- 无需 `npm install`，无第三方运行时依赖

### 1. 起服务

```bash
cd kanshan-app
node --experimental-sqlite server/index.js
```

> Node 22.13 及以上可以不加 `--experimental-sqlite`，加了也无害。
> Windows 也可直接双击 `kanshan-app\start.bat`。

### 2. 打开页面

| 页面 | 地址 |
|---|---|
| 卖家端（刘看山悬浮窗） | http://127.0.0.1:4173/index.html?live=1 |
| 出海工作台 | http://127.0.0.1:4173/workbench.html?live=1 |
| 风险管家 | http://127.0.0.1:4173/workbench.html?live=1#risk |
| 出海日报 | http://127.0.0.1:4173/daily-brief/?embedded=1 |
| 回答者端 | http://127.0.0.1:4173/answer.html?ask=<邀请ID> |
| 刘看山小宠物 | http://127.0.0.1:4173/pet |
| 接口自检 | http://127.0.0.1:4173/api/health |

### 3. 装插件

`chrome://extensions` → 打开「开发者模式」→「加载已解压的扩展程序」→ 选择 `extension/` 目录。

插件默认指向线上演示地址，本地调试请把 `extension/background.js`、`extension/sidepanel.js` 顶部的 `BASE` 改回 `http://127.0.0.1:4173`。

### 4. 配置密钥（可选）

```bash
cd kanshan-app
cp .env.example .env
```

不填也能跑：模型未配置时界面会明示「模型未启用」，检索会走内置参考库并标注 `demo`，**不会用固定话术冒充回答**。

| 变量 | 用途 | 不填的后果 |
|---|---|---|
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | 通用对话（OpenAI 兼容端点，如 DeepSeek） | 显示「模型未启用」 |
| `DS_API_BASE_URL` / `DS_API_KEY` | DeepSeek 实时检索：关税 / 日历 / 汇率 / 竞争国 / 物流 | 回退内置参考库 |
| `ZHIHU_ACCESS_SECRET` | 知乎开放平台站内检索与热榜 | 检索状态 `missing_credentials` |
| `ZHIHU_OAUTH_APP_ID` / `ZHIHU_OAUTH_APP_KEY` | 知乎用户 OAuth 2.0 登录 | 「知乎登录」按钮提示未配置回跳 |
| `KALODATA_API_KEY` | 上架前核查 / 商品榜 | 该模块不可用 |
| `HOST` / `PORT` | 服务监听，默认 `127.0.0.1:4173` | — |

> ⚠️ `.env` 已被 `.gitignore` 忽略。**不要把真实密钥提交进仓库**，也不要把 `HOST` 改成 `0.0.0.0` 后裸奔公网 —— 服务本身不带鉴权。

### 5. 自测

```bash
npm test              # 单元自检：风险简报 / 页面标题 / 直答 / OAuth
npm run test:acceptance
curl http://127.0.0.1:4173/api/health
```

---

## 六、目录结构

```
.
├── kanshan-app/                 Node 服务 + 全部前端页面（零依赖）
│   ├── server/                  后端：检索编排 / 风险管家 / 翻译 / 日报 / OAuth
│   ├── kanshan/                 前端脚本：刘看山悬浮窗 / 工作台 / 风险雷达 / 翻译开关
│   ├── daily-brief/             出海日报（含已构建 dist/）
│   ├── data/                    运行时数据与样本语料
│   ├── vendor/tradehot-skill/   上游公开数据管线（见「致谢」）
│   ├── .env.example             配置模板
│   └── start.bat / start-daemon.bat
├── extension/                  知乎插件（Chrome MV3）
│   ├── background.js            Service Worker
│   ├── kanshan/                 content script：悬浮窗、卡片、宠物、发问
│   └── assets/pet/             刘看山小宠物动画
├── screenshots/                真机回归截图
├── docs/                       参赛文档、部署与交接说明
│   ├── 01_项目背景故事与网页端展示计划书.docx
│   ├── 02_评委评审版完整项目计划书.docx
│   ├── 看山出海_产品定位与功能说明书.docx
│   ├── 看山出海_产品界面合集.pdf   界面截图合集（12 页，可直接作为提交附件）
│   ├── DEPLOY.md               服务器部署与替换步骤
│   ├── HANDOVER.md             功能清单、密钥说明与已知限制
│   └── PACKAGE-README.md       交付包原始说明
├── install-autostart.ps1       开机自启计划任务安装脚本
└── LICENSE
```

---

## 七、主要接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 服务自检 |
| POST | `/api/kanshan/skills/chat` | 刘看山对话（附检索来源） |
| POST | `/api/kanshan/skills/research` | 出海调研 / 十维报告 |
| GET | `/api/kanshan/skills/hot` | 外贸热点 |
| POST | `/api/asks` | 创建「问当地人」邀请 |
| GET | `/api/events` | SSE 事件流（回答实时回流） |
| GET | `/api/zhihu/answerers` | 按关键词聚合真实答主（一键发问） |
| GET | `/api/zhihu/oauth/start` | 知乎 OAuth 2.0 授权入口 |
| POST | `/api/translate` | 全站翻译开关（只替换展示层） |
| GET | `/api/hot/digest` | 多源热点去重排序 |
| GET | `/api/tradehot/sources` | 上游数据源状态 |
| GET | `/api/opensource` | 开源依赖与运行时信息 |

---

## 八、已知限制（如实说明）

1. **知乎 OAuth 尚未跑通最后一环**：应用回调地址需在知乎后台登记 `https://<你的域名>/api/zhihu/oauth/callback` 后才能完成登录；在此之前「知乎登录」按钮会提示未配置回跳。
2. **tradehot 上游 Python 管线需额外环境**：未安装 Python 3 时接口自动回退内置同构报告（`engine: "builtin-fallback"`），不会返回空白。
3. **首次启动 `data/runtime.json` 为空**：邀请、报告、活动都是空的；演示语料在 `data/zhihu-sample.json`，检索会标注 demo 模式。
4. **DeepSeek 检索按次计费**：五库一轮最多 12 条 query，注意别反复空跑。
5. **TikTok Shop 接口处于权限验证期**：支持 CSV 导入与明确标注的沙盒数据演示。
6. **本项目是黑客松原型**，不是可直接商用上线的产品；四级结论、风险预警均为辅助决策，不构成投资或法律建议。

---

## 九、团队

知乎黑客松 S3「湾区共创季」· AI × 出海赛道

| GitHub |
|---|
| [@fionazhang676-oss](https://github.com/fionazhang676-oss) |
| [@bjs2333](https://github.com/bjs2333) |
| [@Leslie-afkafk](https://github.com/Leslie-afkafk) |
| [@MitterJ](https://github.com/MitterJ) |

---

## 十、致谢与声明

- **上游开源**：[`chnjames/tradehot-skill`](https://github.com/chnjames/tradehot-skill) —— 外贸热点与政策数据的公开管线，本项目通过 `vendor/tradehot-skill` 接入，`sources/*.json` 经归一化适配层合并读取。
- **平台能力**：知乎开放平台（站内检索 / 热榜 / 直答 / OAuth 2.0）、DeepSeek、Kalodata。
- **IP 声明**：「刘看山」为知乎官方 IP，相关形象素材仅用于本次黑客松演示，版权归知乎所有，不随本项目授权。
- **数据声明**：仓库内 `data/`、`screenshots/` 中的内容为演示样本或脱敏数据，不含真实用户隐私与生产密钥。

## License

[MIT](LICENSE) © 2026 看山出海团队
