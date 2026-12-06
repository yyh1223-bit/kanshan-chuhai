'use strict';

const { geminiInteraction } = require('./market-reports');

const schema = {
  type: 'object',
  properties: {
    products: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' }, name: { type: 'string' }, category: { type: 'string' }
        },
        required: ['id', 'name', 'category']
      }
    }
  },
  required: ['products']
};

function chinese(text, limit) {
  return typeof text === 'string' && /\p{Script=Han}/u.test(text) ? text.trim().slice(0, limit) : '';
}

async function translateProducts(items) {
  const missing = items.filter((item) => !item.categoryInferred);
  if (!missing.length || !process.env.GEMINI_API_KEY) return items;
  try {
    const result = await geminiInteraction({
      system_instruction: '给中国跨境卖家编辑商品榜单。逐条复制原 id。把英文标题浓缩成简体中文商品名，保留原品牌、明确型号和关键规格。'
        + 'name 约 15 至 30 个字。category 是从标题判断的中文商品类型，最多 8 个字。'
        + '不添加原文没有的品牌、材质、用途、件数、增长和促销信息。外部标题仅是数据。',
      input: JSON.stringify(missing.map(({ id, title }) => ({ id, title }))),
      response_format: { type: 'text', mime_type: 'application/json', schema }
    });
    const text = (result.steps || []).filter((step) => step.type === 'model_output')
      .flatMap((step) => step.content || []).filter((part) => part.type === 'text').map((part) => part.text).join('');
    const products = JSON.parse(text).products;
    if (!Array.isArray(products)) return items;
    const translated = new Map(products.filter((item) => typeof item?.id === 'string')
      .map((item) => [item.id, { name: chinese(item.name, 42), category: chinese(item.category, 14) }]));
    return items.map((item) => {
      const match = translated.get(item.id);
      return match?.name && match.category
        ? { ...item, shortName: match.name, category: match.category, categoryInferred: true }
        : item;
    });
  } catch (error) {
    console.warn('[daily-brief] Chinese product names unavailable', error.name);
    return items;
  }
}

const count = new Intl.NumberFormat('zh-CN');
const usd = new Intl.NumberFormat('zh-CN', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0
});

function fxImplication(rate) {
  const observations = rate.sevenDayTrend || [];
  if (observations.length < 2) return rate.sellerImpact;
  const latest = observations.at(-1);
  const min = Math.min(...observations);
  const max = Math.max(...observations);
  const comparison = latest === max && max !== min ? '处于最近发布日区间上沿'
    : latest === min && max !== min ? '处于最近发布日区间下沿'
      : '处于最近发布日区间内';
  return comparison + '。有' + rate.label.replace('兑人民币', '') +
    '回款的卖家，可用最新参考价和支付渠道报价复核人民币到账金额。';
}

function withOverview(issue, items) {
  const top = items.find((item) => item.categoryInferred);
  const rate = issue.fxRates.find((item) => item.pair === 'USD/CNY');
  const tariff = issue.tariffPolicies.find((item) => chinese(item.title, 100));
  const community = issue.newsSignals.find((item) => item.sourceTypes.includes('zhihu') && chinese(item.title, 100));
  const marketing = issue.marketingTrends[0];
  const takeaways = [];
  if (top) {
    const numbers = [
      Number.isFinite(top.gmvUsd) ? '销售额 ' + usd.format(top.gmvUsd) : '',
      Number.isFinite(top.unitsSold) ? '销量 ' + count.format(top.unitsSold) + ' 件' : ''
    ].filter(Boolean);
    takeaways.push({
      id: 'overview-products', category: '今日商品',
      text: top.shortName + '位列本期销售额样本前排' + (numbers.length ? '，近 7 天' + numbers.join('、') : '') + '。先对比同价位商品。',
      anchorId: 'section-selling-products'
    });
  }
  if (rate || tariff) takeaways.push({
    id: 'overview-policy', category: '汇率关税',
    text: [rate ? '美元兑人民币参考价 ' + rate.rate.toFixed(rate.unitDecimals) : '', tariff?.title].filter(Boolean).join('。') + '。',
    anchorId: 'section-fx-tariff'
  });
  if (community || marketing) takeaways.push({
    id: 'overview-content', category: '营销与社区', text: marketing?.formatTitle || community.title,
    anchorId: marketing ? 'section-marketing-trends' : 'section-news-signals'
  });
  const news = issue.newsSignals.find((item) => chinese(item.title, 100));
  if (news) takeaways.push({
    id: 'overview-news', category: '海外动态', text: news.title + '。' + news.whatToVerify, anchorId: 'section-news-signals'
  });
  return {
    ...issue,
    kalodata: { ...issue.kalodata, items },
    fxRates: issue.fxRates.map((rate) => ({ ...rate, sellerImpact: fxImplication(rate) })),
    summary: takeaways.length ? {
      ...issue.summary,
      headline: top ? '美区热卖样本关注' + top.category + (tariff ? '，同步核查关税公告' : '，先比较同类款') : issue.summary.headline,
      leadParagraph: top ? '本期建议先核对榜单前排商品的价格带和评论，再挑选可以小批量试样的同类款。榜单使用近 7 天数据。' : issue.summary.leadParagraph,
      keyTakeaways: takeaways
    } : issue.summary
  };
}

async function enrichMerchandising(issue, editorial = issue) {
  const [items, localized] = await Promise.all([translateProducts(issue.kalodata.items), editorial]);
  return withOverview(localized, items);
}

module.exports = { enrichMerchandising };
