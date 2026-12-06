// なぞ箱街道：数字と一覧。DOM も three も使わない。

// 街道。lv は出てくる相手のレベルの幅、mult は奪えるお金と品の倍率。
export const ROADS = [
  { id: 'r1', n: '荒れ寺の参道', lv: [1, 4], mult: 1, box: 'crate', sky: 0x1c1a26, ground: 0x3a3026, tree: 0x6a2418, flora: 'maple', boss: { n: '野武士の頭・荒鉄', arch: 'guard', lv: 6 } },
  { id: 'r2', n: '竹林の小径', lv: [5, 9], mult: 3, box: 'trunk', sky: 0x14201c, ground: 0x34362a, tree: 0x3a5a2e, flora: 'bamboo', boss: { n: '霞の忍び頭', arch: 'thief', lv: 11 } },
  { id: 'r3', n: '霧の山城', lv: [10, 15], mult: 8, box: 'chest', sky: 0x22262c, ground: 0x34302a, tree: 0x22302a, flora: 'pine', boss: { n: '大薙刀の僧兵・玄雲', arch: 'lancer', lv: 17 } },
  { id: 'r4', n: '紅葉谷', lv: [16, 22], mult: 20, box: 'iron', sky: 0x2a1614, ground: 0x4a3a2c, tree: 0x9a3418, flora: 'maple', boss: { n: '谷の赤鬼', arch: 'brute', lv: 24 } },
  { id: 'r5', n: '鬼の棲む峠', lv: [23, 30], mult: 50, box: 'royal', sky: 0x2a1012, ground: 0x3a2a26, tree: 0x2a2020, flora: 'dead', boss: { n: '峠の大将・黒具足', arch: 'knight', lv: 32 } },
  { id: 'r6', n: '落ちた城下', lv: [32, 38], mult: 120, box: 'star', sky: 0x0c0c18, ground: 0x24222c, tree: 0x1e1a30, flora: 'dead', boss: { n: '亡霊の城主', arch: 'shadow', lv: 40 } },
];

// 相手の型。hp・atk・def は倍率、hits は 1 回の番の攻撃回数の上乗せ、wp は持つ武器、look は見た目。
export const ARCH = {
  peddler: { n: '足軽', hp: 0.85, atk: 0.75, def: 0.8, hits: 0, wp: 'spear', gold: 1.6, loot: 1.25, body: 0x4a3a2a, cloth: 0x2a221a, hat: 'jingasa', look: { armor: 'light', lacquer: 0x2a1a14, lace: 0x5a4a2a } },
  thief: { n: '忍び', hp: 0.8, atk: 0.95, def: 0.7, hits: 1, wp: 'dagger', gold: 1.1, loot: 1, body: 0x1e1e26, cloth: 0x16161c, hat: 'hood', look: {} },
  guard: { n: '野武士', hp: 1.3, atk: 1.05, def: 1.1, hits: 0, wp: 'saber', gold: 1, loot: 1, body: 0x5a3a2a, cloth: 0x2a2018, hat: 'band', look: { armor: 'light', lacquer: 0x3a2418, lace: 0x8a6a3a, sheath: true } },
  lancer: { n: '僧兵', hp: 1, atk: 1.1, def: 0.95, hits: 0, wp: 'spear', gold: 1, loot: 1.05, body: 0xe2dccf, cloth: 0x2a2a30, hat: 'monk', look: { armor: 'light', lacquer: 0x1a1a1e, lace: 0xe8e0d0 } },
  hunter: { n: '浪人', hp: 1, atk: 1, def: 1, hits: 0, wp: 'saber', gold: 1.2, loot: 1.15, body: 0x3a4a5a, cloth: 0x22262e, hat: 'kasa', look: { sheath: true } },
  brute: { n: '赤鬼', hp: 1.45, atk: 1.2, def: 0.9, hits: 0, wp: 'club', gold: 0.9, loot: 1, body: 0xb8382a, cloth: 0xb8382a, hat: 'oni', monster: true, look: { skin: 0xb8382a, bare: true, bulk: 1.3, loin: 0xc8a040, eye: 0xffd040 } },
  knight: { n: '鎧武者', hp: 1.25, atk: 1.05, def: 1.45, hits: 0, wp: 'great', gold: 1, loot: 1.1, body: 0x2a2026, cloth: 0x1a1418, hat: 'kabuto', look: { armor: 'full', lacquer: 0x1c1a1e, lace: 0xa02a20 } },
  shadow: { n: '亡霊武者', hp: 1.2, atk: 1.25, def: 1.1, hits: 1, wp: 'great', gold: 1.5, loot: 1.4, body: 0x2a2a40, cloth: 0x1a1a2a, hat: 'kabuto', monster: true, look: { armor: 'full', lacquer: 0x2a2a44, lace: 0x6a5aff, ghost: true, skin: 0x8a90b8, eye: 0x9a8aff, mask: 0x1a1a2a } },
  tengu: { n: '天狗', hp: 0.95, atk: 1.15, def: 0.9, hits: 1, wp: 'spear', gold: 1.3, loot: 1.2, body: 0xe8e2d6, cloth: 0x2a2a2e, hat: 'tengu', monster: true, look: { wings: true, lace: 0xc8a040 } },
};
export const ROAD_ARCH = {
  r1: ['peddler', 'guard', 'thief', 'peddler'],
  r2: ['thief', 'peddler', 'hunter', 'guard'],
  r3: ['lancer', 'hunter', 'tengu', 'peddler'],
  r4: ['brute', 'tengu', 'hunter', 'lancer'],
  r5: ['knight', 'brute', 'tengu', 'lancer'],
  r6: ['shadow', 'knight', 'brute', 'tengu'],
};
export const FIRST_NAMES = ['権六', '弥助', '与一', '小太郎', '才蔵', '八兵衛', '甚内', '左近', '源太', '平次', '又七', '孫八', '藤吉', '勘助', '新三', '伊織'];

