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
    time: defaultTime(),
    job: 'office',
    jobSince: START_AGE,
    overtime: 0,
    house: 1,
    studyHours: 0,
    sideHours: 0,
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

// お金で時間や伸びを買うもの（買うほど値段が上がる）。
export const SKILLS = [
  { id: 'course', name: '講座・スクール', desc: lv => `勉強の進み +20%（いま +${lv * 20}%）`, base: 20, grow: 1.7, max: 5, work: true },
  { id: 'tools', name: '道具とパソコン', desc: lv => `副業の時給 +15%（いま +${lv * 15}%）`, base: 25, grow: 1.8, max: 10 },
  { id: 'helper', name: '時短家電・家事代行', desc: lv => `家事 -20 分／日（いま -${lv * 20} 分）`, base: 30, grow: 1.9, max: 4 },
  { id: 'kakeibo', name: '家計の見直し', desc: lv => `生活費 -2%（いま -${Math.round((1 - 0.98 ** lv) * 100)}%）`, base: 8, grow: 1.7, max: 8 },
];

// ── 職業 ──────────────────────────
// pay は給料の倍率（会社員の事務 = 1）、hours は通勤を含む 1 日の時間、stress はしあわせから引かれる分、need は資格の段。
export const JOBS = [
  { id: 'office', name: '会社員（事務）', pay: 1, hours: 9, stress: 0, need: 0, note: 'ふつうの働き方' },
  { id: 'public', name: '公務員', pay: 0.95, hours: 8.5, stress: -2, need: 2, note: '定時で帰りやすく、気持ちが楽' },
  { id: 'sales', name: '営業', pay: 1.2, hours: 10, stress: 6, need: 0, note: '稼げるが、時間も気も使う' },
  { id: 'care', name: '看護・介護', pay: 1.1, hours: 9.5, stress: 4, need: 2, note: '人の役に立つが、体力を使う', health: -0.6 },
  { id: 'engineer', name: 'エンジニア', pay: 1.35, hours: 9.5, stress: 2, need: 3, note: '資格が活きる。在宅の日も' },
  { id: 'free', name: 'フリーランス', pay: 1.25, hours: 8, stress: 3, need: 4, note: '時間は自由。収入は年で上下する' },
  { id: 'manager', name: '管理職', pay: 1.7, hours: 10.5, stress: 7, need: 6, minAge: 35, note: '給料は高いが、責任も重い' },
];
export const jobOf = s => JOBS.find(j => j.id === s.job) || JOBS[0];
export function canChangeJob(s, id) {
  const j = JOBS.find(x => x.id === id);
  if (!j || s.retired || j.id === s.job) return false;
  if ((s.skills.study || 0) < j.need || s.age < (j.minAge || 0)) return false;
  return s.age - (s.jobSince ?? 0) >= 1;     // 1 年はいまの仕事を続ける
}
export function changeJob(s, id) {
  if (!canChangeJob(s, id)) return false;
  const from = jobOf(s), to = JOBS.find(x => x.id === id);
  s.salary *= to.pay / from.pay;
  s.job = id; s.jobSince = s.age;
  fitTime(s);
  addLog(s, `${to.name}に転職した`);
  return true;
}
// 残業：1 時間ごとに給料 +10%（残業代）。
export const OVERTIME_MAX = 3;
export function setOvertime(s, v) {
  const room = restHours(s) + (s.overtime || 0);
  s.overtime = Math.max(0, Math.min(OVERTIME_MAX, v, Math.floor(room * 2) / 2));
  return s.overtime;
}

// ── 住まい ──────────────────────────
// mul は家賃の倍率、room は部屋の家具の段、happy はしあわせ。持ち家なら家賃はかからない。
export const HOUSES = [
  { name: 'シェアハウス', mul: 0.6, room: 0, happy: -4 },
  { name: 'ワンルーム', mul: 1, room: 0, happy: 0 },
  { name: '1LDK', mul: 1.45, room: 1, happy: 4 },
  { name: '広めの部屋', mul: 2.1, room: 2, happy: 7 },
  { name: '高級マンション', mul: 3.5, room: 3, happy: 10 },
];
export const rentNow = s => s.home > 0 ? 0 : s.rent * HOUSES[s.house ?? 1].mul;
export const moveCost = (s, g) => Math.round(s.rent * HOUSES[g].mul / 12 * 3 + 10);  // 敷金・礼金・引っ越し代のめやす
export function moveHouse(s, g) {
  if (s.home > 0 || g === (s.house ?? 1) || !HOUSES[g]) return false;
  const c = moveCost(s, g);
  if (s.cash < c) return false;
  s.cash -= c; s.house = g;
  addLog(s, `${HOUSES[g].name}に引っ越した`);
  return true;
}

