// なぞ箱街道：計算（純粋なロジック）。DOM・three・localStorage に触れない。
import {
  ROADS, ARCH, ROAD_ARCH, FIRST_NAMES, WEAPONS, ARMORS, CHARMS, PERKS, GRADES, FORGE, SCAR_MULT,
  START, POINTS_PER_LV, SHELF, SHELF_RATE, OFFLINE_MAX, BLEED_RATE, BOSS_START, BOSS_STEP, ENCOUNTER, HERBS,
} from './data.js';
import { KINDS } from '../data.js';

export { fmt } from '../logic.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pickW = (list, w, rng) => { let t = 0; for (const x of list) t += w(x); let r = rng() * t; for (const x of list) { r -= w(x); if (r < 0) return x; } return list[list.length - 1]; };
const pickOne = (list, rng) => list[Math.floor(rng() * list.length) % list.length];
let seq = 0;
const uid = rng => Date.now().toString(36) + (seq++).toString(36) + Math.floor(rng() * 1e6).toString(36);
export const roadOf = id => ROADS.find(r => r.id === id) || ROADS[0];
export const roadIndex = id => Math.max(0, ROADS.findIndex(r => r.id === id));

// ---------- 技の効き目を合計 ----------
export function mods(p) {
  const m = { bleed: 0, ring: 0, defP: 0, init: 0, combo: 0, taken: 0, flee: 0, atkP: 0, luck: 0, gold: 0, just: 0, grit: 0, inn: 0, boss: 0, stun: 0, guard: 0 };
  for (const id of p.perks || []) { const k = PERKS.find(x => x.id === id); if (k) for (const [a, v] of Object.entries(k.mod)) m[a] += v; }
  const c = p.gear && p.gear.charm;
  if (c) { const fx = CHARMS[c.base].fx; m[fx === 'atk' ? 'atkP' : fx] += charmValue(c); }
  return m;
}

// ---------- 装備 ----------
const tierMult = t => 1 + t * 0.85 + t * t * 0.08;
export function forgeMult(g) { let m = 1; for (let i = 0; i < (g.forge || 0); i++) m *= FORGE[i].m; return g.scar ? m * SCAR_MULT : m; }
export const weaponAtk = g => Math.round(WEAPONS[g.base].atk * tierMult(g.tier) * GRADES[g.grade].m * forgeMult(g));
export const armorDef = g => Math.round(ARMORS[g.base].def * tierMult(g.tier) * GRADES[g.grade].m * forgeMult(g));
export const armorHp = g => Math.round(ARMORS[g.base].hp * tierMult(g.tier) * GRADES[g.grade].m * forgeMult(g));
export const charmValue = g => Math.round(CHARMS[g.base].v * (1 + g.tier * 0.25) * GRADES[g.grade].m * forgeMult(g) * 100) / 100;
export function gearName(g) {
  const b = g.slot === 'weapon' ? WEAPONS[g.base] : g.slot === 'armor' ? ARMORS[g.base] : CHARMS[g.base];
  return b.n + (g.forge ? ` +${g.forge}` : '');
}
export function gearText(g) {
  if (g.slot === 'weapon') { const w = WEAPONS[g.base]; return `攻撃 ${weaponAtk(g)}・連撃 ${w.combo}${w.bleed ? `・出血 ${Math.round(w.bleed * 100)}%` : ''}${w.stun ? `・気絶 ${Math.round(w.stun * 100)}%` : ''}`; }
  if (g.slot === 'armor') return `守り ${armorDef(g)}・体力 +${armorHp(g)}`;
  return CHARMS[g.base].txt(charmValue(g));
}
export function gearValue(g) {
  const base = g.slot === 'weapon' ? weaponAtk(g) * 6 : g.slot === 'armor' ? armorDef(g) * 7 + armorHp(g) * 2 : Math.round(charmValue(g) * 600);
  return Math.max(1, Math.round(base * (1 + g.tier * 0.6)));
}
export const forgeCost = g => Math.max(5, Math.round(gearValue(g) * 0.25));
export const canForge = g => !g.scar && (g.forge || 0) < FORGE.length;
export function tryForge(g, rng) {
  if (!canForge(g)) return { ok: false, done: false, gear: g };
  const step = FORGE[g.forge || 0];
  if (rng() < step.p) return { ok: false, done: true, gear: { ...g, scar: true } };
  return { ok: true, done: true, gear: { ...g, forge: (g.forge || 0) + 1 } };
}
export function rollGrade(luck, rng) {
  return pickW(GRADES, g => g.p * Math.pow(1 + luck, g.id * 1.4), rng).id;
}
export function rollGear(tier, luck, rng, slot) {
  slot = slot || pickW(['weapon', 'armor', 'charm'], s => (s === 'weapon' ? 4 : s === 'armor' ? 3.5 : 2.5), rng);
  const pool = slot === 'weapon' ? Object.keys(WEAPONS).filter(k => k !== 'stick') : slot === 'armor' ? Object.keys(ARMORS) : Object.keys(CHARMS);
  return { uid: uid(rng), slot, base: pickOne(pool, rng), grade: rollGrade(luck, rng), tier, forge: 0, scar: false, seed: Math.floor(rng() * 1e9) };
}

