'use strict';

const { HttpError } = require('./http');
const { searchGrounded } = require('./market-reports');

const topics = {
  platform: '查近 7 天面向跨境卖家的 TikTok Shop、Amazon、Temu 或 SHEIN 公告。优先官方卖家中心、政策页和官方新闻室，聚焦美国站，注明其他站点。每条写公告日期、明确的站点/适用品类、发生了什么、哪个卖家要做哪一项检查。明确区分公告日期和生效日期。',
  marketing: '找近 14 天 TikTok 或 Instagram Reels 可公开核查的营销案例、官方创意榜单或官方功能更新。每条写平台、案例或功能日期、商家适用场景、能试的短视频开场或一个 A/B 测试。只有原出处披露数据时才写播放、完播或转化。社区线索记为个案，稳定流行还需要额外证据。'
};

async function lookup(topic, date) {
  if (typeof topic !== 'string' || !Object.hasOwn(topics, topic)) {
    throw new HttpError(400, 'INVALID_BRIEF_TOPIC', '请选择平台动态或营销 Trend。', false);
  }
  if (!process.env.GEMINI_API_KEY) {
    throw new HttpError(503, 'GEMINI_NOT_CONFIGURED', 'Gemini 尚未配置。', false);
  }
  let result;
  try {
    result = await searchGrounded('截至北京时间 ' + date + '，用 Google Search 查公开来源。' + topics[topic] +
      '给中国跨境卖家写最多 3 张中文卡片。每张用一行 ## 标题，接两到三条短句，每条独占一行。' +
      '事实和案例逐条保留关联的 Google Search 引用。没有近期可核查消息时说明覆盖空缺，少给也不要用老消息或编造填满。');
  } catch (error) {
    if (/^Gemini HTTP 429\b/.test(error.message)) {
      throw new HttpError(429, 'GEMINI_QUOTA', 'Gemini 搜索额度暂不可用，请稍后重试。', true);
    }
    throw new HttpError(502, 'GEMINI_SEARCH_ERROR', 'Gemini 联网暂时失败，请稍后重试。', true);
  }
  if (result.mode !== 'grounded') return { blocks: [], suggestions: [], date, status: 'no_citations' };
  return { blocks: result.blocks, suggestions: result.suggestions, date, status: 'grounded' };
}

module.exports = { lookup };
