/* =====================================================================
 * 看山 · 出海问答 —— 模式与技能定义（含演示数据）
 * ---------------------------------------------------------------------
 * 四个技能：出海调研 research / 问当地人 ask_local / 问专业的人 ask_pro / 发回知乎 publish
 * 接入真实后端后，mock() 不再被调用，可以删掉；展示信息和步骤文案保留。
 * 注意：mock 里的人名、数字、引用全部是虚构的演示内容。
 * ===================================================================== */
(function () {
  'use strict';
  const K = window.Kanshan;
  const today = function () { return new Date().toISOString().slice(0, 10); };
  const rid = function (p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); };

  /* ------------------------------ 模式 ------------------------------ */
  K.registerPack({
    id: 'general',
    name: '通用',
    desc: '看山原有的聊天与逛知乎',
    icon: 'chat',
    greeting: 'Hey，接下来想聊点什么？',
    skills: [],
    route: false,
    suggestions: [
      { icon: 'compass', label: '帮我逛一逛知乎' },
      { icon: 'chat', label: '随便和我聊聊天' },
      { icon: 'bulb', label: '找点适合我回答的问题' }
    ]
  });

  K.registerPack({
    id: 'export',
    name: '出海问答',
    short: '出海',
    desc: '有专业的人讲，有当地的人证',
    icon: 'pin',
    greeting: '今天想怎么出海？',
    sub: '可以直接提问，也可以从功能入口开始。',
    features: K.V2?.entries,
    placeholder: '比如：宠物饮水机想进美国，值得做吗？',
    skillsLabel: '出海问答',
    skills: ['research', 'ask_local', 'ask_pro', 'publish'].concat(K.V2 ? ['v2_mentor', 'v2_shop'] : []),
    pageHint: function (ctx) {
      if (!ctx.title) return null;
      return { label: '用「出海调研」看看这个话题', skill: 'research', payload: { text: String(ctx.title || '').replace(/^\s*[（(\[【]\s*\d{1,3}\+?\s*(?:条|條)?\s*(?:未读|未讀)?\s*[）)\]】]\s*/, '').replace(/\s*[-–—|·]\s*知乎\s*$/, '').trim(), data: { source: 'page' } } };
    }
  });

  /* ======================= 出海调研 ======================= */
  K.registerSkill({
    id: 'research',
    name: '出海调研',
    icon: 'research', color: '#056DE8', bg: '#EBF3FF',
    desc: '市场、竞品和结论，每条标明谁说的',
    placeholder: '说说品类和目标市场，例如：宠物饮水机 · 美国',
    keywords: ['调研', '市场', '竞品', '值得做', '前景', '需求', '选品', '进入', '出海', '美国', '欧洲', '东南亚'],
    steps: ['理解品类与目标市场', '检索知乎相关回答与答主', '整理结论并标注来源身份', '检查哪些结论还缺人印证'],
    examples: ['宠物饮水机想进美国，值得做吗？'],
    expand: true,
    mock: function () {
      const claimsId = rid('claims');
      return {
        reply: '「宠物智能饮水机 · 美国」整理出 4 条关键结论：1 条已有当地人印证，1 条存疑，2 条还待印证。待印证的可以直接问当地人或专业的人。',
        cards: [
          {
            type: 'claims', id: claimsId, title: '调研结论', items: [
              {
                id: 'c1', topic: '需求与价格', status: 'verified', updated: '2026-11-20',
                statement: '美国宠物饮水机需求在涨，$25–45 中端价位最挤',
                sources: [{ name: '宠物用品运营 Lynn', identity: 'exp', badge: '美国站 6 年', excerpt: '近两年搜索量一直在涨，但 30 到 40 美元这一档新品太多了。' }],
                local: [
                  { name: 'Amy', identity: 'local', badge: '西雅图', verdict: 'agree', text: '宠物店货架上基本都是这个价位。' },
                  { name: '周周', identity: 'local', badge: '奥斯汀', verdict: 'agree', text: '网上搜出来前几页也是这个价。' }
                ]
              },
              {
                id: 'c2', topic: '用户痛点', status: 'pending', updated: '2026-11-18',
                statement: '差评里提得最多的是"噪音"',
                sources: [{ name: '跨境数据分析师 老K', identity: 'pro', badge: '电商数据分析', excerpt: '抓了 3 个头部款的差评，和噪音相关的大约占四分之一。' }],
                local: [],
                ask: { label: '问当地人', skill: 'ask_local', question: '你家的宠物饮水机吵吗？晚上能听到吗？', region: '美国', audience: 'local' }
              },
              {
                id: 'c3', topic: '商业模式', status: 'disputed', updated: '2026-11-22',
                statement: '用户愿意按月订阅滤芯',
                sources: [{ name: '宠物用品运营 Lynn', identity: 'exp', badge: '美国站 6 年', excerpt: '滤芯复购是这个品类主要的利润来源。' }],
                local: [
                  { name: 'Amy', identity: 'local', badge: '西雅图', verdict: 'agree', text: '我就是订阅的，省得忘。' },
                  { name: 'Leo', identity: 'local', badge: '纽约', verdict: 'disagree', text: '我在超市买散装滤芯，便宜一半。' }
                ],
                ask: { label: '再问几位', skill: 'ask_local', question: '你会按月订阅饮水机滤芯吗？为什么？', region: '美国', audience: 'local' }
              },
              {
                id: 'c4', topic: '物流', status: 'pending', updated: '2026-11-15',
                statement: '首批货走海外仓比小包直邮更稳',
                sources: [{ name: '王经理', identity: 'exp', badge: '海外仓 8 年', provider: true, excerpt: '单价 30 美元以上、体积大的商品，海外仓的时效和退货体验更好。' }],
                local: [],
                ask: { label: '问专业的人', skill: 'ask_pro', question: '宠物饮水机首批 500 台进美国，海外仓和小包直邮怎么选？', region: '美国', audience: 'pro' }
              }
            ]
          },
          {
            type: 'metrics', title: '市场概况 · 近 12 个月', items: [
              { label: '搜索热度', value: '指数 76', delta: '+18%', trend: [52, 55, 54, 58, 61, 60, 64, 66, 69, 70, 74, 76] },
              { label: '主流价格带', value: '$25–45', delta: '持平', trend: [34, 35, 35, 34, 35, 36, 35, 35, 34, 35, 35, 35] },
              { label: '头部 5 家份额', value: '41%', delta: '-3%', trend: [46, 45, 45, 44, 44, 43, 43, 42, 42, 41, 41, 41] },
              { label: '差评提到噪音', value: '27%', delta: '+5%', trend: [20, 21, 22, 22, 23, 24, 24, 25, 26, 26, 27, 27] }
            ], note: '演示数据，接入后显示真实来源与更新时间'
          },
          {
            type: 'table', title: '竞品速览', columns: ['品牌', '价格', '主打卖点', '差评关键词'], rows: [
              ['品牌 A', '$39', '无线水泵', { text: '难清洗', tone: 'warn' }],
              ['品牌 B', '$29', '大容量 3L', { text: '噪音', tone: 'danger' }],
              ['品牌 C', '$45', 'App 记录饮水', { text: '连网不稳', tone: 'warn' }]
            ]
          },
          {
            type: 'sources', title: '引用的知乎内容', items: [
              { kind: 'zhihu', title: '做宠物用品出海，美国站选品踩过哪些坑？（示例）', meta: 'Lynn 的回答 · 演示数据' },
              { kind: 'zhihu', title: '猫咪饮水机真的有必要买吗？（示例）', meta: '问题 · 1,203 个回答 · 演示数据' },
              { kind: 'zhihu', title: '跨境小件商品，海外仓和直邮怎么选？（示例）', meta: '王经理的回答 · 服务商 · 演示数据' }
            ]
          },
          { type: 'actions', items: [{ label: '都印证完了，发回知乎', skill: 'publish', text: '把这份调研整理成知乎文章' }] }
        ],
        followups: ['换成欧洲市场看看', '只看已印证的结论']
      };
    }
  });

  /* ======================= 问当地人 / 问专业的人 ======================= */
  function askMock(audience) {
    return function (p) {
      const d = p.data || {};
      const isLocal = audience === 'local';
      return {
        reply: isLocal
          ? '我把问题改成了当地人 1 分钟就能答完的样子。确认问谁、在哪里后发出邀请，回答会实时回到这里，并同步到调研报告。'
          : '这类问题更适合有专业身份或从业经验的答主。确认后发出邀请，回答会实时回到这里。',
        cards: [{
          type: 'ask', id: rid('ask'), state: 'draft', audience: audience,
          question: p.text || '', claimText: d.claimText || null, claimRef: d.claimRef || null,
          region: d.region || '美国', task: isLocal ? 'yesno_photo' : 'text',
          estimate: isLocal ? '约 1,200 位在美国、近 30 天活跃的知友符合条件（演示数据）' : '约 40 位物流、海外仓方向的认证答主（演示数据）',
          answers: []
        }],
        followups: []
      };
    };
  }
  K.registerSkill({
    id: 'ask_local',
    name: '问当地人',
    icon: 'pin', color: '#0F8A45', bg: '#E7F7EE',
    desc: '推给住在当地的知友，拍照、报价、是或否',
    placeholder: '想让当地人帮你确认什么？例如：你家的宠物饮水机吵吗？',
    keywords: ['当地', '海外的人', '在美国', '实地', '拍照', '货架'],
    steps: ['理解你要验证什么', '匹配当地知友', '生成邀请'],
    examples: ['你家的宠物饮水机吵吗？晚上能听到吗？'],
    mock: askMock('local')
  });
  K.registerSkill({
    id: 'ask_pro',
    name: '问专业的人',
    icon: 'expert', color: '#6A4BE0', bg: '#F1EDFF',
    desc: '推给有认证或从业经验的答主',
    placeholder: '想问专业的人什么？例如：首批 500 台走海外仓还是直邮？',
    keywords: ['专业', '物流', '海外仓', '报关', '合规', '律师', '税'],
    steps: ['理解问题领域', '匹配专业答主', '生成邀请'],
    examples: ['宠物饮水机首批 500 台进美国，海外仓和小包直邮怎么选？'],
    mock: askMock('pro')
  });

  /* ======================= 发回知乎 ======================= */
  K.registerSkill({
    id: 'publish',
    name: '发回知乎',
    icon: 'publish', color: '#E8870E', bg: '#FFF4E5',
    desc: '把调研和回答整理成文章，沉淀为知识卡片',
    placeholder: '想发成文章还是提问？',
    autoRun: true, autoText: '把这次调研整理成知乎文章',
    keywords: ['发布', '发回', '写成文章', '知乎文章', '沉淀'],
    steps: ['汇总已印证的结论', '生成文章并引用答主', '整理成知识卡片'],
    expand: true,
    mock: function () {
      return {
        reply: '整理好了。文章引用并 @ 了参与的答主，只写已印证的结论，存疑的单独列出。',
        cards: [
          {
            type: 'draft', title: '发布草稿', versions: [
              { label: '知乎文章', text: '宠物饮水机进美国：4 个结论，哪些有当地人印证？\n\n第一次做出海，我在知乎上问了一圈，把能核实的和还有分歧的分开记下来。\n\n一、需求在涨，但 $25–45 这一档最挤（已印证）\n@宠物用品运营 Lynn 的经验是近两年搜索一直在涨；住在西雅图和奥斯汀的两位知友也确认，货架和网上主流都在这个价位。\n\n二、差评最多的是噪音（已印证）\n@跨境数据分析师 老K 统计头部款差评里约四分之一和噪音有关；几位在美国养猫的知友回答"晚上能听到水泵声"。\n\n三、滤芯订阅：有分歧\n有人图省事选订阅，也有人去超市买散装。这一点我还在继续问。\n\n四、物流：海外仓更稳（服务商观点，已获专业答主印证）\n\n感谢所有回答的知友。如果你也在美国养宠物，欢迎在评论区补充。' },
              { label: '知乎提问', text: '在美国养猫的朋友，你家的饮水机吵吗？会为此换掉吗？' }
            ]
          },
          {
            type: 'knowledge', title: '知识卡片', id: rid('kn'),
            path: ['美国', '宠物用品', '饮水机'],
            headline: '静音是美国宠物饮水机最大的差异点',
            statement: '差评中约四分之一与噪音有关，多位在美知友确认夜间能听到水泵声。',
            status: 'verified', evidence: '2 位专业来源 · 3 位在地印证', updated: today(),
            contributors: [
              { name: 'Lynn', identity: 'exp', badge: '美国站 6 年' },
              { name: '老K', identity: 'pro', badge: '电商数据分析' },
              { name: 'Amy', identity: 'local', badge: '西雅图' }
            ]
          },
          { type: 'actions', items: [{ label: '发布到知乎', event: 'publish:zhihu', toast: '已提交发布（演示）', primary: true, icon: 'publish' }] }
        ],
        followups: ['标题再抓人一点', '只发知识卡片']
      };
    }
  });

  /* ======================= 通用对话（未命中技能时） ======================= */
  K.registerSkill({
    id: '__chat',
    name: '对话',
    icon: 'chat', color: '#444A59', bg: '#F6F7F9',
    mock: function (p) {
      if (p.context && p.context.pack === 'export') {
        return {
          reply: '我还不确定该怎么帮你处理这句话。可以先做一次调研，或者直接去问人。',
          cards: [{ type: 'actions', title: '试试这些', items: [
            { label: '出海调研', skill: 'research', text: p.text }, { label: '问当地人', skill: 'ask_local', text: p.text }, { label: '问专业的人', skill: 'ask_pro', text: p.text }
          ] }],
          followups: []
        };
      }
      return { reply: '（演示）这里接入看山原有的通用对话能力。切换到「出海问答」模式可以体验出海功能。', cards: [], followups: [] };
    }
  });
})();
