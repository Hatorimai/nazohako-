import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
import { MARKETS, SIZES, KINDS, REPAIRS, PRESTIGE_MIN, OFFLINE_MAX } from '../src/data.js';

function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test('箱の値段は期待値の少し下で、仕入れ先が上がるほど高い', () => {
  let prev = 0;
  for (const m of MARKETS) {
    const p = L.boxPrice(m, SIZES[1]);
    assert.ok(p > prev, m.id);
    prev = p;
    assert.ok(p < L.expectedValue(m, SIZES[1]));
  }
});

test('たくさん開けると、売った合計は払った合計に近い（0.9〜1.3 倍）', () => {
  const rng = rngOf(7);
  for (const m of MARKETS) {
    let pay = 0, get = 0;
    for (let i = 0; i < 20000; i++) {
      const b = L.rollBox(m, null, rng);
      pay += b.price;
      if (b.contents.type === 'item') get += L.itemValue(b.contents.item);
      if (b.contents.type === 'junk') get += b.contents.value;
    }
    const r = get / pay;
    assert.ok(r > 0.9 && r < 1.3, `${m.id} ${r}`);
  }
});

test('振った音は 8 割ほど本当の中身を表す', () => {
  const rng = rngOf(3);
  let hit = 0, n = 20000;
  for (let i = 0; i < n; i++) {
    const b = L.rollBox(MARKETS[0], 'M', rng);
    const c = b.contents;
    const truth = c.type === 'empty' ? 'empty' : c.type === 'junk' ? 'rattle' : L.catOf(L.kindOf(c.item.kind).cat).snd;
    if (b.hint === truth) hit++;
  }
  assert.ok(Math.abs(hit / n - 0.8) < 0.02, String(hit / n));
});

test('修理は成功で値が上がり、失敗で傷が入って止まる', () => {
  const it = L.rollItem(MARKETS[0], SIZES[1], rngOf(1));
  const ok = L.tryRepair(it, () => 0.99);
  assert.equal(ok.ok, true);
  assert.equal(L.itemValue(ok.item), Math.round(it.v0 * REPAIRS[0].m));
  const ng = L.tryRepair(it, () => 0);
  assert.equal(ng.ok, false);
  assert.equal(ng.item.scar, true);
  assert.equal(L.canRepair(ng.item), false);
  assert.ok(L.itemValue(ng.item) < it.v0);
  let x = it;
  for (let i = 0; i < REPAIRS.length; i++) x = L.tryRepair(x, () => 0.99).item;
  assert.equal(L.canRepair(x), false);
});

test('飾った品の毎秒の収入と、図鑑・看板・客寄せの倍率', () => {
  const s = L.fresh(0);
  const it = { ...L.rollItem(MARKETS[0], SIZES[1], rngOf(2)), v0: 1000 };
  s.shelf.push(it);
  const base = L.incomePerSec(s);
  assert.ok(Math.abs(base - 2.5) < 1e-9);
  s.stars = 2; s.appeal = 1;
  L.addToBook(s, it);
  assert.ok(Math.abs(L.incomePerSec(s) - 2.5 * 1.5 * 1.15 * 1.02) < 1e-9);
  for (const k of KINDS.filter(k => k.cat === 'tool')) s.book[k.id] = { n: 1, g: 0 };
  assert.deepEqual(L.bookStats(s), { kinds: KINDS.filter(k => k.cat === 'tool').length + (s.book[it.kind] && L.kindOf(it.kind).cat !== 'tool' ? 1 : 0), cats: 1 });
});

test('留守中の稼ぎは 8 時間まで', () => {
  const s = L.fresh(0);
  s.shelf.push({ ...L.rollItem(MARKETS[0], SIZES[1], rngOf(2)), v0: 1000 });
  const g = L.offlineGain(s, 100 * 3600 * 1000);
  assert.equal(g.dt, OFFLINE_MAX);
  assert.ok(Math.abs(g.gain - 2.5 * OFFLINE_MAX) < 1e-6);
  assert.equal(L.offlineGain(s, -5).gain, 0);
});

test('出店は総売上が足りないとできず、図鑑と看板は残る', () => {
  const s = L.fresh(0);
  s.totalRun = PRESTIGE_MIN - 1;
  assert.equal(L.prestige(s), null);
  s.totalRun = PRESTIGE_MIN * 4; s.book = { key: { n: 1, g: 0 } }; s.money = 999; s.opened = 50;
  const r = L.prestige(s, 0);
  assert.equal(r.add, 2);
  assert.equal(r.state.stars, 2);
  assert.equal(r.state.opened, 0);
  assert.deepEqual(r.state.book, s.book);
  assert.equal(r.state.town, 2);
});

test('壊れた保存データでも読める', () => {
  const now = 1000;
  assert.equal(L.normalize(null, now).money, 500);
  const s = L.normalize({ money: 'x', slots: 999, shelf: [{ kind: 'nope' }, null], market: 'desert', opened: 3, time: 5000 }, now);
  assert.equal(s.money, 500);
  assert.equal(s.slots, 24);
  assert.deepEqual(s.shelf, []);
  assert.equal(s.market, 'flea');
  assert.equal(s.time, now);
});

test('数の書き方', () => {
  assert.equal(L.fmt(950), '950');
  assert.equal(L.fmt(12345), '1.23万');
  assert.equal(L.fmt(2500000), '250万');
  assert.equal(L.fmt(100000), '10万');
  assert.equal(L.fmt(3e8), '3億');
});
