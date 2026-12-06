// なぞ箱街道：画面と遊びの流れ。
import * as THREE from 'three';
import * as R from './logic.js';
import { ROADS, ARCH, PERKS, GRADES, FORGE, STAT_NAMES, STAT_TXT, HERBS, SHELF } from './data.js';
import { KINDS, GRADES as IGRADES } from '../data.js';
import { kindOf, addToBook } from '../logic.js';
import { createRoad, SPOT, shelfSlot } from './road.js';
import { actorForEnemy, actorForPlayer, makeGear } from './actors.js';
import { makeItem, setDirt, addScar } from '../models.js';
import { snapItem, snapObj } from '../stage.js';
import { SND, unlockAudio, setMuted, isMuted, buzz } from '../audio.js';

const $ = id => document.getElementById(id);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
};
const yen = n => R.fmt(Math.round(n));
const rng = Math.random;
const GLOW = [0xffe2a8, 0x8fd0ff, 0xffd36a, 0xff8ad8];
const SAVE_KEY = 'nazobako:rpg:v2';
const BAG_MAX = 30;
const STEP_SEC = 1.5;
const DANGER = ['楽そう', '手ごわい', '危ない'];
const SIZE_N = { S: '小さな箱', M: '箱', L: '大きな箱' };
const DIRS = { up: '↑', down: '↓', left: '←', right: '→' };
const ease = t => 1 - Math.pow(1 - t, 3);
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- 保存 ----------
let S;
function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { raw = null; }
  return R.normalize(raw, Date.now());
}
function save() {
  S.time = Date.now();
  S.best = Math.max(S.best, S.money);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 保存できない環境 */ }
}

// ---------- 舞台 ----------
const road = createRoad($('c'));
const { scene } = road;
const player = actorForPlayer();
player.root.position.copy(SPOT.town);
scene.add(player.root);
let foe = null; // 相手の人形
let mode = 'title';
const anims = [];
function tween(dur, fn, done) { const a = { t: 0, dur, fn, done }; anims.push(a); return a; }
function disposeObj(o) {
  if (!o) return;
  o.parent && o.parent.remove(o);
  o.traverse(c => { if (c.isMesh) { c.geometry.dispose(); (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => m.dispose()); } });
}
// 主人公は奥（-z）を向き、相手は奥からこちら（+z）を向く
const faceAway = a => { a.root.rotation.y = Math.PI; };
const faceCam = a => { a.root.rotation.y = 0; };
const faceTo = (a, b) => { const d = b.root.position.clone().sub(a.root.position); a.root.rotation.y = Math.atan2(d.x, d.z); };
// a が b の手前 gap の所まで寄った位置
const nearOf = (a, b, gap) => { const d = a.root.position.clone().sub(b.root.position); d.y = 0; return b.root.position.clone().addScaledVector(d.normalize(), gap); };
// 当たった瞬間の止めと、とどめのスロー
let hitstop = 0, slowmo = 0;
const chest = a => a.root.position.clone().add(new THREE.Vector3(0, 0.8 * a.root.scale.y, 0.1));
const headTop = a => a.root.position.clone().add(new THREE.Vector3(0, 1.55 * a.root.scale.y, 0));

// ---------- 画面の部品 ----------
function guide(t) { if (!t) { $('guide').hidden = true; return; } $('gTxt').textContent = t; $('guide').hidden = false; }
function panel(...nodes) {
  const p = $('panel'); p.replaceChildren(...nodes.filter(Boolean)); p.hidden = nodes.filter(Boolean).length === 0;
  p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
}
function toast(...kids) {
  const t = h('div', { class: 'toast' }, ...kids);
  $('toasts').append(t);
  setTimeout(() => t.remove(), 2700);
}
function popScreen(x, y, text, cls = '') {
  const e = h('div', { class: `pop ${cls}`, style: `left:${x}px;top:${y}px` }, text);
  document.body.append(e); setTimeout(() => e.remove(), 1200);
}
function popAt(v, text, cls) { const s = road.toScreen(v); popScreen(s.x + (Math.random() - 0.5) * 24, s.y, text, cls); }
function flash(cls = '') { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = `on ${cls}`; }
function fade(fn) {
  $('fade').classList.add('on');
  return new Promise(res => setTimeout(() => { fn(); setTimeout(() => { $('fade').classList.remove('on'); res(); }, 60); }, 380));
}
function sheet(build) {
  const body = $('sheetBody');
  const render = () => body.replaceChildren(...[].concat(build(render)).filter(Boolean));
  render();
  $('sheet').hidden = false;
  return render;
}
let onSheetClose = null;
function closeSheet() { $('sheet').hidden = true; const f = onSheetClose; onSheetClose = null; if (f) f(); }
$('sheetClose').addEventListener('click', () => { SND.tap(); closeSheet(); });
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });

// 所持金の表示
let shownMoney = 0;
function earn(v) { S.money += v; }
function pay(v) { if (S.money < v) { SND.denied(); toast('お金が足りない'); return false; } S.money -= v; return true; }
function hud() {
  const p = S.player, d = R.derived(p);
  $('lv').textContent = `Lv ${p.lv}`;
  $('pts').hidden = !p.pts; $('pts').textContent = `点 ${p.pts}`;
  const hp = Math.max(0, p.hp);
  $('hpBar').style.width = `${(hp / d.maxHp) * 100}%`;
  $('hpBar').parentElement.classList.toggle('low', hp / d.maxHp < 0.3);
  $('hpTxt').textContent = `体力 ${Math.ceil(hp)} / ${d.maxHp}${p.bleed ? '　出血' : ''}`;
  $('xpBar').style.width = `${(p.xp / R.xpNeed(p.lv)) * 100}%`;
  const inc = R.shelfIncome(S);
  $('rate').textContent = inc > 0 ? `棚 毎時 +${yen(inc * 3600)}円` : '';
}

// ---------- 頭の上の体力 ----------
const obE = h('div', { class: 'ob' }, h('p', {}), h('div', { class: 'bar' }, h('i')), h('div', { class: 'st' }));
const obP = h('div', { class: 'ob me' }, h('p', {}, 'あなた'), h('div', { class: 'bar' }, h('i')), h('div', { class: 'st' }));
$('bars').append(obE, obP);
obE.hidden = obP.hidden = true;
function setOb(ob, a, hp, max, bleed, stun) {
  const s = road.toScreen(headTop(a));
  ob.style.left = `${s.x}px`; ob.style.top = `${s.y}px`;
  ob.querySelector('i').style.width = `${Math.max(0, hp / max) * 100}%`;
  const st = ob.querySelector('.st');
  const key = `${bleed}${stun}`;
  if (st.dataset.k !== key) { st.dataset.k = key; st.replaceChildren(bleed ? h('span', { class: 'b' }, '出血') : '', stun ? h('span', { class: 's' }, '気絶') : ''); }
}

// ---------- 町 ----------
let shelfObjs = [];
function buildShelf() {
  shelfObjs.forEach(disposeObj);
  shelfObjs = S.shelf.map((it, i) => {
    const g = makeItem(it); setDirt(g, 0); if (it.scar) addScar(g, it.seed);
    g.scale.setScalar(0.24); g.position.copy(shelfSlot(i)); g.rotation.y = -0.35;
    road.shelfRoot.add(g); return g;
  });
}
function goTown(opts = {}) {
  mode = 'town';
  road.setTown(true); road.setSpeed(0);
  removeFoe();
  player.root.position.copy(SPOT.town); player.root.rotation.y = 0.35; player.play('idle');
  road.setView(opts.view || 'town', opts.instant);
  obE.hidden = obP.hidden = true; guide(null);
  buildShelf();
  townPanel();
  hud(); save();
}
function townPanel() {
  const p = S.player, d = R.derived(p);
  const innNeed = p.hp < d.maxHp || p.bleed;
  const slotsOpen = [0, 1, 2].filter(i => p.lv >= R.perkUnlockLv(i)).length;
  const R0 = R.roadOf(S.road);
  panel(
    h('div', { class: 'goRoad' }, h('button', { class: 'btn gold', id: 'bRoad', onclick: () => { SND.tap(); roadSheet(); } }, `街道へ出る`, h('small', {}, `${R0.n}（Lv ${R0.lv[0]}〜${R0.lv[1]}）`))),
    h('div', { class: 'town' },
      tb('宿', innNeed ? `${yen(R.innCost(p))}円で休む` : '元気', innSheet, innNeed),
      tb('修行', p.pts ? `点が ${p.pts}` : `Lv ${p.lv}`, trainSheet, p.pts > 0 || (slotsOpen > p.perks.length && p.perkOwned.length > p.perks.length)),
      tb('鍛冶', '装備を鍛える', forgeSheet),
      tb('商店', '売る・薬を買う', shopSheet),
      tb('持ち物', `${S.bag.length}/${BAG_MAX}`, invSheet),
      tb('棚', `${S.shelf.length}/${S.slots}`, shelfMode),
      tb('図鑑', `${Object.keys(S.book).length}/${KINDS.length}`, bookSheet),
      tb('記録', `${S.wins}勝`, recordSheet),
    ),
  );
}
function tb(name, sub, fn, dot) {
  return h('button', { class: 'tb', 'data-t': name, onclick: () => { SND.tap(); fn(); } }, name, h('small', {}, sub), dot ? h('i', { class: 'dot' }) : null);
}

