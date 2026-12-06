/* 刘看山小宠物
 * ---------------------------------------------------------------------
 * 看山的「北极狐」形象被打扮成出海助手：喂它、陪它、让它去巡一圈情报。
 * 状态随时间自然衰减/恢复（离线也计算），互动会加经验并写进日记；
 * 状态存 store（落盘 data/runtime.json），多人访问共享同一只看山。
 */
'use strict';

const store = require('./store');

const HALF_HOUR = 30 * 60 * 1000;

const LINES = {
  idle: ['我在看今天的出海热点，你要不要一起？', '有当地人回信了，我帮你盯着。', '别急着上架，先把「噪音」那条印证了。'],
  feed: ['谢谢！吃饱了才有力气看数据。', '这个口味不错，下次带回美国站的差评看看。'],
  pat: ['唔……再摸一下。', '手感不错吧，我可是北极狐。'],
  walk: ['我去情报集市转了一圈，带回来几条线索。', '港口那边有点堵，我把提醒记下来了。'],
  hungry: ['有点饿了……', '先给我点吃的，我再帮你查。'],
  levelup: ['升级了！我现在能看懂更多平台规则了。']
};

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function clamp(n) { return Math.max(0, Math.min(100, Math.round(n))); }

function defaultPet() {
  return {
    id: 'pet_liukanshan',
    name: '刘看山',
    species: '北极狐',
    level: 1,
    exp: 0,
    nextExp: 100,
    mood: 78,
    energy: 82,
    hunger: 64,
    streak: 0,
    feeds: 0,
    pats: 0,
    walks: 0,
    fedToday: 0,
    updatedAt: Date.now(),
    lastTick: Date.now(),
    diary: [{ at: Date.now(), text: '今天开始，我陪你把出海这条路走一遍。' }]
  };
}

function decay(state) {
  const now = Date.now();
  const elapsed = Math.max(0, now - (state.lastTick || now));
  const steps = Math.floor(elapsed / HALF_HOUR);
  if (steps > 0) {
    state.hunger = clamp(state.hunger - steps * 3);
    state.energy = clamp(state.energy + steps * 1);
    state.mood = clamp(state.mood - steps * 1.5 - (state.hunger < 30 ? steps * 1 : 0));
    state.lastTick = now;
  }
  return state;
}

function load() {
  let state = store.getPet();
  if (!state) {
    state = defaultPet();
    store.setPet(state);
  }
  return decay(state);
}

function levelUp(state) {
  let leveled = false;
  while (state.exp >= state.nextExp) {
    state.exp -= state.nextExp;
    state.level += 1;
    state.nextExp = Math.round(state.nextExp * 1.35);
    state.mood = clamp(state.mood + 10);
    leveled = true;
  }
  return leveled;
}

function log(state, text) {
  state.diary.unshift({ at: Date.now(), text: text });
  state.diary = state.diary.slice(0, 20);
}

const ACTIONS = {
  feed: { label: '喂点吃的', exp: 12, apply: function (s) { s.hunger = clamp(s.hunger + 22); s.mood = clamp(s.mood + 6); s.feeds += 1; s.fedToday += 1; return pick(LINES.feed); } },
  pat: { label: '摸摸头', exp: 4, apply: function (s) { s.mood = clamp(s.mood + 12); s.energy = clamp(s.energy - 2); s.pats += 1; return pick(LINES.pat); } },
  walk: { label: '去巡情报', exp: 10, apply: function (s) { s.energy = clamp(s.energy - 15); s.mood = clamp(s.mood + 8); s.walks += 1; return pick(LINES.walk); } },
  rest: { label: '让它睡一会', exp: 2, apply: function (s) { s.energy = clamp(s.energy + 20); s.hunger = clamp(s.hunger - 4); return '呼……睡醒了叫我。'; } }
};

