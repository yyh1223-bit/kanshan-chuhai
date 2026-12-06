/* 端到端自检：接真实服务跑一遍「调研 → 问人 → 回答回流 → 结论更新 → 发回知乎 → 宠物」
 * 用法：node server/selftest.js [baseURL]
 */
'use strict';

const BASE = process.argv[2] || 'http://localhost:4173';

async function post(path, body) {
  const res = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const payload = await res.json().catch(function () { return null; });
  return { status: res.status, payload: payload };
}

async function get(path) {
  const res = await fetch(BASE + path);
  const payload = await res.json().catch(function () { return null; });
  return { status: res.status, payload: payload };
}

function line(ok, label, extra) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + label + (extra ? '  — ' + extra : ''));
  if (!ok) process.exitCode = 1;
}

(async function main() {
  console.log('\n看山出海 · 端到端自检  ' + BASE + '\n');

  const health = await get('/api/health');
  line(health.status === 200, '健康检查 /api/health', health.payload && health.payload.data ? 'AI=' + health.payload.data.ai.enabled + ' 知乎=' + health.payload.data.zhihu.mode : '');

  const events = [];
  const controller = new AbortController();
  let reader = null;
  try {
    const stream = await fetch(BASE + '/api/events', { signal: controller.signal });
    reader = stream.body.getReader();
    const dec = new TextDecoder();
    (async function () {
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          events.push(dec.decode(chunk.value));
        }
      } catch (e) { /* 主动关闭 */ }
    })();
  } catch (e) {
    line(false, 'SSE 连接', e.message);
  }
  await new Promise(function (r) { setTimeout(r, 250); });

  /* 1. 调研 */
  const research = await post('/api/kanshan/skills/research', { requestId: 'req_selftest', text: '宠物智能饮水机想进美国，值得做吗？', context: { pack: 'export' } });
  const cards = (research.payload && research.payload.data && research.payload.data.cards) || [];
  const claims = cards.find(function (c) { return c.type === 'claims'; });
  line(research.status === 200 && !!claims, '技能 · 出海调研', '卡片 ' + cards.length + ' 张，结论 ' + (claims ? claims.items.length : 0) + ' 条');
  const stats = claims ? claims.items.map(function (i) { return i.id + ':' + i.status; }).join(' ') : '';
  console.log('      结论状态：' + stats);

  /* 2. 问人 */
  const target = claims && claims.items.find(function (i) { return i.status === 'pending'; });
  const reportForAsk = research.payload && research.payload.meta && research.payload.meta.reportId;
  const ask = await post('/api/asks', {
    question: '你家的宠物饮水机吵吗？晚上能听到吗？',
    audience: 'local', region: '美国',
    reportId: reportForAsk,
    claimText: target ? target.statement : '差评里提得最多的是噪音',
    claimRef: target ? { card: claims.id, item: target.id } : null
  });
  const askId = ask.payload && ask.payload.data && ask.payload.data.id;
  line(ask.status === 200 && !!askId, '接口 · 创建问人邀请', askId || '');

  /* 3. 回答者端拉取 */
  const invite = await get('/api/asks/' + askId);
  line(invite.status === 200 && invite.payload.data.question, '接口 · 回答者端拉取邀请', invite.payload.data ? invite.payload.data.task : '');

  /* 4. 回答回流 */
  const answer = await post('/api/asks/' + askId + '/answers', { name: '自检知友', identity: 'local', badge: '西雅图', verdict: 'agree', text: '晚上能听到水泵声' });
  const newStatus = answer.payload && answer.payload.data && answer.payload.data.claim && answer.payload.data.claim.item.status;
  line(answer.status === 200, '接口 · 回答回流', '结论状态 → ' + newStatus);

  /* 5. 结论状态是否被后端重算 */
  const again = await get('/api/asks');
  line(again.status === 200 && again.payload.data.length > 0, '接口 · 邀请列表', again.payload.data.length + ' 条');

  /* 6. 发回知乎：必须带上这次调研的报告编号，不能改拿最后一份 */
  const reportId = research.payload && research.payload.meta && research.payload.meta.reportId;
  line(!!reportId, '调研已写入报告编号', reportId || '');
  const publish = await post('/api/kanshan/skills/publish', { text: '把这次调研整理成知乎文章', data: { reportId: reportId } });
  const draft = ((publish.payload && publish.payload.data && publish.payload.data.cards) || []).find(function (c) { return c.type === 'draft'; });
  line(publish.status === 200 && !!draft, '技能 · 发回知乎', draft ? draft.versions.length + ' 个版本' : '');

  /* 7. 政策 / 热点 / 宠物 */
  const policy = await post('/api/kanshan/skills/policy', { text: '美国宠物用品关税和认证', data: { market: '美国' } });
  line(policy.status === 200, '技能 · 政策查询', '卡片 ' + ((policy.payload.data.cards || []).length));
  const hot = await post('/api/kanshan/skills/hot', { data: { type: 'daily' } });
  line(hot.status === 200, '技能 · 外贸热点', '条目 ' + (((hot.payload.data.cards || []).find(function (c) { return c.type === 'feed'; }) || {}).items || []).length);
  const digest = await get('/api/hot/digest?type=market&market=US');
  line(digest.status === 200 && digest.payload.data.markdown, '接口 · 热点简报（Markdown）', (digest.payload.data.items || []).length + ' 条');
  const pet = await post('/api/pet/interact', { action: 'feed' });
  line(pet.status === 200 && pet.payload.data.state, '接口 · 刘看山小宠物', 'Lv.' + (pet.payload.data.state ? pet.payload.data.state.level : '?'));

  /* 8. 工作台资源 */
  const overview = await get('/api/workbench/overview');
  line(overview.status === 200 && overview.payload.data, '接口 · 工作台总览', '指标 ' + ((overview.payload.data.metrics || []).length));
  const projects = await get('/api/projects');
  line(projects.status === 200 && Array.isArray(projects.payload.data), '接口 · 调研项目', projects.payload.data.length + ' 个');

  /* 9. AI 工作流真实执行（服务端执行器，不是前端动画） */
  const wf = await post('/api/workflows/WF-RESEARCH-01/run', { input: '宠物智能饮水机 · 美国' });
  const wfData = (wf.payload && wf.payload.data) || {};
  const wfNodes = wfData.nodes || [];
  const wfDone = wfNodes.filter(function (n) { return n.status === 'done'; }).length;
  line(wf.status === 200 && wfDone >= 4, '工作流 · 服务端执行器', wfDone + '/' + wfNodes.length + ' 节点完成 · ' + (wfData.durationMs || 0) + 'ms');
  wfNodes.forEach(function (n) { console.log('      ' + n.id + ' → ' + n.status + ' | ' + (n.output || '')); });

  /* 10. 上游 tradehot 集成 */
  const oss = await get('/api/opensource');
  const ossData = (oss.payload && oss.payload.data && oss.payload.data.tradehot) || {};
  line(oss.status === 200, '接口 · 开源整合状态', ossData.vendorActive ? '上游已接入（Python ' + (ossData.python || '未检测到') + '）' : '内置同构管线');

  const sources = await get('/api/tradehot/sources');
  const srcData = (sources.payload && sources.payload.data) || {};
  line(sources.status === 200, '接口 · tradehot 数据源', '关税 ' + srcData.tariffItems + ' 条 · 日历 ' + srcData.calendarEvents + ' 条 · 知识条目 ' + srcData.knowledgeItems + ' 条');

  const upstream = await post('/api/tradehot/upstream', { type: 'daily' });
  const upData = (upstream.payload && upstream.payload.data) || {};
  line(upstream.status === 200 && !!upData.markdown, '接口 · 上游 Python 管线', upData.engine || (upstream.payload && upstream.payload.error && upstream.payload.error.code) || '');

  /* 11. 热点推送管线（RSS 真实抓取） */
  const refresh = await post('/api/hot/refresh', {});
  const refData = (refresh.payload && refresh.payload.data) || {};
  const rssOk = (refData.rssSources || []).filter(function (s) { return s.count > 0; }).length;
  line(refresh.status === 200, '接口 · 热点推送管线', '扫描 ' + refData.scanned + ' 条 · 推送 ' + refData.pushed + ' 条 · RSS 命中 ' + rssOk + ' 源');

  /* 12. 九类报告 */
  const types = ['daily', 'weekly', 'platform', 'market', 'hs', 'risk', 'opportunity', 'tariff', 'calendar'];
  let typeOk = 0;
  for (const type of types) {
    const d = await get('/api/hot/digest?type=' + type);
    if (d.status === 200 && d.payload.data && d.payload.data.markdown) typeOk += 1;
  }
  line(typeOk === types.length, '接口 · 9 类情报报告', typeOk + '/' + types.length + ' 类可用');

  const radar = await get('/api/risk/radar?market=US&category=' + encodeURIComponent('宠物用品') + '&platform=TikTok%20Shop');
  const radarData = (radar.payload && radar.payload.data) || {};
  const radarIds = (radarData.categories || []).map(function (group) { return group.id; }).join(',');
  line(radar.status === 200 && radarIds === 'tariff,sanctions,logistics,platform,fx', '接口 · 风险雷达', radarIds);
  const tariff = await get('/api/risk/tariff?market=US&category=' + encodeURIComponent('宠物用品'));
  const tariffData = (tariff.payload && tariff.payload.data) || {};
  line(tariff.status === 200 && tariffData.status === 'ok' && tariffData.row && tariffData.row.officialUrl.indexOf('https://') === 0, '接口 · 关税速查', tariffData.category || '');
  const missingTariff = await get('/api/risk/tariff?market=US&category=' + encodeURIComponent('不存在的品类xyz'));
  line(missingTariff.status === 200 && missingTariff.payload.data.status === 'missing' && !missingTariff.payload.data.row, '接口 · 未匹配关税不补样本');

  await new Promise(function (r) { setTimeout(r, 700); });
  controller.abort();
  const stream = events.join('');
  const names = Array.from(new Set((stream.match(/^event: (.*)$/gm) || []).map(function (s) { return s.slice(7); })));
  line(names.length > 0, 'SSE 事件流', names.join(', '));

  console.log('\n' + (process.exitCode ? '存在失败项，请查看上方 ✗' : '全部通过') + '\n');
})();
