/* =====================================================================
 * AI 出海导师 · 全链路节点路线图 & 知乎提问生成器
 * 覆盖：办营业执照 → 注册电商店铺 → 选品验证 → 定价核利 → 产品上架
 *       → 营销冷启动 → 达人合作 → 大促冲量
 * 接入真实后端接口：GET /api/zhihu/search、POST /api/asks、GET /api/health
 * ===================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'kanshan:mentor-roadmap:v1';

  const MARKETS = ['美国站 (US)', '欧洲站 (DE/UK)', '东南亚 (SEA)'];
  const PLATFORMS = ['TikTok Shop', 'Amazon', 'Temu / SHEIN'];

  const STAGES = [
    {
      id: 'license',
      step: '01',
      name: '办营业执照',
      shortName: '营业执照',
      phase: '主体合规',
      duration: '3–7 个工作日',
      budgetHint: '¥500–¥2,000（含刻章/开户）',
      summary:
        '跨境开店第一步是确定合规主体：优先注册内地有限责任公司（相比个体户，TikTok Shop、Amazon、Temu 与主流收款平台通过率更高），经营范围明确写入「互联网销售、货物进出口、日用百货/目标类目」，并同步办好对公银行账户与法人实名手机号。',
      checklist: [
        '核名并办理有限责任公司营业执照（经营范围含互联网销售与进出口）',
        '刻制公章、财务章、法人章，并预约银行开立基本对公户',
        '准备法人身份证正反面高清彩照与近 90 天内水电/宽带/信用卡对账单',
        '若走欧美本土店，提前评估美国 LLC + EIN 或香港公司主体成本',
      ],
      deliverables: [
        '新版营业执照正副本原件与高清扫描件',
        '对公账户开户许可证 / 基本存款账户信息',
        '法人实名邮箱（专号专用，避免关联风险）',
      ],
      pitfalls: [
        '不要用个体工商户强开 Amazon / TikTok 美区跨境店，审核极易二审或被拒。',
        '同一套法人、营业执照或网络环境切勿重复注册同平台店铺，防止关联封店。',
        '虚拟挂靠地址若无法接收明信片或提供真实水电账单，二审时容易卡死。',
      ],
      relatedPage: { id: 'risk', label: '去出海风险管家查准入' },
      zhihuQuery: '跨境电商 营业执照 注册 公司 个体户',
      zhihuTags: ['跨境电商', '营业执照', '亚马逊开店', 'TikTok Shop'],
      questionTemplates: [
        {
          audience: 'pro',
          label: '问主体选择',
          title: '新手做{platform} {market}，用内地有限公司营业执照还是注册美国 LLC / 香港公司更稳妥？',
          body: '计划切入{category}类目，前期测款预算有限，想了解内地有限公司营业执照与海外主体在入驻门槛、二审通过率、结汇合规和年度维护成本上的真实差异，哪些坑新手最容易踩？',
        },
        {
          audience: 'pro',
          label: '问挂靠与二审',
          title: '跨境电商办营业执照，用园区挂靠地址注册{platform}时触发地址二审怎么处理？',
          body: '准备新办公司做{market}，目前租办公室成本较高，想请教有实操经验的卖家：园区地址或住宅地址办照后，水电煤/信用卡账单和平台明信片验证实际怎么过的？',
        },
      ],
    },
    {
      id: 'store',
      step: '02',
      name: '注册电商店铺',
      shortName: '注册店铺',
      phase: '开店基建',
      duration: '5–14 个工作日',
      budgetHint: '月租 $0–$39.99 + 保证金',
      summary:
        '选定目标平台后，使用干净独立的网络与设备完成入驻资料提交，同步绑定合规跨境收款账户（如连连、万里汇、派安盈、PingPong 等），并完成税务信息申报（美区 W-8BEN / 欧区 VAT / EPR 注册号预备）。',
      checklist: [
        '准备独立干净网络环境、专属邮箱与支持外币扣款的双币信用卡',
        '按平台要求上传营业执照、法人身份证并完成视频/人脸核验',
        '开通跨境收款账户，核对收款主体与店铺注册主体完全一致',
        '填写税务问卷（美区 W-8BEN-E），欧洲站同步核查 VAT 与德法 EPR',
      ],
      deliverables: [
        '审核通过的平台卖家后台账号（开启二次验证 2FA）',
        '已验证可用的外币收款账号与双币信用卡',
        '基础运费模板与退货地址配置',
      ],
      pitfalls: [
        '千万不要在公共 Wi-Fi 或登录过他人店铺的电脑上操作注册，极易触发关联封号。',
        '提交的账单姓名、公司地址与营业执照必须逐字一致，标点与拼音不要随意缩写。',
        '欧洲站未提前注册德国 LUCID / 法国 EPR 可能导致平台代扣或下架限制。',
      ],
      relatedPage: { id: 'radar', label: '查看最新平台动态与合规预警' },
      zhihuQuery: 'TikTok Shop 亚马逊 开店 注册 二审 收款',
      zhihuTags: ['跨境电商开店', 'TikTok Shop', '亚马逊运营', '跨境收款'],
      questionTemplates: [
        {
          audience: 'pro',
          label: '问开店审核',
          title: '现在注册{platform} {market}店铺，营业执照刚下来多久提交最稳？常见二审材料有哪些？',
          body: '刚办好内地有限公司营业执照，主攻{category}，想请教最近几个月成功下店的卖家：新执照是否需要等满一定天数再申请？视频验证和账单审核最容易被拒的细节是什么？',
        },
        {
          audience: 'pro',
          label: '问收款与税务',
          title: '{platform} {market}新手开店，跨境收款怎么选费率最低且回款结汇更合规？',
          body: '预计前期月回款在 $5,000–$20,000 区间，想了解主流第三方收款渠道的实际提现费率、汇损以及对公回款税务申报要注意什么。',
        },
      ],
    },
    {
      id: 'selection',
      step: '03',
      name: '选品验证',
      shortName: '选品验证',
      phase: '商业验证',
      duration: '7–14 天',
      budgetHint: '打样费 ¥300–¥1,500',
      summary:
        '选品决定 70% 的成败：不要凭感觉拍脑袋，从「竞品 3 星以下差评痛点 + 短视频视觉反差 + 轻小件物流友好 + 无外观/发明专利风险」四个维度筛出 2–3 个候选款，先找工厂小批量拿样实测再决定是否备货。',
      checklist: [
        '对照出海机会日报与 Kalodata / 亚马逊榜单，锁定量价稳定且有增量的新品带',
        '拆解 Top 5 竞品的 1–3 星差评，提炼 1–2 个能低成本微创新的真实痛点',
        '用专利检索与商标库排查外观专利、版权图及敏感功效词风险',
        '联系 3–5 家 1688 源头工厂拿样，对比实物质感、包装尺寸与 50–100 件小单起订条件',
      ],
      deliverables: [
        '2–3 款候选 SKU 的差评痛点与微创新对比表',
        '外观/商标侵权初筛记录与实测样品',
        '工厂阶梯报价、交期与起订量确认单',
      ],
      pitfalls: [
        '避开纯白牌无差异红海标品（如普通数据线），新手拼不过头部广告出价。',
        '避开带电/强功效/儿童玩具/食品接触等高认证门槛品类，除非提前办好 FDA/CPC/FCC。',
        '忽略产品包装体积（抛重），会导致头程与尾程运费直接吃掉全部毛利。',
      ],
      relatedPage: { id: 'research', label: '去智能选品研究跑深度调研' },
      zhihuQuery: '跨境电商 选品 专利 侵权 差评 测款',
      zhihuTags: ['跨境选品', '亚马逊选品', 'TikTok Shop选品', '外贸创业'],
      questionTemplates: [
        {
          audience: 'local',
          label: '问当地真实需求',
          title: '在{market}日常使用「{category}」类产品时，最让人想退货的槽点有哪些？',
          body: '正在调研面向{market}的{category}微创新选品（计划上线{platform}），看竞品评论褒贬不一，想直接听听当地真实消费者的使用习惯、心理价位和最在意的品质细节。',
        },
        {
          audience: 'pro',
          label: '问选品与侵权',
          title: '中小卖家在{platform} {market}做{category}，如何低成本排查外观专利与实用专利侵权？',
          body: '筛选了 2 款 1688 源头工厂的公模改良款，准备小批量 100 套测款，担心起量后被 TRO 或投诉侵权，请问实操上除了查 USPTO 还有哪些必查步骤？',
        },
      ],
    },
    {
      id: 'pricing',
      step: '04',
      name: '定价核利',
      shortName: '定价核利',
      phase: '财务模型',
      duration: '2–3 天',
      budgetHint: '目标净利率 ≥ 20%–25%',
      summary:
        '跨境定价绝不是「拿货价 × 3」：必须把采购成本、头程海/空运、关税与清关费、海外仓/FBA 尾程、平台佣金、达人分佣/广告 ACOS、退货损耗与汇率波动全部算进单件利润表，倒推安全售价与盈亏平衡点。',
      checklist: [
        '核算全链路固定成本：拿货价 + 包装贴标 + 国内头程 + 国际运费 + 关税',
        '核算平台变动扣点：平台类目佣金（约 6%–15%）+ 支付/提现手续费',
        '预留营销与售后缓冲：达人佣金/广告占比（15%–25%）+ 退货率损耗（5%–12%）',
        '对照汇率走势多留 1.5%–2% 汇损缓冲，设计「引流单品 + 利润套装」价格带',
      ],
      deliverables: [
        '单 SKU 完整毛利/净利测算表（含盈亏平衡 ACOS）',
        '常态售价、划线价、大促底价三档价格体系',
        '高客单组合套装（Bundle）定价方案',
      ],
      pitfalls: [
        '只算货值不算尾程尺寸分级，外箱多出 1 厘米可能直接跳档多交 $2 配送费。',
        '未计入欧美站高退货率（服饰/季节小家电常达 15%+）及不可售退件销毁成本。',
        '起售价定太低，后续大促提报要求「近 30 天最低价再打折」时会直接亏本。',
      ],
      relatedPage: { id: 'radar', label: '查今日汇率与关税成本变化' },
      zhihuQuery: '跨境电商 定价 毛利 利润测算 FBA 运费 关税',
      zhihuTags: ['跨境电商定价', '亚马逊利润', 'TikTok Shop', '跨境物流'],
      questionTemplates: [
        {
          audience: 'pro',
          label: '问定价与毛利',
          title: '{platform} {market}客单价 $18–$30 的{category}，算上头程、尾程和达人佣金，拿货成本要压在多少才赚钱？',
          body: '目前测算毛利率看起来有 40%，但加上退货损耗、广告投流和汇率波动后很担心实际不赚钱。想请教实战卖家：该价位段真实的净利率安全线和达人佣金比例大概是多少？',
        },
        {
          audience: 'pro',
          label: '问头程与税费',
          title: '近期美线 T86 清关和海空运波动下，{category}新手首批测款走直邮小包还是海外仓更划算？',
          body: '首批计划发 100–200 件到{market}测试转化，单件重量约 350g，想对比直邮专线与美西海外仓一件代发在总成本、签收时效和店铺履约分上的真实差异。',
        },
      ],
    },
    {
      id: 'listing',
      step: '05',
      name: '产品上架',
      shortName: '产品上架',
      phase: '页面转化',
      duration: '3–5 天',
      budgetHint: '视觉拍摄 ¥800–¥3,000',
      summary:
        '好的 Listing 是 24 小时在线的金牌销售：标题精准埋入海外本土真实搜索词而非中式直译，首图 1 秒看懂核心差异，附图用「使用前后对比 + 尺寸场景 + 细节特写」打消疑虑，并同步完成合规标签、精准英文申报品名与备货入仓。',
      checklist: [
        '反查头部竞品核心流量词，撰写符合母语习惯的标题与五点卖点（Bullet Points）',
        '制作高点击主图与 5–6 张痛点场景图，突出尺寸对比、安装步骤与使用效果',
        '上传必备合规资质（成分表/说明书/警语标签），避免触发平台下架抽查',
        '设置准确商品重量体积、SKU 条码与库存预警，小批上架后完成自测下单检查',
      ],
      deliverables: [
        '本地化英文 Listing 文案（标题 / 五点 / 详情 / 后台 Search Terms）',
        '主图、场景信息图与 15 秒核心卖点展示短视频',
        '合规外箱贴标、精准英文清关品名与首批库存上架',
      ],
      pitfalls: [
        '切忌机翻中式英语，或直接盗用同行品牌词/受版权保护的实拍图。',
        '个护、宠物、电子类目未在详情页剔除夸大医疗功效词，极易触发 72 小时下架整改。',
        '包装跌落保护不足导致尾程压裂差评，单套加 ¥1.5 护角可大幅降低退货率。',
      ],
      relatedPage: { id: 'radar', label: '核对近期平台类目审核新规' },
      zhihuQuery: 'Listing 优化 主图 转化率 跨境 详情页 合规',
      zhihuTags: ['亚马逊Listing', 'TikTok Shop运营', '跨境电商视觉', '电商转化率'],
      questionTemplates: [
        {
          audience: 'local',
          label: '问本地化文案',
          title: '在{market}网购「{category}」时，英文详情页里哪些表达一看就像机翻，会直接劝退下单？',
          body: '准备把{category}上架到{platform} {market}，想把标题、五点和卖点图做得更地道自然，想请教熟悉当地消费语境的知友：欧美买家下单前最先看哪些信息？',
        },
        {
          audience: 'pro',
          label: '问上架冷启动转化',
          title: '{platform}新链接上架后点击率低、加购不转化，优先改主图、价格还是卖点视频？',
          body: '新上架的{category}链接有基础曝光，但 CTR 不到 1.5%，想请教实战运营一套低成本诊断 Listing 主图、评论和视频首帧的排查顺序。',
        },
      ],
    },
    {
      id: 'marketing',
      step: '06',
      name: '营销冷启动',
      shortName: '营销推广',
      phase: '流量增长',
      duration: '持续迭代（前 14 天关键）',
      budgetHint: '日测流预算 $30–$100',
      summary:
        '新品上架后前 14 天是打标签与破零窗口：先用高完播短视频结构（「15 秒一镜复原」「先质疑再实测」「3 场景痛点快切」）跑出自然点击，再配合站内精准词广告 / GMV Max 小额测投，把钱花在验证过转化率最高的素材和词上。',
      checklist: [
        '围绕 1 个核心痛点拍 3 套不同前 3 秒钩子的短视频（无口播视觉反差 / 实测打脸）',
        '搭建基础广告结构：自动广告跑词 + 手动精准核心词，每日盯紧曝光、CTR 与加购成本',
        '同步运营 Instagram Reels / TikTok 品牌账号，积累自然种草流量与评论区问答',
        '前 30 单严格跟进物流体验与售后卡片，稳住店铺评分与首批真实好评',
      ],
      deliverables: [
        '3–5 条可 A/B 测试的短视频脚本与首帧素材',
        '7 天测流投放数据复盘表（CTR / CVR / ROAS）',
        '新品破零与首批真实评价沉淀计划',
      ],
      pitfalls: [
        'Listing 和主图还没打磨好就猛开高预算广告，只会加速烧光预算拉低权重。',
        '前 3 秒还在慢悠悠开箱读品牌名，海外短视频用户 2 秒就划走，完播率暴跌。',
        '只看单日 ROAS 就频繁大幅调价关停计划，会导致算法反复重新学习。',
      ],
      relatedPage: { id: 'radar', label: '去日报看最新爆火营销 Trend 脚本' },
      zhihuQuery: 'TikTok 短视频 带货 投流 亚马逊 广告 冷启动',
      zhihuTags: ['TikTok营销', '跨境广告投放', '独立站引流', '短视频带货'],
      questionTemplates: [
        {
          audience: 'pro',
          label: '问新品冷启动投流',
          title: '{platform} {market}新品刚上架 0 评价，日预算 $50 左右怎么分配短视频素材测试和广告投放？',
          body: '产品是{category}，目前刚上架完成首批库存入仓，想请教实战操盘手：前两周应该先投广泛自动广告还是主攻短视频自然流 + 小额加速，做到什么数据指标说明链接值得放量？',
        },
        {
          audience: 'pro',
          label: '问爆款短视频结构',
          title: '面向{market}拍{category}带货短视频，无口播视觉反差和真人口播实测哪种转化率更高？',
          body: '团队在国内自拍素材，缺乏欧美本土演员，想了解近期在 TikTok / Instagram Reels 上纯画面 ASMR 展示与 AI 配音/本土 UGC 剪辑的真实完播和出单差距。',
        },
      ],
    },
    {
      id: 'creator',
      step: '07',
      name: '达人合作',
      shortName: '达人合作',
      phase: '杠杆放量',
      duration: '常态化建联（每周 50–150 人）',
      budgetHint: '样品 + 10%–20% 佣金 / $30–$60 车马费',
      summary:
        '在 TikTok Shop 与社媒带货里，腰尾部垂直达人（1 万–5 万粉）往往比头部大网红 ROI 更高。重点不是群发千篇一律的纯佣模板，而是筛选近 30 天有真实带货记录的垂直达人，附上现成 15 秒脚本与灵活的「小额车马费 + 阶梯佣金」方案提高出片履约率。',
      checklist: [
        '按类目、粉丝画像与近 30 天带货 GMV/播放中位数，筛选 100 位精准腰尾部达人',
        '撰写个性化建联消息：点出对方爆款视频风格 + 产品卖点 + 现成分镜脚本参考',
        '对高意向达人提供「$30–$60 固定制作费 + 阶梯高佣」，显著提升回复与寄样履约率',
        '建立寄样履约追踪表，达人出片爆单后立刻拿 Spark Ads 授权放大投流',
      ],
      deliverables: [
        '100 位垂直达人分级名单与建联状态表',
        '高回复英文建联话术 + 15 秒极简拍摄 Brief',
        '爆款达人视频授权码（Spark Ads）素材库',
      ],
      pitfalls: [
        '大促后纯佣寄样回复率常跌破 6%，无脑群发只会白白损耗样品和运费。',
        '只看粉丝总量不看近期互动与带货记录，容易寄给僵尸号或只白嫖样品的羊毛党。',
        '达人发完视频后不及时复用爆款钩子、不跟进评论区高频疑问，白白浪费自然流量。',
      ],
      relatedPage: { id: 'radar', label: '看知乎卖家实测达人回复率复盘' },
      zhihuQuery: 'TikTok 达人 建联 寄样 佣金 履约率 网红营销',
      zhihuTags: ['TikTok达人营销', '海外网红营销', 'TikTok Shop', '跨境运营'],
      questionTemplates: [
        {
          audience: 'pro',
          label: '问达人建联回复率',
          title: '{platform} {market}做{category}，纯佣邀约达人回复率不到 6%，给小额车马费怎么谈最防白嫖？',
          body: '最近寄出去 40 多份样品，真正按时出片的不超过 10 条。想请教有经验的达人运营：一般如何筛选高履约腰尾部达人？固定车马费 + 佣金的付款节点和脚本约束怎么定？',
        },
        {
          audience: 'local',
          label: '问海外达人偏好',
          title: '{market}本土中腰部 TikTok / Instagram 创作者收到品牌寄样邀约时，最看重哪几个合作条件？',
          body: '我们是做{category}的出海品牌，希望和当地生活/家居类创作者长期合作，想从创作者视角了解怎样的邮件话术、样品包装和创作自由度最容易打动对方接单。',
        },
      ],
    },
    {
      id: 'promotion',
      step: '08',
      name: '大促冲量',
      shortName: '大促冲量',
      phase: '节点爆发',
      duration: '大促前 45 天启动筹备',
      budgetHint: '备货现金流 + 2x 投放预算',
      summary:
        '黑五网一、Prime Day、返校季与平台大促是全年利润放大器，关键在「提前 45 天锁备货与仓位、提前 21 天提报活动坑位与预热达人、大促期盯紧库存断货与广告加投、大促后抓紧分批锁汇与退货复盘」。',
      checklist: [
        '提前 45 天按历史 3–5 倍日销测算备货，避开海运爆仓与海外仓上架拥堵',
        '提前 21 天提报平台大促秒杀 / 满减 / 折扣券，确保活动价守住底线净利',
        '大促前 10 天集中发布 15–30 条达人预热种草视频，用套装组合拉升客单价',
        '大促结束后 7 天内复盘广告 ROAS、退货原因归因，并结合汇率高位分批结汇回款',
      ],
      deliverables: [
        '大促 45 天倒排甘特图（备货 / 提报 / 达人 / 投流）',
        '大促库存安全红线与断货调价预案',
        '大促后利润结算、差评改进与锁汇复盘报告',
      ],
      pitfalls: [
        '只顾冲销量不设库存预警，大促第二天断货会导致链接权重断崖下跌。',
        '忘记检查叠加折扣（平台券 + 店铺满减 + 秒杀折上折），极易出现零元购巨亏。',
        '大促后集中退货潮未提前预留客服与售后指引，导致店铺绩效指标超标受限。',
      ],
      relatedPage: { id: 'radar', label: '回出海机会日报查大促与结汇窗口' },
      zhihuQuery: '黑五 Prime Day 大促 备货 断货 叠加折扣 复盘',
      zhihuTags: ['黑五网一', '亚马逊PrimeDay', '跨境大促', '跨境电商运营'],
      questionTemplates: [
        {
          audience: 'pro',
          label: '问大促备货与控节奏',
          title: '中小卖家备战{platform} {market}大促，{category}按平时几倍备货最稳妥，怎么防止既断货又积压？',
          body: '今年第一次系统参加平台大促，单品目前日销 20–40 单，担心备少了大促中途断货掉权重，备多了节后清仓压资金。想请教有大促经验的卖家如何拆分海运主货和空运补货比例？',
        },
        {
          audience: 'pro',
          label: '问大促折扣与防亏',
          title: '{platform}大促期间设置秒杀、优惠券和达人专属码，怎么避免「折上折」叠加亏损？',
          body: '准备在{market}大促做主推款冲量 + 套装拉客单，想核实平台各类促销工具的真实叠加规则，以及大促后退货率激增时该怎么提前做好客服和利润风控。',
        },
      ],
    },
  ];

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      /* ignore */
    }
    return {
      activeStageId: 'license',
      market: MARKETS[0],
      platform: PLATFORMS[0],
      category: '家居收纳',
      completedStages: [],
      checkedSteps: {},
      publishedAsks: [],
    };
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }

  function fillTemplate(str, state) {
    const cat = (state.category || '家居收纳').trim() || '目标类目';
    return str
      .replace(/\{market\}/g, state.market)
      .replace(/\{platform\}/g, state.platform)
      .replace(/\{category\}/g, cat);
  }

  function mount(container, helpers) {
    const esc = helpers.esc;
    const state = loadState();
    let templateIndex = 0;
    let zhihuModeInfo = { mode: 'checking', note: '正在检测知乎接口状态…' };
    let zhihuCache = {};
    let zhihuLoading = false;
    let draftDirty = false;
    let currentTitle = '';
    let currentBody = '';
    let currentAudience = 'pro';
    let submitBusy = false;
    let submitFeedback = null;
    let destroyed = false;

    function getStage() {
      return STAGES.find((s) => s.id === state.activeStageId) || STAGES[0];
    }

    function syncDraftFromTemplate(stage, idx) {
      const templates = stage.questionTemplates;
      const tpl = templates[idx % templates.length];
      currentTitle = fillTemplate(tpl.title, state);
      currentBody = fillTemplate(tpl.body, state);
      currentAudience = tpl.audience;
      draftDirty = false;
    }

    syncDraftFromTemplate(getStage(), 0);

    async function fetchHealth() {
      try {
        const res = await fetch('/api/health');
        const payload = await res.json();
        const zh = payload && payload.data && payload.data.zhihu;
        if (zh) {
          zhihuModeInfo = {
            mode: zh.mode || 'sample',
            note: zh.note || '',
            hint: zh.hint || '',
            hasAccessSecret: !!zh.hasAccessSecret,
          };
        }
      } catch {
        zhihuModeInfo = {
          mode: 'sample',
          note: '当前使用内置知乎样本语料（配置 ZHIHU_ACCESS_SECRET 后切至知乎开放平台实时检索）',
          hint: '',
          hasAccessSecret: false,
        };
      }
      if (!destroyed) render();
    }

    async function loadZhihuForStage(stage) {
      const key = stage.id + '::' + state.market;
      if (zhihuCache[key]) return;
      zhihuLoading = true;
      if (!destroyed) render();
      try {
        const marketShort = state.market.includes('美')
          ? '美国'
          : state.market.includes('欧')
          ? '德国'
          : '';
        const params = new URLSearchParams({
          q: stage.zhihuQuery,
          limit: '3',
        });
        if (marketShort) params.set('market', marketShort);
        const res = await fetch('/api/zhihu/search?' + params.toString());
        const payload = await res.json();
        const items = Array.isArray(payload?.data) ? payload.data : [];
        zhihuCache[key] = {
          items,
          mode: payload?.meta?.mode || 'sample',
          note: payload?.meta?.note || '',
        };
      } catch {
        zhihuCache[key] = { items: [], mode: 'sample', note: '知乎检索服务暂不可达' };
      } finally {
        zhihuLoading = false;
        if (!destroyed) render();
      }
    }

    function formatCopyText(stage) {
      const tags = stage.zhihuTags.map((t) => '#' + t).join(' ');
      return [
        currentTitle.trim(),
        '',
        currentBody.trim(),
        '',
        '补充背景：目标市场 ' + state.market + ' · 平台 ' + state.platform + ' · 类目 ' + (state.category || '待定'),
        '推荐话题：' + tags,
      ].join('\n');
    }

    async function handlePublishAsk() {
      const title = currentTitle.trim();
      if (!title || submitBusy) return;
      const stage = getStage();
      submitBusy = true;
      submitFeedback = null;
      render();

      const fullQuestion = title + (currentBody.trim() ? '\n\n' + currentBody.trim() : '');
      const region = state.market.includes('美')
        ? '美国'
        : state.market.includes('欧')
        ? '欧洲'
        : '东南亚';

      try {
        const res = await fetch('/api/asks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: fullQuestion,
            audience: currentAudience,
            region,
            claimText: stage.step + ' ' + stage.name + ' · ' + state.platform,
            task: 'AI出海导师 · ' + stage.name,
          }),
        });
        const payload = await res.json();
        if (!res.ok || !payload?.data) {
          throw new Error(payload?.error?.message || '生成提问失败');
        }
        const ask = payload.data;
        const inviteURL = (payload.meta && payload.meta.inviteURL) || ('/answer.html?ask=' + ask.id);
        const record = {
          id: ask.id,
          stageId: stage.id,
          stageName: stage.step + ' ' + stage.name,
          title,
          audience: currentAudience,
          inviteURL,
          createdAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        };
        state.publishedAsks = [record, ...(state.publishedAsks || []).slice(0, 11)];
        saveState(state);
        submitFeedback = {
          type: 'ok',
          text: '已生成知乎印证问题（编号 ' + ask.id + '），已同步至工作台「印证任务」，可直接打开回答页或复制发往知乎。',
          inviteURL,
        };
      } catch (err) {
        submitFeedback = {
          type: 'err',
          text: err && err.message ? err.message : '提交失败，请先复制提问文案前往知乎发布。',
        };
      } finally {
        submitBusy = false;
        if (!destroyed) render();
      }
    }

    function render() {
      const stage = getStage();
      const completedSet = new Set(state.completedStages || []);
      const stageDone = completedSet.has(stage.id);
      const checkedMap = state.checkedSteps || {};
      const stageChecks = Array.isArray(checkedMap[stage.id]) ? checkedMap[stage.id] : [];
      const doneCount = completedSet.size;
      const progressPct = Math.round((doneCount / STAGES.length) * 100);
      const stageIdx = STAGES.findIndex((s) => s.id === stage.id);
      const prevStage = stageIdx > 0 ? STAGES[stageIdx - 1] : null;
      const nextStage = stageIdx < STAGES.length - 1 ? STAGES[stageIdx + 1] : null;

      const cacheKey = stage.id + '::' + state.market;
      const zhihuData = zhihuCache[cacheKey];
      const stageAsks = (state.publishedAsks || []).filter((a) => a.stageId === stage.id);

      const zhihuStatusText =
        zhihuModeInfo.mode === 'live'
          ? '知乎开放平台实时检索已连通'
          : '知乎检索接口已就绪 · 当前为内置样本（在 .env 配置 ZHIHU_ACCESS_SECRET 即切真实知乎 API）';

      container.innerHTML =
        '<div class="wb-mentor-app">' +
          /* 1. Top Context & Progress Bar */
          '<section class="wb-card wb-mentor-hero">' +
            '<div class="wb-mentor-hero-top">' +
              '<div>' +
                '<div class="wb-mentor-kicker">跨境出海 0 → 1 全链路路线图 · 共 8 个核心节点</div>' +
                '<h2>从办营业执照到大促冲量，逐节点拆解与知乎实战印证</h2>' +
              '</div>' +
              '<div class="wb-mentor-progress-box">' +
                '<div class="wb-mentor-progress-meta">' +
                  '<span>路线推进进度</span>' +
                  '<strong>' + doneCount + ' / ' + STAGES.length + ' 节点（' + progressPct + '%）</strong>' +
                '</div>' +
                '<div class="wb-mentor-progress-track"><div class="wb-mentor-progress-fill" style="width:' + progressPct + '%"></div></div>' +
              '</div>' +
            '</div>' +

            /* Context Controls */
            '<div class="wb-mentor-context-bar">' +
              '<label class="wb-mentor-field"><span>目标市场</span><select id="mentor-market">' +
                MARKETS.map((m) => '<option value="' + esc(m) + '"' + (m === state.market ? ' selected' : '') + '>' + esc(m) + '</option>').join('') +
              '</select></label>' +
              '<label class="wb-mentor-field"><span>目标平台</span><select id="mentor-platform">' +
                PLATFORMS.map((p) => '<option value="' + esc(p) + '"' + (p === state.platform ? ' selected' : '') + '>' + esc(p) + '</option>').join('') +
              '</select></label>' +
              '<label class="wb-mentor-field wb-mentor-field-grow"><span>主营类目 / 产品方向</span>' +
                '<input id="mentor-category" type="text" value="' + esc(state.category || '') + '" placeholder="例如：家居收纳、宠物用品、厨房小家电" />' +
              '</label>' +
            '</div>' +

            /* Connected 8-Node Timeline */
            '<div class="wb-mentor-rail-wrap" role="tablist" aria-label="出海创业全链路节点">' +
              '<div class="wb-mentor-rail">' +
                STAGES.map((item, idx) => {
                  const isActive = item.id === stage.id;
                  const isDone = completedSet.has(item.id);
                  return (
                    '<button type="button" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '" ' +
                    'class="wb-mentor-node' + (isActive ? ' is-active' : '') + (isDone ? ' is-done' : '') + '" ' +
                    'data-stage="' + esc(item.id) + '">' +
                      '<span class="wb-mentor-node-line" aria-hidden="true">' +
                        (idx > 0 ? '<i class="wb-mentor-seg-left"></i>' : '') +
                        '<span class="wb-mentor-dot">' + (isDone ? '✓' : item.step) + '</span>' +
                        (idx < STAGES.length - 1 ? '<i class="wb-mentor-seg-right"></i>' : '') +
                      '</span>' +
                      '<strong class="wb-mentor-node-name">' + esc(item.shortName) + '</strong>' +
                      '<small class="wb-mentor-node-phase">' + esc(item.phase) + '</small>' +
                    '</button>'
                  );
                }).join('') +
              '</div>' +
            '</div>' +
          '</section>' +

          /* 2. Main 2-Column Workspace: Left Node Summary + Right Zhihu Question Studio */
          '<div class="wb-mentor-grid">' +
            /* Left: Active Node Summary & Action Checklist */
            '<section class="wb-card wb-mentor-detail">' +
              '<div class="wb-mentor-detail-head">' +
                '<div>' +
                  '<div class="wb-mentor-meta-line">' +
                    '<span class="wb-mentor-step-code">NODE ' + esc(stage.step) + '</span>' +
                    '<span aria-hidden="true">·</span>' +
                    '<span>' + esc(stage.phase) + '</span>' +
                    '<span aria-hidden="true">·</span>' +
                    '<span>建议周期：' + esc(stage.duration) + '</span>' +
                    '<span aria-hidden="true">·</span>' +
                    '<span>参考预算：' + esc(stage.budgetHint) + '</span>' +
                  '</div>' +
                  '<h3>' + esc(stage.name) + ' · 节点总结</h3>' +
                '</div>' +
                '<button type="button" class="wb-button ' + (stageDone ? 'wb-button-secondary' : 'wb-button-primary') + '" data-mentor-action="toggle-stage-done">' +
                  (stageDone ? '✓ 已完成本节点' : '标记本节点完成') +
                '</button>' +
              '</div>' +

              '<p class="wb-mentor-summary-text">' + esc(stage.summary) + '</p>' +

              /* Interactive Sub-Checklist */
              '<div class="wb-mentor-block">' +
                '<div class="wb-mentor-block-head">' +
                  '<h4>本节点核心执行清单</h4>' +
                  '<span class="wb-mentor-count">' + stageChecks.length + ' / ' + stage.checklist.length + ' 已勾选</span>' +
                '</div>' +
                '<ul class="wb-mentor-checklist">' +
                  stage.checklist.map((text, idx) => {
                    const checked = stageChecks.includes(idx);
                    return (
                      '<li class="' + (checked ? 'is-checked' : '') + '">' +
                        '<label>' +
                          '<input type="checkbox" data-check-idx="' + idx + '"' + (checked ? ' checked' : '') + ' />' +
                          '<span>' + esc(text) + '</span>' +
                        '</label>' +
                      '</li>'
                    );
                  }).join('') +
                '</ul>' +
              '</div>' +

              /* Two-Column Deliverables vs Pitfalls */
              '<div class="wb-mentor-two-col">' +
                '<div class="wb-mentor-subbox">' +
                  '<h4>本阶段交付物 / 关键资料</h4>' +
                  '<ul>' + stage.deliverables.map((d) => '<li>' + esc(d) + '</li>').join('') + '</ul>' +
                '</div>' +
                '<div class="wb-mentor-subbox wb-mentor-subbox-warn">' +
                  '<h4>高频踩坑红线</h4>' +
                  '<ul>' + stage.pitfalls.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul>' +
                '</div>' +
              '</div>' +

              /* Related Zhihu Answers for this Node */
              '<div class="wb-mentor-block wb-mentor-zhihu-feed">' +
                '<div class="wb-mentor-block-head">' +
                  '<h4>知乎本节点相关实战回答</h4>' +
                  '<span class="wb-mentor-api-note">' + esc(zhihuStatusText) + '</span>' +
                '</div>' +
                (zhihuLoading && !zhihuData
                  ? '<div class="wb-mentor-empty">正在检索知乎相关实战回答…</div>'
                  : zhihuData && zhihuData.items.length
                  ? '<div class="wb-mentor-answer-list">' +
                      zhihuData.items.map((ans) =>
                        '<article class="wb-mentor-answer">' +
                          '<div class="wb-mentor-answer-top">' +
                            '<strong>' + esc(ans.title || '知乎实战讨论') + '</strong>' +
                            '<span class="wb-mentor-votes">' + esc(String(ans.votes || 0)) + ' 赞同</span>' +
                          '</div>' +
                          '<p>' + esc((ans.excerpt || '').slice(0, 120)) + ((ans.excerpt || '').length > 120 ? '…' : '') + '</p>' +
                          '<div class="wb-mentor-answer-foot">' +
                            '<span>' + esc(ans.author?.name || '知友') + (ans.author?.badge ? ' · ' + esc(ans.author.badge) : '') + '</span>' +
                            (ans.url ? '<a href="' + esc(ans.url) + '" target="_blank" rel="noopener noreferrer">查看原文 ↗</a>' : '') +
                          '</div>' +
                        '</article>'
                      ).join('') +
                    '</div>'
                  : '<div class="wb-mentor-empty">暂无匹配的知乎回答，可以直接在右侧生成问题发回知乎提问。</div>'
                ) +
              '</div>' +

              /* Bottom Node Stepper Footer */
              '<div class="wb-mentor-detail-foot">' +
                '<div class="wb-mentor-foot-nav">' +
                  (prevStage
                    ? '<button type="button" class="wb-button wb-button-secondary" data-stage="' + esc(prevStage.id) + '">← 上一节点：' + esc(prevStage.shortName) + '</button>'
                    : '<span></span>') +
                  (nextStage
                    ? '<button type="button" class="wb-button wb-button-secondary" data-stage="' + esc(nextStage.id) + '">下一节点：' + esc(nextStage.shortName) + ' →</button>'
                    : '') +
                '</div>' +
                '<button type="button" class="wb-button wb-button-ghost" data-page="' + esc(stage.relatedPage.id) + '">' + esc(stage.relatedPage.label) + ' →</button>' +
              '</div>' +
            '</section>' +

            /* Right: Zhihu Question Generator & Publisher */
            '<aside class="wb-card wb-mentor-zhihu-studio">' +
              '<div class="wb-mentor-studio-head">' +
                '<div class="wb-mentor-kicker">发回知乎 · 节点专属提问</div>' +
                '<h3>针对「' + esc(stage.name) + '」生成知乎问题</h3>' +
                '<p>已结合你选择的市场、平台与类目自动起草提问，可直接发起知乎答主印证，或一键复制发回知乎社区。</p>' +
              '</div>' +

              /* Quick Template Switcher */
              '<div class="wb-mentor-tpl-row">' +
                stage.questionTemplates.map((tpl, idx) =>
                  '<button type="button" class="wb-mentor-tpl-btn' + (idx === templateIndex % stage.questionTemplates.length && !draftDirty ? ' is-active' : '') + '" data-tpl-idx="' + idx + '">' +
                    esc(tpl.label) +
                  '</button>'
                ).join('') +
              '</div>' +

              /* Audience Toggle */
              '<div class="wb-mentor-audience" role="radiogroup" aria-label="选择邀请对象">' +
                '<button type="button" class="' + (currentAudience === 'pro' ? 'is-active' : '') + '" data-audience="pro">邀请专业答主（运营/财税/物流）</button>' +
                '<button type="button" class="' + (currentAudience === 'local' ? 'is-active' : '') + '" data-audience="local">邀请海外当地知友</button>' +
              '</div>' +

              /* Editable Question Title & Body */
              '<div class="wb-mentor-editor">' +
                '<label class="wb-mentor-field"><span>知乎问题标题（带问号更容易获推）</span>' +
                  '<input id="mentor-q-title" type="text" value="' + esc(currentTitle) + '" />' +
                '</label>' +
                '<label class="wb-mentor-field"><span>问题补充说明（背景、预算、卡点）</span>' +
                  '<textarea id="mentor-q-body" rows="5">' + esc(currentBody) + '</textarea>' +
                '</label>' +
                '<div class="wb-mentor-tags">推荐话题：' + stage.zhihuTags.map((t) => '<span>#' + esc(t) + '</span>').join(' ') + '</div>' +
              '</div>' +

              /* Action Buttons */
              '<div class="wb-mentor-studio-actions">' +
                '<button type="button" class="wb-button wb-button-primary wb-mentor-btn-full" data-mentor-action="publish-ask"' + (submitBusy ? ' disabled' : '') + '>' +
                  (submitBusy ? '正在生成知乎印证问题…' : '生成问题并发回知乎印证') +
                '</button>' +
                '<div class="wb-mentor-studio-subactions">' +
                  '<button type="button" class="wb-button wb-button-secondary" data-mentor-action="copy-zhihu">复制提问全文</button>' +
                  '<a class="wb-button wb-button-secondary" href="https://www.zhihu.com/search?type=content&q=' + encodeURIComponent(currentTitle.slice(0, 40)) + '" target="_blank" rel="noopener noreferrer">去知乎查同题 ↗</a>' +
                '</div>' +
              '</div>' +

              /* Feedback Banner */
              (submitFeedback
                ? '<div class="wb-mentor-feedback ' + (submitFeedback.type === 'ok' ? 'is-ok' : 'is-err') + '">' +
                    '<p>' + esc(submitFeedback.text) + '</p>' +
                    (submitFeedback.inviteURL
                      ? '<div class="wb-mentor-feedback-links">' +
                          '<a href="' + esc(submitFeedback.inviteURL) + '" target="_blank" rel="noopener noreferrer">打开问题回答页 ↗</a>' +
                          '<button type="button" class="wb-text-link" data-page="tasks">查看印证任务 →</button>' +
                        '</div>'
                      : '') +
                  '</div>'
                : '') +

              /* Published Ask History for this Node */
              (stageAsks.length > 0
                ? '<div class="wb-mentor-history">' +
                    '<h4>本节点已发出的问题（' + stageAsks.length + '）</h4>' +
                    '<ul>' +
                      stageAsks.map((item) =>
                        '<li>' +
                          '<div class="wb-mentor-history-title">' + esc(item.title) + '</div>' +
                          '<div class="wb-mentor-history-meta">' +
                            '<span>' + esc(item.createdAt) + ' · ' + (item.audience === 'local' ? '问当地知友' : '问专业答主') + '</span>' +
                            '<a href="' + esc(item.inviteURL) + '" target="_blank" rel="noopener noreferrer">回答页 ↗</a>' +
                          '</div>' +
                        '</li>'
                      ).join('') +
                    '</ul>' +
                  '</div>'
                : '') +
            '</aside>' +
          '</div>' +
        '</div>';

      bindEvents();
    }

    function bindEvents() {
      const stage = getStage();

      const marketSel = container.querySelector('#mentor-market');
      const platformSel = container.querySelector('#mentor-platform');
      const catInput = container.querySelector('#mentor-category');
      const titleInput = container.querySelector('#mentor-q-title');
      const bodyInput = container.querySelector('#mentor-q-body');

      if (marketSel) {
        marketSel.addEventListener('change', () => {
          state.market = marketSel.value;
          saveState(state);
          if (!draftDirty) syncDraftFromTemplate(stage, templateIndex);
          render();
          loadZhihuForStage(stage);
        });
      }
      if (platformSel) {
        platformSel.addEventListener('change', () => {
          state.platform = platformSel.value;
          saveState(state);
          if (!draftDirty) syncDraftFromTemplate(stage, templateIndex);
          render();
        });
      }
      if (catInput) {
        catInput.addEventListener('input', () => {
          state.category = catInput.value;
          saveState(state);
          if (!draftDirty) {
            syncDraftFromTemplate(stage, templateIndex);
            if (titleInput) titleInput.value = currentTitle;
            if (bodyInput) bodyInput.value = currentBody;
          }
        });
      }
      if (titleInput) {
        titleInput.addEventListener('input', () => {
          currentTitle = titleInput.value;
          draftDirty = true;
        });
      }
      if (bodyInput) {
        bodyInput.addEventListener('input', () => {
          currentBody = bodyInput.value;
          draftDirty = true;
        });
      }

      container.querySelectorAll('[data-stage]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextId = btn.getAttribute('data-stage');
          if (!nextId || nextId === state.activeStageId) return;
          state.activeStageId = nextId;
          saveState(state);
          templateIndex = 0;
          submitFeedback = null;
          const nextStageObj = getStage();
          syncDraftFromTemplate(nextStageObj, 0);
          render();
          loadZhihuForStage(nextStageObj);
        });
      });

      container.querySelectorAll('[data-check-idx]').forEach((box) => {
        box.addEventListener('change', () => {
          const idx = Number(box.getAttribute('data-check-idx'));
          const prev = Array.isArray(state.checkedSteps?.[stage.id]) ? state.checkedSteps[stage.id] : [];
          const next = box.checked
            ? Array.from(new Set([...prev, idx]))
            : prev.filter((i) => i !== idx);
          state.checkedSteps = Object.assign({}, state.checkedSteps, { [stage.id]: next });
          if (next.length === stage.checklist.length && !state.completedStages.includes(stage.id)) {
            state.completedStages = [...state.completedStages, stage.id];
          }
          saveState(state);
          render();
        });
      });

      container.querySelectorAll('[data-tpl-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          templateIndex = Number(btn.getAttribute('data-tpl-idx')) || 0;
          syncDraftFromTemplate(stage, templateIndex);
          submitFeedback = null;
          render();
        });
      });

      container.querySelectorAll('[data-audience]').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentAudience = btn.getAttribute('data-audience') === 'local' ? 'local' : 'pro';
          render();
        });
      });

      container.querySelectorAll('[data-mentor-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-mentor-action');
          if (act === 'toggle-stage-done') {
            const set = new Set(state.completedStages || []);
            if (set.has(stage.id)) set.delete(stage.id);
            else set.add(stage.id);
            state.completedStages = Array.from(set);
            saveState(state);
            render();
          } else if (act === 'publish-ask') {
            handlePublishAsk();
          } else if (act === 'copy-zhihu') {
            const text = formatCopyText(stage);
            navigator.clipboard?.writeText(text).catch(() => undefined);
            submitFeedback = {
              type: 'ok',
              text: '已复制完整知乎提问文案（含标题、背景与推荐话题），可直接粘贴发布到知乎。',
            };
            render();
          }
        });
      });
    }

    render();
    fetchHealth();
    loadZhihuForStage(getStage());

    return () => {
      destroyed = true;
    };
  }

  window.KanshanMentorRoadmap = { mount, STAGES };
})();
