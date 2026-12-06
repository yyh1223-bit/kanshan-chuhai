'use strict';

const { clean, marketCode } = require('./market-sources');

const marketNames = { US: 'United States', GB: 'United Kingdom', DE: 'Germany', SG: 'Singapore' };
const marketWords = { US: '美国', GB: '英国', DE: '德国', SG: '新加坡' };
const profiles = {
  small: { label: '先看轻小件', probes: [
    { name: '旅行压缩收纳包', term: 'compression packing cubes', aliases: ['压缩收纳袋', '压缩收纳包', '旅行收纳包', '旅行收纳袋', 'packing cubes'],
      tradeoff: '对比拉链寿命、尺寸和压缩方式。先核对是否适合随身行李。' },
    { name: '桌面理线夹', term: 'cable management clips', aliases: ['理线夹', '走线夹', '线缆固定夹', 'cable clips', 'cord clips'],
      tradeoff: '重点比较胶贴耐久度和可夹线径。先在木材、金属和玻璃上测试。' },
    { name: '可重复使用的宠物除毛器', term: 'pet hair remover roller', aliases: ['宠物除毛器', '宠物粘毛器', '清理宠物毛发', 'pet hair remover', 'pet hair roller'],
      tradeoff: '先在沙发、地毯和衣物上验证使用效果，区分耗材款与可重复使用款。' }
  ] },
  video: { label: '先看好拍短视频的', probes: [
    { name: '水槽收纳架', term: 'kitchen sink caddy organizer', aliases: ['水槽收纳架', '洗碗海绵收纳', 'sink caddy', 'sponge holder'],
      tradeoff: '用排水、上墙和清洁三个场景拍对比。先试水槽尺寸、排水口和防锈性。' },
    { name: '可调节抽屉分隔板', term: 'adjustable drawer dividers', aliases: ['抽屉分隔', '抽屉隔板', 'drawer dividers', 'drawer separators'],
      tradeoff: '用同一抽屉拍改造前后。先核对伸缩范围、侧壁压力和防滑性。' },
    { name: '行李压缩收纳袋', term: 'travel vacuum compression bags', aliases: ['真空压缩袋', '旅行压缩袋', 'travel vacuum bags', 'vacuum compression bags'],
      tradeoff: '拍实际体积变化。先测试是否能不用电泵、漏气速度和重复封口寿命。' }
  ] }
};
const probes = Object.values(profiles).flatMap((profile) => profile.probes);
const hints = [
  { name: '宠物饮水机', term: 'pet water fountain', aliases: ['猫咪饮水机', '猫用饮水机', '宠物自动饮水机', 'cat water fountain', 'pet fountain'] },
  { name: '宠物用品', term: 'pet supplies', aliases: ['宠物产品', 'pet products', 'pet accessories'] },
  ...probes
];

function queryProduct(input) {
  const text = clean(input, 120);
  const product = text
    .replace(/^(?:我\s*)?(?:想|打算|准备|帮我|请帮我)\s*(?:(?:在|做|卖|研究|找|查找|查)\s*)*/u, '')
    .replace(/^(?:(?:美国|英国|德国|新加坡|亚马逊|Amazon|TikTok\s*Shop|Shopee|Lazada)(?:\s*站)?(?:\s*的)?\s*)+/iu, '')
    .replace(/^(?:卖|上架|研究|找|的)\s*/u, '')
    .replace(/(?:怎么做|怎么样|好卖吗|值得做吗|值得卖吗|可以做吗|能做吗|选品分析|市场调研)[？?！!。\s]*$/u, '')
    .replace(/[。？?！!]+$/u, '').trim();
  return product || text;
}

function termsFor(keyword) {
  const lower = keyword.toLowerCase();
  const known = hints.find((hint) => [hint.name, hint.term, ...hint.aliases].some((term) => lower.includes(term.toLowerCase())));
  return { known, terms: [...new Set([keyword, ...(known ? [known.name, known.term, ...known.aliases] : [])])].filter(Boolean) };
}

function queries(keyword, market, known) {
  if (!keyword) return {};
  const country = !known && /\p{Script=Han}/u.test(keyword) ? marketWords[market] : marketNames[market];
  const overseas = known?.term || keyword;
  return {
    'zhihu': [keyword, marketWords[market]].filter(Boolean).join(' '),
    'zhihu-global': [overseas, country, known ? 'reviews' : ''].filter(Boolean).join(' ')
  };
}

function comparable(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function mentions(item, terms) {
  const compact = (text) => text.replace(/\s/g, '');
  return [item.title, item.summary].some((value) => {
    const text = comparable(value);
    return terms.some((term) => {
      const key = comparable(term);
      if (key.length < 2) return false;
      if (/\p{Script=Han}/u.test(key)) return compact(text).includes(compact(key));
      return (' ' + text + ' ').includes(' ' + key + ' ') ||
        (key.length > 3 && (' ' + text + ' ').includes(' ' + key + 's '));
    });
  });
}

function search({ query, market }) {
  const product = queryProduct(query);
  const target = marketCode(market);
  const { known, terms } = termsFor(product);
  return { product, market: target, terms, queries: queries(product, target, known) };
}

function createDiscovery(collect, createCards) {
  const scans = new Map();
  return function discover(body) {
    const market = marketCode(body.market) || 'US';
    const selected = clean(body.goal, 24);
    const goal = Object.hasOwn(profiles, selected) ? selected : 'small';
    const profile = profiles[goal];
    const key = market + ':' + goal;
    const previous = scans.get(key);
    if (previous?.expiresAt > Date.now()) return previous.result;
    const entry = { expiresAt: Date.now() + 15 * 60 * 1000 };
    async function scan(probe) {
      const terms = [probe.name, probe.term, ...probe.aliases];
      const { items, sources } = await collect({ query: probe.name, market, queries: queries(probe.name, market, probe),
        sources: ['zhihu-global'] });
      const source = sources.find((row) => row.id === 'zhihu-global');
      const cards = createCards({ query: probe.name, market }, items, terms);
      const card = cards[0];
      if (card) card.fit = probe.tradeoff;
      return { card, connected: source?.execution === 'done', available: source?.available };
    }
    entry.result = (async () => {
      const results = [];
      // Keep the number of concurrent requests on the same search credential bounded.
      for (let index = 0; index < profile.probes.length; index += 2) {
        results.push(...await Promise.all(profile.probes.slice(index, index + 2).map(scan)));
      }
      const opportunities = results.flatMap(({ card }) => card ? [card] : []);
      const checked = results.filter(({ connected }) => connected).length;
      if (checked < results.length) entry.expiresAt = Date.now() + 30 * 1000;
      return { market, goal, opportunities, checked, attempted: results.length, available: results.some((row) => row.available),
        refreshedAt: new Date().toISOString() };
    })().catch((error) => { scans.delete(key); throw error; });
    scans.set(key, entry);
    return entry.result;
  };
}

module.exports = { markets: marketNames, goals: Object.fromEntries(Object.entries(profiles).map(([id, profile]) => [id, profile.label])),
  search, mentions, createDiscovery };
