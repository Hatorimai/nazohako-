// ゲームの数字と品の一覧。DOM も three も使わない。

// 品の種類（4 系統 × 6 = 24 種）。base は蚤の市での並の値段、w は出やすさ、snd は振ったときの音。
export const CATS = [
  { id: 'tool', n: '道具', snd: 'metal', color: '#c9a25a' },
  { id: 'vessel', n: '器', snd: 'glass', color: '#8fd0e8' },
  { id: 'play', n: '遊び', snd: 'wood', color: '#d79a6a' },
  { id: 'gem', n: '宝', snd: 'metal', color: '#f0d36a' },
];

export const KINDS = [
  { id: 'compass', cat: 'tool', n: '方位磁針', base: 60, w: 10 },
  { id: 'key', cat: 'tool', n: '真鍮の鍵', base: 45, w: 12 },
  { id: 'hourglass', cat: 'tool', n: '砂時計', base: 90, w: 8 },
  { id: 'scope', cat: 'tool', n: '望遠鏡', base: 160, w: 5 },
  { id: 'watch', cat: 'tool', n: '懐中時計', base: 220, w: 4 },
  { id: 'candle', cat: 'tool', n: '燭台', base: 120, w: 6 },
  { id: 'cup', cat: 'vessel', n: 'ティーカップ', base: 50, w: 12 },
  { id: 'bottle', cat: 'vessel', n: 'ガラスの瓶', base: 40, w: 12 },
  { id: 'perfume', cat: 'vessel', n: '香水瓶', base: 110, w: 7 },
  { id: 'lamp', cat: 'vessel', n: 'オイルランプ', base: 150, w: 5 },
  { id: 'bell', cat: 'vessel', n: '呼び鈴', base: 70, w: 9 },
  { id: 'shipbottle', cat: 'vessel', n: '瓶の中の船', base: 380, w: 2.5 },
  { id: 'dice', cat: 'play', n: '骨のさいころ', base: 35, w: 13 },
  { id: 'bird', cat: 'play', n: '木彫りの鳥', base: 80, w: 9 },
  { id: 'king', cat: 'play', n: '王の駒', base: 95, w: 8 },
  { id: 'scroll', cat: 'play', n: '巻いた古地図', base: 140, w: 6 },
  { id: 'musicbox', cat: 'play', n: 'オルゴール', base: 260, w: 3.5 },
  { id: 'globe', cat: 'play', n: '地球儀', base: 330, w: 3 },
  { id: 'coins', cat: 'gem', n: '古い金貨', base: 130, w: 7 },
  { id: 'ring', cat: 'gem', n: '石の指輪', base: 240, w: 4 },
  { id: 'brooch', cat: 'gem', n: 'ブローチ', base: 300, w: 3 },
  { id: 'orb', cat: 'gem', n: '光る玉', base: 600, w: 1.6 },
  { id: 'crown', cat: 'gem', n: '小さな王冠', base: 1100, w: 0.9 },
  { id: 'star', cat: 'gem', n: '星のかけら', base: 2400, w: 0.4 },
];

// 出来（グレード）。p は出る重み、m は値段の倍率。
export const GRADES = [
  { id: 0, n: '並', m: 1, p: 70, glow: 0 },
  { id: 1, n: '上物', m: 1.9, p: 22, glow: 0.35 },
  { id: 2, n: '逸品', m: 4.5, p: 6.5, glow: 0.8 },
  { id: 3, n: '至宝', m: 14, p: 1.5, glow: 1.6 },
];

// 修理の段。m は成功したときの倍率、p は失敗（傷）の確率。
export const REPAIRS = [
  { n: '手入れ', m: 1.25, p: 0.08 },
  { n: '修復', m: 1.25, p: 0.16 },
  { n: '名工の仕上げ', m: 1.3, p: 0.28 },
  { n: '幻の仕上げ', m: 1.4, p: 0.45 },
];
export const SCAR_MULT = 0.55; // 傷が入ったときの倍率
export const REPAIR_FEE = 0.06; // 修理代は今の評価額のこの割合

