/* 风险雷达与关税速查：不需要 API 密钥。 */
'use strict';

const brief = require('./trade-brief');

let failed = 0;
function line(ok, label) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + label);
  if (!ok) failed += 1;
}

const pet = brief.tariffLookup({ market: 'US', category: '宠物饮水机' });
line(pet.status === 'ok' && pet.category === 'pet products', '宠物用品匹配到 pet products');
line(pet.row && pet.row.mfnRate === '0-7%' && pet.row.officialUrl.indexOf('hts.usitc.gov') >= 0, '美国宠物用品给出 MFN 和可打开的税则');
line(pet.consumptionTax && pet.consumptionTax.name.indexOf('销售税') >= 0, '美国目的地消费税单独标注');
line(JSON.stringify(pet).indexOf('木制卧室家具') < 0, '未匹配时不混入家具税率');

const missing = brief.tariffLookup({ market: 'US', category: '不存在的品类xyz' });
line(missing.status === 'missing' && !missing.row, '未知品类不填税率');

const radar = brief.radar({ market: 'US', platform: 'TikTok Shop', category: '宠物用品' });
const ids = radar.categories.map(function (group) { return group.id; });
line(ids.join(',') === 'tariff,sanctions,logistics,platform,fx', '雷达包含五类');
const sourced = radar.categories.every(function (group) {
  return group.items.length && group.items.every(function (row) { return /^https?:\/\//.test(row.sourceUrl); });
});
line(sourced, '每一类都有可打开的来源');
line(radar.live.status === 'skipped', '默认不把实时检索说成已完成');
line(!/tradehot/i.test(JSON.stringify(radar) + JSON.stringify(pet) + JSON.stringify(missing)), '用户可见文案不出现 tradehot');

const liveOff = brief.radar({ market: 'DE', live: true });
line(liveOff.live.status === 'unconfigured' || liveOff.live.status === 'pending', '请求实时检索时先暴露密钥状态');

console.log(failed ? '\n风险速查测试失败\n' : '\n风险速查测试通过\n');
process.exitCode = failed ? 1 : 0;
