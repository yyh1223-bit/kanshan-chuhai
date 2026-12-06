/* 看山插件壳 · 样式（注入到 Shadow DOM，不会污染宿主页面）
 * 设计变量集中在 :host 里，改色/改圆角只需改这里。
 */
(function () {
  window.Kanshan = window.Kanshan || {};
  window.Kanshan.styles = `
:host {
  --ks-primary: #056DE8;
  --ks-primary-hover: #0459C2;
  --ks-primary-weak: #EBF3FF;
  --ks-text: #121212;
  --ks-text-2: #444A59;
  --ks-text-3: #8590A6;
  --ks-border: #EBECF0;
  --ks-bg: #FFFFFF;
  --ks-bg-2: #F6F7F9;
  --ks-bg-3: #EEF0F4;
  --ks-danger: #E5484D;
  --ks-danger-weak: #FDECEC;
  --ks-warn: #E8870E;
  --ks-warn-weak: #FFF4E5;
  --ks-success: #12A150;
  --ks-success-weak: #E7F7EE;
  --ks-radius: 12px;
  --ks-radius-lg: 18px;
  --ks-shadow: 0 12px 40px rgba(18, 18, 18, .14), 0 2px 8px rgba(18, 18, 18, .06);
  --ks-panel-w: 400px;
  --ks-panel-h: min(680px, calc(100vh - 48px));
  --ks-font: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif;
  all: initial;
}
*, *::before, *::after { box-sizing: border-box; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
button:focus-visible, textarea:focus-visible, [tabindex]:focus-visible { outline: 2px solid var(--ks-primary); outline-offset: 2px; }
svg { display: block; flex-shrink: 0; }
.ks-root { font-family: var(--ks-font); font-size: 14px; line-height: 1.6; color: var(--ks-text); -webkit-font-smoothing: antialiased; }

/* ---------- 悬浮按钮 ---------- */
.ks-fab { position: fixed; width: 56px; height: 56px; border-radius: 50%; background: var(--ks-bg); box-shadow: var(--ks-shadow); display: grid; place-items: center; transition: transform .2s ease, opacity .2s ease; }
.ks-fab:hover { transform: translateY(-2px); }
.ks-fab img, .ks-fab .ks-avatar-ph { width: 44px; height: 44px; border-radius: 50%; }
.ks-fab.is-hidden { opacity: 0; pointer-events: none; transform: scale(.8); }
.ks-badge { position: absolute; top: -2px; right: -2px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--ks-danger); color: #fff; font-size: 11px; font-weight: 600; line-height: 18px; text-align: center; border: 2px solid #fff; box-sizing: content-box; }
.ks-badge[hidden] { display: none; }

.ks-avatar-ph { display: grid; place-items: center; background: var(--ks-primary-weak); color: var(--ks-primary); font-weight: 600; font-size: 12px; letter-spacing: .5px; }

/* ---------- 推送气泡 ---------- */
.ks-toast { position: fixed; width: 300px; background: var(--ks-bg); border-radius: var(--ks-radius); box-shadow: var(--ks-shadow); padding: 12px 14px; animation: ks-pop .25s ease; }
.ks-toast-head { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ks-text-3); margin-bottom: 4px; }
.ks-toast-head .ks-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--ks-danger); }
.ks-toast-title { font-weight: 600; font-size: 14px; margin-bottom: 2px; }
.ks-toast-text { font-size: 13px; color: var(--ks-text-2); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ks-toast-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
.ks-toast-close { position: absolute; top: 8px; right: 8px; color: var(--ks-text-3); }

/* ---------- 面板 ---------- */
.ks-panel { position: fixed; width: var(--ks-panel-w); height: var(--ks-panel-h); background: var(--ks-bg); border-radius: var(--ks-radius-lg); box-shadow: var(--ks-shadow); display: flex; flex-direction: column; overflow: hidden; transform-origin: bottom right; transition: width .25s ease, height .25s ease; animation: ks-pop .22s ease; }
.ks-panel[hidden] { display: none; }
.ks-panel.is-expanded { --ks-panel-w: min(760px, calc(100vw - 48px)); --ks-panel-h: calc(100vh - 48px); }
@keyframes ks-pop { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }

.ks-header { position: relative; height: 52px; flex-shrink: 0; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 10px; border-bottom: 1px solid transparent; }
.ks-header-right { justify-content: flex-end; }
.ks-header.is-scrolled { border-bottom-color: var(--ks-border); }
.ks-header-group { display: flex; align-items: center; gap: 2px; }
.ks-icon-btn { width: 32px; height: 32px; border-radius: 8px; display: grid; place-items: center; color: var(--ks-text-2); }
.ks-icon-btn:hover { background: var(--ks-bg-2); color: var(--ks-text); }
.ks-title-btn { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 8px; font-weight: 600; font-size: 15px; }
.ks-title-btn:hover { background: var(--ks-bg-2); }
.ks-mode-pill { font-size: 11px; font-weight: 600; color: var(--ks-primary); background: var(--ks-primary-weak); padding: 1px 8px; border-radius: 10px; }

.ks-menu { position: absolute; top: 48px; left: 50%; transform: translateX(-50%); min-width: 220px; background: var(--ks-bg); border-radius: var(--ks-radius); box-shadow: var(--ks-shadow); padding: 6px; z-index: 5; }
.ks-menu[hidden] { display: none; }
.ks-menu-item { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; text-align: left; }
.ks-menu-item:hover { background: var(--ks-bg-2); }
.ks-menu-item .ks-menu-sub { display: block; font-size: 12px; color: var(--ks-text-3); }
.ks-menu-item .ks-check { margin-left: auto; color: var(--ks-primary); }

/* ---------- 主体滚动区 ---------- */
.ks-body { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 4px 16px 16px; scroll-behavior: smooth; }
.ks-body::-webkit-scrollbar { width: 6px; }
.ks-body::-webkit-scrollbar-thumb { background: #D5D8DE; border-radius: 3px; }

/* 首页 */
.ks-home { padding-top: 12px; }
.ks-home-avatar { width: 72px; height: 72px; border-radius: 50%; margin-bottom: 12px; }
.ks-home-avatar.ks-avatar-ph { font-size: 15px; }
.ks-greeting { font-size: 20px; font-weight: 600; line-height: 1.4; margin: 0 0 4px; }
.ks-greeting-sub { font-size: 13px; color: var(--ks-text-3); margin: 0 0 16px; }

.ks-hot-strip { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: var(--ks-radius); background: linear-gradient(90deg, #FFF3F0, #FFF9F2); margin-bottom: 14px; text-align: left; }
.ks-hot-strip:hover { filter: brightness(.98); }
.ks-hot-strip .ks-hot-icon { width: 28px; height: 28px; border-radius: 8px; background: #fff; display: grid; place-items: center; color: #F2542D; }
.ks-hot-strip .ks-hot-text { flex: 1; min-width: 0; }
.ks-hot-strip .ks-hot-title { font-weight: 600; font-size: 13px; }
.ks-hot-strip .ks-hot-sub { font-size: 12px; color: var(--ks-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ks-hot-count { font-size: 11px; font-weight: 600; color: #fff; background: #F2542D; border-radius: 9px; padding: 0 7px; line-height: 18px; }

.ks-section-label { font-size: 12px; color: var(--ks-text-3); margin: 4px 0 8px; display: flex; justify-content: space-between; align-items: center; }
.ks-skill-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
.ks-panel.is-expanded .ks-skill-grid { grid-template-columns: repeat(3, 1fr); }
.ks-skill-tile { display: flex; gap: 10px; align-items: flex-start; padding: 10px; border-radius: var(--ks-radius); background: var(--ks-bg-2); text-align: left; transition: background .15s, box-shadow .15s; }
.ks-skill-tile:hover { background: var(--ks-bg); box-shadow: inset 0 0 0 1px var(--ks-border), 0 2px 8px rgba(0,0,0,.05); }
.ks-skill-icon { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; flex-shrink: 0; }
.ks-skill-name { font-weight: 600; font-size: 13px; line-height: 1.4; }
.ks-skill-desc { font-size: 12px; color: var(--ks-text-3); line-height: 1.45; margin-top: 2px; }

.ks-suggest-list { display: flex; flex-direction: column; gap: 4px; }
.ks-suggest { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 10px; text-align: left; }
.ks-suggest:hover { background: var(--ks-bg-2); }
.ks-suggest svg { color: var(--ks-text-2); }

.ks-page-hint { margin-top: 14px; padding: 10px 12px; border-radius: var(--ks-radius); border: 1px dashed #C9D6EA; font-size: 12px; color: var(--ks-text-2); display: flex; gap: 8px; align-items: flex-start; }
.ks-page-hint b { color: var(--ks-text); font-weight: 600; }
.ks-page-hint .ks-link { color: var(--ks-primary); }

/* ---------- 对话 ---------- */
.ks-thread { display: flex; flex-direction: column; gap: 18px; padding-top: 8px; }
.ks-msg-user { align-self: flex-end; max-width: 86%; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.ks-msg-user .ks-bubble { background: var(--ks-primary-weak); color: var(--ks-text); padding: 9px 12px; border-radius: 14px 14px 4px 14px; white-space: pre-wrap; word-break: break-word; font-size: 14px; max-height: 180px; overflow: hidden; position: relative; }
.ks-msg-user .ks-bubble.is-clamped::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 40px; background: linear-gradient(transparent, var(--ks-primary-weak)); }
.ks-skill-tag { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 600; padding: 1px 8px 1px 4px; border-radius: 10px; }
.ks-skill-tag .ks-skill-icon { width: 18px; height: 18px; border-radius: 5px; }
.ks-skill-tag .ks-skill-icon svg { width: 12px; height: 12px; }
.ks-file-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; background: var(--ks-bg-2); border-radius: 8px; padding: 4px 8px; color: var(--ks-text-2); max-width: 220px; }
.ks-file-chip span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.ks-msg-ai { display: flex; gap: 10px; align-items: flex-start; }
.ks-msg-ai > .ks-ai-avatar { width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0; font-size: 10px; }
.ks-msg-ai > .ks-ai-content { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.ks-ai-text { white-space: pre-wrap; word-break: break-word; }

/* 执行步骤 */
.ks-steps { background: var(--ks-bg-2); border-radius: 10px; padding: 8px 12px; font-size: 12px; color: var(--ks-text-2); }
.ks-steps-head { display: flex; align-items: center; gap: 6px; width: 100%; text-align: left; font-size: 12px; color: var(--ks-text-2); }
.ks-steps-head .ks-chev { margin-left: auto; transition: transform .2s; }
.ks-steps.is-collapsed .ks-steps-list { display: none; }
.ks-steps.is-collapsed .ks-chev { transform: rotate(-90deg); }
.ks-steps-list { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.ks-step { display: flex; align-items: center; gap: 8px; }
.ks-step-dot { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid #C5CAD3; display: grid; place-items: center; flex-shrink: 0; }
.ks-step.is-active .ks-step-dot { border-color: var(--ks-primary); border-top-color: transparent; animation: ks-spin .8s linear infinite; }
.ks-step.is-done .ks-step-dot { border-color: var(--ks-success); background: var(--ks-success); color: #fff; }
.ks-step.is-pending { color: var(--ks-text-3); }
@keyframes ks-spin { to { transform: rotate(360deg); } }

.ks-demo-flag { align-self: flex-start; font-size: 11px; color: var(--ks-warn); background: var(--ks-warn-weak); padding: 1px 8px; border-radius: 10px; }

/* 消息操作栏 */
.ks-msg-actions { display: flex; align-items: center; gap: 2px; color: var(--ks-text-3); }
.ks-msg-actions .ks-icon-btn { width: 28px; height: 28px; color: var(--ks-text-3); }
.ks-msg-actions .ks-icon-btn.is-on { color: var(--ks-primary); }
.ks-followups { display: flex; flex-wrap: wrap; gap: 6px; }
.ks-chip { font-size: 12px; padding: 5px 10px; border-radius: 14px; border: 1px solid var(--ks-border); background: var(--ks-bg); color: var(--ks-text-2); display: inline-flex; align-items: center; gap: 4px; }
.ks-chip:hover { border-color: var(--ks-primary); color: var(--ks-primary); }

/* ---------- 卡片通用 ---------- */
.ks-card { border: 1px solid var(--ks-border); border-radius: var(--ks-radius); background: var(--ks-bg); overflow: hidden; }
.ks-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px 0; }
.ks-card-title { font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
.ks-card-extra { font-size: 12px; color: var(--ks-text-3); }
.ks-card-body { padding: 8px 12px 12px; }
.ks-tag { display: inline-flex; align-items: center; font-size: 11px; font-weight: 600; padding: 0 7px; line-height: 18px; border-radius: 9px; white-space: nowrap; }
.ks-tag.is-high { background: var(--ks-danger-weak); color: var(--ks-danger); }
.ks-tag.is-mid { background: var(--ks-warn-weak); color: var(--ks-warn); }
.ks-tag.is-low { background: var(--ks-success-weak); color: var(--ks-success); }
.ks-tag.is-info { background: var(--ks-primary-weak); color: var(--ks-primary); }
.ks-tag.is-muted { background: var(--ks-bg-3); color: var(--ks-text-2); }
.ks-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 14px; border-radius: 8px; font-size: 13px; font-weight: 500; }
.ks-btn-primary { background: var(--ks-primary); color: #fff; }
.ks-btn-primary:hover { background: var(--ks-primary-hover); }
.ks-btn-ghost { background: var(--ks-bg-2); color: var(--ks-text); }
.ks-btn-ghost:hover { background: var(--ks-bg-3); }
.ks-btn-sm { height: 28px; padding: 0 10px; font-size: 12px; }
.ks-link { color: var(--ks-primary); text-decoration: none; }
.ks-link:hover { text-decoration: underline; }

/* summary */
.ks-card-summary .ks-card-body { font-size: 14px; color: var(--ks-text); }
.ks-card-summary ul { margin: 4px 0 0; padding-left: 18px; }
.ks-card-summary li { margin: 2px 0; }

/* score */
.ks-score { display: flex; align-items: center; gap: 14px; }
.ks-gauge { position: relative; width: 64px; height: 64px; flex-shrink: 0; }
.ks-gauge svg { width: 64px; height: 64px; transform: rotate(-90deg); }
.ks-gauge-num { position: absolute; inset: 0; display: grid; place-items: center; font-size: 18px; font-weight: 700; }
.ks-score-label { font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
.ks-score-note { font-size: 12px; color: var(--ks-text-3); margin-top: 2px; }

/* kv */
.ks-kv { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; font-size: 13px; }
.ks-kv dt { color: var(--ks-text-3); white-space: nowrap; }
.ks-kv dd { margin: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; word-break: break-word; }

/* table */
.ks-table-wrap { overflow-x: auto; margin: 0 -12px; padding: 0 12px; }
.ks-table { width: 100%; border-collapse: collapse; font-size: 12px; min-width: 100%; }
.ks-table th { text-align: left; font-weight: 500; color: var(--ks-text-3); padding: 6px 8px; border-bottom: 1px solid var(--ks-border); white-space: nowrap; }
.ks-table td { padding: 7px 8px; border-bottom: 1px solid var(--ks-bg-3); vertical-align: top; }
.ks-table tr:last-child td { border-bottom: 0; }
.ks-table th:first-child, .ks-table td:first-child { padding-left: 0; }

/* risks */
.ks-risk-list { display: flex; flex-direction: column; gap: 8px; }
.ks-risk { border-radius: 10px; background: var(--ks-bg-2); padding: 9px 10px; }
.ks-risk-head { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; font-size: 13px; font-weight: 600; }
.ks-risk-head .ks-chev { margin-left: auto; color: var(--ks-text-3); transition: transform .2s; }
.ks-risk.is-open .ks-chev { transform: rotate(180deg); }
.ks-risk-detail { display: none; font-size: 12px; color: var(--ks-text-2); margin-top: 6px; }
.ks-risk.is-open .ks-risk-detail { display: block; }
.ks-evidence { margin-top: 6px; padding: 6px 8px; border-left: 3px solid #D5D8DE; background: var(--ks-bg); border-radius: 0 6px 6px 0; font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 11.5px; color: var(--ks-text-2); white-space: pre-wrap; }

/* checklist */
.ks-progress { height: 6px; border-radius: 3px; background: var(--ks-bg-3); overflow: hidden; margin-bottom: 10px; }
.ks-progress > i { display: block; height: 100%; background: var(--ks-primary); border-radius: 3px; transition: width .3s; }
.ks-check-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.ks-check-item { display: flex; align-items: flex-start; gap: 10px; padding: 6px 0; cursor: pointer; font-size: 13px; }
.ks-check-box { width: 16px; height: 16px; border-radius: 4px; border: 1.5px solid #C5CAD3; flex-shrink: 0; margin-top: 2px; display: grid; place-items: center; color: #fff; }
.ks-check-item.is-done .ks-check-box { background: var(--ks-primary); border-color: var(--ks-primary); }
.ks-check-item.is-done .ks-check-text { color: var(--ks-text-3); text-decoration: line-through; }
.ks-check-note { display: block; font-size: 12px; color: var(--ks-text-3); text-decoration: none; }

/* metrics */
.ks-metrics { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
.ks-panel.is-expanded .ks-metrics { grid-template-columns: repeat(4, 1fr); }
.ks-metric { background: var(--ks-bg-2); border-radius: 10px; padding: 10px; }
.ks-metric-label { font-size: 12px; color: var(--ks-text-3); }
.ks-metric-value { font-size: 18px; font-weight: 700; line-height: 1.3; margin-top: 2px; }
.ks-metric-delta { font-size: 12px; font-weight: 600; }
.ks-metric-delta.is-up { color: var(--ks-success); }
.ks-metric-delta.is-down { color: var(--ks-danger); }
.ks-spark { width: 100%; height: 28px; margin-top: 4px; }

/* draft */
.ks-draft-tabs { display: flex; gap: 4px; }
.ks-draft-tab { font-size: 12px; padding: 2px 10px; border-radius: 12px; color: var(--ks-text-2); }
.ks-draft-tab.is-on { background: var(--ks-primary-weak); color: var(--ks-primary); font-weight: 600; }
.ks-draft-text { background: var(--ks-bg-2); border-radius: 10px; padding: 10px 12px; font-size: 13px; white-space: pre-wrap; word-break: break-word; outline: none; max-height: 260px; overflow-y: auto; }
.ks-draft-text:focus { box-shadow: inset 0 0 0 1.5px var(--ks-primary); background: var(--ks-bg); }
.ks-draft-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; font-size: 12px; color: var(--ks-text-3); }

/* feed */
.ks-feed { display: flex; flex-direction: column; }
.ks-feed-item { padding: 10px 0; border-bottom: 1px solid var(--ks-bg-3); }
.ks-feed-item:first-child { padding-top: 2px; }
.ks-feed-item:last-child { border-bottom: 0; padding-bottom: 0; }
.ks-feed-meta { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ks-text-3); margin-bottom: 3px; }
.ks-feed-title { font-weight: 600; font-size: 14px; line-height: 1.45; }
.ks-feed-sum { font-size: 13px; color: var(--ks-text-2); margin-top: 2px; }
.ks-feed-actions { display: flex; gap: 6px; margin-top: 6px; }
.ks-heat { color: #F2542D; font-weight: 600; }

/* prefs */
.ks-pref-group + .ks-pref-group { margin-top: 10px; }
.ks-pref-label { font-size: 12px; color: var(--ks-text-3); margin-bottom: 6px; }
.ks-pref-opts { display: flex; flex-wrap: wrap; gap: 6px; }
.ks-pref-opt { font-size: 12px; padding: 4px 12px; border-radius: 14px; border: 1px solid var(--ks-border); }
.ks-pref-opt.is-on { border-color: var(--ks-primary); color: var(--ks-primary); background: var(--ks-primary-weak); font-weight: 600; }

/* policy */
.ks-policy { padding: 10px 0; border-bottom: 1px solid var(--ks-bg-3); }
.ks-policy:first-child { padding-top: 2px; }
.ks-policy:last-child { border-bottom: 0; padding-bottom: 0; }
.ks-policy-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ks-policy-title { font-weight: 600; font-size: 14px; margin-top: 4px; }
.ks-policy-meta { font-size: 12px; color: var(--ks-text-3); margin-top: 2px; }
.ks-policy-sum { font-size: 13px; color: var(--ks-text-2); margin-top: 4px; }

/* sources */
.ks-sources { display: flex; flex-direction: column; gap: 6px; }
.ks-source { display: flex; gap: 10px; align-items: flex-start; padding: 8px 10px; border-radius: 10px; background: var(--ks-bg-2); text-decoration: none; color: inherit; }
.ks-source:hover { background: var(--ks-bg-3); }
.ks-source-icon { width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center; font-size: 11px; font-weight: 700; color: #fff; flex-shrink: 0; }
.ks-source-title { font-size: 13px; font-weight: 500; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ks-source-meta { font-size: 11.5px; color: var(--ks-text-3); margin-top: 1px; }

/* actions card */
.ks-actions-row { display: flex; flex-wrap: wrap; gap: 8px; }
.ks-action-btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 10px; background: var(--ks-bg-2); font-size: 13px; font-weight: 500; }
.ks-action-btn:hover { background: var(--ks-primary-weak); color: var(--ks-primary); }
.ks-action-btn .ks-skill-icon { width: 20px; height: 20px; border-radius: 6px; }
.ks-action-btn .ks-skill-icon svg { width: 13px; height: 13px; }

/* notice */
.ks-notice { display: flex; gap: 8px; align-items: flex-start; font-size: 12px; padding: 8px 10px; border-radius: 10px; }
.ks-notice.is-warn { background: var(--ks-warn-weak); color: #8A5300; }
.ks-notice.is-info { background: var(--ks-primary-weak); color: #0B4FA8; }
.ks-notice.is-danger { background: var(--ks-danger-weak); color: #A3262A; }

/* ---------- 输入区 ---------- */
.ks-composer { flex-shrink: 0; padding: 8px 16px 6px; position: relative; }
.ks-input-box { border: 1px solid #D5D8DE; border-radius: 14px; background: var(--ks-bg); padding: 8px 10px 6px; transition: border-color .15s, box-shadow .15s; }
.ks-input-box:focus-within { border-color: var(--ks-primary); box-shadow: 0 0 0 3px rgba(5, 109, 232, .1); }
.ks-input-box.is-drag { border-style: dashed; border-color: var(--ks-primary); background: var(--ks-primary-weak); }
.ks-input-top { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 4px; }
.ks-input-top:empty { display: none; }
.ks-active-skill { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 600; padding: 2px 4px 2px 4px; border-radius: 8px; }
.ks-active-skill .ks-skill-icon { width: 18px; height: 18px; border-radius: 5px; }
.ks-active-skill .ks-skill-icon svg { width: 12px; height: 12px; }
.ks-active-skill button { width: 16px; height: 16px; display: grid; place-items: center; border-radius: 4px; opacity: .7; }
.ks-active-skill button:hover { opacity: 1; background: rgba(0,0,0,.06); }
.ks-file-chip button { opacity: .6; }
.ks-file-chip button:hover { opacity: 1; }
.ks-textarea { width: 100%; border: 0; outline: none; resize: none; font: inherit; font-size: 14px; line-height: 1.55; color: var(--ks-text); background: transparent; min-height: 44px; max-height: 160px; padding: 2px 2px; display: block; }
.ks-textarea::placeholder { color: #A5ABB8; }
.ks-textarea:focus-visible { outline: none; }
.ks-input-bar { display: flex; align-items: center; gap: 2px; }
.ks-input-bar .ks-icon-btn { width: 30px; height: 30px; color: var(--ks-text-3); }
.ks-input-bar .ks-icon-btn:hover { color: var(--ks-text); }
.ks-hint { font-size: 11.5px; color: #A5ABB8; margin-left: 4px; }
.ks-send { margin-left: auto; width: 32px; height: 32px; border-radius: 50%; background: var(--ks-primary); color: #fff; display: grid; place-items: center; transition: opacity .15s, background .15s; }
.ks-send:disabled { background: #C9CED8; cursor: not-allowed; }
.ks-send.is-stop { background: var(--ks-text); }
.ks-disclaimer { text-align: center; font-size: 11px; color: #A5ABB8; padding: 6px 0 2px; }

/* 技能选择浮层（/ 命令） */
.ks-picker { position: absolute; left: 16px; right: 16px; bottom: calc(100% - 4px); background: var(--ks-bg); border-radius: var(--ks-radius); box-shadow: var(--ks-shadow); padding: 6px; max-height: 320px; overflow-y: auto; z-index: 4; }
.ks-picker[hidden] { display: none; }
.ks-picker-title { font-size: 11.5px; color: var(--ks-text-3); padding: 4px 8px 6px; }
.ks-picker-item { width: 100%; display: flex; gap: 10px; align-items: center; padding: 7px 8px; border-radius: 8px; text-align: left; }
.ks-picker-item.is-hl { background: var(--ks-bg-2); }
.ks-picker-item .ks-skill-icon { width: 28px; height: 28px; border-radius: 8px; }
.ks-picker-item .ks-skill-icon svg { width: 16px; height: 16px; }
.ks-picker-item kbd { margin-left: auto; font-family: inherit; font-size: 11px; color: var(--ks-text-3); }

/* ---------- 历史抽屉 ---------- */
.ks-drawer-mask { position: absolute; inset: 0; background: rgba(18,18,18,.18); z-index: 6; animation: ks-fade .2s; }
.ks-drawer-mask[hidden] { display: none; }
.ks-drawer { position: absolute; top: 0; bottom: 0; left: 0; width: 78%; max-width: 320px; background: var(--ks-bg); box-shadow: var(--ks-shadow); display: flex; flex-direction: column; animation: ks-slide .22s ease; }
@keyframes ks-fade { from { opacity: 0; } }
@keyframes ks-slide { from { transform: translateX(-24px); opacity: 0; } }
.ks-drawer-head { height: 52px; display: flex; align-items: center; justify-content: space-between; padding: 0 10px 0 16px; font-weight: 600; }
.ks-drawer-list { flex: 1; overflow-y: auto; padding: 0 8px 12px; }
.ks-drawer-empty { color: var(--ks-text-3); font-size: 13px; padding: 24px 8px; text-align: center; }
.ks-hist-item { width: 100%; text-align: left; padding: 9px 10px; border-radius: 10px; display: flex; gap: 10px; align-items: center; }
.ks-hist-item:hover, .ks-hist-item.is-current { background: var(--ks-bg-2); }
.ks-hist-item .ks-hist-title { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ks-hist-item .ks-hist-meta { font-size: 11.5px; color: var(--ks-text-3); }

/* ---------- 划词工具条 ---------- */
.ks-selbar { position: fixed; display: flex; align-items: center; gap: 2px; padding: 4px; background: #1F2329; color: #fff; border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,.2); animation: ks-pop .15s ease; }
.ks-selbar[hidden] { display: none; }
.ks-selbar-brand { display: flex; align-items: center; gap: 4px; padding: 0 6px 0 4px; font-size: 12px; font-weight: 600; opacity: .8; border-right: 1px solid rgba(255,255,255,.15); margin-right: 2px; }
.ks-selbar button { font-size: 12px; padding: 4px 8px; border-radius: 6px; color: #fff; white-space: nowrap; }
.ks-selbar button:hover { background: rgba(255,255,255,.12); }

/* 复制成功提示 */
.ks-snack { position: absolute; left: 50%; bottom: 120px; transform: translateX(-50%); background: rgba(18,18,18,.86); color: #fff; font-size: 12px; padding: 6px 12px; border-radius: 8px; z-index: 9; animation: ks-pop .2s; pointer-events: none; }

/* ---------- 可信度卡片（cards-trust.js） ---------- */
.ks-id-badge { display: inline-flex; align-items: center; font-size: 11px; font-weight: 600; line-height: 18px; padding: 0 6px; border-radius: 4px; white-space: nowrap; }
.ks-id-badge.is-pro { background: #EBF3FF; color: #056DE8; }
.ks-id-badge.is-exp { background: #F1EDFF; color: #6A4BE0; }
.ks-id-badge.is-local { background: #E7F7EE; color: #0F8A45; }
.ks-id-badge.is-provider { background: #EEF0F4; color: #444A59; }
.ks-btn-block { width: 100%; height: 38px; margin-top: 12px; }
.ks-action-btn.is-primary { background: var(--ks-primary); color: #fff; }
.ks-action-btn.is-primary:hover { background: var(--ks-primary-hover); color: #fff; }

.ks-claims-legend { display: flex; gap: 10px; font-size: 12px; }
.ks-claims-legend .is-verified { color: var(--ks-success); }
.ks-claims-legend .is-disputed { color: var(--ks-warn); }
.ks-claims-legend .is-pending { color: var(--ks-text-3); }
.ks-claims { display: flex; flex-direction: column; }
.ks-claim { padding: 12px 0; border-bottom: 1px solid var(--ks-bg-3); }
.ks-claim:first-child { padding-top: 4px; }
.ks-claim:last-child { border-bottom: 0; padding-bottom: 0; }
.ks-claim.is-flash { animation: ks-flash 1.6s ease; border-radius: 10px; }
@keyframes ks-flash { 0% { background: #E7F7EE; } 100% { background: transparent; } }
.ks-claim-top { display: flex; align-items: center; gap: 8px; }
.ks-claim-status { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; font-weight: 600; padding: 0 8px 0 6px; line-height: 20px; border-radius: 10px; }
.ks-claim-status.is-verified { background: var(--ks-success-weak); color: var(--ks-success); }
.ks-claim-status.is-disputed { background: var(--ks-warn-weak); color: var(--ks-warn); }
.ks-claim-status.is-pending { background: var(--ks-bg-3); color: var(--ks-text-2); }
.ks-claim-topic { font-size: 12px; color: var(--ks-text-3); }
.ks-claim-statement { font-size: 15px; font-weight: 600; line-height: 1.5; margin: 6px 0 8px; }
.ks-claim-src { display: block; background: var(--ks-bg-2); border-radius: 10px; padding: 8px 10px; font-size: 12.5px; text-decoration: none; color: inherit; margin-bottom: 6px; }
a.ks-claim-src:hover { background: var(--ks-bg-3); }
.ks-claim-src-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ks-src-name { font-weight: 600; font-size: 12.5px; }
.ks-src-excerpt { color: var(--ks-text-2); margin-top: 3px; line-height: 1.55; }
.ks-claim-local { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; font-size: 12.5px; color: var(--ks-text-2); padding: 4px 0; }
.ks-claim-local.is-empty { color: var(--ks-text-3); }
.ks-claim-local .ks-chev { margin-left: auto; color: var(--ks-text-3); transition: transform .2s; }
.ks-claim-local-wrap.is-open .ks-chev { transform: rotate(180deg); }
.ks-claim-local-list { display: none; flex-direction: column; gap: 6px; margin-top: 6px; }
.ks-claim-local-wrap.is-open .ks-claim-local-list { display: flex; }
.ks-avatars { display: flex; padding-left: 6px; }
.ks-avatar-dot { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #fff; margin-left: -6px; display: grid; place-items: center; font-size: 10px; font-weight: 600; color: #fff; }
.ks-claim-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 6px; font-size: 12px; color: var(--ks-text-3); min-height: 28px; }

.ks-answer { display: flex; gap: 10px; align-items: flex-start; background: var(--ks-bg-2); border-radius: 10px; padding: 9px 10px; animation: ks-pop .3s ease; }
.ks-answer-avatar { width: 28px; height: 28px; border-radius: 50%; color: #fff; font-size: 12px; font-weight: 600; display: grid; place-items: center; flex-shrink: 0; }
.ks-answer-body { flex: 1; min-width: 0; }
.ks-answer-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ks-answer-time { font-size: 11.5px; color: var(--ks-text-3); margin-left: auto; }
.ks-answer-text { font-size: 13px; color: var(--ks-text); margin-top: 3px; line-height: 1.55; }
.ks-photo { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; flex-shrink: 0; }
.ks-answers { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }

.ks-ask-claim { font-size: 12px; color: var(--ks-text-3); background: var(--ks-bg-2); border-radius: 10px; padding: 8px 10px; margin-bottom: 10px; display: flex; flex-direction: column; gap: 2px; }
.ks-ask-claim b { color: var(--ks-text); font-size: 13px; font-weight: 600; }
.ks-ask-estimate { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ks-text-2); margin-top: 10px; }
.ks-ask-status { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--ks-text-2); }
.ks-ask-count { margin-left: auto; font-weight: 600; color: var(--ks-primary); }
.ks-pulse { width: 8px; height: 8px; border-radius: 50%; background: var(--ks-primary); box-shadow: 0 0 0 0 rgba(5,109,232,.5); animation: ks-pulse 1.6s infinite; flex-shrink: 0; }
.ks-pulse.is-done { background: var(--ks-success); animation: none; }
@keyframes ks-pulse { 70% { box-shadow: 0 0 0 8px rgba(5,109,232,0); } 100% { box-shadow: 0 0 0 0 rgba(5,109,232,0); } }
.ks-ask-q { font-size: 14px; font-weight: 600; margin-top: 8px; padding-left: 10px; border-left: 3px solid var(--ks-primary); }
.ks-ask-wait { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; }
.ks-skeleton { height: 46px; border-radius: 10px; background: linear-gradient(90deg, var(--ks-bg-2) 0%, var(--ks-bg-3) 50%, var(--ks-bg-2) 100%); background-size: 200% 100%; animation: ks-shimmer 1.4s infinite linear; }
.ks-skeleton.is-short { width: 70%; }
@keyframes ks-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
.ks-ask-wait-text { font-size: 12px; color: var(--ks-text-3); }
.ks-ask-synced { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ks-success); margin-top: 8px; }

.ks-knowledge { border-color: #CFE0F7; background: linear-gradient(180deg, #F4F8FF 0%, #FFFFFF 60%); }
.ks-kn-path { display: flex; gap: 6px; font-size: 12px; color: var(--ks-primary); font-weight: 600; }
.ks-kn-sep { color: #A9C4EA; font-weight: 400; }
.ks-kn-title { font-size: 16px; font-weight: 700; line-height: 1.45; margin-top: 4px; }
.ks-kn-text { font-size: 13px; color: var(--ks-text-2); margin-top: 4px; }
.ks-kn-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--ks-text-3); margin-top: 8px; }
.ks-kn-people { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.ks-kn-person { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 500; }

/* ---------- 小屏 ---------- */
@media (max-width: 520px) {
  .ks-panel, .ks-panel.is-expanded { --ks-panel-w: 100vw; --ks-panel-h: 100vh; right: 0 !important; bottom: 0 !important; border-radius: 0; }
  .ks-header-right > .ks-icon-btn:first-child { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  * { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}

/* V2 功能首页 */
.ks-feature-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.ks-feature-tile { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 0; padding: 9px 10px; border: 1px solid var(--ks-border); border-radius: var(--ks-radius); color: var(--ks-text); text-decoration: none; background: var(--ks-bg); }
.ks-feature-tile:hover, .ks-feature-tile:focus-visible { border-color: var(--ks-primary); background: var(--ks-primary-weak); }
.ks-feature-tile:focus-visible, .ks-feature-link:focus-visible { outline: 2px solid var(--ks-primary); outline-offset: 2px; }
.ks-feature-icon { display: grid; place-items: center; width: 24px; height: 24px; color: var(--ks-primary); }
.ks-feature-name { font-weight: 650; font-size: 13px; line-height: 1.4; }
.ks-feature-desc { color: var(--ks-text-3); font-size: 11px; line-height: 1.35; }
.ks-feature-quick { margin-top: 12px; color: var(--ks-text-2); font-size: 12px; }
.ks-feature-quick summary { width: fit-content; cursor: pointer; }
.ks-feature-quick[open] .ks-skill-grid { margin-top: 8px; }
.ks-feature-link { display: inline-flex; gap: 5px; align-items: center; width: fit-content; color: var(--ks-primary); font-weight: 600; text-decoration: none; }
.ks-feature-link:hover { text-decoration: underline; }
.ks-workbench-result .ks-metrics { grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); }

/* ---------- 一键发问 · 候选答主 ---------- */
.ks-pick-head { display: flex; align-items: center; margin-bottom: 8px; }
.ks-pick-count { font-size: 12px; color: var(--ks-text-2); font-weight: 500; }
.ks-pick-list { display: flex; flex-direction: column; gap: 8px; }
.ks-pick-row { display: flex; align-items: flex-start; gap: 10px; padding: 10px; border: 1px solid var(--ks-border); border-radius: var(--ks-radius); background: var(--ks-bg); }
.ks-pick-avatar { flex: 0 0 auto; width: 34px; height: 34px; border-radius: 50%; color: #fff; display: grid; place-items: center; font-size: 14px; font-weight: 600; }
.ks-pick-body { flex: 1; min-width: 0; }
.ks-pick-name { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13px; font-weight: 600; color: var(--ks-text); }
.ks-pick-meta { font-size: 11px; color: var(--ks-text-3); margin-top: 2px; }
.ks-pick-best { font-size: 12px; color: var(--ks-text-2); margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
a.ks-pick-best { display: block; color: var(--ks-primary); text-decoration: none; }
a.ks-pick-best:hover { text-decoration: underline; }
.ks-pick-actions { flex: 0 0 auto; display: flex; flex-direction: column; gap: 6px; align-items: flex-end; }
.ks-pick-foot { display: flex; gap: 6px; align-items: flex-start; margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--ks-border); font-size: 11.5px; color: var(--ks-text-3); }
.ks-pick-foot svg { flex: 0 0 auto; margin-top: 1px; }
`;
})();
