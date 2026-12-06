/* 驗收腳本：不依賴真實金鑰也能跑完狀態與報告隔離。
 * 有 AI_API_KEY / ZHIHU_ACCESS_SECRET 時，會額外核對真實模型與知乎檢索。
 * 用法：先啟動服務，再 node server/acceptance.js [baseURL]
 */
'use strict';

const BASE = process.argv[2] || 'http://127.0.0.1:4173';

async function post(path, body) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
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

function dataOf(result) {
  return (result.payload && result.payload.data) || {};
}

function metaOf(result) {
  return (result.payload && result.payload.meta) || {};
}

function draftText(result) {
  const card = (dataOf(result).cards || []).find(function (item) { return item.type === 'draft'; });
  const version = card && card.versions && card.versions[0];
  return version ? version.text : '';
}

(async function main() {
  console.log('\n看山出海 · 驗收  ' + BASE + '\n');

  const health = await get('/api/health');
  const healthData = dataOf(health);
  const aiOn = !!(healthData.ai && healthData.ai.enabled);
  const zhihuMode = healthData.zhihu && healthData.zhihu.mode;
  line(health.status === 200, '健康檢查', 'AI=' + aiOn + ' 知乎=' + zhihuMode);
  line(zhihuMode === 'live' || zhihuMode === 'unconfigured', '知乎狀態不是樣本模式', zhihuMode || '');

  const salty = await post('/api/kanshan/skills/chat', { text: '解释为什么海水是咸的' });
  const saltyEngine = metaOf(salty).engine;
  const saltyReply = String(dataOf(salty).reply || '');
  const saltyButtons = (dataOf(salty).cards || []).some(function (card) { return card.type === 'actions'; });
  line(salty.status === 200 && !saltyButtons && !/我把它理解成一个出海问题/.test(saltyReply), '海水問題不再走固定三按鈕', saltyEngine);
  if (aiOn) {
    line(saltyEngine === 'llm' && /[盐鹽鹹咸氯]/.test(saltyReply), '模型解釋海水為什麼鹹', saltyReply.slice(0, 60));
  } else {
    line(saltyEngine === 'unconfigured' || saltyEngine === 'failed', '沒有金鑰時標明模型狀態', saltyEngine + ' / ' + (metaOf(salty).status || ''));
  }

  const math = await post('/api/kanshan/skills/chat', { text: '把 3 和 7 加起来，只回答数字' });
  const mathReply = String(dataOf(math).reply || '').trim();
  const mathEngine = metaOf(math).engine;
  if (aiOn) {
    line(mathEngine === 'llm' && /^10$/.test(mathReply.replace(/[。.\s]/g, '')), '模型只回答 3+7', JSON.stringify(mathReply));
  } else {
    line(mathEngine === 'unconfigured' || mathEngine === 'failed', '3+7 在沒有模型時不假裝回答', mathEngine);
  }

  const follow = await post('/api/kanshan/skills/chat', {
    text: '再乘以 2，只回答数字',
    context: { history: [
      { role: 'user', text: '把 3 和 7 加起来，只回答数字' },
      { role: 'assistant', text: aiOn ? mathReply : '10' }
    ] }
  });
  const followReply = String(dataOf(follow).reply || '').trim();
  if (aiOn) {
    line(metaOf(follow).engine === 'llm' && /^20$/.test(followReply.replace(/[。.\s]/g, '')), '模型接住追問', JSON.stringify(followReply));
  } else {
    line(metaOf(follow).engine === 'unconfigured' || metaOf(follow).engine === 'failed', '追問同樣標明模型狀態', metaOf(follow).engine);
  }

  const search = await get('/api/zhihu/search?q=' + encodeURIComponent('宠物饮水机'));
  const searchMeta = metaOf(search);
  if (zhihuMode === 'live') {
    const items = dataOf(search);
    const link = Array.isArray(items) && items.find(function (item) { return item && /^https?:\/\//.test(item.url || ''); });
    line(search.status === 200 && searchMeta.status !== 'demo', '真實知乎檢索不是演示樣本', searchMeta.status + ' / ' + searchMeta.note);
    line(!!link || searchMeta.status === 'empty' || searchMeta.status === 'timeout' || searchMeta.status === 'error', '檢索結果可打開，或明確標出空結果／失敗', link ? link.url : searchMeta.status);
  } else {
    line(search.status === 200 && searchMeta.status === 'missing_credentials' && Array.isArray(dataOf(search)) && dataOf(search).length === 0, '缺少憑證時不回樣本', searchMeta.note || '');
  }
  const demoSearch = await get('/api/zhihu/search?demo=1&q=' + encodeURIComponent('宠物饮水机'));
  line(metaOf(demoSearch).status === 'demo' && Array.isArray(dataOf(demoSearch)) && dataOf(demoSearch).length > 0, '演示入口仍可使用樣本', metaOf(demoSearch).status);

  const reportA = await post('/api/kanshan/skills/research', {
    text: '宠物智能饮水机想进美国，值得做吗？',
    data: { demo: true, source: 'demo', market: '美国', category: '宠物用品' }
  });
  const idA = metaOf(reportA).reportId;
  const projectsA = await get('/api/projects');
  const listedA = (dataOf(projectsA) || []).find(function (item) { return item.id === idA; });
  line(reportA.status === 200 && !!idA && !!listedA, '演示調研 A 出現在工作台項目', idA || '');
  line(listedA && listedA.origin === 'live', '項目與報告使用同一個編號', listedA && listedA.reportId);

  const reportB = await post('/api/kanshan/skills/research', {
    text: '便携咖啡机想进德国，值得做吗？',
    data: { demo: true, source: 'demo', market: '德国', category: '消费电子' }
  });
  const idB = metaOf(reportB).reportId;
  line(reportB.status === 200 && idB && idB !== idA, '調研 B 有另一個報告編號', idB || '');

  const claims = (dataOf(reportA).cards || []).find(function (card) { return card.type === 'claims'; });
  const target = claims && (claims.items || []).find(function (item) { return item.status !== 'verified'; });
  const ask = await post('/api/asks', {
    question: '你家的宠物饮水机吵吗？',
    audience: 'local',
    region: '美国',
    reportId: idA,
    claimText: target ? target.statement : '待印證的結論',
    claimRef: target ? { card: claims.id, item: target.id } : null
  });
  const askId = dataOf(ask).id;
  line(ask.status === 200 && askId && dataOf(ask).reportId === idA && dataOf(ask).invited !== 18, '邀請綁定報告 A，且沒有寫死 18 位', askId || '');

  const patched = await fetch(BASE + '/api/asks/' + askId, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state: 'sent', invited: 18 })
  }).then(async function (res) { return { status: res.status, payload: await res.json() }; });
  const invite = dataOf({ payload: patched.payload });
  line(patched.status === 200 && invite.linkStatus === 'generated' && invite.deliveryStatus === 'not_delivered' && invite.invited === 0, '產生連結與實際投遞分開，忽略客戶端的 18', invite.inviteURL || '');

  const answer = await post('/api/asks/' + askId + '/answers', {
    name: '測試知友', identity: 'local', badge: '西雅圖', verdict: 'agree', text: '晚上聽得到水泵聲'
  });
  const taskList = await get('/api/verification-tasks');
  const task = (dataOf(taskList) || []).find(function (item) { return item.id === askId; });
  const report = await get('/api/reports/' + idA);
  const reportClaims = (dataOf(report).claims || []);
  const updatedClaim = target && reportClaims.find(function (item) { return item.id === target.id; });
  line(answer.status === 200 && task && task.reportId === idA && task.answers >= 1, '回答回到原任務', task && (task.answers + ' / ' + task.status));
  line(!target || (updatedClaim && (updatedClaim.local || []).some(function (item) { return item.name === '測試知友'; })), '回答回到原結論', updatedClaim ? updatedClaim.status : '這份演示沒有待印證結論');

  const draftA = await post('/api/kanshan/skills/publish', { data: { reportId: idA } });
  const textA = draftText(draftA);
  line(draftA.status === 200 && textA.indexOf(idA) >= 0 && textA.indexOf(idB) < 0, '先有 A 再有 B，從 A 整理的草稿仍是 A', idA);
  const bare = await post('/api/kanshan/skills/publish', { text: '把最近的调研整理一下' });
  line(metaOf(bare).missingReport === true && !draftText(bare), '不帶報告編號時不拿最近一份', metaOf(bare).engine || '');

  const liveResearch = await post('/api/kanshan/skills/research', { text: '宠物饮水机 美国 用户痛点' });
  const liveId = metaOf(liveResearch).reportId;
  const liveProject = (dataOf(await get('/api/projects')) || []).find(function (item) { return item.id === liveId; });
  line(!!liveId && !!liveProject, '未標演示的調研也會進工作台', (metaOf(liveResearch).status || '') + ' / ' + (metaOf(liveResearch).zhihu || ''));
  if (zhihuMode !== 'live') {
    const notice = (dataOf(liveResearch).cards || []).find(function (card) { return card.type === 'notice'; });
    line(!!notice && /未設定憑證|沒有取得|逾時|沒有可打開/.test(notice.text || ''), '缺少知乎憑證時報告寫明真實狀態', notice && notice.text);
  }

  console.log('\n' + (process.exitCode ? '驗收有失敗項' : '驗收腳本通過') + '\n');
  console.log('頁面：' + BASE + '/acceptance.html');
  console.log('工作台：' + BASE + '/workbench.html?live=1#projects');
  console.log('回答頁：' + BASE + (invite.inviteURL || '/answer.html'));
})().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
