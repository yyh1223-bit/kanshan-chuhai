---
name: kanshan-trade-policy
description: 跨境电商与外贸的政策查询 Skill。输入市场与品类，输出平台政策、关税与准入要求，每条带来源、生效时间与官方原文链接；高风险事项强制提示复核。适用于「美国宠物用品关税和认证」「TikTok Shop 新规」「德国包装法怎么注册」这类问题。
version: 1.0.0
license: 数据与规则参考自 tradehot-skill（https://github.com/chnjames/tradehot-skill）
---

# 看山 · 出海政策查询 Skill

把「平台政策 + 关税准入 + 风险预警」整理成可以直接照着办事的条目，每条都带来源和原文链接。
不替代法律、税务、海关或合规专业意见。

## 什么时候用

- 卖家问「这个市场能不能进、要什么认证、税率多少」
- 卖家问「平台最近有什么新规会影响我的店」
- 调研报告需要补一段「合规与准入」板块
- 热点推送里出现高风险条目，需要展开成可执行清单

## 输入

| 字段 | 必填 | 说明 |
|---|---|---|
| market | 是 | `US` / `EU` / `DE` / `SEA` / `AR`，也接受中文「美国」「德国」「欧洲」「东南亚」 |
| category | 否 | 品类，如「宠物用品」「智能家居」「家具」 |
| platform | 否 | `Amazon` / `TikTok Shop` / `Shopee` |
| hs_code | 否 | 用于精确匹配关税条目 |

## 输出

一个结构化对象，前端按 `policy` / `feed` / `sources` / `notice` 四种卡片渲染：

```json
{
  "reply": "一句话结论",
  "cards": [
    { "type": "policy", "title": "平台与官方政策（美国）", "items": [
      { "region": "US", "title": "…", "status": "高风险", "statusTone": "danger",
        "effective": "2026-11-26", "summary": "…", "source": "CPSC", "url": "https://…" }
    ] },
    { "type": "feed", "title": "风险预警", "items": [ { "tag": "高风险", "title": "…", "summary": "…", "heat": 84 } ] },
    { "type": "sources", "title": "官方与一手来源", "items": [ { "kind": "gov", "title": "…", "url": "https://…" } ] },
    { "type": "notice", "tone": "warn", "text": "关税、认证、平台处罚等必须以官方原文为准。" }
  ]
}
```

## 工作流

```
市场/品类识别 → 平台政策条目检索 → 关税与准入参考库匹配
→ 高风险标记 → 生成可点击原文 → 输出卡片 + 复核提示
```

## 数据源

| 文件 | 用途 |
|---|---|
| `data/tradehot/items.json` | 平台公告、官方通告、行业情报（含 risk / confidence / published_date） |
| `data/tradehot/tariff_reference.json` | 品类级 HS Code、MFN 税率、加征提示、认证清单、官方税则链接 |
| `data/tradehot/rss_sources.json` | 官方与政府 RSS / JSON 源，开启后由热点管线定时抓取 |
| `data/tradehot/user_config.json` | 关注市场 / 平台 / 品类 / HS Code，用于排序加权 |

### 接入上游仓库时的字段差异（重要）

上游 `tradehot-skill`（https://github.com/chnjames/tradehot-skill）的 `sources/*.json`
与上表的内部 schema **并不同构**，直接读取会取到 `undefined`：

| 字段 | 上游 schema | 本项目 schema |
|---|---|---|
| 偏好市场 | `focus_markets: ["United States"]` | `markets: ["US"]` |
| 偏好平台 / 品类 / HS | `focus_platforms` / `focus_categories` / `focus_hs_codes` | `platforms` / `categories` / `hs_codes` |
| 报告窗口 | `report_defaults.window_days` | `window_days` |
| 关税条目 | `entries[].markets{US:{mfn_rate, section_301, certifications[]…}}` | `items[]{market, mfn_rate, additional, certification[]}` |
| 外贸日历 | `events[].name` / `markets[]` / `prep_lead_days` | `events[].title` / `market` / `lead_days` |

本项目通过 `server/vendor-adapter.js` 做**归一化适配**：把上游数据转成上表的内部 schema，
再与内置数据按业务主键**合并**（不是覆盖），因此上游条目与内置条目能在同一个报告里共存。
品类与市场在中英文之间也做了双向映射（`pet products` ↔ `宠物用品`，`United States` ↔ `US`）。

克隆上游后自动生效：

```bash
git clone https://github.com/chnjames/tradehot-skill.git vendor/tradehot-skill
# 网络受限时可下载 tarball：
curl -L -o th.tar.gz https://codeload.github.com/chnjames/tradehot-skill/tar.gz/refs/heads/main
mkdir -p vendor && tar xzf th.tar.gz -C vendor && mv vendor/tradehot-skill-main vendor/tradehot-skill
```

上游独有的 `fx_risk.json`（汇率与支付风险）、`competitors.json`（竞争国）、
`logistics_hotspots.json`（物流热点）会被自动转成标准情报条目参与热度打分（当前 28 条）。
官方 Python 管线可通过 `POST /api/tradehot/upstream` 调用，生成上游模板的 Markdown 报告。

## 调用方式

```bash
# 通过本项目的服务
curl -X POST http://localhost:4173/api/kanshan/skills/policy \
  -H 'Content-Type: application/json' \
  -d '{"text":"美国宠物用品关税和认证","data":{"market":"美国","category":"宠物用品"}}'

# 直接取结构化结果（不含 AI 改写）
curl 'http://localhost:4173/api/policy?market=US&category=宠物用品'
```

## 规则与边界

1. **必须带来源**：没有官方或平台原文链接的条目不得进入 `policy` 卡片，只能作为「线索」放进 `feed`。
2. **必须标时间**：`effective` 写生效日期；未知则写「以最新公告为准」。
3. **高风险必须提示**：关税、认证、召回、制裁、平台处罚类条目的 `statusTone` 用 `danger`，并附 `notice` 提示复核。
4. **不自动下结论**：不对「能不能进」做合规裁定，只给条件和参考。
5. **不编造税号**：HS Code 只能来自 `tariff_reference.json` 或用户提供。

## 安装

这个 Skill 依赖本项目的 `data/tradehot/` 与 `/api/policy`。两种用法：

1. **作为本项目的内置技能**：无需安装，服务启动后即生效（看山面板 → 政策查询）。
2. **作为独立 Agent Skill**：把 `skills/tradehot-policy/` 与 `data/tradehot/` 一起拷到目标 Agent 的 skills 目录，并把 `data/tradehot` 的绝对路径写进运行环境。
3. **复用上游完整能力**：`git clone https://github.com/chnjames/tradehot-skill.git vendor/tradehot-skill`，服务会自动优先读上游 `sources/*.json`，并可通过 `runUpstreamPipeline()` 调用其 `run_pipeline.py` 生成 9 类官方模板报告。
