import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/rpg/logic.js';
import { ROADS, FORGE, PERKS, POINTS_PER_LV } from '../src/rpg/data.js';

function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test('はじめの主人公は全快で、木の棒と旅装束を持つ', () => {
  const s = R.fresh(0);
  assert.equal(s.player.hp, R.derived(s.player).maxHp);
  assert.equal(s.player.gear.weapon.base, 'stick');
  assert.equal(s.player.gear.armor.base, 'cloth');
});

test('経験でレベルが上がり、能力の点がもらえて全快する', () => {
  const p = R.fresh(0).player;
  p.hp = 1;
  const ups = R.gainXp(p, R.xpNeed(1) + R.xpNeed(2));
  assert.equal(ups, 2);
  assert.equal(p.lv, 3);
  assert.equal(p.pts, POINTS_PER_LV * 2);
  assert.equal(p.hp, R.derived(p).maxHp);
  const str = p.stats.str;
  assert.ok(R.assign(p, 'str'));
  assert.equal(p.stats.str, str + 1);
  p.pts = 0;
  assert.equal(R.assign(p, 'str'), false);
});

test('ぴったりの攻撃は強く、外すとダメージなし。見切りは防御よりよく防ぐ', () => {
  const p = R.fresh(0).player;
  const mk = () => R.rollEnemy('r1', rngOf(1));
  const e1 = mk(), e2 = mk(), e3 = mk();
  const good = R.playerHit(p, e1, 'good', 0, () => 0.5).dmg;
  const perfect = R.playerHit(p, e2, 'perfect', 0, () => 0.5).dmg;
  assert.ok(perfect > good);
  assert.equal(R.playerHit(p, e3, 'miss', 0, () => 0.5).dmg, 0);
  const e = mk(); e.atk = 40;
  const hp = R.derived(p).maxHp;
  const take = g => { p.hp = hp; return R.enemyHit(p, e, g, () => 0.5).dmg; };
  const miss = take('miss'), guard = take('guard'), just = take('just');
  assert.ok(miss > guard && guard > just);
});

test('不屈の技は一度だけ体力 1 で踏みとどまる', () => {
  const p = R.fresh(0).player;
  p.perkOwned = ['grit']; p.perks = ['grit'];
  const e = R.rollEnemy('r1', rngOf(2)); e.atk = 9999;
  p.hp = 5;
  assert.equal(R.enemyHit(p, e, 'miss', () => 0.5).grit, true);
  assert.equal(p.hp, 1);
  R.enemyHit(p, e, 'miss', () => 0.5);
  assert.equal(p.hp, 0);
});

test('鍛冶は成功で強くなり、失敗で傷が入って止まる', () => {
  const g = R.rollGear(1, 0, rngOf(3), 'weapon');
  const ok = R.tryForge(g, () => 0.99);
  assert.ok(R.weaponAtk(ok.gear) >= R.weaponAtk(g));
  assert.equal(ok.gear.forge, 1);
  const ng = R.tryForge(g, () => 0);
  assert.equal(ng.gear.scar, true);
  assert.equal(R.canForge(ng.gear), false);
  let x = g;
  for (let i = 0; i < FORGE.length; i++) x = R.tryForge(x, () => 0.99).gear;
  assert.equal(R.canForge(x), false);
});

test('先の街道ほど相手が強く、頭目はさらに強い', () => {
  const rng = rngOf(4);
  let prev = 0;
  for (const r of ROADS) {
    const e = R.rollEnemy(r.id, rng);
    const b = R.rollEnemy(r.id, rng, { boss: true });
    assert.ok(e.lv >= r.lv[0] && e.lv <= r.lv[1]);
    assert.ok(b.maxHp > e.maxHp);
    assert.ok(b.lv > prev); prev = b.lv;
  }
});

test('頭目の出る確率は出会うたびに上がり、荒稼ぎで下がる', () => {
  const s = R.fresh(0);
  const a = R.bossRate(s);
  s.bossMeter.r1 = 5;
  const b = R.bossRate(s);
  assert.ok(b > a);
  s.player.perkOwned = ['greed']; s.player.perks = ['greed'];
  assert.ok(R.bossRate(s) < b);
});

test('奪った箱の中身と、振った音は 8 割当たる', () => {
  const rng = rngOf(5);
  const s = R.fresh(0);
  let hit = 0; const n = 5000; const types = {};
  for (let i = 0; i < n; i++) {
    const e = R.rollEnemy('r2', rng);
    const l = R.rollLoot(e, s.player, rng);
    types[l.type] = (types[l.type] || 0) + 1;
    const h = R.lootHint(l, rng);
    const truth = l.type === 'gear' ? (l.gear.slot === 'charm' ? 'glass' : 'metal') : l.type === 'item' ? 'wood' : l.type === 'money' ? 'rattle' : 'empty';
    if (h === truth) hit++;
  }
  assert.ok(Math.abs(hit / n - 0.8) < 0.03);
  for (const t of ['gear', 'item', 'money', 'empty']) assert.ok(types[t] > 0, t);
  const b = R.rollEnemy('r1', rng, { boss: true });
  for (let i = 0; i < 50; i++) assert.equal(R.rollLoot(b, s.player, rng).type, 'gear');
});

test('技は効き目と弱みの両方が効く', () => {
  const p = R.fresh(0).player;
  const base = R.derived(p);
  p.perkOwned = ['flurry']; p.perks = ['flurry'];
  const f = R.derived(p);
  assert.equal(f.combo, base.combo + 1);
  assert.ok(f.taken > base.taken);
  assert.equal(PERKS.length >= 8, true);
});

test('壊れた保存データでも読め、古い版のデータは新しく始める', () => {
  const now = 1000;
  assert.equal(R.normalize(null, now).player.lv, 1);
  assert.equal(R.normalize({ v: 1, money: 999 }, now).money, R.fresh(now).money);
  const s = R.normalize({ v: 2, money: 'x', road: 'r5', cleared: ['zz'], player: { lv: -3, stats: { str: 'a' }, gear: { weapon: { slot: 'weapon', base: 'nope', grade: 0 } }, perks: ['rip'], perkOwned: [] }, shelf: [null] }, now);
  assert.equal(s.road, 'r1');
  assert.equal(s.player.lv, 1);
  assert.equal(s.player.gear.weapon.base, 'stick');
  assert.deepEqual(s.player.perks, []);
  assert.deepEqual(s.shelf, []);
});

test('1 歩ごとの出来事', () => {
  const s = R.fresh(0);
  const rng = rngOf(9);
  const kinds = {};
  for (let i = 0; i < 2000; i++) kinds[R.step(s, rng).type] = 1;
  for (const k of ['enemy', 'herb', 'quiet']) assert.ok(kinds[k], k);
  assert.ok(!kinds.coins, '歩いてもお金は出ない');
});