function roadSheet() {
  sheet(() => [
    h('h3', {}, 'どの街道へ'),
    h('p', { class: 'lead' }, '奥の街道ほど相手は強く、箱の中身も良くなる。頭目を倒すと、次の街道が開く。'),
    ...ROADS.map((r, i) => {
      const open = R.unlockedRoads(S).some(x => x.id === r.id);
      const cleared = S.cleared.includes(r.id);
      return h('div', { class: 'lrow' },
        h('div', { class: 'tx' }, `${r.n}${cleared ? '　✓' : ''}`, h('small', {}, open ? `相手 Lv ${r.lv[0]}〜${r.lv[1]}・頭目「${cleared || (S.foes['boss:' + r.id]) ? r.boss.n : '？？？'}」Lv ${r.boss.lv}` : `「${ROADS[i - 1].n}」の頭目を倒すと開く`)),
        open ? h('button', { class: `btn ${r.id === S.road ? 'gold' : ''}`, 'data-road': r.id, onclick: () => { SND.tap(); S.road = r.id; closeSheet(); startRoad(); } }, '出る') : h('button', { class: 'btn', disabled: true }, '閉'),
      );
    }),
  ]);
}

function innSheet() {
  const p = S.player, d = R.derived(p);
  const cost = R.innCost(p);
  sheet(() => [
    h('h3', {}, '宿'),
    h('p', { class: 'lead' }, `一晩休むと、体力が全部もどり、出血も止まる。いまの体力 ${Math.ceil(p.hp)} / ${d.maxHp}${p.bleed ? '・出血している' : ''}`),
    h('div', { class: 'row' }, h('button', { class: 'btn green', id: 'bInn', disabled: p.hp >= d.maxHp && !p.bleed, onclick: () => {
      if (!pay(cost)) return;
      p.hp = d.maxHp; p.bleed = false; p.gritUsed = false;
      SND.heal(); toast('ぐっすり休んだ。体力が全部もどった'); closeSheet(); hud(); save(); townPanel();
    } }, `休む`, h('small', {}, `${yen(cost)}円`))),
  ]);
}

function trainSheet() {
  sheet(render => {
    const p = S.player, d = R.derived(p);
    const slotsOpen = [0, 1, 2].filter(i => p.lv >= R.perkUnlockLv(i)).length;
    const tc = R.trainCost(p.lv), txp = Math.ceil(R.xpNeed(p.lv) * 0.4);
    const learnCost = R.perkCost(p.perkOwned.length);
    return [
      h('h3', {}, `修行　Lv ${p.lv}`),
      h('div', { class: 'xpbar' }, h('i', { style: `width:${(p.xp / R.xpNeed(p.lv)) * 100}%` })),
      h('p', { class: 'lead' }, `次の Lv まで あと ${Math.ceil(R.xpNeed(p.lv) - p.xp)}。Lv が上がると 3 点もらえて、体力が全部もどる。`),
      h('div', { class: 'row' }, h('button', { class: 'btn', id: 'bDrill', onclick: () => {
        if (!pay(tc)) return;
        const ups = R.gainXp(p, txp); SND.hammer(0);
        if (ups) levelUpFx(ups); else toast(`稽古をつけてもらった。経験 +${txp}`);
        hud(); save(); render();
      } }, '稽古をつけてもらう', h('small', {}, `${yen(tc)}円・経験 +${txp}`))),
      h('h4', {}, '能力', h('span', {}, `振り分けられる点 ${p.pts}`)),
      ...Object.keys(STAT_NAMES).map(k => h('div', { class: 'statRow' },
        h('div', { class: 'tx' }, STAT_NAMES[k], h('small', {}, STAT_TXT[k])),
        h('b', {}, p.stats[k]),
        h('button', { class: 'plus', 'data-stat': k, disabled: p.pts <= 0, onclick: () => { if (R.assign(p, k)) { SND.tap(); if (k === 'vit') p.hp = Math.min(R.derived(p).maxHp, p.hp + 7); hud(); save(); render(); } } }, '+'),
      )),
      h('div', { class: 'stats' },
        h('div', {}, '最大体力', h('b', {}, d.maxHp)), h('div', {}, '攻撃', h('b', {}, Math.round(d.atk))),
        h('div', {}, '守り', h('b', {}, Math.round(d.def))), h('div', {}, '連撃', h('b', {}, `${d.combo} 回`)),
        h('div', {}, '輪の当たり', h('b', {}, `${Math.round(d.ring * 100)}%`)), h('div', {}, '逃げやすさ', h('b', {}, `${Math.round(d.flee * 100)}%`)),
      ),
      h('h4', {}, '技', h('span', {}, `枠 ${p.perks.length} / ${slotsOpen}（Lv ${R.perkUnlockLv(0)}・${R.perkUnlockLv(1)}・${R.perkUnlockLv(2)} で開く）`)),
      h('div', { class: 'slots' }, ...[0, 1, 2].map(i => {
        const id = p.perks[i];
        return h('i', { class: id ? 'on' : i >= slotsOpen ? 'lock' : '' }, id ? PERKS.find(x => x.id === id).n : i >= slotsOpen ? `Lv ${R.perkUnlockLv(i)}` : '空き');
      })),
      h('p', { class: 'lead' }, `技は良い所と悪い所がある。覚えるには ${yen(learnCost)}円（覚えるほど高くなる）。付け外しはいつでも、ただ。`),
      ...PERKS.map(k => {
        const owned = p.perkOwned.includes(k.id), on = p.perks.includes(k.id);
        let btn;
        if (!owned) btn = h('button', { class: 'btn', 'data-learn': k.id, disabled: slotsOpen === 0, onclick: () => { if (!pay(learnCost)) return; p.perkOwned.push(k.id); if (p.perks.length < slotsOpen) p.perks.push(k.id); SND.newKind(); toast('技を覚えた：', h('b', {}, k.n)); hud(); save(); render(); } }, '覚える', h('small', {}, `${yen(learnCost)}円`));
        else if (on) btn = h('button', { class: 'btn ghost', onclick: () => { p.perks = p.perks.filter(x => x !== k.id); SND.tap(); clampHp(); save(); render(); } }, '外す');
        else btn = h('button', { class: 'btn green', disabled: p.perks.length >= slotsOpen, onclick: () => { p.perks.push(k.id); SND.place(); clampHp(); save(); render(); } }, '付ける');
        return h('div', { class: `perk ${on ? 'on' : ''}` }, h('div', { class: 'tx' }, k.n, h('small', {}, h('span', { class: 'g' }, `＋ ${k.good}`), '　', h('span', { class: 'x' }, `－ ${k.bad}`))), btn);
      }),
    ];
  });
  onSheetClose = townPanel;
}
function clampHp() { const d = R.derived(S.player); S.player.hp = Math.min(S.player.hp, d.maxHp); hud(); }
function levelUpFx(ups) {
  SND.levelUp();
  toast(h('b', {}, `Lv ${S.player.lv}`), ` に上がった！ 点 +${ups * 3}・体力が全部もどった`);
  popAt(headTop(player), 'Lv UP', 'crit');
  road.burst(chest(player), 0x9fd0ff, 50, 1.6, { life: 1.1, gravity: -0.5, spread: 0.4 });
}

// 装備の絵（作ったら覚えておく）
const thumbs = new Map();
function gearThumb(g) {
  const k = `g:${g.slot}:${g.base}:${g.scar ? 1 : 0}`;
  if (!thumbs.has(k)) { const m = makeGear(g); if (g.scar) addScar(m, g.seed); thumbs.set(k, snapObj(m, 128)); }
  return thumbs.get(k);
}
function itemThumb(it, sil) {
  const k = `i:${it.kind}:${it.tint || 0}:${it.scar ? 1 : 0}:${sil ? 1 : 0}`;
  if (!thumbs.has(k)) thumbs.set(k, snapItem(it, 128, { silhouette: sil }));
  return thumbs.get(k);
}
const isGear = x => !!x.slot;
const gradeTag = (g, cls = '') => h('span', { class: `grade g${g.grade} ${cls}` }, GRADES[g.grade].n);
function gearLine(g) { return `${R.gearText(g)}${g.scar ? '・傷' : ''}`; }
function slotName(s) { return { weapon: '武器', armor: '防具', charm: 'お守り' }[s]; }
// 装備を替えたら、どう変わるか
function compare(g) {
  const p = S.player;
  const now = p.gear[g.slot];
  const a = R.derived(p);
  const alt = { ...p, gear: { ...p.gear, [g.slot]: g } };
  const b = R.derived(alt);
  const diff = (n, x, y, f = v => Math.round(v)) => { const dv = f(y) - f(x); return dv === 0 ? null : h('span', {}, `${n} ${f(x)}→${f(y)} `, h('span', { class: dv > 0 ? 'up' : 'dn' }, `${dv > 0 ? '+' : ''}${dv}`), '　'); };
  const parts = [diff('攻撃', a.atk, b.atk), diff('守り', a.def, b.def), diff('体力', a.maxHp, b.maxHp), diff('連撃', a.combo, b.combo),
    diff('輪', a.ring * 100, b.ring * 100), diff('出血', a.bleed * 100, b.bleed * 100), diff('気絶', a.stun * 100, b.stun * 100), diff('逃げ', a.flee * 100, b.flee * 100)].filter(Boolean);
  return h('div', { class: 'cmp' }, h('div', {}, `いま：${now ? `${R.gearName(now)}（${GRADES[now.grade].n}）` : 'なし'}`), parts.length ? h('div', {}, ...parts) : h('div', {}, '強さはほとんど変わらない'));
}
function equip(g) {
  const p = S.player;
  const old = p.gear[g.slot];
  p.gear[g.slot] = g;
  S.bag = S.bag.filter(x => x !== g && x.uid !== g.uid);
  if (old) S.bag.push(old);
  if (g.slot === 'weapon') player.setWeapon(g.base);
  clampHp();
  SND.place();
}