// ── 時間（1 日 24 時間） ──────────────────
// 仕事・家事・事業の手間は決まっていて、睡眠と残りの自由時間を自分で振り分ける。
export const WORK_HOURS = 9;    // 通勤を含む
export const ACTS = [
  { id: 'study', name: '勉強（資格）', color: '#5b7fa6' },
  { id: 'side', name: '副業', color: '#e9a15b' },
  { id: 'exercise', name: '運動', color: '#3f9a5a' },
  { id: 'play', name: '遊び・趣味', color: '#e9785b' },
  { id: 'family', name: '家族・友だち', color: '#c97fb0' },
];
export const defaultTime = () => ({ sleep: 7, study: 0, side: 0, exercise: 0.5, play: 2, family: 1 });
const kidsSmall = s => s.kids.filter(b => s.age - b >= 0 && s.age - b < 12).length;
export function fixedHours(s) {
  const work = s.retired ? 0 : jobOf(s).hours + (s.overtime || 0);
  const chores = Math.max(0.5, 2 + kidsSmall(s) * 1 - (s.skills.helper || 0) / 3);
  const business = BUILDS.reduce((a, b) => a + b.hours * (s.builds[b.id] || 0), 0);
  return { work, chores, business };
}
// 振り分けたあとに残る時間（のんびり）。
export function restHours(s) {
  const f = fixedHours(s), t = s.time;
  return 24 - t.sleep - f.work - f.chores - f.business - ACTS.reduce((a, x) => a + t[x.id], 0);
}
// 時間を変える。残りが 0 を下回るなら、入るぶんだけにする。
export function setTime(s, id, v) {
  const lo = id === 'sleep' ? 5 : 0, hi = id === 'sleep' ? 9 : 8;
  if (id === 'study' && s.retired) v = Math.min(v, 8);
  const room = restHours(s) + s.time[id];
  s.time[id] = Math.max(lo, Math.min(hi, v, Math.max(lo, room)));
  return s.time[id];
}
// 時間が足りなくなったら（子ども・事業・引退など）遊び→副業→勉強→家族→運動の順に減らす。
export function fitTime(s) {
  for (const id of ['play', 'side', 'study', 'family', 'exercise', 'sleep']) {
    const over = -restHours(s);
    if (over <= 0) return;
    const lo = id === 'sleep' ? 5 : 0;
    s.time[id] = Math.max(lo, Math.floor((s.time[id] - over) * 2) / 2);
  }
}

// 前の版の途中データに、時間の項目を足す（読むときに整える）。
export function normalize(s) {
  if (!s.time) s.time = defaultTime();
  if (s.studyHours == null) s.studyHours = studyNeed(s.skills.study || 0);
  if (s.sideHours == null) s.sideHours = 0;
  if (!s.job) { s.job = 'office'; s.jobSince = s.age - 1; }
  if (s.overtime == null) s.overtime = 0;
  if (s.house == null) s.house = 1;
  delete s.skills.side;
  fitTime(s);
  return s;
}

// 勉強：たまった時間で資格の段が上がり、1 段ごとに給料 +3%。
export const STUDY_MAX = 12;
export const STUDY_GAIN = 0.03;
export const studyNeed = lv => 200 * lv * (lv + 1);          // lv 段に必要な合計時間
export const studyLevel = h => { let lv = 0; while (lv < STUDY_MAX && h >= studyNeed(lv + 1)) lv++; return lv; };
export const studyPerMonth = s => s.time.study * 30 * (1 + 0.2 * (s.skills.course || 0));
// 次の資格までの月数と、取れたときの手取りの増え方（年・65 歳まで）。
export function studyOutlook(s) {
  const lv = s.skills.study || 0;
  if (lv >= STUDY_MAX || s.retired) return null;
  const left = studyNeed(lv + 1) - (s.studyHours || 0);
  const pm = studyPerMonth(s);
  const months = pm > 0 ? Math.ceil(left / pm) : Infinity;
  const gain = salaryNow(s) * STUDY_GAIN;
  const years = Math.max(0, RETIRE_AGE - s.age - months / 12);
  return { lv, left: Math.round(left), months, gain, total: gain * years };
}
// 副業：時給は経験でじわじわ上がる（万円／時）。
export const sideRate = s => (0.08 + 0.00012 * Math.min(s.sideHours || 0, 1000)) * (1 + 0.15 * (s.skills.tools || 0)) * heirBonus(s);

