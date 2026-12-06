/* 确定性编排器（AI 不可用时的降级路径，也是 AI 输出的结构基准）
 * ---------------------------------------------------------------------
 * 所有卡片都从真实数据算出来：
 *   结论 ← 知乎语料按主题聚合，状态按「一致数 ≥ 阈值且无异议」规则计算
 *   指标 ← 检索结果统计（回答数、获赞、在地回答、待印证结论）
 *   合规 ← tradehot 关税/准入参考库
 *   热点 ← tradehot 情报条目打分
 *   政策 ← tradehot 平台与官方条目
 * 演示语料会在卡片 note / sources 里明确标注，接入真实接口后自动消失。
 */
'use strict';

const zhihu = require('./zhihu');
const tradehot = require('./tradehot');
const adapter = require('./vendor-adapter');
const store = require('./store');

const TOPIC_ORDER = ['需求与价格', '用户痛点', '商业模式', '物流', '合规', '机会', '來源'];

/* 知乎开放平台不返回话题字段，而结论卡是按话题聚合的。
 * 样本语料自带 topic，真实检索结果只能按正文关键词归类——不归类就等于没有结论。
 * 顺序即优先级：合规/物流这类强信号先判定，泛泛的"机会"放最后。 */
const TOPIC_RULES = [
  ['合规', /认证|合规|关税|税率|清关|准入|法规|侵权|专利|商标|召回|检测|CPC|FDA|CE\b|FCC|RoHS|REACH|立案|337|反倾销/i],
  ['物流', /物流|海运|空运|头程|尾程|海外仓|FBA|运费|船期|港口|清关延误|妥投|仓租/i],
  ['用户痛点', /差评|退货|退款|投诉|抱怨|噪音|漏水|故障|耐用|踩坑|避雷|翻车|智商税/i],
  ['商业模式', /订阅|复购|品牌|独立站|代运营|分销|定价策略|毛利|净利|商业模式/i],
  ['需求与价格', /需求|价格|客单|售价|成本|利润|销量|旺季|趋势|增长|市场规[模模]/i],
  ['机会', /机会|蓝海|空白|红利|风口|新品类/i]
];

function topicOf(item) {
  const text = ((item && item.title) || '') + ' ' + ((item && item.excerpt) || '');
  for (let i = 0; i < TOPIC_RULES.length; i += 1) {
    if (TOPIC_RULES[i][1].test(text)) return TOPIC_RULES[i][0];
  }
  return item && item.title ? '來源' : '';
}

function rid(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
}

function today() { return new Date().toISOString().slice(0, 10); }

function clip(text, max) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

/* 识别不出来就返回空字符串，绝不瞎猜默认值。
 * 之前这里默认 '美国' / '宠物用品'，导致问「巧克力」也会返回宠物饮水机的关税和知乎内容。 */
function detectMarket(text) {
  /* 顺序即优先级：出口场景里"越南家具出口美国"的目的国是美国，不是货源地越南。
   * 所以美国判在最前，产地/平台词放在后面。 */
  const map = [[/美国|北美|US|USA|Amazon/i, '美国'], [/德国|欧洲|欧盟|DE|EU/i, '德国'], [/东南亚|越南|泰国|印尼|Shopee/i, '东南亚']];
  for (let i = 0; i < map.length; i++) if (map[i][0].test(text || '')) return map[i][1];
  return '';
}

/* 只认参考库里真实存在的品类（消费电子 / 家具 / 家居 / 宠物用品 / 美妆个护 / 玩具 / 纺织服装 / 户外 / 食品接触）。
 * 认不出来就返回空——绝不硬套一个品类，否则问「巧克力」会拿到宠物用品的关税。 */
function detectCategory(text) {
  const map = [
    [/饮水机|宠物|猫粮|狗粮|猫|狗/, '宠物用品'],
    [/咖啡机|厨房电器|小家电|家电|充电|耳机|音响|电子|照明|传感器|智能/, '消费电子'],
    [/家具|桌椅|沙发|柜|床/, '家具'],
    [/家居|收纳|厨具|餐具|清洁/, '家居'],
    [/玩具|积木|娃娃/, '玩具'],
    [/服装|服饰|纺织|面料|鞋|帽/, '纺织服装'],
    [/户外|露营|登山|骑行/, '户外'],
    [/美妆|护肤|个护|化妆|香水/, '美妆个护'],
    [/食品接触|餐盒|水杯|保鲜/, '食品接触']
  ];
  for (let i = 0; i < map.length; i++) if (map[i][0].test(text || '')) return map[i][1];
  return '';
}

/* 展示用标签：识别到就用识别结果，识别不到就用用户原话（截断），再不行给兜底词。
 * 这样「巧克力」会显示成「巧克力 · 全部市场」，而不是硬套成宠物用品。 */