// 箱の大きさ。size は中身の大きさと値段に効く。
export const SIZES = [
  { id: 'S', n: '小箱', m: 0.7, price: 0.75, scale: 0.8 },
  { id: 'M', n: '箱', m: 1, price: 1, scale: 1 },
  { id: 'L', n: '大箱', m: 1.5, price: 1.45, scale: 1.2 },
];

// 仕入れ先。unlock は今の店で開けた箱の数。mult は品の値段の倍率。
// luck は良い出来の出やすさ、rare は珍しい種類の出やすさ、empty は空箱の確率、junk はがらくたの確率。
export const MARKETS = [
  { id: 'flea', n: '町の蚤の市', unlock: 0, mult: 1, luck: 1, rare: 1, empty: 0.16, junk: 0.22, box: 'crate' },
  { id: 'harbor', n: '港の倉庫', unlock: 15, mult: 6, luck: 1.15, rare: 1.25, empty: 0.15, junk: 0.2, box: 'trunk' },
  { id: 'attic', n: '古い屋敷の屋根裏', unlock: 50, mult: 36, luck: 1.3, rare: 1.6, empty: 0.14, junk: 0.18, box: 'chest' },
  { id: 'wreck', n: '沈没船の引き上げ', unlock: 120, mult: 220, luck: 1.5, rare: 2.1, empty: 0.14, junk: 0.16, box: 'iron' },
  { id: 'vault', n: '王家の宝物庫跡', unlock: 250, mult: 1400, luck: 1.75, rare: 2.8, empty: 0.13, junk: 0.14, box: 'royal' },
  { id: 'desert', n: '星の降る砂漠', unlock: 450, mult: 9000, luck: 2.1, rare: 3.8, empty: 0.12, junk: 0.12, box: 'star' },
];

// 箱の見た目（three 側で使う色）。
export const BOX_LOOKS = {
  crate: { n: '木箱', wood: '#9a6b3c', band: '#4b3a2a', metal: '#8a7a64' },
  trunk: { n: '革のトランク', wood: '#6b3a26', band: '#2c1c14', metal: '#c09a52' },
  chest: { n: '古い長持', wood: '#4a2e1c', band: '#2a1a10', metal: '#b88a3c' },
  iron: { n: '鉄の箱', wood: '#3c4a50', band: '#222a2e', metal: '#7a8a90' },
  royal: { n: '宝物の箱', wood: '#5a1c24', band: '#2a0c10', metal: '#e0b84a' },
  star: { n: '星の箱', wood: '#1c2240', band: '#0c1024', metal: '#c8d4ff' },
};

// がらくた（売るだけ。値は箱の値段の一部）。
export const JUNK = ['錆びた釘', '欠けたボタン', '古い新聞', '片方だけの手袋', '割れた皿', '曲がったスプーン'];

export const SHELF = { start: 3, max: 24, cost: n => Math.round(500 * Math.pow(2.5, n - 3)) };
export const APPEAL = { cost: lv => Math.round(600 * Math.pow(2.6, lv)), add: 0.15 }; // 客寄せ。1 段ごとに収入 +15%
export const INCOME_RATE = 0.0025; // 飾った品は毎秒、評価額のこの割合を稼ぐ
export const OFFLINE_MAX = 8 * 3600; // 留守中に稼ぐのは最大 8 時間
export const FREE_BOX_SEC = 90; // ひろい物（無料の箱）が届く間隔
export const PRESTIGE_MIN = 50_000_000; // 出店できる今の店の総売上
export const STAR_ADD = 0.25; // 看板 1 枚で収入と売値 +25%
export const KIND_ADD = 0.02; // 図鑑 1 種で収入 +2%
export const CAT_ADD = 0.15; // 系統をそろえると収入 +15%
export const HINT_TRUE = 0.8; // 振った音が本当の中身を表す確率