// ---------- 持ち物の箱 ----------
// マス目の一覧。町の外では見る・装備する・使うだけ。売るのは町の商店で。
const GRADE_COL = ['#b8ae98', '#6ab4f0', '#f0c040', '#ff7ad0'];
function itemName(x) { return isGear(x) ? R.gearName(x) : kindOf(x.kind).n; }
function itemPrice(x) { return isGear(x) ? R.gearValue(x) : R.itemValue(x); }
function itemImg(x) { return isGear(x) ? gearThumb(x) : itemThumb(x); }
function cellOf(x, sel, onclick, tag) {
  return h('button', { class: `slot ${sel ? 'sel' : ''}`, style: x ? `--gc:${GRADE_COL[x.grade]}` : '', onclick, disabled: !x }, x ? h('img', { src: itemImg(x), alt: '' }) : null, tag ? h('i', {}, tag) : null);
}
function bagGrid(selUid, pick) {
  const cells = [];
  for (let i = 0; i < BAG_MAX; i++) { const x = S.bag[i]; cells.push(cellOf(x, x && x.uid === selUid, x ? () => { SND.tap(); pick(x); } : null)); }
  return h('div', { class: 'ibox' }, ...cells);
}
function detail(x, buttons) {
  if (!x) return h('div', { class: 'idetail empty' }, 'マスを押すと、中身が見られる');
  return h('div', { class: 'idetail' },
    h('div', { class: 'ih' }, h('img', { src: itemImg(x), alt: '' }), h('div', {}, h('b', {}, itemName(x)), ' ', h('span', { class: `grade g${x.grade}` }, (isGear(x) ? GRADES : IGRADES)[x.grade].n), x.scar ? h('span', { class: 'grade scar' }, '傷') : '',
      h('small', {}, isGear(x) ? `${slotName(x.slot)}・${gearLine(x)}` : `品・値打ち ${yen(R.itemValue(x))}円`))),
    isGear(x) ? compare(x) : null,
    buttons.length ? h('div', { class: 'row' }, ...buttons) : null);
}
function invSheet() {
  let sel = null;
  sheet(render => {
    const p = S.player, d = R.derived(p);
    if (sel && !S.bag.includes(sel)) sel = null;
    return [
      h('h3', {}, '持ち物', h('span', { class: 'cnt' }, `${S.bag.length} / ${BAG_MAX}`)),
      h('div', { class: 'eqrow' }, ...['weapon', 'armor', 'charm'].map(sl => {
        const g = p.gear[sl];
        return h('div', { class: 'eq' }, cellOf(g, false, null, slotName(sl)), h('small', {}, g ? R.gearName(g) : 'なし'));
      })),
      h('div', { class: 'stats four' },
        h('div', {}, '体力', h('b', {}, d.maxHp)), h('div', {}, '攻撃', h('b', {}, Math.round(d.atk))),
        h('div', {}, '守り', h('b', {}, Math.round(d.def))), h('div', {}, '連撃', h('b', {}, d.combo))),
      detail(sel, sel && isGear(sel) ? [h('button', { class: 'btn green', 'data-equip': sel.uid, onclick: () => { equip(sel); toast(h('b', {}, R.gearName(sel)), ' を身につけた'); sel = null; save(); render(); } }, '装備する')] : []),
      bagGrid(sel && sel.uid, x => { sel = x; render(); }),
      h('p', { class: 'lead' }, mode === 'town' || mode === 'shelf' ? '売るのは「商店」で。品は「棚」に飾れる。' : '売るのは町に帰ってから、商店で。'),
    ];
  });
  if (mode === 'town') onSheetClose = townPanel;
}
function shopSheet() {
  let sel = null;
  sheet(render => {
    const price = k => Math.round(HERBS[k].price * (1 + S.player.lv * 0.12));
    if (sel && !S.bag.includes(sel)) sel = null;
    const items = S.bag.filter(x => !isGear(x));
    const totalItems = items.reduce((a, it) => a + R.itemValue(it), 0);
    const sell = x => { const v = itemPrice(x); S.bag = S.bag.filter(y => y !== x); earn(v); SND.coins(4); toast('売った +', h('b', {}, `${yen(v)}円`)); hud(); save(); };
    return [
      h('h3', {}, '商店'),
      h('h4', {}, '持ち物を売る', h('span', {}, `${S.bag.length} / ${BAG_MAX}`)),
      detail(sel, sel ? [h('button', { class: 'btn gold', id: 'bSellSel', onclick: () => { sell(sel); sel = null; render(); } }, '売る', h('small', {}, `+${yen(itemPrice(sel))}円`))] : []),
      bagGrid(sel && sel.uid, x => { sel = x; render(); }),
      items.length ? h('div', { class: 'row' }, h('button', { class: 'btn gold', id: 'bSellAll', onclick: () => { S.bag = S.bag.filter(isGear); earn(totalItems); SND.coins(6); toast('品をまとめて売った +', h('b', {}, `${yen(totalItems)}円`)); hud(); save(); render(); } }, `品をまとめて売る（装備は残す）`, h('small', {}, `+${yen(totalItems)}円`))) : null,
      h('h4', {}, '薬を買う'),
      ...Object.keys(HERBS).map(k => h('div', { class: 'shopRow' },
        h('div', {}, `${HERBS[k].n}（持っている ${S.herbs[k]}）`, h('small', {}, `${HERBS[k].txt}。戦いの中でも使える（1 手使う）`)),
        h('button', { class: 'btn gold', 'data-buy': k, onclick: () => { if (!pay(price(k))) return; S.herbs[k]++; SND.buy(); hud(); save(); render(); } }, '買う', h('small', {}, `${yen(price(k))}円`)))),
    ];
  });
  onSheetClose = townPanel;
}

function forgeSheet() {
  let busy = false;
  sheet(render => {
    const p = S.player;
    const list = [...['weapon', 'armor', 'charm'].map(s => p.gear[s]).filter(Boolean), ...S.bag.filter(isGear)];
    return [
      h('h3', {}, '鍛冶'),
      h('p', { class: 'lead' }, '鍛えるほど強くなるが、しくじると傷が入る（性能 ×0.75、もう鍛えられない）。段が上がるほど、しくじりやすい。'),
      ...list.map(g => {
        const eq = p.gear[g.slot] === g;
        const step = FORGE[g.forge || 0];
        const can = R.canForge(g);
        const cost = R.forgeCost(g);
        return h('div', { class: 'lrow' }, h('img', { src: gearThumb(g), alt: '' }),
          h('div', { class: 'tx' }, R.gearName(g), eq ? h('span', { class: 'eqTag' }, '装備中') : '', ' ', gradeTag(g), g.scar ? h('span', { class: 'grade scar' }, '傷') : '',
            h('small', {}, gearLine(g)),
            h('div', { class: 'steps' }, ...FORGE.map((f, i) => h('i', { class: i < (g.forge || 0) ? 'on' : (g.scar && i === (g.forge || 0)) ? 'x' : '' })))),
          can ? h('button', { class: 'btn gold', 'data-forge': g.uid, disabled: busy, onclick: async () => {
            if (busy || !pay(cost)) return;
            busy = true; render(); hud();
            for (let i = 0; i < 3; i++) SND.hammer(i);
            await wait(750);
            const res = R.tryForge(g, rng);
            Object.assign(g, res.gear);
            if (res.ok) { SND.repairOk(g.forge); toast(`${step.n}が決まった！ `, h('b', {}, R.gearName(g))); }
            else { SND.crack(); flash('red'); toast('しくじった… 傷が入った'); }
            if (eq) clampHp();
            busy = false; save(); render();
          } }, step.n, h('small', {}, `${yen(cost)}円・しくじり ${Math.round(step.p * 100)}%`)) : h('button', { class: 'btn', disabled: true }, g.scar ? '傷あり' : '仕上がり'));
      }),
    ];
  });
  onSheetClose = townPanel;
}