function interact(type, payload) {
  const state = load();
  const action = ACTIONS[type];
  if (!action) return { error: { code: 'UNKNOWN_ACTION', message: '未知互动：' + type } };

  // 体力不足时不能巡情报
  if (type === 'walk' && state.energy < 20) {
    return { state: state, line: '我有点累了，先让我睡一会吧。', leveled: false, action: type };
  }
  if (type !== 'feed' && state.hunger < 15) {
    return { state: state, line: pick(LINES.hungry), leveled: false, action: type };
  }

  const line = action.apply(state);
  state.exp += action.exp;
  state.lastTick = Date.now();
  const leveled = levelUp(state);

  let extra = null;
  if (type === 'walk') {
    extra = { kind: 'intel', text: '带回来 ' + (1 + Math.floor(Math.random() * 3)) + ' 条情报线索，已放进热点管线' };
  }
  if (leveled) {
    log(state, '升到 Lv.' + state.level + '。');
    extra = { kind: 'levelup', text: '解锁：能读懂更多平台规则与关税条目' };
  }
  log(state, line);
  state.updatedAt = Date.now();
  store.setPet(state);

  return { state: state, line: leveled ? pick(LINES.levelup) : line, leveled: leveled, extra: extra, action: type };
}

function summary() {
  const state = load();
  const status = state.hunger < 30 ? '饿了' : state.mood < 40 ? '有点低落' : state.energy < 30 ? '困了' : '精神不错';
  return {
    state: state,
    status: status,
    tip: state.hunger < 30 ? '先喂点吃的，它才有力气帮你看数据。'
      : state.energy < 30 ? '让它睡一会，或者摸摸头也能加心情。'
      : '让它去巡情报，能带回来今天的热点线索。'
  };
}

function actionFromText(text) {
  const t = String(text || '');
  if (/喂|吃|食/.test(t)) return 'feed';
  if (/摸|撸|陪/.test(t)) return 'pat';
  if (/巡|情报|走|逛/.test(t)) return 'walk';
  if (/睡|休息/.test(t)) return 'rest';
  return null;
}

/* 技能 'pet' 的返回：在看山面板里也能直接养 */
function answer(payload) {
  const data = (payload && payload.data) || {};
  const action = data.action || actionFromText(payload && payload.text);
  let result;
  if (action) result = interact(action, payload);
  if (!result || result.error) result = summary();

  const state = result.state || result;
  const s = state.state || state;
  const lines = [
    '看山 Lv.' + s.level + ' · 心情 ' + s.mood + ' · 体力 ' + s.energy + ' · 饱腹 ' + s.hunger,
    result.line ? '“' + result.line + '”' : '它在等你安排点什么。'
  ];

  return {
    reply: lines.join(' '),
    cards: [
      {
        type: 'metrics', title: '看山状态', items: [
          { label: '等级', value: 'Lv.' + s.level, delta: '经验 ' + s.exp + '/' + s.nextExp },
          { label: '心情', value: s.mood, delta: s.mood >= 60 ? '不错' : '需陪伴' },
          { label: '体力', value: s.energy, delta: s.energy >= 50 ? '充足' : '偏低' },
          { label: '饱腹', value: s.hunger, delta: s.hunger >= 40 ? '正常' : '该喂了' }
        ],
        note: '在线 30 分钟消耗一次饱腹，互动会加经验；数据保存在服务端 data/runtime.json'
      },
      {
        type: 'actions', title: '陪它玩', items: [
          { label: '喂点吃的', event: 'pet:feed', toast: '看山吃饱了' },
          { label: '摸摸头', event: 'pet:pat', toast: '看山很开心' },
          { label: '去巡情报', skill: 'hot', text: '看山巡回来的情报', data: { type: 'daily' } },
          { label: '打开小宠物页面', event: 'pet:open' },
          { label: '查政策', skill: 'policy' }
        ]
      },
      { type: 'summary', title: '最近日记', bullets: (s.diary || []).slice(0, 3).map(function (d) { return new Date(d.at).toLocaleString('zh-CN') + ' · ' + d.text; }) }
    ],
    followups: ['再看一次状态', '带它去巡情报'],
    _meta: { petLevel: s.level }
  };
}

module.exports = { summary: summary, interact: interact, answer: answer, ACTIONS: ACTIONS };