// ---------- 主人公 ----------
export function freshPlayer() {
  return {
    lv: 1, xp: 0, pts: 0, stats: { vit: START.vit, str: START.str, def: START.def, tec: START.tec, luk: START.luk },
    hp: null, bleed: false, perks: [], perkOwned: [], gritUsed: false,
    gear: {
      weapon: { uid: 'w0', slot: 'weapon', base: 'stick', grade: 0, tier: 0, forge: 0, scar: false, seed: 1 },
      armor: { uid: 'a0', slot: 'armor', base: 'cloth', grade: 0, tier: 0, forge: 0, scar: false, seed: 2 },
      charm: null,
    },
  };
}
export function derived(p) {
  const m = mods(p), s = p.stats;
  const w = p.gear.weapon, a = p.gear.armor;
  const W = WEAPONS[w ? w.base : 'stick'];
  const maxHp = 30 + s.vit * 7 + p.lv * 3 + (a ? armorHp(a) : 0);
  const atk = Math.max(1, (s.str * 2.2 + (w ? weaponAtk(w) : 2)) * (1 + m.atkP));
  const def = (s.def * 1.6 + (a ? armorDef(a) : 0)) * (1 + m.defP);
  const ring = clamp((0.16 + s.tec * 0.008) * W.ring * (1 + m.ring), 0.07, 0.45); // 輪の当たりの幅（0〜1 の割合）
  const guardMs = 330 + s.tec * 10; // 防御を受け付ける時間
  const justMs = (70 + s.tec * 3) * (1 + m.just); // 見切りになる最後の時間
  const combo = clamp(W.combo + m.combo, 1, 6);
  const flee = clamp(0.35 + s.tec * 0.012 + (a ? ARMORS[a.base].flee : 0) + m.flee, 0.05, 0.95);
  const init = clamp(0.55 + s.tec * 0.012 + m.init, 0.1, 0.95);
  return { maxHp, atk, def, ring, guardMs, justMs, combo, flee, init, bleed: W.bleed + m.bleed, stun: W.stun + m.stun, luck: s.luk * 0.03 + m.luck, gold: 1 + s.luk * 0.02 + m.gold, taken: 1 + m.taken, guard: m.guard, grit: m.grit > 0, inn: 1 + m.inn, boss: m.boss };
}
export const xpNeed = lv => Math.round(18 * Math.pow(lv, 1.55));
export const trainCost = lv => Math.round(40 * Math.pow(1.38, lv));
export const innCost = p => Math.round((8 + p.lv * 4) * derived(p).inn);
export const perkCost = n => Math.round(250 * Math.pow(2.4, n));
export const perkUnlockLv = n => 3 + n * 4; // n 個目の技を覚えられるレベル