// 棚：カメラを棚に向けて、下の札で操作
function shelfMode() {
  mode = 'shelf';
  road.setView('shelf');
  const inc = R.shelfIncome(S);
  const cost = R.shelfCost(S);
  const items = S.bag.filter(x => !isGear(x));
  panel(h('div', { class: 'card' },
    h('h2', {}, '戦利品棚', h('span', { class: 'grade' }, `${S.shelf.length} / ${S.slots}`)),
    h('div', { class: 'meta' }, inc > 0 ? `飾った品が通りがかりの目を引いて、毎時 +${yen(inc * 3600)}円（留守の間も 8 時間まで）` : '奪った品を飾ると、少しずつお金が入る'),
    h('div', { class: 'row' },
      h('button', { class: 'btn green', id: 'bDisplay', disabled: !items.length || S.shelf.length >= S.slots, onclick: () => { SND.tap(); displaySheet(); } }, '飾る', h('small', {}, `袋の品 ${items.length}`)),
      h('button', { class: 'btn ghost', disabled: !S.shelf.length, onclick: () => { SND.tap(); takeDownSheet(); } }, '下ろす'),
      cost != null ? h('button', { class: 'btn gold', onclick: () => { if (!pay(cost)) return; S.slots++; SND.buy(); save(); hud(); shelfMode(); } }, '広げる', h('small', {}, `${yen(cost)}円`)) : null,
    ),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { SND.tap(); goTown(); } }, '戻る')),
  ));
}
function displaySheet() {
  sheet(() => [
    h('h3', {}, 'どれを飾る？'),
    ...S.bag.filter(x => !isGear(x)).map(it => h('div', { class: 'lrow' }, h('img', { src: itemThumb(it), alt: '' }),
      h('div', { class: 'tx' }, kindOf(it.kind).n, ' ', h('span', { class: `grade g${it.grade}` }, IGRADES[it.grade].n), h('small', {}, `${yen(R.itemValue(it))}円・飾ると 毎時 +${yen(R.itemValue(it) * 0.0006 * 3600)}円`)),
      h('button', { class: 'btn green', onclick: () => {
        if (S.shelf.length >= S.slots) return;
        S.bag = S.bag.filter(y => y !== it); S.shelf.push(it); SND.place(); save(); closeSheet(); buildShelf(); hud(); shelfMode();
        road.burst(shelfSlot(S.shelf.length - 1).add(new THREE.Vector3(0, 0.1, 0.05)), GLOW[it.grade], 20, 0.6, { life: 0.6, gravity: 0.5 });
      } }, '飾る'))),
  ]);
}
function takeDownSheet() {
  sheet(() => [
    h('h3', {}, '棚から下ろす'),
    h('p', { class: 'lead' }, '下ろした品は持ち物に戻る。売るのは商店で。'),
    ...S.shelf.map(it => h('div', { class: 'lrow' }, h('img', { src: itemThumb(it), alt: '' }),
      h('div', { class: 'tx' }, kindOf(it.kind).n, h('small', {}, `${yen(R.itemValue(it))}円`)),
      h('button', { class: 'btn ghost', disabled: S.bag.length >= BAG_MAX, onclick: () => { S.shelf = S.shelf.filter(y => y !== it); S.bag.push(it); SND.tap(); save(); closeSheet(); buildShelf(); hud(); shelfMode(); } }, '持ち物へ'),
    )),
  ]);
}
function bookSheet() {
  let tab = 'item';
  sheet(render => {
    const tabs = h('div', { class: 'tabs' },
      h('button', { class: tab === 'item' ? 'on' : '', onclick: () => { tab = 'item'; render(); } }, `品 ${Object.keys(S.book).length}/${KINDS.length}`),
      h('button', { class: tab === 'foe' ? 'on' : '', onclick: () => { tab = 'foe'; render(); } }, '倒した相手'));
    if (tab === 'item') {
      return [h('h3', {}, '図鑑'), tabs, h('div', { class: 'grid', style: 'margin-top:10px' }, ...KINDS.map(k => {
        const b = S.book[k.id];
        const it = { kind: k.id, tint: 0 };
        return h('div', { class: `cell ${b ? '' : 'unk'}` }, h('img', { src: itemThumb(it, !b), alt: '', loading: 'lazy' }), h('p', {}, b ? k.n : '？？？'),
          b ? h('i', { class: 'gd', style: `background:#${new THREE.Color(GLOW[b.g]).getHexString()}` }) : null, b ? h('span', { class: 'cnt' }, `×${b.n}`) : null);
      }))];
    }
    return [h('h3', {}, '図鑑'), tabs,
      ...Object.keys(ARCH).map(a => h('div', { class: 'foe' }, h('span', {}, S.foes[a] ? ARCH[a].n : '？？？'), h('span', {}, S.foes[a] ? `${S.foes[a]} 人` : ''))),
      h('h4', {}, '頭目'),
      ...ROADS.map(r => h('div', { class: 'foe' }, h('span', {}, S.cleared.includes(r.id) ? r.boss.n : '？？？'), h('span', {}, S.cleared.includes(r.id) ? '倒した' : r.n)))];
  });
  onSheetClose = townPanel;
}
function recordSheet() {
  sheet(() => [
    h('h3', {}, '旅の記録'),
    h('div', { class: 'stats' },
      h('div', {}, '勝ち', h('b', {}, S.wins)), h('div', {}, '負け', h('b', {}, S.losses)),
      h('div', {}, '開けた箱', h('b', {}, S.opened)), h('div', {}, '歩いた歩数', h('b', {}, S.steps)),
      h('div', {}, '開いた街道', h('b', {}, `${R.unlockedRoads(S).length} / ${ROADS.length}`)), h('div', {}, '一番の所持金', h('b', {}, `${yen(S.best)}円`)),
    ),
    h('div', { class: 'toggle' }, h('span', {}, '音'), h('button', { class: 'btn lite', onclick: e => { toggleMute(); e.target.textContent = isMuted() ? '切' : '入'; } }, isMuted() ? '切' : '入')),
    h('div', { class: 'row' }, h('button', { class: 'btn red', onclick: () => {
      if (!window.confirm('はじめからにしますか？ 今のデータは消えます。')) return;
      S = R.fresh(Date.now()); player.setWeapon('stick'); save(); closeSheet(); goTown();
    } }, 'はじめから')),
  ]);
  onSheetClose = townPanel;
}

// ---------- 街道 ----------
let walkT = 0, footT = 0;
async function startRoad() {
  await fade(() => {
    road.setTown(false);
    road.setRoad(R.roadOf(S.road));
    player.root.position.copy(SPOT.player); faceAway(player);
    road.setView('walk', true);
  });
  toast(h('b', {}, R.roadOf(S.road).n), ' に出た');
  walk();
}
function walk() {
  mode = 'walk'; walkT = 0;
  player.root.position.copy(SPOT.player); faceAway(player);
  player.play('walk'); road.setSpeed(1.6);
  road.setView('walk');
  obE.hidden = obP.hidden = true; guide(null);
  walkPanel();
}
function walkPanel() {
  const rate = R.bossRate(S);
  const Rr = R.roadOf(S.road);
  panel(
    h('div', { class: 'roadInfo' }, h('span', {}, h('b', {}, Rr.n), `　相手 Lv ${Rr.lv[0]}〜${Rr.lv[1]}`),
      h('span', { class: 'meter' }, '頭目の気配', h('i', {}, h('u', { style: `width:${Math.min(100, rate * 100)}%` })), `${Math.round(rate * 100)}%`)),
    h('div', { class: 'acts' },
      h('button', { class: 'btn ghost', style: 'background:rgba(20,24,34,.86);color:#eef0f6;box-shadow:inset 0 0 0 1px rgba(200,210,240,.2)', id: 'bHome', onclick: () => { SND.tap(); fade(() => goTown({ instant: true })); } }, '町へ戻る'),
      h('button', { class: 'btn', id: 'bInv', style: 'background:rgba(20,24,34,.86);color:#eef0f6;box-shadow:inset 0 0 0 1px rgba(200,210,240,.2)', onclick: () => { SND.tap(); invSheet(); } }, '持ち物', h('small', {}, `${S.bag.length}/${BAG_MAX}`)),
      h('button', { class: 'btn', style: 'background:rgba(20,24,34,.86);color:#eef0f6;box-shadow:inset 0 0 0 1px rgba(200,210,240,.2)', disabled: !S.herbs.salve, onclick: () => useHerb('salve', false) }, `傷薬 ${S.herbs.salve}`),
      h('button', { class: 'btn', style: 'background:rgba(20,24,34,.86);color:#eef0f6;box-shadow:inset 0 0 0 1px rgba(200,210,240,.2)', disabled: !S.herbs.styptic || !S.player.bleed, onclick: () => useHerb('styptic', false) }, `止血 ${S.herbs.styptic}`),
    ),
  );
}
function useHerb(k, inBattle) {
  const p = S.player, d = R.derived(p);
  if (!S.herbs[k]) return false;
  if (k === 'salve' && p.hp >= d.maxHp) { toast('体力は満ちている'); return false; }
  if (k === 'styptic' && !p.bleed) { toast('出血していない'); return false; }
  S.herbs[k]--;
  if (k === 'salve') { const v = Math.round(d.maxHp * 0.4); p.hp = Math.min(d.maxHp, p.hp + v); popAt(headTop(player), `+${v}`, 'heal'); }
  else { p.bleed = false; popAt(headTop(player), '血が止まった', 'heal'); }
  SND.heal(); hud(); save();
  if (!inBattle && mode === 'walk') walkPanel();
  return true;
}
function doStep() {
  S.steps++;
  const p = S.player;
  if (p.bleed) {
    const d = R.derived(p);
    const v = Math.min(R.bleedDmg(d.maxHp), Math.max(0, p.hp - 1));
    if (v > 0) { p.hp -= v; popAt(headTop(player), `-${v}`, 'bad'); }
    if (p.hp <= 1) toast('出血がひどい。止血剤を使うか、町へ戻ろう');
  }
  const ev = R.step(S, rng);
  if (ev.type === 'enemy') { meet(ev.enemy); }
  else if (ev.type === 'herb') { S.herbs[ev.herb]++; SND.place(); toast('道ばたで ', h('b', {}, HERBS[ev.herb].n), ' を拾った'); walkPanel(); }
  hud(); save();
}