// 武器の型。atk は基準の力、combo は連撃の上限、bleed と stun は状態にする確率、ring は輪の当たりの広さの倍率。
export const WEAPONS = {
  stick: { n: '木刀', atk: 3, combo: 3, bleed: 0, stun: 0.04, ring: 1.05, price: 0 },
  dagger: { n: '短刀', atk: 4, combo: 4, bleed: 0.08, stun: 0, ring: 1.1, price: 1 },
  saber: { n: '打刀', atk: 6, combo: 3, bleed: 0.1, stun: 0, ring: 1, price: 1.2 },
  spear: { n: '槍', atk: 6, combo: 3, bleed: 0.25, stun: 0, ring: 0.95, price: 1.2 },
  club: { n: '金棒', atk: 7, combo: 3, bleed: 0, stun: 0.14, ring: 0.95, price: 1.1 },
  great: { n: '大太刀', atk: 10, combo: 2, bleed: 0.12, stun: 0.08, ring: 0.85, price: 1.5 },
};
// 防具。def と hp を足す、flee は逃げやすさの上乗せ。
export const ARMORS = {
  cloth: { n: '忍び装束', def: 2, hp: 4, flee: 0.08, price: 0.8 },
  leather: { n: '革の胴', def: 4, hp: 8, flee: 0, price: 1 },
  chain: { n: '鎖かたびら', def: 6, hp: 12, flee: -0.04, price: 1.3 },
  plate: { n: '当世具足', def: 9, hp: 16, flee: -0.1, price: 1.6 },
};
// お守り。fx の効き目が出来と街道で強くなる。
export const CHARMS = {
  cord: { n: '赤い組紐', fx: 'bleed', v: 0.08, txt: v => `出血させやすさ +${Math.round(v * 100)}%` },
  suzu: { n: '旅の鈴', fx: 'flee', v: 0.12, txt: v => `逃げやすさ +${Math.round(v * 100)}%` },
  oldkey: { n: '古い勾玉', fx: 'luck', v: 0.1, txt: v => `良い出来の出やすさ +${Math.round(v * 100)}%` },
  eye: { n: '目玉のお守り', fx: 'ring', v: 0.1, txt: v => `輪の当たり +${Math.round(v * 100)}%` },
  fang: { n: '獣の牙', fx: 'atk', v: 0.08, txt: v => `攻撃 +${Math.round(v * 100)}%` },
  shell: { n: '護符', fx: 'guard', v: 0.12, txt: v => `防ぐときの受け +${Math.round(v * 100)}%` },
};

