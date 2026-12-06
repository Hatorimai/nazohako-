// ゲームの計算（純粋なロジック）。DOM・three・localStorage に触れない。
import {
  CATS, KINDS, GRADES, REPAIRS, SCAR_MULT, REPAIR_FEE, SIZES, MARKETS, BOX_LOOKS, JUNK,
  SHELF, APPEAL, INCOME_RATE, OFFLINE_MAX, FREE_BOX_SEC, PRESTIGE_MIN, STAR_ADD, KIND_ADD, CAT_ADD, HINT_TRUE,
} from './data.js';

export const kindOf = id => KINDS.find(k => k.id === id);
export const catOf = id => CATS.find(c => c.id === id);
export const marketOf = id => MARKETS.find(m => m.id === id) || MARKETS[0];
export const sizeOf = id => SIZES.find(s => s.id === id) || SIZES[1];

function pick(list, weight, rng) {
  let tot = 0;
  for (const x of list) tot += weight(x);
  let r = rng() * tot;
  for (const x of list) { r -= weight(x); if (r < 0) return x; }
  return list[list.length - 1];
}

// 珍しさの段（基準の値段から）。珍しい仕入れ先ほど段の高い種類が出やすい。
const tierOf = k => Math.max(0, Math.log10(k.base / 40));
export const kindWeight = (k, market) => k.w * Math.pow(market.rare, tierOf(k));
export const gradeWeight = (g, market) => g.p * Math.pow(market.luck, g.id);

// 仕入れ先・大きさごとの、中身を売ったときの期待値（修理なし）。
export function expectedValue(market, size) {
  let wt = 0, ev = 0;
  for (const k of KINDS) { const w = kindWeight(k, market); wt += w; ev += w * k.base; }
  const eBase = ev / wt;
  let gt = 0, gm = 0;
  for (const g of GRADES) { const w = gradeWeight(g, market); gt += w; gm += w * g.m; }
  const eGrade = gm / gt;
  const item = eBase * eGrade * market.mult * size.m;
  return (1 - market.empty - market.junk) * item + market.junk * item * 0.18;
}

export const boxPrice = (market, size) => Math.max(1, Math.round(expectedValue(market, size) * 0.92));

let uidSeq = 0;
const uid = rng => Date.now().toString(36) + (uidSeq++).toString(36) + Math.floor(rng() * 1e6).toString(36);

export function rollItem(market, size, rng) {
  const kind = pick(KINDS, k => kindWeight(k, market), rng);
  const grade = pick(GRADES, g => gradeWeight(g, market), rng);
  const jitter = 0.85 + rng() * 0.3;
  const v0 = Math.max(1, Math.round(kind.base * market.mult * grade.m * size.m * jitter));
  return {
    uid: uid(rng), kind: kind.id, grade: grade.id, size: size.id, market: market.id,
    v0, repairs: 0, scar: false, dirt: 0.55 + rng() * 0.4, tint: Math.floor(rng() * 4), seed: Math.floor(rng() * 1e9),
  };
}

const SOUNDS = ['metal', 'glass', 'wood', 'rattle', 'empty'];
export function rollBox(market, sizeId, rng, opts = {}) {
  const size = sizeOf(sizeId || pick(SIZES, s => (s.id === 'M' ? 5 : s.id === 'S' ? 3 : 2), rng).id);
  const r = rng();
  let contents;
  if (r < market.empty) contents = { type: 'empty' };
  else if (r < market.empty + market.junk) {
    contents = { type: 'junk', n: JUNK[Math.floor(rng() * JUNK.length)], value: Math.max(1, Math.round(expectedValue(market, size) * (0.08 + rng() * 0.2))) };
  } else contents = { type: 'item', item: rollItem(market, size, rng) };
  const truth = contents.type === 'empty' ? 'empty' : contents.type === 'junk' ? 'rattle' : catOf(kindOf(contents.item.kind).cat).snd;
  const hint = rng() < HINT_TRUE ? truth : SOUNDS.filter(s => s !== truth)[Math.floor(rng() * (SOUNDS.length - 1))];
  const price = opts.free ? 0 : boxPrice(market, size);
  return { id: uid(rng), market: market.id, size: size.id, look: market.box, price, contents, hint, free: !!opts.free, seed: Math.floor(rng() * 1e9) };
}

export const HINT_TEXT = {
  metal: '金属が当たる、澄んだ音',
  glass: 'ガラスが触れ合う、高い音',
  wood: '木がこもって転がる音',
  rattle: '細かいものがガチャガチャ鳴る',
  empty: '軽い。ほとんど音がしない',
};

export function itemValue(item) {
  let v = item.v0;
  for (let i = 0; i < item.repairs; i++) v *= REPAIRS[i].m;
  if (item.scar) v *= SCAR_MULT;
  return Math.max(1, Math.round(v));
}

export const repairFee = item => Math.max(1, Math.round(itemValue(item) * REPAIR_FEE));
export const canRepair = item => !item.scar && item.repairs < REPAIRS.length;

// 修理を 1 段試す。成功で倍率が掛かり、失敗で傷が入る（それ以上直せない）。
export function tryRepair(item, rng) {
  if (!canRepair(item)) return { ok: false, item, done: false };
  const step = REPAIRS[item.repairs];
  if (rng() < step.p) return { ok: false, done: true, item: { ...item, scar: true } };
  return { ok: true, done: true, item: { ...item, repairs: item.repairs + 1 } };
}