// ---------- 出会い ----------
let B = null; // 戦いの中身
function removeFoe() { if (foe) { disposeObj(foe.root); foe = null; } }
function meet(e) {
  mode = 'meet';
  road.setSpeed(0);
  player.play('ready');
  if (!e.boss) S.bossMeter[S.road] = (S.bossMeter[S.road] || 0) + 1;
  else S.foes['boss:' + S.road] = 1;
  const loot = R.rollLoot(e, S.player, rng);
  const hint = R.lootHint(loot, rng);
  B = { e, loot, hint, shook: false };
  removeFoe();
  foe = actorForEnemy(e);
  faceCam(foe);
  const z0 = -6.5;
  foe.root.position.set(SPOT.eMeet.x, 0, z0); scene.add(foe.root);
  foe.play('walk');
  tween(1.3, t => { foe.root.position.z = z0 + (SPOT.eMeet.z - z0) * ease(t); }, () => { foe.play('idle'); });
  road.setView('meet');
  if (e.boss) { SND.warn(); setTimeout(() => SND.warn(), 160); flash('red'); }
  setTimeout(meetPanel, 500);
}
function danger(e) {
  const d = R.derived(S.player);
  const myHit = Math.max(1, d.atk * 1.08 - e.def * 0.5) * Math.min(d.combo, 2.2);
  const eHit = Math.max(1, e.atk - d.def * 0.5) * d.taken * e.hits * 0.65;
  const r = (S.player.hp / eHit) / (e.hp / myHit);
  return r > 2.2 ? 0 : r > 1.1 ? 1 : 2;
}
function meetPanel() {
  if (mode !== 'meet') return;
  const e = B.e, dg = danger(e);
  panel(h('div', { class: 'card' },
    h('h2', {}, e.name, h('span', { class: 'grade' }, `Lv ${e.lv}`), e.boss ? h('span', { class: 'boss' }, '頭目') : null, h('span', { class: `danger d${dg}` }, DANGER[dg])),
    h('div', { class: 'meta' }, `${ARCH[e.arch].n}・背中に${SIZE_N[e.box.size]}を背負っている`),
    h('div', { class: 'estats' }, h('span', {}, '体力 ', h('b', {}, e.maxHp)), h('span', {}, '攻撃 ', h('b', {}, Math.round(e.atk))), h('span', {}, '守り ', h('b', {}, Math.round(e.def))), h('span', {}, '1 回に ', h('b', {}, e.hits), ' 連続')),
    B.shook ? h('div', { class: 'hintline' }, h('em', {}, '箱を振った音'), R.HINT_TEXT[B.hint]) : null,
    h('div', { class: 'row' },
      B.shook ? null : h('button', { class: 'btn ghost', id: 'bShake', onclick: shakeFoeBox }, '箱の音を聞く'),
      h('button', { class: 'btn ghost', id: 'bPass', onclick: passFoe }, '見逃す'),
      h('button', { class: 'btn red', id: 'bFight', onclick: () => { SND.tap(); startBattle(); } }, '奪う'),
    ),
  ));
}
function shakeFoeBox() {
  if (B.shook) return;
  B.shook = true;
  SND.shake(B.hint);
  const bx = foe.box;
  if (bx) { const r0 = bx.rotation.z; tween(0.5, t => { bx.rotation.z = r0 + Math.sin(t * Math.PI * 6) * 0.15 * (1 - t); }); }
  meetPanel();
}
function passFoe() {
  SND.tap();
  mode = 'busy'; panel();
  const f = foe; foe = null;
  f.play('walk'); faceCam(f);
  const x0 = f.root.position.x, z0 = f.root.position.z;
  tween(1.8, t => { f.root.position.x = x0 + (1.0 - x0) * Math.min(1, t * 3); f.root.position.z = z0 + 6 * t; }, () => disposeObj(f.root));
  setTimeout(walk, 450);
}

// ---------- 戦い ----------
// phase: 'menu'（何をするか選ぶ）/ 'ring'（攻撃の輪）/ 'enemy'（相手の攻撃を受ける）/ 'anim' / 'end'
function startBattle() {
  mode = 'battle';
  const e = B.e;
  S.player.gritUsed = false;
  Object.assign(B, { phase: 'anim', combo: 0, ring: null, atk: null });
  panel(); guide(null);
  tween(0.5, t => {
    const k = easeIO(t);
    player.root.position.lerpVectors(SPOT.player, SPOT.pBattle, k);
    foe.root.position.lerpVectors(SPOT.eMeet, SPOT.eBattle, k);
  }, () => { faceTo(player, foe); faceTo(foe, player); player.play('ready'); foe.play('ready'); });
  player.play('walk'); foe.play('walk');
  road.setView('battle');
  obE.querySelector('p').replaceChildren(e.name, h('em', {}, `Lv ${e.lv}`));
  obE.hidden = obP.hidden = false;
  const first = rng() < R.derived(S.player).init;
  setTimeout(() => {
    if (first) { toast('先手を取った'); playerTurn(); }
    else { toast(h('b', {}, e.name), ' が先に動いた'); enemyTurn(); }
  }, 650);
}
function playerTurn() {
  if (mode !== 'battle') return;
  B.phase = 'menu'; B.combo = 0;
  const p = S.player;
  const fc = R.fleeChance(p, B.e);
  guide(null);
  panel(h('div', { class: 'acts' },
    h('button', { class: 'btn ghost', style: 'background:rgba(20,24,34,.86);color:#eef0f6;box-shadow:inset 0 0 0 1px rgba(200,210,240,.2)', id: 'bItem', disabled: !S.herbs.salve && !S.herbs.styptic, onclick: battleHerbs }, '薬', h('small', {}, `${S.herbs.salve}・${S.herbs.styptic}`)),
    h('button', { class: 'btn ghost', style: 'background:rgba(20,24,34,.86);color:#eef0f6;box-shadow:inset 0 0 0 1px rgba(200,210,240,.2)', id: 'bFlee', onclick: tryFlee }, '逃げる', h('small', {}, `${Math.round(fc * 100)}%`)),
    h('button', { class: 'btn red big', id: 'bAttack', onclick: () => { SND.tap(); beginAttack(); } }, '斬りかかる', h('small', {}, `連撃 ${R.derived(p).combo} 回まで`)),
  ));
}
function battleHerbs() {
  SND.tap();
  sheet(() => [
    h('h3', {}, '薬を使う（1 手使う）'),
    ...Object.keys(HERBS).map(k => h('div', { class: 'shopRow' }, h('div', {}, `${HERBS[k].n}（${S.herbs[k]}）`, h('small', {}, HERBS[k].txt)),
      h('button', { class: 'btn green', disabled: !S.herbs[k], onclick: () => { if (useHerb(k, true)) { closeSheet(); panel(); setTimeout(endPlayerTurn, 500); } } }, '使う'))),
  ]);
}
function tryFlee() {
  SND.tap(); panel();
  B.phase = 'anim';
  if (rng() < R.fleeChance(S.player, B.e)) {
    toast('うまく逃げた');
    faceCam(player); player.play('run');
    const z0 = player.root.position.z;
    tween(0.7, t => { player.root.position.z = z0 + 2.2 * t; });
    setTimeout(() => fade(() => { removeFoe(); walk(); }), 500);
  } else {
    SND.denied(); popAt(headTop(player), '逃げられない！', 'bad');
    setTimeout(enemyTurn, 700);
  }
}

