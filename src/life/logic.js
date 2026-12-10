// ライフ早回しの計算（純粋なロジック）。DOM・three・localStorage に触れない。
// お金はすべて「万円」。数字はゲーム用に単純化している。
import { EVENTS } from './events.js';

export const START_AGE = 22;
export const END_AGE = 80;
export const RETIRE_AGE = 65;
export const SAVE_RATES = [0, 0.1, 0.2, 0.3];
export const LOAN_RATE = 0.15;       // 現金が足りないときの借入（高い金利）
export const CASH_RATE = 0.001;      // 預金の利息
export const MARKET_MEAN = 0.05;     // 投資のふつうの年の平均
export const MARKET_SD = 0.13;
export const FEE_HIGH = 0.015;       // 手数料の高い商品を選ぶと毎年引かれる分

// 種つきの乱数（状態を s.seed に持つので、続きから遊んでも同じ流れになる）。
export function rnd(s) {
  let t = (s.seed = (s.seed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function gauss(s) {
  const u = Math.max(1e-9, rnd(s)), v = rnd(s);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function newGame(seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0, heir = 0) {
  const s = {
    v: 2,
    heir,              // 前の人生から受け継いだ家訓
    month: 0,
    skills: {},
    builds: {},
    estate: 0,         // 自分の事業の値打ち
    style: 1,
    risk: 1,
    seed: seed >>> 0,
    age: START_AGE,
    cash: 30,          // 現金・預金
    fund: 0,           // 投資（広く分けた積立）
    debt: 0,           // 高い金利の借金（ローン・リボ）
    debtRate: LOAN_RATE,
    mortgage: 0,       // 家のローン残り
    home: 0,           // 家の値打ち
    salary: 300,       // 1 年の手取り
    living: 180,       // 生活費（家賃を除く）
    rent: 84,          // 家賃（持ち家なら 0）
    saveRate: 0.1,
    happy: 60,
    health: 90,
    insured: false,
    highFee: false,
    married: false,
    partner: false,
    kids: [],          // 生まれた年齢
    retired: false,
    pensionAge: RETIRE_AGE,
    pension: 180,
    severance: 1200,
    boom: 0,           // 暴落のあと、戻りやすい年の残り
    lastCrash: 0,
    seen: {},          // 起きた出来事
    tips: [],          // 学んだまめ知識（出来事の id）
    log: [],           // 年表 {age, text}
    history: [],       // 毎年の総資産
    pending: 'first',  // 選んでいない出来事の id
    done: false,
  };
  s.cash += 10 * heir;
  s.year = { start: netWorth(s), income: 0, out: 0, invested: 0, ret: 0 };
  return s;
}

export const netWorth = s => Math.round(s.cash + s.fund + s.home + (s.estate || 0) - s.debt - s.mortgage);

export function addLog(s, text) { s.log.push({ age: s.age, text }); }

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function adj(s, key, n) { s[key] = clamp(s[key] + n, 0, 100); }

// 現金から払う。足りない分は高い金利で借りる。
export function pay(s, n) {
  s.cash -= n;
  if (s.cash < 0) { s.debt += -s.cash; s.cash = 0; }
}

function kidCost(s) {
  let c = 0;
  for (const born of s.kids) {
    const k = s.age - born;
    if (k >= 0 && k < 22) c += k < 6 ? 60 : k < 15 ? 80 : 110;
  }
  return c;
}

// その年の市場の動き。
export function marketReturn(s) {
  let mean = RISKS[s.risk].mean;
  if (s.boom > 0) mean += 0.08;
  if (s.highFee) mean -= FEE_HIGH;
  return mean;
}

// 稼ぐ力（買うほど強くなり、値段も上がる）。
export const SKILLS = [
  { id: 'study', name: '資格の勉強', desc: lv => `給料 +5%（いま +${Math.round((1.05 ** lv - 1) * 100)}%）`, base: 15, grow: 1.6, max: 15, work: true },
  { id: 'side', name: '副業', desc: lv => `年 +6万円ずつ（いま ${fmtPlain(sideIncome({ skills: { side: lv, tools: 0 } }))}）`, base: 10, grow: 1.45, max: 25 },
  { id: 'tools', name: '道具とパソコン', desc: lv => `副業の稼ぎ +15%（いま +${lv * 15}%）`, base: 25, grow: 1.8, max: 10, need: s => (s.skills.side || 0) >= 2 },
  { id: 'kakeibo', name: '家計の見直し', desc: lv => `生活費 -2%（いま -${Math.round((1 - 0.98 ** lv) * 100)}%）`, base: 8, grow: 1.7, max: 8 },
];
// 自分の事業（持つほど毎年の収入が増える。数を増やすほど高くなる）。need は始められる総資産（万円）。
export const BUILDS = [
  { id: 'stall', name: '週末の屋台', unit: '台', income: 5, base: 40, grow: 1.35, need: 0, desc: '休みの日に屋台を出す' },
  { id: 'make', name: 'ものを作って売る', unit: '品', income: 12, base: 120, grow: 1.4, need: 200, desc: '自分の製品を作り、ネットで売る' },
  { id: 'room', name: '部屋を貸す', unit: '部屋', income: 20, base: 300, grow: 1.3, need: 500, desc: '部屋を買って人に貸す（不動産）' },
  { id: 'shop', name: '自分の店', unit: '店', income: 70, base: 1200, grow: 1.3, need: 1200, desc: '店を開き、人を雇って回す' },
  { id: 'apart', name: 'アパート経営', unit: '棟', income: 260, base: 5000, grow: 1.3, need: 2500, desc: '一棟まるごと持って貸す' },
];
export const STYLES = [
  { name: '質素', mul: 0.85, happy: 48 },
  { name: 'ふつう', mul: 1, happy: 60 },
  { name: 'ゆとり', mul: 1.25, happy: 72 },
];
export const RISKS = [
  { name: '安定', mean: 0.02, sd: 0.05 },
  { name: 'ふつう', mean: MARKET_MEAN, sd: MARKET_SD },
  { name: '攻め', mean: 0.065, sd: 0.19 },
];
const fmtPlain = n => Math.round(n) + '万円';

export const skillCost = (sk, lv) => Math.round(sk.base * sk.grow ** lv);
export const buildCost = (b, n) => Math.round(b.base * b.grow ** n);
export const heirBonus = s => 1 + 0.02 * (s.heir || 0);
export const salaryNow = s => s.retired ? 0 : s.salary * 1.05 ** (s.skills.study || 0) * heirBonus(s);
export const sideIncome = s => 6 * (s.skills.side || 0) * (1 + 0.15 * (s.skills.tools || 0)) * (s.heir ? heirBonus(s) : 1);
export const buildIncome = s => BUILDS.reduce((a, b) => a + b.income * (s.builds[b.id] || 0), 0) * (s.heir ? heirBonus(s) : 1);
export const livingNow = s => s.living * STYLES[s.style].mul * 0.98 ** (s.skills.kakeibo || 0);

export function canBuySkill(s, id) {
  const sk = SKILLS.find(x => x.id === id);
  const lv = s.skills[id] || 0;
  if (!sk || lv >= sk.max || (sk.work && s.retired) || (sk.need && !sk.need(s))) return false;
  return s.cash >= skillCost(sk, lv);
}
export function buySkill(s, id) {
  if (!canBuySkill(s, id)) return false;
  const sk = SKILLS.find(x => x.id === id);
  s.cash -= skillCost(sk, s.skills[id] || 0);
  s.skills[id] = (s.skills[id] || 0) + 1;
  return true;
}
export function canBuild(s, id) {
  const b = BUILDS.find(x => x.id === id);
  return !!b && netWorth(s) >= b.need && s.cash >= buildCost(b, s.builds[id] || 0);
}
export function build(s, id) {
  if (!canBuild(s, id)) return false;
  const b = BUILDS.find(x => x.id === id);
  const cost = buildCost(b, s.builds[id] || 0);
  s.cash -= cost;
  s.estate += cost * 0.6;   // 事業の値打ち（買った値段の 6 割から、毎年少しずつ下がる）
  s.builds[id] = (s.builds[id] || 0) + 1;
  return true;
}

// 1 か月の家計（画面の「家計」にも出す。単位は万円／月）。
export function budget(s) {
  const job = salaryNow(s);
  const pension = s.age >= s.pensionAge ? s.pension : 0;
  const side = sideIncome(s), bld = buildIncome(s);
  const living = livingNow(s), kids = kidCost(s), ins = s.insured ? 5 : 0;
  const mortgage = s.mortgage > 0 ? Math.min(s.mortgage * 1.015, 125) : 0;
  const m = x => x / 12;
  return {
    gross: m(job / 0.78), tax: m(job / 0.78 - job), job: m(job), pension: m(pension), side: m(side), build: m(bld),
    living: m(living), rent: m(s.rent), kids: m(kids), ins: m(ins), mortgage: m(mortgage),
    income: m(job + pension + side + bld), out: m(living + s.rent + kids + ins + mortgage),
  };
}

function yearEnd(s) {
  s.age++;
  s.month = 0;
  if (!s.retired && s.age >= RETIRE_AGE) { s.retired = true; addLog(s, '仕事を引退した'); }
  if (!s.retired && s.age < 50) s.salary *= 1.02;
  s.living *= 1.01;  // 物価は少しずつ上がる
  if (s.boom > 0) s.boom--;
  if (s.home > 0) s.home *= 0.995;
  s.estate *= 0.98;
  if (s.debt < 0.5) { s.debt = 0; s.debtRate = LOAN_RATE; }
  if (s.age > 45) adj(s, 'health', -(s.age > 65 ? 1.6 : 0.8));
  if (s.debt > 300) adj(s, 'happy', -3);
  if (s.cash < 30 && !s.retired) adj(s, 'happy', -2);
  adj(s, 'happy', (STYLES[s.style].happy - s.happy) * 0.06);
  const after = netWorth(s);
  s.history.push(after);
  if (s.age >= END_AGE) s.done = true;
  const y = s.year;
  const out = { age: s.age, income: Math.round(y.income), living: Math.round(y.out), invested: Math.round(y.invested), ret: y.ret, delta: after - y.start };
  s.year = { start: after, income: 0, out: 0, invested: 0, ret: 0 };
  return out;
}

// 1 か月すすめる。年の終わりならその年のまとめを返す（出来事は別）。
export function stepMonth(s) {
  if (s.done) return null;
  const b = budget(s);
  s.cash += b.income - b.out;
  if (b.mortgage > 0) s.mortgage = Math.max(0, s.mortgage * (1 + 0.015 / 12) - b.mortgage);
  s.year.income += b.income; s.year.out += b.out;

  // 積立（働いている間だけ。現金が少ないときは積み立てない）
  if (!s.retired && s.saveRate > 0) {
    const inv = Math.max(0, Math.min(b.job * s.saveRate, s.cash - (s.living + s.rent) * 0.25));
    s.cash -= inv; s.fund += inv; s.year.invested += inv;
  }
  // 足りない分は投資から取り崩す
  if (s.cash < 0 && s.fund > 0) { const take = Math.min(s.fund, -s.cash); s.fund -= take; s.cash += take; }

  // 増える・減る
  const r = marketReturn(s) / 12 + RISKS[s.risk].sd / Math.sqrt(12) * gauss(s) * 0.98;
  s.fund = Math.max(0, s.fund * (1 + r));
  s.year.ret = (1 + s.year.ret) * (1 + r) - 1;
  s.cash *= 1 + CASH_RATE / 12;
  if (s.debt > 0) {
    s.debt *= 1 + s.debtRate / 12;
    const repay = Math.min(s.debt, Math.max(0, s.cash - 30), 10);
    s.debt -= repay; s.cash -= repay;
    if (s.debt > 0 && s.fund > 0) { const sell = Math.min(s.fund, s.debt); s.fund -= sell; s.debt -= sell; }
  }
  if (s.cash < 0) { s.debt += -s.cash; s.cash = 0; }

  s.month++;
  return s.month >= 12 ? yearEnd(s) : null;
}

// 1 年すすめる（12 か月）。その年のまとめを返す。
export function stepYear(s) {
  if (s.done) return null;
  let out = null;
  while (!out && !s.done) out = stepMonth(s);
  return out;
}

// 「このまま続けたら」の見込み（出来事なし・平均の伸び）。target 歳の総資産。
export function project(s, target = RETIRE_AGE) {
  if (s.age >= target) return netWorth(s);
  const c = JSON.parse(JSON.stringify(s));
  c.boom = 0; c.done = false;
  const mean = RISKS[c.risk].mean - (c.highFee ? FEE_HIGH : 0);
  for (let a = c.age; a < target; a++) {
    for (let m = 0; m < 12; m++) {
      const b = budget(c);
      c.cash += b.income - b.out;
      if (b.mortgage > 0) c.mortgage = Math.max(0, c.mortgage * (1 + 0.015 / 12) - b.mortgage);
      if (!c.retired && c.saveRate > 0) { const inv = Math.max(0, Math.min(b.job * c.saveRate, c.cash - (c.living + c.rent) * 0.25)); c.cash -= inv; c.fund += inv; }
      if (c.cash < 0 && c.fund > 0) { const t = Math.min(c.fund, -c.cash); c.fund -= t; c.cash += t; }
      c.fund *= 1 + mean / 12;
      if (c.debt > 0) { c.debt *= 1 + c.debtRate / 12; const p = Math.min(c.debt, Math.max(0, c.cash - 30), 10); c.debt -= p; c.cash -= p; }
      if (c.cash < 0) { c.debt += -c.cash; c.cash = 0; }
    }
    c.age++;
    if (!c.retired && c.age >= RETIRE_AGE) c.retired = true;
    if (!c.retired && c.age < 50) c.salary *= 1.02;
    c.living *= 1.01; c.estate *= 0.98; if (c.home > 0) c.home *= 0.995;
  }
  return netWorth(c);
}

// 一生の終わりに残る「家訓」（次の人生の収入が 1 つにつき +2%）。
export function heirEarned(s) {
  const w = Math.max(0, netWorth(s));
  return Math.floor(Math.sqrt(w) / 12) + Math.floor(s.tips.length / 5) + (s.happy >= 65 ? 1 : 0);
}

// その年に起きる出来事を選ぶ（無ければ null）。
export function rollEvent(s) {
  if (s.done) return null;
  const list = EVENTS.filter(e => eligible(s, e));
  const forced = list.find(e => e.forced);
  if (forced) return forced.id;
  if (rnd(s) > 0.62) return null;
  let tot = 0;
  for (const e of list) tot += e.w || 1;
  let r = rnd(s) * tot;
  for (const e of list) { r -= e.w || 1; if (r < 0) return e.id; }
  return null;
}

export function eligible(s, e) {
  if (s.age < e.min || s.age > e.max) return false;
  if (!e.repeat && s.seen[e.id]) return false;
  if (e.repeat && s.seen[e.id] && s.age - s.seen[e.id] < e.repeat) return false;
  if (e.when && !e.when(s)) return false;
  return true;
}

export const eventOf = id => EVENTS.find(e => e.id === id);

// 出来事で選ぶ。結果の文を返す。
export function choose(s, id, i) {
  const e = eventOf(id);
  if (!e) return '';
  const c = e.choices[i] || e.choices[0];
  s.seen[id] = s.age;
  const text = c.go(s, rnd.bind(null, s)) || '';
  if (e.tip && !s.tips.includes(id)) s.tips.push(id);
  if (c.log !== false) addLog(s, (e.short || e.title) + '：' + c.label);
  s.pending = null;
  return text;
}

// 終わったときの評価。
export function verdict(s) {
  const w = netWorth(s);
  const h = s.happy;
  if (w >= 5000 && h >= 65) return { title: '実りの大樹', text: 'お金も気持ちも豊かな一生。' };
  if (w >= 5000) return { title: '金庫番', text: 'たくさん残したが、もう少し使ってもよかったかも。' };
  if (w >= 1500 && h >= 65) return { title: 'ちょうどいい暮らし', text: '貯めることと楽しむことの釣り合いがとれた。' };
  if (w >= 1500) return { title: 'こつこつ型', text: '堅実に積み上げた一生。' };
  if (w >= 0 && h >= 65) return { title: '思い出持ち', text: 'お金は少なめでも、楽しい年が多かった。' };
  if (w >= 0) return { title: 'ぎりぎりの綱渡り', text: '最後まで何とか持ちこたえた。' };
  return { title: '借金と二人三脚', text: '借金が残った。金利の重さを思い出そう。' };
}

export const fmt = n => {
  const v = Math.round(n);
  const a = Math.abs(v);
  const str = a >= 10000 ? (a / 10000).toFixed(a >= 100000 ? 0 : 1).replace(/\.0$/, '') + '億' : a.toLocaleString('ja-JP') + '万';
  return (v < 0 ? '-' : '') + str + '円';
};