// 経験を足す。上がったレベルの数を返す（上がると全快）。
export function gainXp(p, xp) {
  p.xp += xp;
  let ups = 0;
  while (p.xp >= xpNeed(p.lv)) { p.xp -= xpNeed(p.lv); p.lv++; p.pts += POINTS_PER_LV; ups++; }
  if (ups) { p.hp = derived(p).maxHp; p.bleed = false; }
  return ups;
}
export function assign(p, stat) { if (p.pts <= 0 || !(stat in p.stats)) return false; p.stats[stat]++; p.pts--; return true; }

// ---------- 相手 ----------
export function enemyStats(arch, lv, boss) {
  const A = ARCH[arch];
  const b = boss ? { hp: 2.1, atk: 1.15, def: 1.1 } : { hp: 1, atk: 1, def: 1 };
  return {
    maxHp: Math.round((24 + lv * 10) * A.hp * b.hp),
    atk: (8 + lv * 2.6) * A.atk * b.atk,
    def: (1 + lv * 1.6) * A.def * b.def,
    hits: 1 + (lv >= 7 ? 1 : 0) + (lv >= 22 ? 1 : 0) + A.hits + (boss && lv >= 10 ? 1 : 0),
  };
}
export function rollEnemy(road, rng, opts = {}) {
  const R = roadOf(road);
  const boss = !!opts.boss;
  const arch = boss ? R.boss.arch : pickOne(ROAD_ARCH[R.id], rng);
  const lv = boss ? R.boss.lv : R.lv[0] + Math.floor(rng() * (R.lv[1] - R.lv[0] + 1));
  const st = enemyStats(arch, lv, boss);
  const A = ARCH[arch];
  const size = boss ? 'L' : pickW(['S', 'M', 'L'], s => (s === 'M' ? 5 : s === 'S' ? 3 : 1.5), rng);
  const gold = Math.round((8 + lv * 7) * R.mult ** 0.5 * A.gold * (boss ? 4 : 1) * (0.8 + rng() * 0.4));
  return {
    id: uid(rng), road: R.id, arch, lv, boss, name: boss ? R.boss.n : `${A.n}の${pickOne(FIRST_NAMES, rng)}`,
    hp: st.maxHp, ...st, bleed: false, stun: false, gold, box: { look: R.box, size, seed: Math.floor(rng() * 1e9) },
    hint: null, seed: Math.floor(rng() * 1e9),
  };
}

// ---------- 戦い ----------
// q: 'perfect' | 'good' | 'miss'、combo: 何発目か（0 始まり）
export function playerHit(p, e, q, combo, rng) {
  if (q === 'miss') return { dmg: 0, miss: true };
  const d = derived(p);
  const mult = (q === 'perfect' ? 1.35 : 1) * (1 + combo * 0.1);
  const raw = d.atk * mult * (0.9 + rng() * 0.2) - e.def * 0.5;
  const dmg = Math.max(1, Math.round(raw));
  const bleed = !e.bleed && rng() < d.bleed;
  const stun = !e.stun && rng() < d.stun * (q === 'perfect' ? 1.5 : 1);
  e.hp = Math.max(0, e.hp - dmg);
  if (bleed) e.bleed = true;
  if (stun) e.stun = true;
  return { dmg, crit: q === 'perfect', bleed, stun };
}
// g: 'just' | 'guard' | 'miss'
export function enemyHit(p, e, g, rng) {
  const d = derived(p);
  const raw = (e.atk * (0.9 + rng() * 0.2) - d.def * 0.5) * d.taken;
  let dmg = Math.max(1, Math.round(raw));
  if (g === 'guard') dmg = Math.max(1, Math.round(dmg * (0.4 - d.guard * 0.5)));
  if (g === 'just') dmg = Math.max(0, Math.round(dmg * 0.1));
  const bleed = g === 'miss' && !p.bleed && rng() < (e.arch === 'lancer' || e.arch === 'thief' ? 0.12 : 0.05);
  p.hp = Math.max(0, p.hp - dmg);
  let grit = false;
  if (p.hp <= 0 && d.grit && !p.gritUsed) { p.hp = 1; p.gritUsed = true; grit = true; }
  if (bleed) p.bleed = true;
  return { dmg, bleed, grit };
}
export const bleedDmg = maxHp => Math.max(1, Math.round(maxHp * BLEED_RATE));
export const fleeChance = (p, e) => clamp(derived(p).flee - (e.boss ? 0.25 : 0) - Math.max(0, e.lv - p.lv) * 0.02, 0.05, 0.95);
export function winRewards(p, e, rng) {
  const d = derived(p);
  const xp = Math.round((6 + e.lv * 5) * (e.boss ? 4 : 1) * Math.pow(1.04, Math.max(0, e.lv - p.lv)));
  return { xp, gold: Math.round(e.gold * d.gold) };
}