// 技（パーク）。3 枠まで。良い所と悪い所がある。
export const PERKS = [
  { id: 'rip', n: '切り裂き', good: '出血させやすさ +20%', bad: '輪の当たり -10%', mod: { bleed: 0.2, ring: -0.1 } },
  { id: 'wall', n: '鉄壁', good: '守り +30%', bad: '先手を取りにくい', mod: { defP: 0.3, init: -0.25 } },
  { id: 'flurry', n: '連打', good: '連撃 +1', bad: '受けるダメージ +15%', mod: { combo: 1, taken: 0.15 } },
  { id: 'swift', n: '早足', good: '逃げやすさ +30%・先手を取りやすい', bad: '攻撃 -10%', mod: { flee: 0.3, init: 0.2, atkP: -0.1 } },
  { id: 'eye', n: '目利き', good: '良い出来の出やすさ +30%', bad: '奪うお金 -20%', mod: { luck: 0.3, gold: -0.2 } },
  { id: 'read', n: '見切り上手', good: '見切りの幅 2 倍', bad: '攻撃 -10%', mod: { just: 1, atkP: -0.1 } },
  { id: 'grit', n: '不屈', good: '一度だけ体力 1 で踏みとどまる', bad: '宿代 2 倍', mod: { grit: 1, inn: 1 } },
  { id: 'greed', n: '荒稼ぎ', good: '奪うお金 +50%', bad: '頭目に出会いにくい', mod: { gold: 0.5, boss: -0.4 } },
  { id: 'crush', n: '骨砕き', good: '気絶させやすさ +15%', bad: '連撃 -1', mod: { stun: 0.15, combo: -1 } },
];

export const GRADES = [
  { id: 0, n: '並', m: 1, p: 70 },
  { id: 1, n: '上物', m: 1.35, p: 22 },
  { id: 2, n: '逸品', m: 1.8, p: 6.5 },
  { id: 3, n: '至宝', m: 2.6, p: 1.5 },
];
// 鍛冶の段。m は成功の倍率、p は失敗（傷）の確率。
export const FORGE = [
  { n: '研ぐ', m: 1.12, p: 0.08 },
  { n: '鍛える', m: 1.12, p: 0.16 },
  { n: '打ち直す', m: 1.15, p: 0.28 },
  { n: '名工の仕上げ', m: 1.2, p: 0.45 },
];
export const SCAR_MULT = 0.75;

export const START = { vit: 3, str: 3, def: 3, tec: 3, luk: 2, money: 120 };
export const POINTS_PER_LV = 3;
export const STAT_NAMES = { vit: '体力', str: '力', def: '守り', tec: '技', luk: '運' };
export const STAT_TXT = {
  vit: '最大体力が増える', str: '攻撃が強くなる', def: '受けるダメージが減る', tec: '輪と見切りの当たりが広がる・先手を取りやすい', luk: '良い出来と、奪うお金が増える',
};
export const HERBS = {
  salve: { n: '傷薬', txt: '体力を 40% 回復', price: 25 },
  styptic: { n: '止血剤', txt: '出血を止める', price: 18 },
};
export const SHELF = { start: 4, max: 12, cost: n => Math.round(300 * Math.pow(2.2, n - 4)) };
export const SHELF_RATE = 0.0006; // 戦利品棚：飾った品は毎秒、評価額のこの割合を稼ぐ（ほんの少し）
export const OFFLINE_MAX = 8 * 3600;
export const BLEED_RATE = 0.05; // 出血は自分の番の終わりに最大体力のこの割合だけ減る
export const BOSS_START = 0.04, BOSS_STEP = 0.05; // 頭目の出る確率の始めと、出会うたびの上乗せ
export const ENCOUNTER = 0.62; // 1 歩で誰かに出会う確率