const LABEL_NOISE = /(美国|德国|欧盟|欧洲|东南亚|越南|泰国|印尼|英国|日本|韩国|US|USA|EU|Amazon|Shopee|TikTok\s*Shop|关税|税率|认证|合规|准入|政策|怎么办|怎么走)/gi;

function labelOf(value, text, fallback, market) {
  if (value) return value;
  let t = String(text || '');
  if (market) t = t.split(market).join(' ');
  t = t.replace(LABEL_NOISE, ' ').replace(/[？?！!。，,、\s]+/g, ' ').trim();
  return t ? clip(t, 12) : fallback;
}

/* 多检索式合并：知乎是主来源，但单条 query 的召回很集中（宠物饮水机一次全返回 IP/合规类），
 * 结论卡按话题聚合，一个话题只有一条就等于整份报告只剩一条结论。
 * 这里按「商品 + 准入」两路并检，按 id 去重，任一通道 live 就算 live。 */
async function searchMany(queries, options) {
  const list = [...new Set(queries.filter(Boolean))];
  /* 串行而不是并发：知乎开放平台对并发比较敏感，并发三路经常有一两路被挡掉，
   * 被挡的那路会回退样本、又被下面的逻辑丢弃，结果就是结论数忽多忽少。 */
  const packs = [];
  for (const q of list) packs.push(await zhihu.search(q, options));
  const seen = new Set();
  const items = [];
  packs.forEach(function (pack) {
    (pack.items || []).forEach(function (item) {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      items.push(item);
    });
  });
  const livePacks = packs.filter(function (p) { return p.mode === 'live'; });
  const failed = packs.filter(function (p) { return p.mode !== 'live' && p.mode !== 'sample'; });
  if (livePacks.length) {
    const liveIds = new Set();
    const liveItems = [];
    livePacks.forEach(function (pack) {
      (pack.items || []).forEach(function (item) {
        if (liveIds.has(item.id)) return;
        liveIds.add(item.id);
        liveItems.push(item);
      });
    });
    const status = liveItems.length ? 'ok' : 'empty';
    return {
      mode: 'live',
      status: status,
      items: liveItems,
      note: failed.length
        ? '知乎即時檢索有結果；另有 ' + failed.length + ' 路沒有取得來源，未混入樣本'
        : (liveItems.length ? '來自已設定的知乎內容介面' : '知乎檢索已執行，沒有可打開的來源')
    };
  }
  const first = packs[0] || { mode: 'unconfigured', status: 'missing_credentials', note: '知乎檢索不可用' };
  if (first.mode === 'sample') {
    return { mode: 'sample', status: 'demo', items: items, note: first.note || '演示入口使用內置樣本語料' };
  }
  return {
    mode: first.mode || 'unconfigured',
    status: first.status || 'error',
    items: [],
    note: first.note || '知乎檢索沒有取得來源'
  };
}

/* ---------------- 结论聚合 ---------------- */
function buildClaims(corpus, threshold) {
  const byTopic = new Map();
  corpus.forEach(function (item) {
    const topic = item.topic || topicOf(item);
    if (!topic) return;
    item.topic = topic;
    if (!byTopic.has(topic)) byTopic.set(topic, []);
    byTopic.get(topic).push(item);
  });

  const items = [];
  let index = 0;
  TOPIC_ORDER.forEach(function (topic) {
    const rows = byTopic.get(topic);
    if (!rows || !rows.length) return;
    index += 1;

    const pros = rows.filter(function (r) { return r.author.identity !== 'local'; });
    const locals = rows.filter(function (r) { return r.author.identity === 'local'; });
    const lead = pros[0] || locals[0];
    const local = locals.map(function (r) {
      return {
        name: r.author.name,
        identity: 'local',
        badge: r.author.badge || '',
        verdict: r.verdict === 'disagree' ? 'disagree' : 'agree',
        text: clip(r.excerpt, 80),
        at: Date.parse(r.updated) || Date.now()
      };
    });
    const agree = local.filter(function (a) { return a.verdict === 'agree'; }).length;
    const disagree = local.filter(function (a) { return a.verdict === 'disagree'; }).length;
    const status = (verifyOk(agree, disagree, threshold)) ? 'verified' : (agree > 0 && disagree > 0) ? 'disputed' : 'pending';

    items.push({
      id: 'c' + index,
      topic: topic,
      status: status,
      // 结论用标题：真实知乎正文常以编号/排版符号开头，直接截正文会读成乱码
      statement: clip(lead.title || lead.excerpt, 56),
      sources: pros.slice(0, 2).map(function (p) {
        return {
          name: p.author.name,
          identity: p.author.identity,
          badge: p.author.badge,
          provider: !!p.author.provider,
          excerpt: clip(p.excerpt, 140),
          url: p.url
        };
      }),
      local: local,
      updated: lead.updated || today(),
      ask: status === 'verified' ? null : {
        label: status === 'disputed' ? '再问几位' : '问当地人',
        skill: 'ask_local',
        question: '关于「' + clip(lead.title || lead.excerpt, 24) + '」，你的实际体验是这样吗？',
        region: lead.market || '',
        audience: 'local'
      }
    });
  });

  return items;
}

