# 功能清单与接手说明

打包时间：2026-12-07 02:10（Asia/Shanghai）。基线是「preview」这条最新代码线（DeepSeek 实时检索改造），并补回了另一条线独有的「一键发问 + 回答回流」能力。

## 一、这个包能做什么

| 模块 | 能力 | 用什么在跑 |
|---|---|---|
| 刘看山悬浮窗 | 知乎文章页右下角悬浮，点开即问；回答标来源，不编人名数字 | 扩展 content script + `/api/kanshan/skills/__chat` |
| 出海调研 | 按品类/市场检索知乎内容 → 结论卡片逐条标注来源身份（认证/普通/机构） | 知乎开放平台官方检索 + DeepSeek 编排 |
| 问当地人 / 问专业的人 | 生成邀请链接 → 对方在 `answer.html` 答 → 卖家端实时回流 | SSE + `/api/asks` |
| 一键发问 | 按关键词检索真实答主，聚合成候选列表，「去提问」打开知乎提问页并预填问题 | `/api/zhihu/answerers` + 扩展 `ask-pick.js` |
| 风险管家 | 关税 / 认证 / 平台规则 / 汇率 / 日历风险，带原文链接 | DeepSeek 五库实时检索（`DS_AUTO_LIVE=true`） |
| 出海日报 | 日报页 + 平台动态 / 营销趋势 / 关税汇率板块 | 已构建的 `daily-brief/dist`（`node:sqlite` 落地） |
| 全站翻译 | 页面右上角切「原文/中文」，只替换展示层文本 | `/api/translate` + `translate-toggle.js` |
| 外贸热点 | 多源抓取、去重、热度排序，30 分钟一轮 | `/api/hot/digest` |
| 发回知乎 | 汇总已印证结论生成草稿，引用答主 | 确定性编排（不依赖模型，稳定出稿） |

## 二、相比上一版包的增量

1. **刘看山对话改走 DeepSeek + 官方实时检索**（`KANSHAN_CHAT_ENGINE=ds`），不再依赖 Gemini 中转，国内服务器直连可用；回答会附「检索来源」卡片与原文链接。
2. **风险管家里程碑**：`RISK_ENGINE=ds`，关税 / 合规 / 汇率查询全部带原文出处，检索不到就说检索不到。
3. **全站翻译开关**：原文始终保留在 DOM 里，随时切回，不存在"翻译覆盖原文"的问题。
4. **一键发问补齐**：`/api/zhihu/answerers` 按作者聚合检索结果（同名合并、保留最高赞代表作），扩展侧 `ask-pick.js` 渲染候选卡片并跳转知乎提问页预填。
5. **回答回流双通道**：`answer-connect.js` 走 HTTP + SSE（公网可跨设备答题），`BroadcastChannel` 仅作同浏览器兜底——评委用手机打开链接也能答。
6. **tradehot 上游失败自动回退**：服务器没装 Python 时，不再返回空白 markdown，而是回退到内置同构报告（`engine: "builtin-fallback"`）。
7. **插件默认指向线上服务**：`https://kanshan.rgsga.xyz`（本地调试改回 `127.0.0.1:4173` 即可，见 `background.js` / `sidepanel.js` 顶部注释）。

## 三、`.env` 里配了什么（不写明文，只说用途）

| 变量 | 用途 | 线上状态 |
|---|---|---|
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | DeepSeek 官方，`deepseek-chat` | 可用 |
| `DS_API_KEY` / `DS_AUTO_LIVE` / `DS_MAX_QUERIES_PER_RUN` | 五库实时检索（关税/日历/汇率/竞争国/物流） | 可用，一轮 12 条 query |
| `ZHIHU_ACCESS_SECRET` | 知乎开放平台官方检索 | 可用（本机实测能返回真实答主） |
| `ZHIHU_OAUTH_APP_ID` / `APP_KEY` / `REDIRECT_URI` | 知乎用户登录 | 待登记 https 回调 |
| `KALODATA_API_KEY` | 上架前核查 / 商品榜 | 已填 |
| `GEMINI_API_KEY` / `RELAY_*` | Gemini 中转（备用通道） | 保留，主链路已不用 |
| `GEMINI_HTTPS_PROXY` | 本机代理，**服务器上已清空** | — |
| `HOST=127.0.0.1` / `PORT=4173` | 只给隧道回源 | 与 cloudflared 配置一致 |

## 四、已知限制（如实说明，不粉饰）

1. **知乎 OAuth 尚未跑通最后一环**：应用 1302 的 `https://kanshan.rgsga.xyz/api/zhihu/oauth/callback` 需要在知乎后台登记后才能完成登录；在此之前「知乎登录」按钮会提示未配置回跳。
2. **tradehot 上游 Python 管线在服务器上不可用**：`python` 为 `null`，接口会自动回退内置报告；要跑真实上游需在服务器装 Python 3 并配依赖。
3. **首次启动 `data/runtime.json` 为空**：邀请、报告、活动都是空的（演示用的样本语料在 `data/zhihu-sample.json`，检索会标注 demo 模式）。不要拿旧 runtime.json 覆盖，会带进测试脏数据。
4. **DeepSeek 检索按次计费**（官方约 $0.75 / 千次成功请求），五库一轮最多 12 条 query，注意别反复空跑。
5. **`.env` 是明文**：包里带着全部密钥，只走私下渠道；比赛结束建议轮换 DeepSeek / 知乎 / Kalodata / Gemini 四个 key。

## 五、自测方法（30 秒）

```powershell
curl https://kanshan.rgsga.xyz/api/health
curl "https://kanshan.rgsga.xyz/api/zhihu/answerers?q=宠物饮水机%20美国&limit=3"
curl https://kanshan.rgsga.xyz/api/translate
```

三个都返回 `{"data":...}` 就没有问题。前端可以顺手点：

- `index.html?live=1`：问一句「宠物饮水机在美国要过什么认证」，看来源卡片；
- `workbench.html?live=1`：切到风险雷达，看关税/合规是否带原文链接；
- 生成一条邀请 → 手机打开 `answer.html?ask=...` → 回答后卖家端是否实时出现。
