/* Shared entry points for the assistant and the existing workbench. */
(function () {
  'use strict';

  const K = window.Kanshan;
  const entries = [
    { id: 'radar', name: '出海机会日报', icon: 'compass', desc: '今日总结、平台动态、爆品追踪、汇率关税、知乎与海外时事、营销 Trend 及 Todo 看板。', skill: 'hot',
      action: '查看出海机会日报', example: '查看今日出海机会日报' },
    { id: 'research', name: '智能选品与商业研究', icon: 'research', desc: '还没想好卖什么？先找方向，再研究需求和竞品。', skill: 'research',
      action: '开始出海调研', example: '宠物智能饮水机想进美国，值得做吗？' },
    { id: 'mentor', name: 'AI 出海导师', icon: 'bulb', desc: '从办营业执照、开店、选品定价、上架营销到达人合作与大促冲量，逐节点总结并生成问题发回知乎。' },
    { id: 'shop', name: 'TikTok 店铺助手', icon: 'market', desc: '在宽屏查看店铺经营指标与选品线索。' },
    { id: 'risk', name: '出海风险管家', icon: 'shield', desc: '风险雷达按关税、制裁、物流、平台规则、汇率与支付列出可打开的来源；关税速查给出 HS 参考、认证、FTA 与目的地消费税，并注明需核对官方原文。', skill: 'policy',
      action: '发起联网核查', example: 'USB 供电宠物饮水机，准备在 TikTok Shop 美国站上架' },
    { id: 'sharing', name: '知乎知识伴随与分享', icon: 'publish', desc: '整理来源、印证和知乎分享草稿。', skill: 'publish',
      action: '生成知乎草稿', example: '把这次调研整理成知乎文章' }
  ];

  function workbenchURL(id, messageId) {
    const url = new URL('workbench.html', K.config.workbenchBase || location.href);
    if (window.KanshanEnhance?.on) url.searchParams.set('live', '1');
    if (messageId) url.searchParams.set('result', messageId);
    url.hash = id;
    return url.href;
  }

  function reportPage(skill) {
    return skill ? entries.find((entry) => entry.skill === skill)?.id : undefined;
  }

  function route(text) {
    if (/问.{0,5}(当地|在地)|找.{0,5}(当地|在地).{0,4}人/.test(text)) return 'ask_local';
    if (/问.{0,5}(专业|专家)|找.{0,5}(专业|专家)/.test(text)) return 'ask_pro';
    if (/关税|税率|认证|合规|侵权|政策|准入|风险管家/.test(text)) return 'policy';
    if (/发回知乎|发布到知乎|知乎.{0,8}(草稿|文章)|整理.{0,8}知乎|分享草稿/.test(text)) return 'publish';
    if (/店铺|tiktok shop.{0,8}(GMV|销售|销量|转化|经营|数据)/i.test(text)) return 'v2_shop';
    if (/下一步|创业路线|行动计划|从哪.{0,3}开始|怎么开始|导师/.test(text)) return 'v2_mentor';
    if (/热点|机会雷达|日报|周报|最近.{0,5}(商机|机会)/.test(text)) return 'hot';
    return null;
  }

  K.V2 = { entries, workbenchURL, reportPage, route };

  for (const [id, name, icon, reply] of [
    ['mentor', 'AI 出海导师', 'bulb', '可以先看创业路线和下一步行动的样例。'],
    ['shop', 'TikTok 店铺助手', 'market', '店铺助手目前展示模拟指标，尚未授权连接 TikTok Shop。']
  ]) {
    K.registerSkill({
      id: 'v2_' + id, name, icon, local: true, autoRun: true, autoText: name,
      color: '#056DE8', bg: '#EBF3FF',
      steps: ['打开功能入口'],
      mock: () => ({ reply, cards: [{ type: 'v2_feature_link', entry: id }] })
    });
  }

  K.registerCard('v2_feature_link', (card, api) => {
    const entry = entries.find((item) => item.id === card.entry);
    return K.workbenchControl(workbenchURL(entry.id), {
      class: 'ks-feature-link'
    }, null, '在工作台打开「' + entry.name + '」');
  });
})();