// 攻撃の輪
const TR = 50; // 的の半径（px）
function beginAttack() {
  panel(); B.phase = 'ring'; B.combo = 0;
  guide('輪が白い円に重なった瞬間にタップ');
  spawnRing(300);
}
function spawnRing(delay = 0) {
  const d = R.derived(S.player);
  B.ring = { t0: performance.now() + delay, dur: 1050 * Math.pow(0.86, B.combo), tol: TR * d.ring * 1.6, done: false };
}
function ringState(now = performance.now()) {
  const r = B.ring; if (!r) return null;
  const p = (now - r.t0) / r.dur;
  return { p, rad: TR * 3 * (1 - p), started: now >= r.t0 };
}
function ringTap() {
  const r = B.ring; if (!r || r.done) return;
  const st = ringState(); if (!st.started) return;
  const diff = Math.abs(st.rad - TR);
  const q = diff <= r.tol * 0.4 ? 'perfect' : diff <= r.tol ? 'good' : 'miss';
  resolveRing(q);
}
const SLASH_ANGLE = [-0.75, 0.05, -1.5, 0.3];
function resolveRing(q) {
  const r = B.ring; if (!r || r.done) return;
  r.done = true; B.ring = null;
  const e = B.e;
  guide(null);
  const style = B.combo % 4, fast = B.combo > 0;
  const home = SPOT.pBattle, hit = nearOf(player, foe, 0.6);
  // 踏み込んで、振り抜いて、戻る
  player.play('attack', { style, fast }); SND.swing();
  const p0 = player.root.position.clone();
  tween(fast ? 0.08 : 0.13, t => { player.root.position.lerpVectors(p0, hit, ease(t)); });
  const back = () => tween(0.22, t => { player.root.position.lerpVectors(hit, home, easeIO(t)); });
  if (q === 'miss') {
    setTimeout(() => { SND.miss(); popAt(chest(foe), B.combo ? '途切れた' : '外れ', 'bad'); foe.play('guard'); back(); }, fast ? 140 : 200);
    setTimeout(endPlayerTurn, 650);
    return;
  }
  setTimeout(() => {
    const res = R.playerHit(S.player, e, q, B.combo, rng);
    SND.hit(res.crit);
    hitstop = res.crit ? 0.13 : 0.06;
    road.punch(res.crit ? 4 : 1.8);
    road.slashAt(chest(foe), res.crit ? 0xffe86a : 0xfff2d0, res.crit, SLASH_ANGLE[style]);
    road.burst(chest(foe), 0xff5a3a, res.crit ? 36 : 18, 1.5, { life: 0.5, gravity: 4, spread: 0.2 });
    road.burst(chest(foe), 0xfff0c0, res.crit ? 16 : 8, 2.4, { life: 0.25, gravity: 0, spread: 0.05, up: 0.2 });
    foe.hurt();
    if (e.hp > 0) { const f = foe, fz = f.root.position.z; tween(0.3, t => { f.root.position.z = fz - Math.sin(t * Math.PI) * (res.crit ? 0.25 : 0.12); }); }
    road.shake(res.crit ? 0.06 : 0.03, 0.22);
    if (res.crit) flash();
    popAt(chest(foe), res.crit ? `会心 ${res.dmg}` : `${res.dmg}`, res.crit ? 'crit' : 'good');
    if (res.bleed) setTimeout(() => popAt(headTop(foe), '出血', 'bad'), 200);
    if (res.stun) setTimeout(() => popAt(headTop(foe), '気絶', 'crit'), 300);
    setTimeout(back, 120);
    if (e.hp <= 0) { B.phase = 'end'; slowmo = 0.8; road.punch(5); setTimeout(win, 380); return; }
    B.combo++;
    if (B.combo < R.derived(S.player).combo) spawnRing(300);
    else setTimeout(endPlayerTurn, 550);
  }, fast ? 130 : 190);
}
function endPlayerTurn() {
  if (mode !== 'battle') return;
  const p = S.player;
  if (p.bleed) {
    const v = R.bleedDmg(R.derived(p).maxHp);
    p.hp = Math.max(0, p.hp - v); popAt(headTop(player), `出血 -${v}`, 'bad'); hud();
    if (p.hp <= 0) { setTimeout(lose, 500); return; }
  }
  B.phase = 'anim';
  if (B.e.stun) {
    B.e.stun = false; foe.play('stun');
    popAt(headTop(foe), '動けない', 'crit');
    setTimeout(() => { foe.play('ready'); endEnemyTurn(); }, 900);
    return;
  }
  setTimeout(enemyTurn, 350);
}
// 相手の攻撃：矢印の向きへ、輪が重なるときにスワイプ
async function enemyTurn() {
  if (mode !== 'battle') return;
  const e = B.e;
  panel();
  B.phase = 'enemy';
  guide('輪が重なる瞬間に、矢印の向きへ払う');
  for (let i = 0; i < e.hits; i++) {
    if (mode !== 'battle') return;
    const dirs = Object.keys(DIRS);
    const dir = dirs[Math.floor(rng() * dirs.length)];
    const dur = Math.max(560, 1050 - Math.min(420, e.lv * 9) + rng() * 300) * (e.boss ? 0.92 : 1) * (i ? 0.85 : 1);
    const t0 = performance.now() + 120;
    const style = Math.floor(rng() * 4);
    B.atk = { t0, dur, strike: t0 + dur, dir, res: null, swung: false, style };
    SND.warn();
    foe.play('windup', { style });
    await new Promise(res => { B.atk.finish = res; });
    if (S.player.hp <= 0) return;
    if (B.e.hp <= 0) return;
    await wait(300);
  }
  B.atk = null;
  guide(null);
  endEnemyTurn();
}
function swipe(dir) {
  const a = B && B.atk; if (!a || a.res) return;
  const rem = a.strike - performance.now();
  const d = R.derived(S.player);
  if (dir !== a.dir) { a.res = 'miss'; a.why = '向きが違う'; return; }
  if (rem > d.guardMs) { a.res = 'miss'; a.why = '早い'; return; }
  a.res = rem <= d.justMs ? 'just' : 'guard';
}
function strike() {
  const a = B.atk; if (!a || a.done) return;
  a.done = true;
  const g = a.res || 'miss';
  // 相手が踏み込んで斬る
  foe.play('attack', { style: a.style, fast: true }); SND.swing();
  const eHome = SPOT.eBattle, eHit = nearOf(foe, player, 0.62);
  tween(0.09, t => { foe.root.position.lerpVectors(eHome, eHit, ease(t)); });
  setTimeout(() => tween(0.25, t => { if (foe) foe.root.position.lerpVectors(eHit, eHome, easeIO(t)); }), 260);
  setTimeout(() => {
    const res = R.enemyHit(S.player, B.e, g, rng);
    if (g === 'just') {
      SND.parry(); player.play('guard'); hitstop = 0.12; road.punch(3); flash();
      popAt(headTop(player), '見切り！', 'crit');
      road.burst(chest(player).add(new THREE.Vector3(0, 0.15, -0.35)), 0xfff0a0, 36, 2, { life: 0.5, gravity: 2 });
      setTimeout(() => { player.play('attack', { style: 1, fast: true }); SND.swing(); road.slashAt(chest(foe), 0xbfe8ff, false, 0.05); }, 200);
      // 見切ると、軽く斬り返す
      const c = R.playerHit(S.player, B.e, 'good', 0, () => 0.5);
      const back = Math.max(1, Math.round(c.dmg * 0.3));
      B.e.hp = Math.max(0, B.e.hp + c.dmg - back);
      setTimeout(() => { foe.hurt(); SND.hit(false); popAt(chest(foe), `返し ${back}`, 'good'); if (B.e.hp <= 0) { B.phase = 'end'; B.atk = null; setTimeout(win, 400); } }, 180);
    } else if (g === 'guard') {
      SND.guard(); player.play('guard'); hitstop = 0.05;
      popAt(headTop(player), `防いだ -${res.dmg}`, 'good');
      road.burst(chest(player).add(new THREE.Vector3(0, 0.15, -0.35)), 0xbfd8ff, 18, 1.5, { life: 0.4, gravity: 3 });
    } else {
      SND.hurt(); player.hurt(); flash('red'); road.shake(0.06, 0.3); road.punch(2.5); hitstop = 0.08;
      road.slashAt(chest(player), 0xff8a6a, false, SLASH_ANGLE[a.style]);
      popAt(headTop(player), a.why ? `${a.why} -${res.dmg}` : `-${res.dmg}`, 'bad');
      road.burst(chest(player), 0xff5a3a, 18, 1.2, { life: 0.5, gravity: 4, spread: 0.2 });
    }
    if (res.bleed) setTimeout(() => popAt(chest(player), '出血', 'bad'), 250);
    if (res.grit) setTimeout(() => { popAt(headTop(player), '踏みとどまった', 'crit'); SND.parry(); }, 300);
    hud();
    if (S.player.hp <= 0) { B.atk = null; setTimeout(lose, 500); }
    a.finish && a.finish();
  }, 120);
}
function endEnemyTurn() {
  if (mode !== 'battle') return;
  const e = B.e;
  if (e.bleed && e.hp > 0) {
    const v = R.bleedDmg(e.maxHp);
    e.hp = Math.max(0, e.hp - v); popAt(headTop(foe), `出血 -${v}`, 'bad');
    if (e.hp <= 0) { setTimeout(win, 500); return; }
  }
  setTimeout(playerTurn, 250);
}

// ---------- 勝ち負け ----------
function win() {
  if (mode !== 'battle') return;
  mode = 'busy'; B.phase = 'end'; B.ring = null; B.atk = null;
  guide(null); panel();
  const e = B.e, p = S.player;
  foe.play('down'); SND.hit(true);
  { const fz = foe.root.position.z; tween(0.6, t => { if (foe) foe.root.position.z = fz - 0.5 * ease(t); }); }
  road.shake(0.04, 0.3);
  const rw = R.winRewards(p, e, rng);
  earn(rw.gold); S.wins++;
  S.foes[e.arch] = (S.foes[e.arch] || 0) + 1;
  setTimeout(() => { player.play('win'); SND.coins(5); popAt(headTop(foe), `+${yen(rw.gold)}円`); }, 500);
  setTimeout(() => popAt(headTop(player), `経験 +${rw.xp}`, 'good'), 800);
  const ups = R.gainXp(p, rw.xp);
  if (ups) setTimeout(() => levelUpFx(ups), 1200);
  if (e.boss) {
    S.bossMeter[S.road] = 0;
    const first = !S.cleared.includes(S.road);
    if (first) S.cleared.push(S.road);
    setTimeout(() => {
      SND.fanfare(); flash();
      const i = R.roadIndex(S.road);
      toast(h('b', {}, e.name), ' を倒した！');
      if (first && ROADS[i + 1]) setTimeout(() => toast('次の街道が開いた：', h('b', {}, ROADS[i + 1].n)), 900);
    }, 900);
  }
  hud(); save();
  obE.hidden = true;
  setTimeout(dropBox, 1500);
}
function lose() {
  if (mode !== 'battle') return;
  mode = 'down'; B.ring = null; B.atk = null; guide(null);
  player.play('down'); SND.down(); flash('red');
  foe.play('win');
  const lost = Math.floor(S.money / 2);
  S.money -= lost; S.losses++;
  const p = S.player;
  p.hp = Math.max(1, Math.round(R.derived(p).maxHp * 0.5)); p.bleed = false;
  hud(); save();
  setTimeout(() => panel(h('div', { class: 'card' },
    h('h2', {}, '力尽きた…'),
    h('div', { class: 'meta' }, `通りがかりの荷車に拾われて、町へ運ばれた。財布の中身が半分なくなっていた（-${yen(lost)}円）`),
    h('div', { class: 'row' }, h('button', { class: 'btn', id: 'bWake', onclick: () => { SND.tap(); fade(() => goTown({ instant: true })); } }, '町で目を覚ます')),
  )), 1200);
}

