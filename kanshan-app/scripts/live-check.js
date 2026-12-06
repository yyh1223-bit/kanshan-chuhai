/* 五个知识库实时检索的自检
 * ---------------------------------------------------------------------
 * 用法：
 *   node scripts/live-check.js                 # 只检查检索式生成与解析（不联网、不花钱）
 *   node scripts/live-check.js --live          # 真的打一次 DS 搜索（需要 DS_API_KEY）
 *   node scripts/live-check.js --domain=fx --live
 *
 * 断言失败会以非 0 退出，可以直接挂 CI。
 */
'use strict';

const config = require('../server/config');
const live = require('../server/tradehot-live');
const ds = require('../server/ds-search');

let failed = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log('  ✓ ' + name);
  } else {
    failed += 1;
    console.log('  ✗ ' + name + (detail ? '  → ' + detail : ''));
  }
}

async function main() {
  const args = process.argv.slice(2);
  const wantLive = args.includes('--live');
  const domainArg = (args.find(function (a) { return a.indexOf('--domain=') === 0; }) || '').split('=')[1] || '';

  console.log('\n[1] 五个知识库与检索式生成');
  check('情报域共 5 个', live.DOMAINS.length === 5, live.DOMAINS.join(','));
  const ctx = { market: 'US', category: '宠物用品' };
  live.DOMAINS.forEach(function (d) {
    const qs = live.queriesFor(d, ctx);
    const ok = qs.length > 0 && qs.every(function (q) { return q.q.length <= 128 && q.q.trim(); });
    check(d + ' 生成 ' + qs.length + ' 条 ≤128 字符的检索式', ok);
    if (process.env.LIVE_CHECK_VERBOSE === '1') qs.forEach(function (q) { console.log('      · ' + q.q); });
  });
  check('品类中文转英文检索词', live.categoryEn('宠物用品') === 'pet products', live.categoryEn('宠物用品'));
  check('未给品类时用通用词', live.categoryEn('') === 'consumer goods');
  const jp = live.queriesFor('tariff', { market: 'JP', category: '宠物用品' });
  check('日本市场站点命中 customs.go.jp', jp.some(function (q) { return q.q.indexOf('customs.go.jp') >= 0; }), jp[0] && jp[0].q);

  console.log('\n[2] 日期抽取（日历域只认明确写出的日期）');
  const cases = [
    ['The show runs March 10-12, 2027 at Orlando.', '2027-03-10'],
    ['Prime Day 2027 is expected on July 15, 2027.', '2027-07-15'],
    ['展会时间 2027年3月10日 至 12 日', '2027-03-10'],
    ['Registration opens 15 March 2027.', '2027-03-15'],
    ['No date mentioned here at all.', null]
  ];
  cases.forEach(function (c) {
    const got = live.guessDate(c[0]);
    check('「' + c[0].slice(0, 32) + '…」→ ' + c[1], got === c[1], '实际 ' + got);
  });

  console.log('\n[3] 风险分级');
  check('加征 → high', live.riskOf('US to increase tariffs on toys') === 'high');
  check('豁免 → low', live.riskOf('New exemption for certain goods') === 'low');
  check('中性 → medium', live.riskOf('Trade fair dates announced') === 'medium');

  console.log('\n[4] DeepSeek 搜索状态');
  const status = ds.status();
  console.log('  启用：' + status.enabled + '　baseURL：' + status.baseURL + '　QPS：' + status.qps + '　缓存：' + status.cacheTTLMin + ' 分钟');
  if (!status.enabled) {
    console.log('  未配置 DS_API_KEY，实时检索走内置参考库（这是预期行为，不是失败）');
  }

  if (!wantLive) {
    console.log('\n[5] 跳过实时调用（加 --live 才会真的发请求、产生计费）');
  } else if (!status.enabled) {
    console.log('\n[5] 跳过实时调用：未配置 DS_API_KEY');
  } else {
    console.log('\n[5] 实时调用' + (domainArg ? '（仅 ' + domainArg + '）' : '（五域全跑）'));
    const started = Date.now();
    const result = domainArg
      ? await live.searchDomain(domainArg, ctx)
      : await live.collect(ctx);
    const elapsed = Date.now() - started;
    const items = result.items || [];
    check('返回 ' + items.length + ' 条结果（' + elapsed + 'ms）', items.length > 0, JSON.stringify(result.errors || result.domains && result.domains[0].errors));
    if (items.length) {
      const sample = items[0];
      console.log('      示例：' + sample.title.slice(0, 60));
      console.log('      来源：' + sample.source + '（' + sample.source_tier + '，authority ' + sample.ds.authority + '）');
      console.log('      URL ：' + sample.url.slice(0, 80));
      check('每条结果都带原始链接', items.every(function (i) { return /^https?:/.test(i.url); }));
      check('每条结果都带来源站点', items.every(function (i) { return Boolean(i.source); }));
    }
    const errs = (result.domains || [result]).reduce(function (all, d) { return all.concat(d.errors || []); }, []);
    if (errs.length) {
      console.log('      失败明细：');
      errs.forEach(function (e) { console.log('        - ' + (e.code || '?') + ' ' + (e.message || '') + (e.query ? '（' + e.query + '）' : '')); });
    }
    console.log('      本次统计：' + JSON.stringify(ds.status().stats));
  }

  console.log('\n' + (failed ? '✗ 有 ' + failed + ' 项未通过' : '✓ 全部通过') + '\n');
  process.exit(failed ? 1 : 0);
}

main().catch(function (error) {
  console.error('自检异常：' + error.message);
  process.exit(1);
});