// ---------- 奪った箱の中身 ----------
// 'gear' 装備 / 'item' 換金品（図鑑と棚） / 'money' / 'empty'
export function rollLoot(e, p, rng) {
  const R = roadOf(e.road), tier = roadIndex(R.id);
  const d = derived(p);
  const r = rng();
  const sizeM = { S: 0.75, M: 1, L: 1.45 }[e.box.size];
  if (r < (e.boss ? 0 : 0.06)) return { type: 'empty' };
  if (r < 0.58 || e.boss) {
    const g = rollGear(tier, d.luck + (e.boss ? 0.5 : 0) + (e.box.size === 'L' ? 0.15 : 0), rng);
    return { type: 'gear', gear: g };
  }
  if (r < 0.9) {
    const kind = pickW(KINDS, k => k.w * Math.pow(1 + tier * 0.3, Math.log10(k.base / 40)), rng);
    const grade = rollGrade(d.luck, rng);
    const v0 = Math.max(1, Math.round(kind.base * R.mult * sizeM * [1, 1.9, 4.5, 14][grade] * ARCH[e.arch].loot * (0.85 + rng() * 0.3) * 0.5));
    return { type: 'item', item: { uid: uid(rng), kind: kind.id, grade, size: e.box.size, market: R.id, v0, repairs: 0, scar: false, dirt: 0.55 + rng() * 0.4, tint: Math.floor(rng() * 4), seed: Math.floor(rng() * 1e9) } };
  }
  return { type: 'money', value: Math.round(e.gold * 1.5 * sizeM) };
}
// 箱を振った音（8 割当たる）
const SOUNDS = ['metal', 'glass', 'wood', 'rattle', 'empty'];
export function lootHint(loot, rng) {
  let truth = 'empty';
  if (loot.type === 'gear') truth = loot.gear.slot === 'charm' ? 'glass' : 'metal';
  else if (loot.type === 'item') truth = 'wood';
  else if (loot.type === 'money') truth = 'rattle';
  return rng() < 0.8 ? truth : SOUNDS.filter(s => s !== truth)[Math.floor(rng() * 4)];
}
export const HINT_TEXT = {
  metal: '重い金物がぶつかる音（武器か防具かも）',
  glass: '小さく澄んだ音（お守りかも）',
  wood: 'こもった音（何かの品かも）',
  rattle: 'ジャラジャラ鳴る（お金かも）',
  empty: '軽い。ほとんど音がしない',
};

// ---------- 街道を歩く ----------
export function step(state, rng) {
  const p = state.player, d = derived(p);
  const road = state.road;
  const rate = bossRate(state);
  if (rng() < ENCOUNTER) {
    const boss = rng() < rate;
    return { type: 'enemy', enemy: rollEnemy(road, rng, { boss }) };
  }
  const r = rng();
  if (r < 0.35) return { type: 'coins', value: Math.round((3 + roadOf(road).lv[0] * 3) * roadOf(road).mult ** 0.5 * d.gold * (0.6 + rng() * 0.8)) };
  if (r < 0.45) return { type: 'herb', herb: rng() < 0.6 ? 'salve' : 'styptic' };
  return { type: 'quiet' };
}
export function bossRate(state) {
  const d = derived(state.player);
  const k = state.bossMeter[state.road] || 0;
  return clamp((BOSS_START + k * BOSS_STEP) * (1 + d.boss), 0, 1);
}

