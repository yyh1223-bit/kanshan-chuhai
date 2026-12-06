/* 新增技能（不改动原始 UI 文件）
 * ---------------------------------------------------------------------
 * 页面在 `kanshan/skills.js` 之前加载本文件。
 * 做两件纯追加的事：
 *   1) 注册三个新技能：政策查询 / 外贸热点 / 养看山
 *   2) 在 skills.js 注册「出海问答」这个模式时，把三个技能追加到它的技能列表末尾
 *      — 原有的 research / ask_local / ask_pro / publish 顺序、图标、文案一个字都不动
 * 没有服务端传输层时，这些技能使用内置演示数据。
 */
(function () {
  'use strict';
  if (!window.Kanshan || typeof Kanshan.registerSkill !== 'function') return;
  if (window.KanshanSkillsExtraLoaded) return;
  window.KanshanSkillsExtraLoaded = true;

  const EXTRA_SKILLS = ['policy', 'hot', 'pet'];

  /* 原始 shell.js 的图标表里没有「宠物」图标，这里只新增一个键，不覆盖任何已有图标 */
  const ICONS = Kanshan.icons || (Kanshan.icons = {});
  if (!ICONS.pet) {
    ICONS.pet = '<ellipse cx="7" cy="9" rx="2" ry="2.6"/><ellipse cx="12" cy="6.5" rx="2" ry="2.8"/><ellipse cx="17" cy="9" rx="2" ry="2.6"/><path d="M12 11c3.2 0 5.5 2.2 5.5 4.6 0 2-1.7 3.4-3.4 2.9-1.4-.4-2.7-.4-4.2 0-1.7.5-3.4-.9-3.4-2.9C6.5 13.2 8.8 11 12 11z"/>';
  }

  /* 只在「出海问答」模式的技能列表末尾追加，不新建模式、不改原有技能 */
  const originalRegisterPack = Kanshan.registerPack;
  if (typeof originalRegisterPack === 'function') {
    Kanshan.registerPack = function (pack) {
      if (pack && pack.id === 'export' && Array.isArray(pack.skills)) {
        EXTRA_SKILLS.forEach(function (id) {
          if (pack.skills.indexOf(id) < 0) pack.skills.push(id);
        });
      }
      return originalRegisterPack.call(Kanshan, pack);
    };
  }

  /* ---------------- 政策查询 ---------------- */
  Kanshan.registerSkill({
    id: 'policy',
    name: '政策查询',
    icon: 'policy',
    color: '#0E9AA7',
    bg: '#E6F7F8',
    desc: '平台政策、关税与准入，带官方原文',
    placeholder: '比如：美国宠物用品关税和认证要求',
    keywords: ['政策', '关税', '税率', '认证', '合规', '准入', '平台规则', 'HS', 'CE', '包装法'],
    steps: ['识别市场与品类', '拉取平台与官方政策', '标注生效时间与原文'],
    examples: ['美国宠物饮水机的关税和认证', 'TikTok Shop 有什么新规'],
    mock: function (p) {
      const market = /德国|欧洲|欧盟/.test((p && p.text) || '') ? '德国' : '美国';
      return {
        reply: '已整理「' + market + '」的平台与官方政策、关税准入参考，来源都可点开原文。',
        cards: [
          {
            type: 'policy',
            title: '平台与官方政策（' + market + '）',
            items: [
              { region: market, title: '宠物用品需补充电气安全与材料合规资料', status: '需关注', statusTone: 'warn', effective: '2026-11-26', summary: '未提交的 ASIN 将在审核期结束后限制销售。', source: '平台公告', url: 'https://sellercentral.amazon.com/' },
              { region: market, title: '宠物用品 · HS 3924.90', status: '参考值', statusTone: 'info', effective: '以最新税则为准', summary: 'MFN 3.4%；需按最新排除清单核对加征。', source: '关税参考库', url: 'https://hts.usitc.gov/' }
            ]
          },
          { type: 'notice', tone: 'warn', text: '关税、认证、平台处罚等高风险事项必须以官方原文与专业顾问意见为准。' },
          { type: 'actions', items: [{ label: '生成市场简报', skill: 'hot', text: '市场简报', data: { type: 'market', market: '美国' } }] }
        ],
        followups: ['欧洲包装法怎么注册']
      };
    }
  });

  /* ---------------- 外贸热点 ---------------- */
  Kanshan.registerSkill({
    id: 'hot',
    name: '外贸热点',
    icon: 'fire',
    color: '#E5484D',
    bg: '#FDECEE',
    desc: '平台政策、风险与机会的每日简报',
    placeholder: '想看哪类热点？例如：今天的平台政策',
    keywords: ['热点', '日报', '周报', '风险', '机会', '选品', '展会', '运价'],
    steps: ['拉取情报源', '去重与热度排序', '按关注偏好分组'],
    examples: ['今天外贸 HOT', '最近有什么风险'],
    expand: true,
    mock: function () {
      return {
        reply: '今日外贸 HOT：平台政策 2 条、风险预警 1 条、行业机会 2 条。',
        cards: [{
          type: 'feed',
          title: '今日外贸 HOT 日报',
          items: [
            { tag: '平台', tone: 'info', title: '亚马逊美国站更新宠物用品类目审核要求', summary: '需补充电气安全与材料合规资料。', time: '2026-11-26', source: '平台公告', heat: 86 },
            { tag: '官方', tone: 'danger', title: '美国对部分家居品类关税排除清单到期', summary: '涉及 HS 9403 与 3924 部分税号。', time: '2026-11-23', source: 'USTR', heat: 84 },
            { tag: '行业', tone: 'muted', title: '红海绕行持续，欧线运价指数环比上行', summary: '备货窗口需前移 10–14 天。', time: '2026-11-25', source: 'Drewry WCI', heat: 72 }
          ]
        }],
        followups: ['只看风险', 'TikTok Shop 有什么新规']
      };
    }
  });

  /* ---------------- 养看山 ---------------- */
  Kanshan.registerSkill({
    id: 'pet',
    name: '养看山',
    icon: 'pet',
    color: '#B4690E',
    bg: '#FFF4E5',
    desc: '喂它、摸它、让它去巡情报',
    placeholder: '想对它做什么？喂点吃的 / 摸摸头 / 去巡情报',
    keywords: ['看山', '宠物', '喂养', '摸摸', '巡情报', '小狐狸'],
    steps: ['读取看山状态', '执行互动', '记录日记'],
    examples: ['喂点吃的', '去巡情报'],
    mock: function () {
      return {
        reply: '看山 Lv.1 · 心情 78 · 体力 82 · 饱腹 64。它在等你安排点什么。',
        cards: [
          {
            type: 'metrics',
            title: '看山状态',
            items: [
              { label: '等级', value: 'Lv.1', delta: '经验 0/100' },
              { label: '心情', value: 78, delta: '不错' },
              { label: '体力', value: 82, delta: '充足' },
              { label: '饱腹', value: 64, delta: '正常' }
            ],
            note: '状态保存在服务端 /api/pet'
          },
          {
            type: 'actions',
            title: '陪它玩',
            items: [
              { label: '喂点吃的', event: 'pet:feed', toast: '看山吃饱了' },
              { label: '去巡情报', skill: 'hot', text: '看山巡回来的情报' }
            ]
          }
        ],
        followups: ['再看一次状态']
      };
    }
  });
})();
