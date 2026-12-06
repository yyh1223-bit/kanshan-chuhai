'use strict';

// Fixture narratives model different evidence types. Their numbers are never market statistics.
const scenarios = [
  {
    id: 'quiet-fountain', path: 'B', product: '静音宠物饮水机', pattern: /饮水机|pet fountain/i,
    domesticPattern: /饮水机|宠物用品/, market: 'US', platform: 'TikTok Shop', category: '宠物用品',
    audience: '夜间在床边给猫咪供水的养宠人', concept: '可拆洗的低噪饮水机与滤芯组合',
    budget: 180, risk: '滤芯复购、清洗难度和平台电器准入都需要验证。',
    signals: [
      ['demand', '夜间使用场景的噪声抱怨', '模拟评论同时提到水泵噪声和缺水异响。可拆开两类问题分别核验。'],
      ['demand', '反向反馈：清洗麻烦更影响使用', '部分模拟评论认为能拆洗比声音更关键，需保留对照。', 'counter'],
      ['commerce', '主机与替换滤芯组合', '示例竞品以可拆洗和耗材价格区分卖点，未提供真实销量。'],
      ['supply', '小批量样品与泵体替换', '模拟询价显示可以先找支持小批量拿样和替换水泵的供应商。']
    ],
    trend: [31, 36, 34, 44, 43, 49], prices: [24, 32, 39]
  },
  {
    id: 'packing-organizer', path: 'A', product: '分区旅行收纳袋', pattern: /旅行收纳|packing cubes/i,
    domesticPattern: /旅行收纳|箱包/, market: 'US', platform: 'Amazon', category: '旅行收纳',
    audience: '带随身行李短途出行的人', concept: '轻量分区收纳套装',
    budget: 120, risk: '旅行旺季之外的需求强度、拉链耐用度和运费待核验。',
    signals: [
      ['domestic', '国内轻量收纳商品示例', '模拟国内内容信号围绕短途收纳，国内热度仍需核查。'],
      ['supply', '分区工艺样例', '示例产业带线索来自轻便面料和分区工艺，暂无真实供货报价。'],
      ['demand', '短途出行想减少翻找', '模拟反馈提到中途需要快速拿取衣物。'],
      ['commerce', '按容量组合销售', '示例商品可比较单个与套装之间的价格差。']
    ]
  },
  {
    id: 'cable-organizer', path: 'C', product: '可重贴理线夹', pattern: /理线夹|cable clip/i,
    domesticPattern: /理线夹|理线/, market: 'SG', platform: 'Shopee', category: '家居办公',
    audience: '在小办公室或出租屋布置工位的人', concept: '带可替换背胶的桌面理线夹',
    budget: 90, risk: '低客单价下运费、掉胶和退货损失需要小规模验证。',
    signals: [
      ['commerce', '视频能快速展示安装', '模拟商品卡突出安装动作和线径，销量尚未验证。'],
      ['demand', '桌面移位后重复粘贴', '模拟评论提到换位置时粘性和残胶问题。'],
      ['supply', '多线径注塑规格', '可用样品比较常用接口线与粗充电线，起订量待报价。']
    ]
  },
  {
    id: 'desk-light', path: 'D', product: '夹式阅读灯', pattern: /阅读灯|reading light/i,
    domesticPattern: /阅读灯|照明/, market: 'DE', platform: 'Amazon', category: '家居办公',
    audience: '在共享房间夜间阅读的人', concept: '可更换夹脚的低眩光阅读灯',
    budget: 220, risk: '电子产品测试成本、平台准入和退货风险需先核查。',
    signals: [
      ['supply', '多款灯夹与调光样品', '供应链样例给出了多种夹脚与调光组合，材质和认证等待核验。'],
      ['demand', '共享房间的局部照明', '模拟讨论里有不影响室友的需求，真实频率仍未知。'],
      ['commerce', '夹式与折叠式两类竞品', '需要对比照射范围及充电方式，示例未提供交易数据。']
    ]
  },
  {
    id: 'pet-brush', path: 'E', product: '易清洁宠物梳', pattern: /宠物梳|pet brush/i,
    domesticPattern: /宠物梳|宠物用品/, market: 'GB', platform: 'TikTok Shop', category: '宠物用品',
    audience: '需要频繁梳理长毛猫的养宠人', concept: '可快速清理浮毛的梳具组合',
    budget: 110, risk: '不同毛长与皮肤敏感度会改变适配性；已有店铺的用户构成需自行核实。',
    signals: [
      ['commerce', '现有宠物类店铺可对照内容能力', '模拟店铺情境仅说明可复用宠物视频制作资源，并未读取真实授权店铺。'],
      ['demand', '梳子上的浮毛难取下', '模拟交流提到清洁花费时间，须核实不同宠物毛长的体验。'],
      ['supply', '试拿不同针齿和弹片的样品', '供应链样例建议先拿对照样，暂无供应商正式报价。']
    ]
  }
];

const labels = {
  domestic: ['demo-domestic', '国内趋势演示', 'market_fact'],
  demand: ['demo-demand', '海外需求演示', 'consumer_feedback'],
  commerce: ['demo-commerce', '电商市场演示', 'market_fact'],
  supply: ['demo-supply', '供应链演示', 'market_fact']
};

function rowsFor(adapterId) {
  return scenarios.flatMap((scenario) => scenario.signals.flatMap(([type, title, summary, stance], index) => {
    const [id, platform, evidenceType] = labels[type];
    if (id !== adapterId) return [];
    return [{
      id: scenario.id + '-' + index,
      scenarioId: scenario.id, platform, title, summary, market: scenario.market, category: scenario.category,
      dataType: type, evidenceType, dataMode: 'mock', stance: stance || 'support',
      publishedAt: null, originalUrl: null
    }];
  }));
}

module.exports = { scenarios, labels, rowsFor };
