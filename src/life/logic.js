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

export function newGame(seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0) {
  return {
    v: 1,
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
}

export const netWorth = s => Math.round(s.cash + s.fund + s.home - s.debt - s.mortgage);

// 総資産から町の段（0〜6）。
export function townLevel(s) {
  const w = netWorth(s);
  if (w < 0) return 0;
  const steps = [100, 500, 1200, 2500, 4500, 8000];
  let lv = 1;
  for (const x of steps) if (w >= x) lv++;
  return Math.min(lv, 6);
}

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
  let mean = MARKET_MEAN;
  if (s.boom > 0) { mean = 0.13; s.boom--; }
  let r = mean + MARKET_SD * gauss(s);
  if (s.highFee) r -= FEE_HIGH;
  return clamp(r, -0.4, 0.5);
}

// 1 年すすめる（出来事は別）。その年のまとめを返す。
export function stepYear(s) {
  if (s.done) return null;
  const before = netWorth(s);
  s.age++;

  // 収入
  if (!s.retired && s.age >= RETIRE_AGE) {
    s.retired = true;
    addLog(s, '仕事を引退した');
  }
  let income = 0;
  if (!s.retired) {
    if (s.age < 50) s.salary *= 1.02;
    income = s.salary;
  }
  if (s.age >= s.pensionAge) income += s.pension;
  s.living *= 1.01;  // 物価は少しずつ上がる

  // 出ていくお金
  const living = s.living + s.rent + kidCost(s) + (s.insured ? 5 : 0);
  let mortgagePay = 0;
  if (s.mortgage > 0) {
    mortgagePay = Math.min(s.mortgage * 1.015, 125);
    s.mortgage = Math.max(0, s.mortgage * 1.015 - mortgagePay);
  }
  s.cash += income - living - mortgagePay;

  // 積立（働いている間だけ。現金が少ないときは積み立てない）
  let invested = 0;
  if (!s.retired && s.saveRate > 0) {
    invested = Math.max(0, Math.min(s.salary * s.saveRate, s.cash - (s.living + s.rent) * 0.25));
    s.cash -= invested;
    s.fund += invested;
  }
  // 引退後は足りない分を投資から取り崩す
  if (s.cash < 0 && s.fund > 0) {
    const take = Math.min(s.fund, -s.cash);
    s.fund -= take; s.cash += take;
  }

  // 増える・減る
  const r = marketReturn(s);
  const fundBefore = s.fund;
  s.fund = Math.max(0, s.fund * (1 + r));
  s.cash *= 1 + CASH_RATE;
  if (s.debt > 0) {
    s.debt *= 1 + s.debtRate;
    const repay = Math.min(s.debt, Math.max(0, s.cash - 30), 120);
    s.debt -= repay; s.cash -= repay;
    // 高い金利の借金は、投資を売ってでも返す
    if (s.debt > 0 && s.fund > 0) { const sell = Math.min(s.fund, s.debt); s.fund -= sell; s.debt -= sell; }
    if (s.debt < 0.5) { s.debt = 0; s.debtRate = LOAN_RATE; }
  }
  if (s.cash < 0) { s.debt += -s.cash; s.cash = 0; }
  if (s.home > 0) s.home *= 0.995;

  // からだと気持ち
  if (s.age > 45) adj(s, 'health', -(s.age > 65 ? 1.6 : 0.8));
  if (s.debt > 300) adj(s, 'happy', -3);
  if (s.cash < 30 && !s.retired) adj(s, 'happy', -2);
  adj(s, 'happy', (60 - s.happy) * 0.04);

  const after = netWorth(s);
  s.history.push(after);
  if (s.age >= END_AGE) s.done = true;
  return { age: s.age, income: Math.round(income), living: Math.round(living + mortgagePay), invested: Math.round(invested), ret: r, fundGain: Math.round(s.fund - fundBefore - 0), delta: after - before };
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