export function bookStats(state) {
  const kinds = Object.keys(state.book || {}).filter(id => kindOf(id)).length;
  let cats = 0;
  for (const c of CATS) if (KINDS.filter(k => k.cat === c.id).every(k => state.book[k.id])) cats++;
  return { kinds, cats };
}

export function incomeMult(state) {
  const { kinds, cats } = bookStats(state);
  return (1 + state.stars * STAR_ADD) * (1 + state.appeal * APPEAL.add) * (1 + kinds * KIND_ADD + cats * CAT_ADD);
}

export const itemIncome = (item, state) => itemValue(item) * INCOME_RATE * incomeMult(state);
export const incomePerSec = state => state.shelf.reduce((s, it) => s + itemIncome(it, state), 0);
export const sellPrice = (item, state) => Math.round(itemValue(item) * (1 + state.stars * STAR_ADD));

export const unlockedMarkets = state => MARKETS.filter(m => state.opened >= m.unlock);
export const nextMarket = state => MARKETS.find(m => state.opened < m.unlock) || null;
export const shelfCost = state => (state.slots >= SHELF.max ? null : SHELF.cost(state.slots));
export const appealCost = state => APPEAL.cost(state.appeal);
export const starsFor = total => (total < PRESTIGE_MIN ? 0 : Math.floor(Math.sqrt(total / PRESTIGE_MIN)));

export function fresh(now = Date.now(), keep = {}) {
  return {
    v: 1, money: 500, best: 500, totalRun: 0, totalAll: keep.totalAll || 0,
    opened: 0, openedAll: keep.openedAll || 0, stars: keep.stars || 0, town: keep.town || 1,
    appeal: 0, slots: SHELF.start, shelf: [], book: keep.book || {}, market: 'flea', tray: [],
    lastFree: now - FREE_BOX_SEC * 1000, time: now, bestItem: keep.bestItem || null,
  };
}

const num = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);

// 保存データを読むときに形をそろえる（壊れた値は既定値に戻す）。
export function normalize(raw, now = Date.now()) {
  const f = fresh(now);
  if (!raw || typeof raw !== 'object') return f;
  const s = { ...f };
  for (const k of ['money', 'best', 'totalRun', 'totalAll', 'opened', 'openedAll', 'stars', 'appeal', 'lastFree', 'time', 'town']) s[k] = Math.max(0, num(raw[k], f[k]));
  s.slots = Math.min(SHELF.max, Math.max(SHELF.start, Math.floor(num(raw.slots, f.slots))));
  s.book = raw.book && typeof raw.book === 'object' ? raw.book : {};
  const okItem = it => it && kindOf(it.kind) && GRADES[it.grade] && num(it.v0, 0) > 0;
  s.shelf = Array.isArray(raw.shelf) ? raw.shelf.filter(okItem).slice(0, s.slots) : [];
  s.market = marketOf(raw.market).id;
  if (!unlockedMarkets(s).some(m => m.id === s.market)) s.market = 'flea';
  s.tray = Array.isArray(raw.tray) ? raw.tray.filter(b => b && b.contents && marketOf(b.market)).slice(0, 3) : [];
  s.bestItem = raw.bestItem && okItem(raw.bestItem) ? raw.bestItem : null;
  if (s.time > now) s.time = now;
  return s;
}

// 留守中の稼ぎ（最大 8 時間）。
export function offlineGain(state, now) {
  const dt = Math.min(OFFLINE_MAX, Math.max(0, (now - state.time) / 1000));
  return { dt, gain: incomePerSec(state) * dt };
}

export function earn(state, amount) {
  state.money += amount;
  state.totalRun += amount;
  state.totalAll += amount;
  if (state.money > state.best) state.best = state.money;
}

export function addToBook(state, item) {
  const b = state.book[item.kind] || { n: 0, g: 0 };
  const isNew = !state.book[item.kind];
  state.book[item.kind] = { n: b.n + 1, g: Math.max(b.g, item.grade) };
  if (!state.bestItem || itemValue(item) > itemValue(state.bestItem)) state.bestItem = { ...item };
  return isNew;
}

export const freeBoxReady = (state, now) => now - state.lastFree >= FREE_BOX_SEC * 1000;
export const freeBoxWait = (state, now) => Math.max(0, Math.ceil(FREE_BOX_SEC - (now - state.lastFree) / 1000));

// 出店（転生）。図鑑・看板・通算の数字は残し、ほかを最初に戻す。
export function prestige(state, now = Date.now()) {
  const add = starsFor(state.totalRun);
  if (!add) return null;
  const next = fresh(now, { totalAll: state.totalAll, openedAll: state.openedAll, stars: state.stars + add, book: state.book, bestItem: state.bestItem, town: state.town + 1 });
  return { state: next, add };
}

export const fmt = n => {
  n = Math.floor(n);
  if (n < 1e4) return n.toLocaleString('ja-JP');
  const units = [['京', 1e16], ['兆', 1e12], ['億', 1e8], ['万', 1e4]];
  for (const [u, d] of units) if (n >= d) {
    const v = n / d;
    const t = v >= 1000 ? Math.floor(v).toLocaleString('ja-JP') : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
    return (t.includes('.') ? t.replace(/0+$/, '').replace(/\.$/, '') : t) + u;
  }
  return String(n);
};

export { GRADES, REPAIRS, MARKETS, KINDS, CATS, SIZES, BOX_LOOKS };