// ---------- 奪った箱を開ける ----------
let cur = null;
function dropBox() {
  const e = B.e;
  const bx = foe.box;
  mode = 'box';
  let obj;
  if (bx) { scene.attach(bx); obj = bx; foe.box = null; }
  else { obj = null; }
  const p0 = obj.position.clone(), s0 = obj.scale.x, rx = obj.rotation.x, ry = obj.rotation.y, rz = obj.rotation.z;
  const ry1 = 0;
  tween(0.7, t => {
    const k = easeIO(t);
    obj.position.lerpVectors(p0, SPOT.box, k); obj.position.y += Math.sin(t * Math.PI) * 0.6;
    obj.scale.setScalar(s0 + (1 - s0) * k);
    obj.rotation.set(rx * (1 - k), ry + (ry1 - ry) * k, rz * (1 - k));
  }, () => { SND.place(); road.burst(SPOT.box.clone().add(new THREE.Vector3(0, 0.05, 0)), 0xc8b89a, 20, 0.8, { life: 0.6, up: 0.4 }); });
  // 倒れた相手は消える
  const f = foe; foe = null;
  setTimeout(() => { const y0 = f.root.position.y; tween(0.8, t => { f.root.position.y = y0 - 0.6 * t; f.root.scale.setScalar((e.boss ? 1.3 : 1) * (1 - t * 0.3)); }, () => disposeObj(f.root)); }, 600);
  player.root.position.set(-0.85, 0, 0.45); player.root.rotation.y = Math.PI * 0.8;
  cur = { obj, loot: B.loot, latched: 0, lid: 0, opened: false, show: null };
  road.setView('box');
  obP.hidden = true;
  setTimeout(() => { guide('留め具をタップして外す'); }, 700);
}
function unlatchNext(piv) {
  const L = cur.obj.userData.latches;
  piv = piv || L.find(l => !l.userData.open);
  if (!piv || piv.userData.open) return;
  piv.userData.open = true;
  SND.latch();
  tween(0.25, t => { piv.rotation.x = -2.3 * ease(t); });
  cur.latched++;
  road.burst(piv.getWorldPosition(new THREE.Vector3()), 0xffe0a0, 8, 0.6, { life: 0.4, gravity: 2 });
  if (cur.latched >= L.length) { mode = 'lid'; setTimeout(() => guide('ふたをタップして開ける'), 250); }
}
function lootGrade(l) { return l.type === 'gear' ? l.gear.grade : l.type === 'item' ? l.item.grade : l.type === 'money' ? 1 : -1; }
function openLid() {
  if (mode !== 'lid') return;
  mode = 'busy'; guide(null);
  const lid = cur.obj.userData.lid;
  const g = lootGrade(cur.loot);
  SND.creak(0.5);
  road.glow.position.copy(cur.obj.position).add(new THREE.Vector3(0, 0.35, 0));
  road.glow.color.setHex(GLOW[Math.max(0, g)]);
  tween(0.5, t => { lid.rotation.x = -1.95 * ease(t); road.glow.intensity = g < 0 ? 0 : ease(t) * (0.8 + g * 1.2); }, reveal);
}
function reveal() {
  const l = cur.loot;
  S.opened++;
  const top = cur.obj.position.clone().add(new THREE.Vector3(0, cur.obj.userData.bh, 0));
  road.shake(0.02, 0.2);
  if (l.type === 'empty') {
    SND.empty(); road.glow.intensity = 0;
    road.burst(top, 0x8a7a66, 40, 0.8, { life: 1.2, gravity: -0.2, spread: 0.3, up: 0.6 });
    resultCard(h('h2', {}, '中は空っぽだった'), h('div', { class: 'meta' }, '奪ってみたら、何も入っていなかった。そういう夜もある'), []);
    return;
  }
  if (l.type === 'money') {
    SND.coins(10);
    road.burst(top, 0xffd36a, 70, 1.6, { life: 1.1 });
    earn(l.value); hud();
    resultCard(h('h2', {}, `小判の袋 +${yen(l.value)}円`), h('div', { class: 'meta' }, '箱の底にずっしり詰まっていた'), []);
    popAt(top, `+${yen(l.value)}円`, 'big');
    return;
  }
  const grade = l.type === 'gear' ? l.gear.grade : l.item.grade;
  const col = GLOW[grade];
  let g;
  if (l.type === 'gear') { g = makeGear(l.gear); }
  else { g = makeItem(l.item); setDirt(g, 0); addToBookSafe(l.item); }
  const fin = 0.55;
  g.scale.setScalar(0.05); g.position.copy(cur.obj.position).add(new THREE.Vector3(0, 0.05, 0));
  scene.add(g); cur.show = g;
  SND.open(grade);
  road.halo.material.color.setHex(col);
  const start = g.position.clone(), end = new THREE.Vector3(SPOT.box.x, 0.66, SPOT.box.z + 0.05);
  const glowK = IGRADES[grade].glow;
  tween(1.1, t => {
    const k = ease(t);
    g.position.lerpVectors(start, end, k); g.scale.setScalar(0.05 + (fin - 0.05) * k); g.rotation.y = (1 - k) * 4;
    road.halo.position.copy(g.position).add(new THREE.Vector3(0, fin * 0.45, -0.1));
    road.halo.material.opacity = 0.12 + glowK * 0.3 * (1 - t * 0.5); road.halo.scale.setScalar(0.8 + glowK * 0.8);
  });
  road.burst(top, col, 30 + grade * 40, 1.4 + grade * 0.4, { life: 1.1 + grade * 0.2 });
  if (grade >= 2) { road.shake(0.05, 0.4); setTimeout(() => road.burst(end.clone().add(new THREE.Vector3(0, 0.3, 0)), col, 80, 2.2, { life: 1.4, gravity: 1.5 }), 500); }
  if (grade >= 3) { flash(); setTimeout(() => SND.fanfare(), 400); }
  road.setView('item');
  const o = cur.obj, oz = o.position.z, oy = o.position.y;
  tween(0.8, t => { const k = easeIO(t); o.position.z = oz - 0.5 * k; o.position.y = oy - 0.7 * k; });
  setTimeout(() => (l.type === 'gear' ? gearCard(l.gear) : itemCard(l.item)), 1000);
}
let bookNew = false;
function addToBookSafe(it) {
  bookNew = addToBook(S, it);
  if (bookNew) setTimeout(() => { SND.newKind(); toast('図鑑に新しく載った：', h('b', {}, kindOf(it.kind).n)); }, 900);
}
function resultCard(title, meta, buttons) {
  mode = 'result';
  save();
  panel(h('div', { class: 'card' }, title, meta, ...[].concat(buttons.length ? [] : [h('div', { class: 'row' }, h('button', { class: 'btn', id: 'bNext', onclick: () => { SND.tap(); closeBox(); } }, '先へ進む'))]), ...buttons));
}
function lootButtons(x) {
  const full = S.bag.length >= BAG_MAX;
  return [
    full ? h('button', { class: 'btn ghost', id: 'bLeave', onclick: () => { SND.tap(); toast('持ち物がいっぱいなので、置いていった'); closeBox(); } }, '置いていく', h('small', {}, '持ち物がいっぱい')) : null,
    h('button', { class: 'btn', id: 'bBag', disabled: full, onclick: () => { S.bag.push(x); SND.place(); toast(h('b', {}, itemName(x)), ' を持ち物に入れた'); closeBox(); } }, '持ち物へ', h('small', {}, `${S.bag.length} / ${BAG_MAX}`)),
    isGear(x) ? h('button', { class: 'btn green', id: 'bEquip', onclick: () => { equip(x); toast(h('b', {}, R.gearName(x)), ' を身につけた'); closeBox(); } }, '装備する') : null,
  ];
}
function gearCard(g) {
  resultCard(
    h('h2', {}, R.gearName(g), gradeTag(g)),
    h('div', { class: 'meta' }, `${slotName(g.slot)}・${gearLine(g)}`),
    [compare(g), h('div', { class: 'row' }, ...lootButtons(g))],
  );
}
function itemCard(it) {
  resultCard(
    h('h2', {}, kindOf(it.kind).n, h('span', { class: `grade g${it.grade}` }, IGRADES[it.grade].n), bookNew ? h('span', { class: 'newb' }, '図鑑に新しく') : null),
    h('div', { class: 'meta' }, `値打ち ${yen(R.itemValue(it))}円。町の商店で売れる。棚に飾ることもできる`),
    [h('div', { class: 'row' }, ...lootButtons(it))],
  );
}
function closeBox() {
  if (!cur) return;
  const c = cur; cur = null;
  panel(); road.glow.intensity = 0; road.halo.material.opacity = 0;
  disposeObj(c.obj); disposeObj(c.show);
  hud(); save();
  walk();
}