// ---------- 棚（戦利品） ----------
import { itemValue } from '../logic.js';
export { itemValue };
export const shelfIncome = s => s.shelf.reduce((a, it) => a + itemValue(it) * SHELF_RATE, 0);
export const shelfCost = s => (s.slots >= SHELF.max ? null : SHELF.cost(s.slots));
export function offlineGain(s, now) { const dt = Math.min(OFFLINE_MAX, Math.max(0, (now - s.time) / 1000)); return { dt, gain: shelfIncome(s) * dt }; }
export function itemSell(it) { return itemValue(it); }

// ---------- 保存 ----------
export function fresh(now = Date.now()) {
  const player = freshPlayer();
  player.hp = derived(player).maxHp;
  return {
    v: 2, money: START.money, player, road: 'r1', cleared: [], bossMeter: {}, bag: [], herbs: { salve: 2, styptic: 1 },
    shelf: [], slots: SHELF.start, book: {}, foes: {}, wins: 0, losses: 0, steps: 0, best: START.money, time: now, opened: 0,
  };
}
const num = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
function okGear(g, slot) {
  if (!g || typeof g !== 'object') return false;
  const table = { weapon: WEAPONS, armor: ARMORS, charm: CHARMS }[g.slot];
  return !!table && !!table[g.base] && (!slot || g.slot === slot) && !!GRADES[g.grade];
}
export function normalize(raw, now = Date.now()) {
  const f = fresh(now);
  if (!raw || typeof raw !== 'object' || raw.v !== 2) return f;
  const s = { ...f };
  for (const k of ['money', 'wins', 'losses', 'steps', 'best', 'time', 'opened']) s[k] = Math.max(0, num(raw[k], f[k]));
  if (s.time > now) s.time = now;
  s.road = roadOf(raw.road).id;
  s.cleared = Array.isArray(raw.cleared) ? raw.cleared.filter(id => ROADS.some(r => r.id === id)) : [];
  if (!unlockedRoads(s).some(r => r.id === s.road)) s.road = 'r1';
  s.bossMeter = raw.bossMeter && typeof raw.bossMeter === 'object' ? raw.bossMeter : {};
  s.book = raw.book && typeof raw.book === 'object' ? raw.book : {};
  s.foes = raw.foes && typeof raw.foes === 'object' ? raw.foes : {};
  s.herbs = { salve: Math.max(0, num(raw.herbs?.salve, 0)), styptic: Math.max(0, num(raw.herbs?.styptic, 0)) };
  s.slots = clamp(Math.floor(num(raw.slots, f.slots)), SHELF.start, SHELF.max);
  const okItem = it => it && KINDS.some(k => k.id === it.kind) && num(it.v0, 0) > 0 && it.grade >= 0 && it.grade <= 3;
  s.shelf = Array.isArray(raw.shelf) ? raw.shelf.filter(okItem).slice(0, s.slots) : [];
  s.bag = Array.isArray(raw.bag) ? raw.bag.filter(x => okGear(x) || okItem(x)).slice(0, 60) : [];
  const rp = raw.player || {};
  const p = freshPlayer();
  p.lv = Math.max(1, Math.floor(num(rp.lv, 1)));
  p.xp = Math.max(0, num(rp.xp, 0));
  p.pts = Math.max(0, Math.floor(num(rp.pts, 0)));
  for (const k of Object.keys(p.stats)) p.stats[k] = Math.max(1, Math.floor(num(rp.stats?.[k], p.stats[k])));
  p.perkOwned = Array.isArray(rp.perkOwned) ? rp.perkOwned.filter(id => PERKS.some(x => x.id === id)) : [];
  p.perks = Array.isArray(rp.perks) ? rp.perks.filter(id => p.perkOwned.includes(id)).slice(0, 3) : [];
  for (const slot of ['weapon', 'armor', 'charm']) { const g = rp.gear?.[slot]; if (okGear(g, slot)) p.gear[slot] = g; else if (slot === 'charm') p.gear.charm = null; }
  p.bleed = !!rp.bleed;
  const mx = derived(p).maxHp;
  p.hp = clamp(num(rp.hp, mx), 1, mx);
  s.player = p;
  return s;
}
export const unlockedRoads = s => ROADS.filter((r, i) => i === 0 || s.cleared.includes(ROADS[i - 1].id));