function verifyOk(agree, disagree, threshold) {
  return agree >= (threshold || 2) && disagree === 0;
}

/* ---------------- 调研 ---------------- */
function cleanQuestion(text) {
  return String(text || '')
    .replace(/^\s*[（(\[【]\s*\d{1,3}\+?\s*(?:条|條)?\s*(?:未读|未讀)?\s*[）)\]】]\s*/, '')
    .replace(/\s*[（(\[【]\s*\d{1,3}\+?\s*(?:条|條)?\s*(?:未读|未讀)\s*[）)\]】]\s*/g, ' ')
    .replace(/\s*[-–—|·]\s*知乎\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function retrievalNotice(found) {
  if (found.mode === 'live' && found.items.length) return null;
  if (found.status === 'missing_credentials' || found.mode === 'unconfigured') {
    return '知乎檢索未設定憑證（ZHIHU_ACCESS_SECRET）。這次沒有使用樣本語料。';
  }
  if (found.status === 'timeout') return '知乎檢索逾時，沒有取得來源。';
  if (found.status === 'empty' || (found.mode === 'live' && !found.items.length)) return '知乎檢索已執行，沒有可打開的來源。';
  if (found.mode === 'sample' || found.status === 'demo') return '這是演示入口的樣本語料，不是即時知乎檢索。';
  return found.note || '知乎檢索沒有取得來源。';
}

async function research(payload, options) {
  const opts = options || {};
  const data = payload.data || {};
  let text = payload.text || '';
  if (data.source === 'page') text = cleanQuestion(text);
  else text = String(text).replace(/^\s*[（(]\s*\d+\+?\s*[）)]\s*/, '');
  // 前端已经把市场/品类结构化传过来时就别再从文字里猜
  const market = data.market ? (tradehot.marketLabel[data.market] || data.market) : detectMarket(text);
  const category = data.category || detectCategory(text);
  const marketLabel = market || '全部市场';
  const categoryLabel = labelOf(category, text, '未指定品类', market);
  const topicWord = category || text;
  /* 知乎检索的召回偏宽（搜"宠物饮水机"会带出"数据分析工具有哪些"），
   * 按词打分：品类/商品词进标题权重最高，市场名这种泛词只算一分，
   * 否则"美国"两个字就能把所有美国相关内容都抬上来。 */
  const MARKET_WORDS = /^(美国|欧盟|德国|东南亚|英国|日本|韩国|us|usa|eu|uk|de|jp|market)$/i;
  const tokens = [...new Set((String(text).match(/[\p{Script=Han}A-Za-z0-9]{2,}/gu) || []).concat(category ? [category] : []))];
  function relevance(item) {
    const title = String(item.title || '');
    const body = String(item.excerpt || '');
    let score = 0;
    tokens.forEach(function (t) {
      const strong = !MARKET_WORDS.test(t);
      if (title.indexOf(t) >= 0) score += strong ? 4 : 1;
      if (body.indexOf(t) >= 0) score += strong ? 1 : 0;
    });
    return score;
  }

  const queries = [text];
  if (!/认证|合规|关税|准入|政策|资质/.test(text)) queries.push([topicWord, market, '认证 关税 准入'].filter(Boolean).join(' '));
  if (!/差评|痛点|退货|踩坑/.test(text)) queries.push([topicWord, market, '差评 退货 踩坑'].filter(Boolean).join(' '));
  const demo = data.demo === true || data.source === 'demo';
  const found = await searchMany(queries, { market: market, category: category, limit: 8, demo: demo });
  const ranked = found.items
    .map(function (item) { return { item: item, score: relevance(item) }; })
    .sort(function (a, b) { return b.score - a.score; });
  // 命中品类的条目够多时，把完全没命中的丢掉——英文提问时尤其明显，
  // 否则"数据分析工具有哪些"这种会被当成一条结论。
  const onTopic = ranked.filter(function (row) { return row.score > 0; });
  /* 只排序不裁剪：裁剪会把"中国老板亏八十万"这类很有价值的物流/痛点教训一起砍掉，
   * 结论卡按话题取头部，排序就够了。 */
  found.items = ranked.map(function (row) { return row.item; });
  const threshold = opts.verifyThreshold || 2;

  const claims = buildClaims(found.items, threshold);
  const claimsId = rid('claims');
  const reportId = data.reportId || rid('rpt');
  claims.forEach(function (claim) {
    if (claim.ask) claim.ask.reportId = reportId;
  });
  store.saveClaims(claimsId, claims);
  const report = store.saveReport({
    id: reportId,
    claimsId: claimsId,
    title: categoryLabel + ' · ' + marketLabel,
    question: text,
    market: marketLabel,
    category: categoryLabel,
    mode: found.mode,
    status: found.status || found.mode,
    note: found.note,
    sources: found.items.slice(0, 8).map(function (item) {
      return { title: item.title, url: item.url, author: item.author && item.author.name, excerpt: item.excerpt };
    }),
    claims: claims,
    answerCount: 0
  });

  const localCount = found.items.filter(function (i) { return i.author.identity === 'local'; }).length;
  const pending = claims.filter(function (c) { return c.status !== 'verified'; }).length;
  const verified = claims.filter(function (c) { return c.status === 'verified'; }).length;
  const votes = found.items.reduce(function (sum, i) { return sum + (i.votes || 0); }, 0);

  const tariffRow = (tradehot.tariffRef.items || []).find(function (t) { return t.category === category; });

  const cards = [
    {
      type: 'claims', id: claimsId, reportId: reportId, title: '調研結論',
      note: found.mode === 'live' ? '基於知乎即時檢索結果生成' : (found.note || '這次沒有即時來源'),
      items: claims
    },
    {
      type: 'metrics', title: '检索与印证统计',
      items: [
        { label: '相关回答', value: found.items.length + ' 条', delta: null, trend: [] },
        { label: '累计获赞', value: votes.toLocaleString('zh-CN'), delta: null, trend: [] },
        { label: '在地回答', value: localCount + ' 条', delta: null, trend: [] },
        { label: '待印证结论', value: pending + ' 条', delta: verified ? '已印证 ' + verified : null, trend: [] }
      ],
      note: '统计口径：本次检索命中的知乎内容；点赞数为来源页公开数据'
    }
  ];

  if (tariffRow) {
    cards.push({
      type: 'policy', title: '合规与准入参考',
      items: [{
        region: tariffRow.market,
        status: '需复核官方',
        statusTone: 'warn',
        title: tariffRow.category + ' · HS ' + tariffRow.hs_code,
        effective: '以最新税则为准',
        summary: 'MFN ' + tariffRow.mfn_rate + '；' + tariffRow.additional + '；认证：' + (tariffRow.certification || []).join('、'),
        source: 'tradehot 关税参考库',
        url: tariffRow.official
      }]
    });
  }

  cards.push({
    type: 'sources', title: '引用的知乎内容',
    items: found.items.slice(0, 6).map(function (i) {
      return {
        kind: 'zhihu',
        title: i.title,
        meta: i.author.name + ' · ' + i.author.badge + ' · ' + i.updated,
        url: i.url
      };
    })
  });

  cards.push({
    type: 'actions', items: [
      { label: '發起印證', skill: 'ask_local', text: text || (categoryLabel + ' ' + marketLabel), primary: true, data: { reportId: reportId, claimsId: claimsId, region: market, audience: 'local' } },
      { label: '整理這份草稿', skill: 'publish', text: '把這份調研整理成知乎文章', data: { reportId: reportId, claimsId: claimsId } },
      { label: '查這個市場的政策', skill: 'policy', text: market + ' ' + category + ' 政策與准入', data: { market: market, category: category, reportId: reportId } }
    ]
  });

  const notice = retrievalNotice(found);
  if (notice) {
    cards.unshift({ type: 'notice', tone: found.mode === 'sample' ? 'info' : 'warn', text: notice });
  }

  const prefix = found.mode === 'live' ? '' : (found.mode === 'sample' ? '【演示樣本】' : '【未取得即時來源】');
  return {
    reply: prefix + '「' + categoryLabel + ' · ' + marketLabel + '」整理出 ' + claims.length + ' 條結論：' + verified + ' 條已印證，' + (claims.length - verified) + ' 條待印證或存疑。報告編號 ' + report.id + '。',
    cards: cards,
    followups: ['換成德國市場看看', '只看已印證的結論', '再問幾位當地人'],
    _meta: {
      engine: 'compose',
      mode: found.mode,
      status: found.status || found.mode,
      note: found.note,
      zhihuMode: found.mode,
      market: market,
      category: category,
      claimsId: claimsId,
      reportId: report.id,
      retrieval: { queries: queries.length, items: found.items.length, claims: claims.length, topics: claims.map(function (c) { return c.topic; }) }
    }
  };
}

/* ---------------- 问人 ---------------- */
function askDraft(payload, audience) {
  const data = payload.data || {};
  const isLocal = audience === 'local';
  const region = data.region || detectMarket(payload.text || '') || '目标市场';
  const id = rid('ask');
  const question = (payload.text || '').trim() || (isLocal ? '你家的实际体验是怎样的？' : '这类问题你会怎么判断？');
  const ask = {
    id: id,
    state: 'draft',
    audience: audience,
    question: question,
    claimText: data.claimText || null,
    claimRef: data.claimRef || null,
    reportId: data.reportId || (data.claimRef && store.reportByClaims(data.claimRef.card) && store.reportByClaims(data.claimRef.card).id) || null,
    region: region,
    task: isLocal ? 'yesno_photo' : 'text',
    estimate: '约 ' + zhihu.reachEstimate(audience, region).toLocaleString('zh-CN') + ' 位符合条件的知友',
    invited: 0,
    answers: [],
    createdAt: Date.now()
  };
  store.createAsk(ask);
  store.ensureTask(ask);

  return {
    reply: isLocal
      ? '我把问题改成了当地人 1 分钟就能答完的样子。确认问谁、在哪里后发出邀请，回答会实时回到这里，并同步到调研报告。'
      : '这类问题更适合有专业身份或从业经验的答主。确认后发出邀请，回答会实时回到这里。',
    cards: [Object.assign({ type: 'ask', id: id, title: isLocal ? '问当地人' : '问专业的人' }, ask)],
    followups: [],
    _meta: { askId: id, reportId: ask.reportId, engine: 'compose' }
  };
}

/* ---------------- 一键发问 ---------------- */
/* 知乎没有「自动发问」接口，这里只把检索到的真实答主整理成候选列表，
 * 由前端 answerer_picker 卡片打开知乎提问页预填问题（@ 目标答主）。 */
function askPick(payload, found) {
  const items = (found && found.items) || [];
  const isUnconfigured = found && found.status === 'missing_credentials';
  const question = (payload.text || '').trim();

  const cards = [{
    type: 'answerer_picker',
    id: rid('pick'),
    title: '候选答主',
    question: question,
    source: found && found.mode === 'sample' ? 'sample' : 'live',
    items: items
  }];

  if (isUnconfigured) {
    cards.unshift({
      type: 'notice',
      tone: 'warn',
      text: '未配置知乎 Access Secret，无法检索真实答主。配置 ZHIHU_ACCESS_SECRET 后重试。'
    });
  } else if (!items.length) {
    cards.unshift({
      type: 'notice',
      tone: 'info',
      text: '没有检索到可提问的答主，换个更具体的关键词试试。'
    });
  }

  return {
    reply: isUnconfigured
      ? '还没配置知乎检索凭证，暂时找不到真实答主。'
      : (items.length ? '按关键词找到 ' + items.length + ' 位相关答主，点「去提问」打开知乎提问页预填问题。' : '这个方向暂时没检索到合适的答主。'),
    cards: cards,
    followups: []
  };
}

/* ---------------- 发回知乎 ---------------- */
function publish(payload) {
  const data = payload.data || {};
  let report = data.reportId ? store.getReport(data.reportId) : null;
  let claimsId = data.claimsId || (report && report.claimsId) || null;
  if (!report && claimsId) report = store.reportByClaims(claimsId);
  if (!data.reportId && !data.claimsId) {
    return {
      reply: '沒有帶上報告編號，不會拿最近一份結論來充數。請從該份調研的「整理這份草稿」進入。',
      cards: [{ type: 'notice', tone: 'warn', text: '草稿隔離：缺少 reportId。先做 A 再做 B 時，從 A 發起的草稿仍必須是 A。' }],
      followups: [],
      _meta: { engine: 'compose', missingReport: true, reportId: null, claimsId: null }
    };
  }
  if (data.reportId && !report) {
    return {
      reply: '找不到報告 ' + data.reportId + '，沒有改用其他報告。',
      cards: [{ type: 'notice', tone: 'warn', text: '這份報告不存在。' }],
      followups: [],
      _meta: { engine: 'compose', missingReport: true, reportId: data.reportId, claimsId: claimsId }
    };
  }
  claimsId = (report && report.claimsId) || claimsId;
  const claims = claimsId ? store.getClaims(claimsId) : (report && report.claims) || null;
  const verified = (claims || []).filter(function (c) { return c.status === 'verified'; });
  const rest = (claims || []).filter(function (c) { return c.status !== 'verified'; });
  const reportId = report ? report.id : data.reportId;
  const title = report ? report.title : '指定報告';

  const bodyLines = ['報告 ' + reportId + ' · ' + title, '', '第一次做出海，我在知乎上問了一圈，把能核實的和還有分歧的分開記下來。', ''];
  const numerals = ['一', '二', '三', '四', '五', '六'];
  verified.forEach(function (c, i) {
    bodyLines.push(numerals[i] ? numerals[i] + '、' + c.statement + '（已印证）' : '· ' + c.statement);
    (c.sources || []).forEach(function (s) { bodyLines.push('@' + s.name + ' 的判断是：' + s.excerpt); });
    (c.local || []).forEach(function (l) { bodyLines.push('住在' + (l.badge || '当地') + '的 @' + l.name + ' 也确认：' + l.text); });
    bodyLines.push('');
  });
  if (rest.length) {
    bodyLines.push('还有分歧的部分：');
    rest.forEach(function (c) { bodyLines.push('· ' + c.statement + '（' + (c.status === 'disputed' ? '存疑' : '待印证') + '）'); });
  }
  bodyLines.push('');
  bodyLines.push('感谢所有回答的知友。如果你也在当地，欢迎在评论区补充。');

  const headline = verified[0] ? verified[0].statement : (title + '：能核實的和還沒弄清的');
  const article = '報告 ' + reportId + '：' + title + '\n\n' + bodyLines.join('\n');
  const questionText = (report && report.question) ? report.question : '關於「' + title + '」，你的實際體驗是這樣嗎？';
  if (report) {
    report.draft = { article: article, question: questionText, at: Date.now() };
    store.saveReport(report);
  }

  return {
    reply: claims
      ? '已按報告 ' + reportId + ' 整理草稿。這一輪請複製後到知乎手動發布。'
      : '報告 ' + reportId + ' 還沒有可引用的結論，草稿仍只屬於這一份報告。',
    cards: [
      {
        type: 'draft', title: '發布草稿', reportId: reportId,
        versions: [
          { label: '知乎文章', text: article },
          { label: '知乎提問', text: questionText }
        ]
      },
      {
        type: 'knowledge', title: '知識卡片', id: rid('kn'), reportId: reportId,
        path: [report && report.market || '市場', report && report.category || '品類', '議題'],
        headline: clip(headline, 30),
        statement: '報告 ' + reportId + ' 沉澱 ' + verified.length + ' 條已印證結論，' + rest.length + ' 條待繼續印證。',
        status: verified.length ? 'verified' : 'pending',
        evidence: verified.length + ' 條已印證 · ' + rest.length + ' 條待印證',
        updated: today(),
        contributors: (claims || []).reduce(function (all, c) {
          return all.concat((c.sources || []).map(function (s) { return { name: s.name, identity: s.identity, badge: s.badge }; }));
        }, []).slice(0, 3)
      },
      { type: 'actions', items: [
        { label: '複製草稿', event: 'draft:copy', primary: true, icon: 'publish', data: { text: article, reportId: reportId }, toast: '草稿已複製，請到知乎手動貼上發布' },
        { label: '發布到知乎', event: 'publish:zhihu', icon: 'publish', data: { text: article, reportId: reportId }, toast: '這一輪請複製草稿，再到知乎手動發布' }
      ] }
    ],
    followups: [],
    _meta: { engine: 'compose', claimsId: claimsId, reportId: reportId, isolated: true }
  };
}

/* ---------------- 政策 ---------------- */
/* 出海风险管家。三处原则：
 *   1) 主位是知乎——先拿知乎上怎么说，再补官方与平台口径；
 *   2) 关税必须按「市场 + 品类」筛，不能把全量参考库倒给用户；
 *   3) 情报只跑一次 digest（原来 platform/risk/market 各跑一次，等待三倍）。 */
async function policy(payload) {
  const data = payload.data || {};
  const text = payload.text || '';
  const market = tradehot.marketLabel[data.market] || data.market || detectMarket(text);
  const marketCode = adapter.marketCode(market);
  const category = data.category || detectCategory(text);
  const marketLabel = market || '全部市场';
  const categoryLabel = labelOf(category, text, '未指定品类', market);

  /* 1) 知乎：用户说什么就搜什么，识别不出品类也不篡改检索词 */
  const zhihuQuery = text || [category, market, '关税 认证'].filter(Boolean).join(' ') || '跨境电商 关税 准入';
  const zhihupack = await zhihu.search(zhihuQuery, {
    market: market, category: category, limit: 6
  });

  /* 2) 情报：一次拿到全部条目，平台政策与风险都从这里派生 */
  const digest = await tradehot.digest('daily', { market: marketCode, category: category, live: false });

  /* 政策条目也要过一遍市场和关键词：不然问"巧克力"会看到"CPSC 召回宠物饮水设备"，
   * 问德国会看到美国通报。市场能识别就按市场筛，品类能识别就按品类筛。 */
  const queryTokens = [...new Set((String(text).match(/[\p{Script=Han}A-Za-z0-9]{2,}/gu) || []))].slice(0, 6);
  function relatedToQuery(item) {
    if (category && adapter.categoryCode(item.category) === adapter.categoryCode(category)) return true;
    const blob = (item.title || '') + ' ' + (item.summary || '');
    return queryTokens.some(function (t) { return blob.indexOf(t) >= 0; });
  }
  const policyPool = digest.items.filter(function (i) {
    if (i.source_tier !== 'platform' && i.source_tier !== 'official') return false;
    if (marketCode && i.market && i.market !== marketCode && !(marketCode === 'DE' && i.market === 'EU')) return false;
    return relatedToQuery(i);
  });
  const policyItems = policyPool
    .slice(0, 4)
    .map(function (i) {
      return {
        region: tradehot.marketLabel[i.market] || i.market || '多市场',
        title: i.title,
        status: i.risk === 'high' ? '高风险' : '需关注',
        statusTone: i.risk === 'high' ? 'danger' : 'warn',
        effective: i.published_date,
        summary: i.summary,
        source: i.source,
        url: i.url
      };
    });

  const riskItems = digest.items
    .filter(function (i) {
      if (i.risk !== 'high' && i.risk !== 'medium') return false;
      if (marketCode && i.market && i.market !== marketCode && !(marketCode === 'DE' && i.market === 'EU')) return false;
      return relatedToQuery(i);
    })
    .slice(0, 3)
    .map(function (i) {
      return { tag: i.risk === 'high' ? '高风险' : '关注', tone: i.risk === 'high' ? 'danger' : 'warn', title: i.title, summary: i.summary, time: i.published_date, source: i.source, heat: i.heat };
    });

  /* 3) 关税：先按市场+品类筛，筛不到才退回同市场全量，并如实说明 */
  const byMarket = (tradehot.tariffRef.items || []).filter(function (t) {
    return !marketCode || t.market === marketCode;
  });
  const byCategory = category ? byMarket.filter(function (t) {
    return adapter.categoryCode(t.category) === adapter.categoryCode(category);
  }) : [];
  /* 只列精确匹配的品类条目。参考库没有的品类（比如巧克力）宁可空着，
   * 也不能拿同市场的其他品类凑数——那就是"问巧克力答宠物饮水机"的根源。 */
  const tariffSource = byCategory;
  const tariffMissing = tariffSource.length === 0;
  const tariffItems = tariffSource.map(function (t) {
    return {
      region: t.market, title: t.category + ' · HS ' + t.hs_code, status: '参考值', statusTone: 'info',
      effective: '以最新税则为准', summary: 'MFN ' + t.mfn_rate + '；' + t.additional, source: 'tradehot 关税参考库', url: t.official
    };
  });

  const zhihuSample = zhihupack.mode === 'sample';
  const cards = [
    {
      type: 'sources',
      title: '知乎上怎么说（' + (zhihuSample ? '样本语料' : '实时检索') + '）',
      items: zhihupack.items.map(function (i) {
        return {
          kind: 'zhihu',
          title: i.title,
          meta: [i.author.name, i.author.badge, i.votes ? '赞同 ' + i.votes : ''].filter(Boolean).join(' · '),
          url: i.url
        };
      })
    },
    { type: 'policy', title: '平台与官方政策（' + marketLabel + '）', items: policyItems.concat(tariffItems.slice(0, 2)) },
    { type: 'feed', title: '风险预警', items: riskItems },
    {
      type: 'sources', title: '官方与一手来源',
      items: policyItems.filter(function (i) { return i.url; }).map(function (i) { return { kind: 'gov', title: i.source + '：' + i.title, meta: i.effective, url: i.url }; })
    },
    { id: 'disclaimer', type: 'notice', tone: zhihupack.mode === 'live' ? 'warn' : 'info', text: zhihupack.mode === 'live'
      ? '關稅、認證、平台處罰等高風險事項必须以官方原文與專業顧問意見為準，本卡片僅用於線索發現。'
      : (zhihupack.note || '知乎檢索沒有取得即時來源。') },
    { type: 'actions', items: [
      { label: '生成 ' + market + ' 市场简报', skill: 'hot', text: market + ' 市场简报', data: { type: 'market', market: market } },
      { label: '回填到调研报告', skill: 'research', text: category + ' 想进' + market + '，政策和准入怎么走？' }
    ] }
  ];

  if (tariffMissing) {
    cards.splice(2, 0, {
      id: 'tariff-missing', type: 'notice', tone: 'info',
      text: '关税参考库暂未收录「' + categoryLabel + '」。这类品类请按 HS 编码到 hts.usitc.gov（美国）或目的国海关官网查；本卡片其他部分不受影响。'
    });
  }

  /* 空卡片不渲染：参考库没收录的品类会出现"平台与官方政策 0 条"，
   * 留一张空壳卡在页面上比没有更让人困惑。必须在插入说明卡之后再过滤。 */
  const hasBusiness = policyItems.length > 0 || tariffItems.length > 0;
  const visible = cards.filter(function (c) {
    // 参考库什么都没命中时，"以官方原文为准"这句免责声明没有指向对象，去掉
    if (c.id === 'disclaimer' && !zhihuSample && !hasBusiness) return false;
    return !c.items || c.items.length > 0;
  });

  return {
    reply: '「' + marketLabel + ' · ' + categoryLabel + '」知乎 ' + zhihupack.items.length + ' 条' + (zhihuSample ? '（样本）' : '') +
      '、平台与官方政策 ' + policyItems.length + ' 条、关税准入参考 ' + tariffItems.length + ' 条' +
      (tariffMissing ? '（该品类未收录在关税参考库，建议按 HS 编码查官方税则）' : '（已按品类筛选）') + '。',
    cards: visible,
    followups: ['TikTok Shop 有什么新规', '欧洲包装法怎么注册'],
    _meta: { mode: digest.mode, market: market, category: category, zhihu: zhihupack.mode }
  };
}

/* ---------------- 热点 ---------------- */
async function hot(payload) {
  const data = payload.data || {};
  const type = data.type || 'daily';
  const digest = await tradehot.digest(type, data);

  /* 知乎视角：热点本身来自外部资讯，但「知友在讨论什么」是这个产品的主线，
   * 所以热点卡片后面固定补一段知乎讨论，而不是只给新闻列表。 */
  const market = data.market || detectMarket(payload.text || '');
  const topic = (payload.text || '').trim() || [market, '跨境 选品'].filter(Boolean).join(' ');
  const talking = await zhihu.search(topic, { market: market, limit: 5 });
  const feed = digest.items.slice(0, 6).map(function (i) {
    return {
      tag: i.source_tier === 'platform' ? '平台' : i.source_tier === 'official' ? '官方' : '行业',
      tone: i.risk === 'high' ? 'danger' : i.source_tier === 'official' ? 'info' : 'muted',
      title: i.title,
      summary: i.summary,
      time: i.published_date,
      source: (i.data_mode === 'real' ? 'RSS 来源 · ' : '样本 · ') + i.source,
      heat: i.heat,
      actions: [{ label: '查政策', skill: 'policy', text: i.title, data: { market: i.market } }]
    };
  });

  return {
    reply: digest.title + '：' + digest.items.length + ' 条，最高热度 ' + (digest.items[0] ? digest.items[0].heat : 0) + '。',
    cards: [
      { type: 'feed', title: digest.title, items: feed },
      {
        type: 'sources',
        title: '知乎上的相关讨论（' + (talking.mode === 'live' ? '实时检索' : '样本语料') + '）',
        items: talking.items.map(function (i) {
          return {
            kind: 'zhihu',
            title: i.title,
            meta: [i.author.name, i.author.badge, i.updated].filter(Boolean).join(' · '),
            url: i.url
          };
        })
      },
      { type: 'prefs', title: '推送偏好', groups: [
        { key: 'markets', label: '关注市场', options: ['美国', '欧盟', '德国', '东南亚'].map(function (m) { return { label: m, value: m, on: ['美国', '欧盟'].indexOf(m) >= 0 }; }) },
        { key: 'types', label: '推送类型', multi: true, options: [{ label: '平台政策', on: true }, { label: '风险预警', on: true }, { label: '选品机会', on: false }] }
      ], saveLabel: '保存并订阅' },
      { type: 'actions', items: [
        { label: '导出这份简报', event: 'hot:export', toast: '已生成 Markdown 简报（见 /api/hot/digest）' },
        { label: '生成一份市场简报', skill: 'hot', text: '市场简报', data: { type: 'market', market: 'US' } }
      ] }
    ],
    followups: ['只看风险', 'TikTok Shop 有什么新规'],
    _meta: { type: type, mode: digest.mode }
  };
}

/* ---------------- 通用对话 ---------------- */
function chat(payload) {
  const text = cleanQuestion(payload.text || '');
  return {
    reply: '通用對話模型沒有在這條路徑上回答「' + clip(text, 80) + '」。請看狀態說明，不要把固定按鈕當成回答。',
    cards: [{
      type: 'notice', tone: 'warn',
      text: '模型狀態：未啟用或呼叫失敗。出海調研、問當地人、查政策可以另外開啟，但不是這則提問的回答。'
    }],
    followups: [],
    _meta: { engine: 'unconfigured', status: 'missing_model' }
  };
}

module.exports = { research: research, askDraft: askDraft, askPick: askPick, publish: publish, policy: policy, hot: hot, chat: chat, buildClaims: buildClaims, detectMarket: detectMarket, detectCategory: detectCategory, cleanQuestion: cleanQuestion };