// ---------- 入力 ----------
let down = null;
const uiHit = t => t.closest && t.closest('button, #sheet, #panel .card, #hud');
window.addEventListener('pointerdown', e => {
  if (mode === 'title' || uiHit(e.target)) { down = null; return; }
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
  // 輪は指が触れた瞬間に判定する（離すまで待つと遅れる）
  if (mode === 'battle' && B && B.phase === 'ring') { ringTap(); down.used = true; }
});
window.addEventListener('pointermove', e => {
  if (!down || down.used) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (Math.hypot(dx, dy) > 34 && mode === 'battle' && B && B.atk) {
    down.used = true;
    swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  }
});
window.addEventListener('pointerup', e => {
  const d = down; down = null;
  if (!d || d.used) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (Math.hypot(dx, dy) > 34) {
    if (mode === 'battle' && B && B.atk) swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    if (mode === 'lid' && dy < -30) openLid();
    return;
  }
  tap(e.clientX, e.clientY);
});
function tap(x, y) {
  if (mode === 'box') {
    const hit = road.pick(x, y, [cur.obj]);
    if (hit.length) {
      let o = hit[0].object; while (o && !o.userData.latchOf && o !== cur.obj) o = o.parent;
      unlatchNext(o && o.userData.latchOf ? o.userData.latchOf : null);
    } else unlatchNext(null);
  } else if (mode === 'lid') openLid();
  else if (mode === 'town') {
    const hit = road.pick(x, y, [road.shelfRoot]);
    if (hit.length) shelfMode();
  }
}
function toggleMute() { setMuted(!isMuted()); $('mute').classList.toggle('off', isMuted()); try { localStorage.setItem('nazobako:mute', isMuted() ? '1' : '0'); } catch (e) { /* なし */ } }
$('mute').addEventListener('click', () => { toggleMute(); SND.tap(); });

// ---------- 輪と矢印を描く ----------
const fx = $('fx'), fctx = fx.getContext('2d');
function drawFx() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = fx.clientWidth, H = fx.clientHeight;
  if (fx.width !== Math.round(W * dpr) || fx.height !== Math.round(H * dpr)) { fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr); }
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fctx.clearRect(0, 0, W, H);
  if (mode !== 'battle' || !B) return;
  const now = performance.now();
  if (B.ring && foe) {
    const st = ringState(now);
    if (st.rad < TR - B.ring.tol) { resolveRing('miss'); return; }
    if (!st.started) return;
    const c = road.toScreen(chest(foe));
    const tol = B.ring.tol;
    fctx.lineWidth = tol * 2; fctx.strokeStyle = 'rgba(255,255,255,.13)';
    fctx.beginPath(); fctx.arc(c.x, c.y, TR, 0, Math.PI * 2); fctx.stroke();
    fctx.lineWidth = 3; fctx.strokeStyle = 'rgba(255,255,255,.9)';
    fctx.beginPath(); fctx.arc(c.x, c.y, TR, 0, Math.PI * 2); fctx.stroke();
    const near = Math.abs(st.rad - TR) <= tol;
    fctx.lineWidth = near ? 6 : 4; fctx.strokeStyle = near ? '#ffe86a' : 'rgba(255,190,90,.95)';
    fctx.shadowColor = '#ffb040'; fctx.shadowBlur = near ? 16 : 6;
    fctx.beginPath(); fctx.arc(c.x, c.y, Math.max(2, st.rad), 0, Math.PI * 2); fctx.stroke();
    fctx.shadowBlur = 0;
    if (B.combo) { fctx.font = '900 16px "Zen Maru Gothic", sans-serif'; fctx.fillStyle = '#fff'; fctx.textAlign = 'center'; fctx.fillText(`${B.combo + 1} 連目`, c.x, c.y - TR * 1.2 - 8); }
  }
  const a = B.atk;
  if (a && !a.done) {
    const rem = a.strike - now;
    if (rem < -70) { strike(); return; }
    if (now < a.t0) return;
    const c = road.toScreen(chest(player));
    const p = 1 - Math.max(0, rem) / a.dur;
    const rad = TR + TR * 2 * (1 - p);
    fctx.lineWidth = 3; fctx.strokeStyle = 'rgba(255,255,255,.85)';
    fctx.beginPath(); fctx.arc(c.x, c.y, TR, 0, Math.PI * 2); fctx.stroke();
    const col = a.res === 'just' ? '#ffe86a' : a.res === 'guard' ? '#9fd8ff' : a.res === 'miss' ? '#888' : '#ff6a4a';
    fctx.lineWidth = 5; fctx.strokeStyle = col; fctx.shadowColor = col; fctx.shadowBlur = 10;
    fctx.beginPath(); fctx.arc(c.x, c.y, rad, 0, Math.PI * 2); fctx.stroke();
    fctx.shadowBlur = 0;
    // 矢印
    const ang = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[a.dir];
    fctx.save(); fctx.translate(c.x, c.y); fctx.rotate(ang);
    fctx.fillStyle = a.res ? col : '#fff'; fctx.shadowColor = '#000'; fctx.shadowBlur = 8;
    fctx.beginPath(); fctx.moveTo(30, 0); fctx.lineTo(4, -22); fctx.lineTo(4, -9); fctx.lineTo(-26, -9); fctx.lineTo(-26, 9); fctx.lineTo(4, 9); fctx.lineTo(4, 22); fctx.closePath(); fctx.fill();
    fctx.restore();
    if (rem <= 0 && !a.done && rem > -70 && a.res) strike();
  }
}

// ---------- 毎フレーム ----------
let last = performance.now(), saveT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  // 当たった瞬間は少し止め、とどめはゆっくり
  let dw = dt;
  if (hitstop > 0) { hitstop -= dt; dw = 0; } else if (slowmo > 0) { slowmo -= dt; dw = dt * 0.3; }
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i]; a.t += dw;
    const k = Math.min(1, a.t / a.dur);
    a.fn(k);
    if (k >= 1) { anims.splice(i, 1); a.done && a.done(); }
  }
  if (S && mode !== 'title') {
    const inc = R.shelfIncome(S);
    if (inc > 0) S.money += inc * dt;
    if (Math.floor(S.money) !== shownMoney) { shownMoney = Math.floor(S.money); $('money').textContent = yen(shownMoney); }
    saveT += dt; if (saveT > 5) { saveT = 0; save(); }
  }
  if (mode === 'walk') {
    // 持ち物を開いている間は立ち止まる
    const stop = !$('sheet').hidden;
    if (stop !== (road.speed === 0)) { road.setSpeed(stop ? 0 : 1.6); player.play(stop ? 'idle' : 'walk'); }
  }
  if (mode === 'walk' && road.speed > 0) {
    walkT += dt; footT += dt;
    if (footT > 0.33) { footT = 0; SND.step(); }
    if (walkT > STEP_SEC) { walkT = 0; doStep(); }
  }
  player.update(dw);
  if (foe) foe.update(dw);
  road.update(Math.max(dw, dt * 0.15));
  if (!obE.hidden && foe && B) setOb(obE, foe, B.e.hp, B.e.maxHp, B.e.bleed, B.e.stun);
  if (!obP.hidden) { const p = S.player; setOb(obP, player, p.hp, R.derived(p).maxHp, p.bleed, false); }
  drawFx();
  road.render();
  requestAnimationFrame(frame);
}

// ---------- はじまり ----------
function boot() {
  S = load();
  try { if (localStorage.getItem('nazobako:mute') === '1') { setMuted(true); $('mute').classList.add('off'); } } catch (e) { /* なし */ }
  player.setWeapon(S.player.gear.weapon.base);
  const off = R.offlineGain(S, Date.now());
  shownMoney = -1;
  road.setTown(true);
  buildShelf();
  road.setView('town', true);
  requestAnimationFrame(frame);
  $('go').disabled = false; $('go').textContent = S.wins || S.steps ? 'つづける' : 'はじめる';
  $('go').addEventListener('click', () => {
    unlockAudio(); SND.tap();
    $('start').classList.add('out'); setTimeout(() => $('start').remove(), 600);
    $('hud').hidden = false;
    if (off.gain >= 1) { earn(off.gain); setTimeout(() => toast('留守の間に、棚の品が ', h('b', {}, `${yen(off.gain)}円`), ' 稼いだ'), 600); }
    goTown();
    if (!S.wins && !S.steps) setTimeout(() => toast('まずは「街道へ出る」。相手の背中の箱を奪おう'), 900);
  }, { once: true });
}
boot();

// 確かめ用（自動テストから使う）
window.__rpg = {
  get state() { return S; }, get mode() { return mode; }, get phase() { return B && B.phase; }, get battle() { return B; },
  meet: (boss, arch) => { let e = R.rollEnemy(S.road, rng, { boss: !!boss }); if (arch) for (let i = 0; i < 200 && e.arch !== arch; i++) e = R.rollEnemy(S.road, rng, { boss: !!boss }); meet(e); },
  go: id => { S.road = id; return startRoad(); },
  hit: q => resolveRing(q),
  guard: g => { if (B && B.atk) { B.atk.res = g; B.atk.strike = performance.now(); } },
  _setLoot: () => { if (cur && B) cur.loot = B.loot; },
  _save: () => save(),
  boxCenter: () => (cur ? road.toScreen(cur.obj.position.clone().add(new THREE.Vector3(0, 0.2, 0))) : null),
};
