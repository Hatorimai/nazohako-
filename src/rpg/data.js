// なぞ箱街道：数字と一覧。DOM も three も使わない。

// 街道。lv は出てくる相手のレベルの幅、mult は奪えるお金と品の倍率。
export const ROADS = [
  { id: 'r1', n: '町はずれの街道', lv: [1, 4], mult: 1, box: 'crate', sky: 0x1a2236, ground: 0x3a3226, tree: 0x1e3a2a, boss: { n: '箱荒らしのドン', arch: 'guard', lv: 6 } },
  { id: 'r2', n: '港へ下る道', lv: [5, 9], mult: 3, box: 'trunk', sky: 0x16283a, ground: 0x3c3a34, tree: 0x1c3434, boss: { n: '鉤爪のミレ', arch: 'thief', lv: 11 } },
  { id: 'r3', n: '霧の峠', lv: [10, 15], mult: 8, box: 'chest', sky: 0x262a30, ground: 0x34302a, tree: 0x22302a, boss: { n: '三日月の槍', arch: 'lancer', lv: 17 } },
  { id: 'r4', n: '沈み船の浜', lv: [16, 22], mult: 20, box: 'iron', sky: 0x10202c, ground: 0x4a4436, tree: 0x1a2c2c, boss: { n: '沈め屋ガルド', arch: 'brute', lv: 24 } },
  { id: 'r5', n: '廃都の参道', lv: [23, 30], mult: 50, box: 'royal', sky: 0x241a2a, ground: 0x3a3030, tree: 0x2a2430, boss: { n: '廃都の番人オルム', arch: 'knight', lv: 32 } },
  { id: 'r6', n: '影の蔵', lv: [32, 38], mult: 120, box: 'star', sky: 0x0c0c18, ground: 0x24222c, tree: 0x16162a, boss: { n: '影の蔵主', arch: 'shadow', lv: 40 } },
];

// 相手の型。hp・atk・def は倍率、hits は 1 回の番の攻撃回数の上乗せ、wp は持つ武器。
export const ARCH = {
  peddler: { n: '行商人', hp: 0.85, atk: 0.75, def: 0.8, hits: 0, wp: 'club', gold: 1.6, loot: 1.25, body: 0x8a6a3a, cloth: 0x5a4a2a, hat: 'wide' },
  thief: { n: 'こそ泥', hp: 0.8, atk: 0.95, def: 0.7, hits: 1, wp: 'dagger', gold: 1.1, loot: 1, body: 0x3a3a44, cloth: 0x22222a, hat: 'hood' },
  guard: { n: '用心棒', hp: 1.3, atk: 1.05, def: 1.1, hits: 0, wp: 'club', gold: 1, loot: 1, body: 0x6a3a2a, cloth: 0x3a2a20, hat: 'band' },
  lancer: { n: '槍の旅人', hp: 1, atk: 1.1, def: 0.95, hits: 0, wp: 'spear', gold: 1, loot: 1.05, body: 0x2a4a5a, cloth: 0x1a3040, hat: 'straw' },
  hunter: { n: '古物ハンター', hp: 1, atk: 1, def: 1, hits: 0, wp: 'saber', gold: 1.2, loot: 1.15, body: 0x4a5a2a, cloth: 0x2a3418, hat: 'cap' },
  brute: { n: '荒くれ', hp: 1.45, atk: 1.2, def: 0.9, hits: 0, wp: 'great', gold: 0.9, loot: 1, body: 0x6a2a24, cloth: 0x2a1410, hat: 'none' },
  knight: { n: '鎧の番兵', hp: 1.25, atk: 1.05, def: 1.45, hits: 0, wp: 'saber', gold: 1, loot: 1.1, body: 0x8a8e96, cloth: 0x3a3e46, hat: 'helm' },
  shadow: { n: '影', hp: 1.2, atk: 1.25, def: 1.1, hits: 1, wp: 'great', gold: 1.5, loot: 1.4, body: 0x1a1a2a, cloth: 0x0a0a14, hat: 'hood' },
};
export const ROAD_ARCH = {
  r1: ['peddler', 'thief', 'guard', 'peddler'],
  r2: ['thief', 'peddler', 'lancer', 'guard'],
  r3: ['lancer', 'hunter', 'guard', 'thief'],
  r4: ['brute', 'hunter', 'thief', 'lancer'],
  r5: ['knight', 'hunter', 'brute', 'lancer'],
  r6: ['shadow', 'knight', 'brute', 'hunter'],
};
export const FIRST_NAMES = ['ゴロ', 'サヨ', 'タツ', 'ミツ', 'ヤス', 'ハル', 'キヨ', 'ロク', 'ナギ', 'トメ', 'ジン', 'ウメ', 'カイ', 'スズ', 'ゲン', 'リン'];

// 武器の型。atk は基準の力、combo は連撃の上限、bleed と stun は状態にする確率、ring は輪の当たりの広さの倍率。
export const WEAPONS = {
  stick: { n: '木の棒', atk: 3, combo: 3, bleed: 0, stun: 0.04, ring: 1.05, price: 0 },
  dagger: { n: '短剣', atk: 4, combo: 4, bleed: 0.08, stun: 0, ring: 1.1, price: 1 },
  saber: { n: '曲刀', atk: 6, combo: 3, bleed: 0.1, stun: 0, ring: 1, price: 1.2 },
  spear: { n: '槍', atk: 6, combo: 3, bleed: 0.25, stun: 0, ring: 0.95, price: 1.2 },
  club: { n: 'こん棒', atk: 7, combo: 3, bleed: 0, stun: 0.14, ring: 0.95, price: 1.1 },
  great: { n: '大太刀', atk: 10, combo: 2, bleed: 0.12, stun: 0.08, ring: 0.85, price: 1.5 },
};
// 防具。def と hp を足す、flee は逃げやすさの上乗せ。
export const ARMORS = {
  cloth: { n: '旅装束', def: 2, hp: 4, flee: 0.08, price: 0.8 },
  leather: { n: '革の胴着', def: 4, hp: 8, flee: 0, price: 1 },
  chain: { n: '鎖かたびら', def: 6, hp: 12, flee: -0.04, price: 1.3 },
  plate: { n: '鉄の胸当て', def: 9, hp: 16, flee: -0.1, price: 1.6 },
};
// お守り。fx の効き目が出来と街道で強くなる。
export const CHARMS = {
  cord: { n: '赤い組紐', fx: 'bleed', v: 0.08, txt: v => `出血させやすさ +${Math.round(v * 100)}%` },
  suzu: { n: '旅の鈴', fx: 'flee', v: 0.12, txt: v => `逃げやすさ +${Math.round(v * 100)}%` },
  oldkey: { n: '錆びた鍵', fx: 'luck', v: 0.1, txt: v => `良い出来の出やすさ +${Math.round(v * 100)}%` },
  eye: { n: '目玉のお守り', fx: 'ring', v: 0.1, txt: v => `輪の当たり +${Math.round(v * 100)}%` },
  fang: { n: '獣の牙', fx: 'atk', v: 0.08, txt: v => `攻撃 +${Math.round(v * 100)}%` },
  shell: { n: '巻き貝', fx: 'guard', v: 0.12, txt: v => `防ぐときの受け +${Math.round(v * 100)}%` },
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
