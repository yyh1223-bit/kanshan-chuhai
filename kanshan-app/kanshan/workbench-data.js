/* 看山出海工作台 · 演示数据。所有姓名、指标与内容均为虚构。 */
(function () {
  'use strict';

  const projects = [
    {
      id: 'PRJ-20261126-01',
      title: '宠物智能饮水机进美国市场调研',
      category: '宠物用品',
      market: '美国',
      owner: 'Mitter',
      status: 'verifying',
      progress: 72,
      updatedAt: '2026-11-26 10:18',
      deadline: '2026-11-28',
      summary: '聚焦中端价格带、静音需求、滤芯订阅与首批物流方案。',
      stats: { claims: 4, verified: 1, disputed: 1, pending: 2, answers: 7 },
      claims: [
        {
          id: 'c1', topic: '需求与价格', status: 'verified',
          statement: '美国宠物饮水机需求在涨，$25–45 中端价位最挤',
          source: '宠物用品运营 Lynn', identity: '经验 · 美国站 6 年',
          evidence: '近两年搜索量一直在涨，但 30 到 40 美元这一档新品太多了。',
          local: '2 位在地知友一致印证', updated: '2026-11-20'
        },
        {
          id: 'c2', topic: '用户痛点', status: 'pending',
          statement: '差评里提得最多的是“噪音”',
          source: '跨境数据分析师 老K', identity: '专业 · 电商数据分析',
          evidence: '抓了 3 个头部款的差评，和噪音相关的大约占四分之一。',
          local: '等待在地印证', updated: '2026-11-18'
        },
        {
          id: 'c3', topic: '商业模式', status: 'disputed',
          statement: '用户愿意按月订阅滤芯',
          source: '宠物用品运营 Lynn', identity: '经验 · 美国站 6 年',
          evidence: '滤芯复购是这个品类主要的利润来源。',
          local: '1 位一致 · 1 位不同', updated: '2026-11-22'
        }
      ]
    },
    {
      id: 'PRJ-20261125-03',
      title: '便携式咖啡机东南亚选品验证',
      category: '厨房电器',
      market: '东南亚',
      owner: '林溪',
      status: 'in_progress',
      progress: 46,
      updatedAt: '2026-11-26 09:42',
      deadline: '2026-11-30',
      summary: '验证户外场景需求、价格接受度和本地竞品格局。',
      stats: { claims: 6, verified: 2, disputed: 0, pending: 4, answers: 4 },
      claims: []
    },
    {
      id: 'PRJ-20261124-02',
      title: '智能家居传感器欧洲合规研究',
      category: '智能家居',
      market: '德国',
      owner: '陈墨',
      status: 'verifying',
      progress: 84,
      updatedAt: '2026-11-25 18:26',
      deadline: '2026-11-27',
      summary: '梳理 CE、RED 与当地安装使用习惯的差异。',
      stats: { claims: 5, verified: 3, disputed: 1, pending: 1, answers: 9 },
      claims: []
    },
    {
      id: 'PRJ-20261121-04',
      title: '户外露营灯日本市场进入策略',
      category: '户外用品',
      market: '日本',
      owner: 'Mitter',
      status: 'completed',
      progress: 100,
      updatedAt: '2026-11-24 16:08',
      deadline: '2026-11-24',
      summary: '已完成价格带、收纳偏好与内容渠道验证。',
      stats: { claims: 4, verified: 4, disputed: 0, pending: 0, answers: 12 },
      claims: []
    },
    {
      id: 'PRJ-20261120-01',
      title: '母婴收纳用品英国用户访谈',
      category: '母婴用品',
      market: '英国',
      owner: '周遥',
      status: 'completed',
      progress: 100,
      updatedAt: '2026-11-23 14:32',
      deadline: '2026-11-23',
      summary: '已完成小户型收纳场景与材质偏好的交叉印证。',
      stats: { claims: 3, verified: 3, disputed: 0, pending: 0, answers: 8 },
      claims: []
    }
  ];

  const workflow = {
    id: 'WF-RESEARCH-01',
    name: '出海调研与可信印证工作流',
    description: 'AI 根据当前项目和历史执行记录推荐，将自动调研与人工印证组合成可追溯的工作流。',
    version: 'v1.3',
    updatedAt: '2026-11-26 10:12',
    estimatedTime: '约 8–12 分钟 + 人工回答时间',
    nodes: [
      {
        id: 'input', title: '明确调研目标', short: '输入目标', icon: 'research', status: 'done',
        actor: '用户 + AI', duration: '约 30 秒',
        description: '识别品类、目标市场和需要决策的问题，自动补齐调研边界。',
        input: '宠物智能饮水机 · 美国',
        output: '4 个研究维度 · 12 个检索问题'
      },
      {
        id: 'retrieve', title: '检索专业内容', short: '专业检索', icon: 'search', status: 'done',
        actor: 'AI 自动执行', duration: '约 2 分钟',
        description: '检索知乎专业回答、答主身份与公开资料，保留原始来源。',
        input: '12 个检索问题',
        output: '28 条候选内容 · 9 位专业答主'
      },
      {
        id: 'synthesize', title: '生成证据链结论', short: '结论生成', icon: 'sparkle', status: 'active',
        actor: 'AI 自动执行', duration: '约 1 分钟',
        description: '归纳共识与分歧，每条结论都绑定来源、身份和原文摘录。',
        input: '28 条候选内容',
        output: '4 条结论 · 1 条已印证 · 1 条存疑'
      },
      {
        id: 'verify', title: '邀请在地与专业印证', short: '人工印证', icon: 'pin', status: 'pending',
        actor: '在地知友 + 专业答主', duration: '通常 5–30 分钟',
        description: '把待印证问题一键发给合适的人，回答实时回流并更新结论状态。',
        input: '2 条待印证 · 1 条存疑',
        output: '目标是每条至少 2 位一致回答'
      },
      {
        id: 'publish', title: '沉淀并发布知识', short: '知识发布', icon: 'publish', status: 'pending',
        actor: 'AI 草稿 + 用户确认', duration: '约 2 分钟',
        description: '只将符合印证规则的内容写入知识卡片，生成可发回知乎的文章。',
        input: '已印证结论与贡献者列表',
        output: '知识卡片 · 知乎文章草稿'
      }
    ]
  };

  const notifications = [
    {
      id: 'NTF-001', type: 'answer', title: '收到 2 条新的在地回答',
      summary: 'Amy 和 Jason 回答了“你家的宠物饮水机吵吗？”',
      time: '10:18', read: false, projectId: 'PRJ-20261126-01', action: '查看印证任务'
    },
    {
      id: 'NTF-002', type: 'claim', title: '1 条结论状态已更新',
      summary: '“差评里提得最多的是噪音”已获得 2 位一致回答。',
      time: '10:16', read: false, projectId: 'PRJ-20261126-01', action: '查看调研项目'
    },
    {
      id: 'NTF-003', type: 'workflow', title: 'AI 已生成建议工作流',
      summary: '针对宠物用品美国站调研，建议增加“专业物流印证”节点。',
      time: '09:58', read: false, projectId: 'PRJ-20261126-01', action: '查看工作流'
    },
    {
      id: 'NTF-004', type: 'member', title: '陈墨接受了团队邀请',
      summary: '成员角色为“研究员”，可创建和编辑调研项目。',
      time: '昨天 18:42', read: true, action: '查看团队'
    },
    {
      id: 'NTF-005', type: 'knowledge', title: '知识卡片已更新',
      summary: '“静音是美国宠物饮水机最大的差异点”新增 2 条证据。',
      time: '昨天 16:20', read: true, projectId: 'PRJ-20261126-01', action: '查看知识卡片'
    }
  ];

  const tasks = [
    {
      id: 'ASK-001', question: '你家的宠物饮水机吵吗？晚上能听到吗？',
      claim: '差评里提得最多的是“噪音”', project: '宠物智能饮水机进美国市场调研',
      projectId: 'PRJ-20261126-01', audience: 'local', region: '美国', task: '是/否 + 拍照',
      invited: 18, answers: 2, status: 'collecting', createdAt: '2026-11-26 09:48'
    },
    {
      id: 'ASK-002', question: '宠物饮水机首批 500 台进美国，海外仓和小包直邮怎么选？',
      claim: '首批货走海外仓比小包直邮更稳', project: '宠物智能饮水机进美国市场调研',
      projectId: 'PRJ-20261126-01', audience: 'pro', region: '美国', task: '说说看法',
      invited: 12, answers: 1, status: 'collecting', createdAt: '2026-11-26 09:52'
    },
    {
      id: 'ASK-003', question: '你会按月订阅饮水机滤芯吗？为什么？',
      claim: '用户愿意按月订阅滤芯', project: '宠物智能饮水机进美国市场调研',
      projectId: 'PRJ-20261126-01', audience: 'local', region: '美国', task: '是/否 + 补充',
      invited: 20, answers: 4, status: 'disputed', createdAt: '2026-11-25 16:20'
    },
    {
      id: 'ASK-004', question: '德国家庭对传感器安装方式有什么偏好？',
      claim: '免布线安装更适合欧洲租赁住宅', project: '智能家居传感器欧洲合规研究',
      projectId: 'PRJ-20261124-02', audience: 'local', region: '德国', task: '说说看法',
      invited: 16, answers: 3, status: 'verified', createdAt: '2026-11-25 11:08'
    }
  ];

  const knowledge = [
    {
      id: 'KN-001', path: ['美国', '宠物用品', '饮水机'],
      headline: '静音是美国宠物饮水机最大的差异点',
      statement: '差评中约四分之一与噪音有关，多位在美知友确认夜间能听到水泵声。',
      status: 'verified', evidence: '2 位专业来源 · 3 位在地印证', updated: '2026-11-26',
      contributors: ['Lynn', '老K', 'Amy'], subscribed: true
    },
    {
      id: 'KN-002', path: ['日本', '户外用品', '露营灯'],
      headline: '小体积与收纳效率是日本露营灯的重要购买因素',
      statement: '专业评测与在地用户均提到，紧凑收纳比极限亮度更影响日常购买决策。',
      status: 'verified', evidence: '3 位专业来源 · 4 位在地印证', updated: '2026-11-24',
      contributors: ['陈墨', '健太', 'Rina'], subscribed: false
    },
    {
      id: 'KN-003', path: ['德国', '智能家居', '传感器'],
      headline: '租赁住宅更偏好免布线和可恢复的安装方案',
      statement: '目前仍有 1 位在地回答者持不同意见，建议补充样本后再发布。',
      status: 'disputed', evidence: '2 位专业来源 · 2 位一致 · 1 位不同', updated: '2026-11-25',
      contributors: ['周遥', 'Jonas'], subscribed: false
    }
  ];

  const members = [
    { id: 'MBR-001', name: 'Mitter', email: 'mitter@example.com', role: 'owner', status: 'active', projects: 12, lastActive: '当前在线', initials: 'M' },
    { id: 'MBR-002', name: '林溪', email: 'linxi@example.com', role: 'researcher', status: 'active', projects: 8, lastActive: '10 分钟前', initials: '林' },
    { id: 'MBR-003', name: '陈墨', email: 'chenmo@example.com', role: 'researcher', status: 'active', projects: 6, lastActive: '昨天 18:42', initials: '陈' },
    { id: 'MBR-004', name: '周遥', email: 'zhouyao@example.com', role: 'viewer', status: 'active', projects: 3, lastActive: '昨天 14:20', initials: '周' },
    { id: 'MBR-005', name: '顾言', email: 'guyan@example.com', role: 'researcher', status: 'invited', projects: 0, lastActive: '等待接受邀请', initials: '顾' }
  ];

  window.KanshanWorkbenchData = {
    overview: {
      user: { name: 'Mitter', greeting: '早上好', role: '出海研究团队' },
      metrics: [
        { id: 'projects', label: '进行中的调研', value: 12, delta: '+3', note: '较上周', icon: 'research', tone: 'blue' },
        { id: 'pending', label: '待印证结论', value: 8, delta: '-5', note: '本周已处理 13 条', icon: 'shield', tone: 'orange' },
        { id: 'answers', label: '收到新回答', value: 26, delta: '+18%', note: '较上周', icon: 'chat', tone: 'green' },
        { id: 'knowledge', label: '已沉淀知识', value: 36, delta: '+6', note: '本月新增', icon: 'docs', tone: 'purple' }
      ],
      projects: projects.slice(0, 4),
      activities: [
        { id: 'ACT-001', name: 'Amy', identity: 'local', badge: '西雅图', verdict: 'agree', text: '晚上很安静的时候能听到水泵嗡嗡声，后来换了一个。', time: '10 分钟前', projectId: 'PRJ-20261126-01' },
        { id: 'ACT-002', name: '陈工', identity: 'pro', badge: '国际物流师', verdict: 'agree', text: '500 台、单价 30 美元以上，建议先放海外仓，退货在本地处理。', time: '32 分钟前', projectId: 'PRJ-20261126-01' },
        { id: 'ACT-003', name: 'Leo', identity: 'local', badge: '纽约', verdict: 'disagree', text: '我在超市买散装滤芯，便宜一半，不太需要按月订阅。', time: '1 小时前', projectId: 'PRJ-20261126-01' }
      ],
      workflow: workflow
    },
    projects: projects,
    tasks: tasks,
    notifications: notifications,
    workflow: workflow,
    knowledge: knowledge,
    members: members,
    settings: {
      environment: 'mock',
      baseURL: '',
      endpoints: {
        overview: 'GET /api/workbench/overview',
        projects: 'GET /api/projects',
        tasks: 'GET /api/verification-tasks',
        notifications: 'GET /api/notifications',
        workflow: 'GET /api/workflows/WF-RESEARCH-01',
        knowledge: 'GET /api/knowledge-cards',
        members: 'GET /api/admin/members'
      },
      responseContract: '{ "data": {}, "meta": { "requestId": "req_xxx", "updatedAt": "ISO 8601" } }'
    }
  };
})();