// しあわせ・からだの行き先（月ごとにここへ近づく）。
export function wellbeing(s) {
  const t = s.time, f = fixedHours(s), rest = restHours(s);
  const fam = s.married || s.partner || s.kids.length > 0;
  const busy = f.work + f.business + t.study + t.side;
  const over = Math.max(0, busy - 11);
  const job = s.retired ? null : jobOf(s);
  const happy = STYLES[s.style].happy - (job ? job.stress : 0) + (s.home > 0 ? 6 : HOUSES[s.house ?? 1].happy) + (t.play - 2) * 5 + (fam ? (t.family - 1.5) * 5 : (t.family - 1) * 1.5)
    + Math.min(rest, 4) * 1.5 - 3 - over * 3;
  const health = (job?.health || 0) + (t.exercise - 0.5) * 2 + Math.min(0, t.sleep - 7) * 3 + Math.max(0, t.sleep - 7) * 0.5 - over * 0.8;
  return { happy: Math.max(5, Math.min(100, happy)), healthYear: health, over };
}

// 自分の事業（持つほど毎年の収入が増える。数を増やすほど高くなる）。need は始められる総資産（万円）。
export const BUILDS = [
  { id: 'stall', name: '週末の屋台', unit: '台', hours: 0.5, income: 8, base: 40, grow: 1.35, need: 0, desc: '休みの日に屋台を出す' },
  { id: 'make', name: 'ものを作って売る', unit: '品', hours: 0.7, income: 18, base: 120, grow: 1.4, need: 200, desc: '自分の製品を作り、ネットで売る' },
  { id: 'room', name: '部屋を貸す', unit: '部屋', hours: 0.1, income: 20, base: 300, grow: 1.3, need: 500, desc: '部屋を買って人に貸す（不動産）' },
  { id: 'shop', name: '自分の店', unit: '店', hours: 1, income: 80, base: 1200, grow: 1.3, need: 1200, desc: '店を開き、人を雇って回す' },
  { id: 'apart', name: 'アパート経営', unit: '棟', hours: 0.3, income: 260, base: 5000, grow: 1.3, need: 2500, desc: '一棟まるごと持って貸す' },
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
export const salaryNow = s => s.retired ? 0 : s.salary * (1 + STUDY_GAIN) ** (s.skills.study || 0) * heirBonus(s) * (s.health < 30 ? 0.85 : 1)
  * (1 + 0.1 * (s.overtime || 0)) * (s.job === 'free' ? (s.freeLuck || 1) : 1);
export const sideIncome = s => s.time ? s.time.side * 30 * 12 * sideRate(s) : 0;   // 年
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
  return !!b && netWorth(s) >= b.need && s.cash >= buildCost(b, s.builds[id] || 0) && restHours(s) >= b.hours;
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
    living: m(living), rent: m(rentNow(s)), kids: m(kids), ins: m(ins), mortgage: m(mortgage),
    income: m(job + pension + side + bld), out: m(living + rentNow(s) + kids + ins + mortgage),
  };
}

function yearEnd(s) {
  s.age++;
  s.month = 0;
  if (!s.retired && s.age >= RETIRE_AGE) { s.retired = true; s.overtime = 0; addLog(s, '仕事を引退した'); }
  if (s.job === 'free') s.freeLuck = 0.8 + rnd(s) * 0.45;
  if (!s.retired && s.age < 50) s.salary *= 1.02;
  s.living *= 1.01;  // 物価は少しずつ上がる
  if (s.boom > 0) s.boom--;
  if (s.home > 0) s.home *= 0.995;
  s.estate *= 0.98;
  if (s.debt < 0.5) { s.debt = 0; s.debtRate = LOAN_RATE; }
  if (s.age > 45) adj(s, 'health', -(s.age > 65 ? 1.6 : 0.8));
  if (s.debt > 300) adj(s, 'happy', -3);
  if (s.cash < 30 && !s.retired) adj(s, 'happy', -2);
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

  // 時間の使い方
  fitTime(s);
  s.sideHours = (s.sideHours || 0) + s.time.side * 30;
  if (!s.retired) {
    s.studyHours = (s.studyHours || 0) + studyPerMonth(s);
    const lv = studyLevel(s.studyHours);
    if (lv > (s.skills.study || 0)) { s.skills.study = lv; addLog(s, `資格を取った（${lv} 段目、給料 +3%）`); s.news = `資格を取った！ 給料 +3%（${lv} 段目）`; }
  }
  const wb = wellbeing(s);
  adj(s, 'happy', (wb.happy - s.happy) * 0.08);
  adj(s, 'health', wb.healthYear / 12);
  if (s.happy < 25) adj(s, 'health', -0.15);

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
