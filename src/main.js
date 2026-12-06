// なぞ箱屋：画面と遊びの流れ。
import * as THREE from 'three';
import * as L from './logic.js';
import { GRADES, REPAIRS, MARKETS, KINDS, CATS, SIZES, BOX_LOOKS } from './logic.js';
import { SHELF, APPEAL, STAR_ADD, KIND_ADD, CAT_ADD, PRESTIGE_MIN, FREE_BOX_SEC } from './data.js';
import { createStage, LAYOUT, slotPos, snapItem } from './stage.js';
import { makeBox, makeItem, makeJunk, setDirt, addScar } from './models.js';
import { SND, unlockAudio, setMuted, isMuted, buzz } from './audio.js';

const $ = id => document.getElementById(id);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v; // 固定の文言だけに使う
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
};
const yen = n => L.fmt(n);
// 稼ぎの速さを読みやすい単位で
const pace = r => (r >= 1 ? ['毎秒', r] : r * 60 >= 1 ? ['毎分', r * 60] : ['毎時', r * 3600]);
const paceText = r => { const [u, v] = pace(r); return `${u} +${yen(v)}円`; };
const rng = Math.random;
const GLOW = [0xffe2a8, 0x8fd0ff, 0xffd36a, 0xff8ad8];
const SAVE_KEY = 'nazobako:v1';

// ---------- 保存 ----------
let S;
function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { raw = null; }
  return L.normalize(raw, Date.now());
}
function save() {
  S.time = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 保存できない環境 */ }
}

// ---------- 舞台 ----------
const stage = createStage($('c'));
const { scene } = stage;
let trayObjs = []; // [{box, obj, base}]
let shelfObjs = []; // state.shelf と同じ順
let cur = null; // 開けている箱
let mode = 'title';
let selected = -1;
const anims = [];
function tween(dur, fn, done) { anims.push({ t: 0, dur, fn, done }); }
const ease = t => 1 - Math.pow(1 - t, 3);
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function disposeObj(o) {
  if (!o) return;
  o.parent && o.parent.remove(o);
  o.traverse(c => { if (c.isMesh) { c.geometry.dispose(); (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => m.dispose()); } });
}

// ---------- 箱を並べる ----------
function fillTray() {
  const m = L.marketOf(S.market);
  for (let i = 0; i < 3; i++) if (!S.tray[i] || S.tray[i].market !== m.id) S.tray[i] = L.rollBox(m, null, rng);
  save();
}
function buildTray(animIn) {
  trayObjs.forEach(t => disposeObj(t.obj));
  trayObjs = S.tray.map((box, i) => {
    const obj = makeBox(box.look, box.size, box.seed);
    const base = LAYOUT.tray[i].clone();
    obj.position.copy(base); obj.rotation.y = (i - 1) * -0.12;
    obj.traverse(c => { c.userData.trayIndex = i; });
    scene.add(obj);
    if (animIn) { obj.position.y = 1.4; tween(0.5 + i * 0.08, t => { obj.position.y = base.y + 1.4 * (1 - ease(t)) ; }, () => { SND.place(); }); }
    return { box, obj, base };
  });
}
function replaceTraySlot(i) {
  const m = L.marketOf(S.market);
  S.tray[i] = L.rollBox(m, null, rng);
  save();
}

// ---------- 棚 ----------
function buildShelf() {
  shelfObjs.forEach(o => disposeObj(o));
  shelfObjs = S.shelf.map((it, i) => placeOnShelf(it, i));
  updateStands();
}
function placeOnShelf(it, i) {
  const g = makeItem(it);
  if (it.scar) addScar(g, it.seed);
  setDirt(g, 0);
  g.scale.setScalar(0.46);
  g.position.copy(slotPos(i)).add(new THREE.Vector3(0, 0.025, 0));
  g.rotation.y = -0.35 + (i % 3) * 0.2;
  g.traverse(c => { c.userData.shelfIndex = i; });
  scene.add(g);
  return g;
}
function updateStands() {
  stage.stands.forEach((s, i) => { s.visible = i < S.slots; });
}
function reindexShelf() {
  shelfObjs.forEach((g, i) => {
    g.traverse(c => { c.userData.shelfIndex = i; });
    const p = slotPos(i).add(new THREE.Vector3(0, 0.025, 0));
    const from = g.position.clone();
    tween(0.35, t => g.position.lerpVectors(from, p, ease(t)));
  });
}

// ---------- 上の帯 ----------
let shownMoney = 0;
function hud() {
  const m = $('money');
  const target = S.money;
  if (Math.abs(target - shownMoney) < 1) shownMoney = target;
  m.textContent = yen(shownMoney);
  const r = L.incomePerSec(S);
  $('rate').innerHTML = '';
  $('rate').append(r > 0 ? h('span', {}, '飾った品の稼ぎ ', h('em', {}, paceText(r))) : h('span', {}, '品を棚に飾ると、お金を稼ぎ続ける'));
  $('shelfN').textContent = `${S.shelf.length}/${S.slots}`;
  $('bookN').textContent = `${L.bookStats(S).kinds}/${KINDS.length}`;
  $('shopDot').hidden = !(L.starsFor(S.totalRun) > 0 || canBuySomething());
}
function canBuySomething() {
  const sc = L.shelfCost(S);
  return (sc && S.money >= sc && S.shelf.length >= S.slots) || false;
}
function flashMoney(cls) { const m = $('money'); m.classList.remove('up', 'down'); void m.offsetWidth; m.classList.add(cls); setTimeout(() => m.classList.remove(cls), 600); }

// ---------- 手引き・知らせ ----------
function guide(t) { if (!t) { $('guide').hidden = true; return; } $('gTxt').textContent = t; $('guide').hidden = false; }
function toast(...parts) {
  const e = h('div', { class: 'toast' }, ...parts);
  $('toasts').append(e); setTimeout(() => e.remove(), 2700);
}
function popAt(v3, text, bad) {
  const p = stage.toScreen(v3);
  const e = h('div', { class: 'pop' + (bad ? ' bad' : ''), style: `left:${p.x}px;top:${p.y}px` }, text);
  document.body.append(e); setTimeout(() => e.remove(), 1200);
}
function flash(red) { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = 'on' + (red ? ' red' : ''); }

// ---------- 値札 ----------
const tagEls = new Map();
function setTag(key, pos3, build, cls = '') {
  let e = tagEls.get(key);
  if (!e) { e = h('div', { class: 'tag' }); $('tags').append(e); tagEls.set(key, e); e._sig = ''; }
  const sig = build.sig + cls;
  if (e._sig !== sig) { e.replaceChildren(...build.kids); e.className = 'tag ' + cls; e._sig = sig; }
  const p = stage.toScreen(pos3);
  e.style.left = p.x + 'px'; e.style.top = p.y + 'px';
  e._seen = true;
}
function sweepTags() { for (const [k, e] of tagEls) { if (!e._seen) { e.remove(); tagEls.delete(k); } e._seen = false; } }
const v3 = new THREE.Vector3();
function drawTags() {
  if (mode === 'tray') {
    trayObjs.forEach((t, i) => {
      if (!t.obj.parent) return;
      v3.copy(t.obj.position); v3.z += 0.32;
      const sz = L.sizeOf(t.box.size);
      const no = S.money < t.box.price;
      setTag('t' + i, v3, { sig: `${t.box.price}|${sz.n}|${no}`, kids: [h('b', {}, `${yen(t.box.price)}円`), h('span', {}, `${BOX_LOOKS[t.box.look].n}・${sz.n}`)] }, (i === selected ? 'sel' : '') + (no ? ' no' : ''));
    });
  }
  if (mode === 'shelf' || mode === 'shelfPick') {
    shelfObjs.forEach((g, i) => {
      v3.copy(g.position); v3.y -= 0.02; v3.z += 0.2;
      const it = S.shelf[i];
      const [u, val] = pace(L.itemIncome(it, S));
      setTag('s' + i, v3, { sig: `${it.uid}|${L.itemValue(it)}|${u}|${Math.floor(val)}`, kids: [h('b', {}, `+${yen(val)}`), h('span', {}, u)] }, 'mini' + (i === selected ? ' sel' : ''));
    });
  }
  sweepTags();
}

// ---------- 下の札 ----------
function panel(...kids) { kids = kids.filter(Boolean); const p = $('panel'); p.replaceChildren(...kids); p.hidden = !kids.length; }
function gradeBadge(it) {
  const g = GRADES[it.grade];
  return h('span', { class: 'grade g' + g.id }, g.n);
}

function marketChips() {
  const wrap = h('div', { class: 'mk' });
  for (const m of MARKETS) {
    const open = S.opened >= m.unlock;
    const c = h('button', { class: 'chip' + (m.id === S.market ? ' on' : '') + (open ? '' : ' lock'), onclick: () => {
      if (!open) { SND.denied(); toast(`${m.n}は、この店で箱を ${m.unlock} 個開けると仕入れられる`); return; }
      if (m.id === S.market) return;
      SND.tap(); S.market = m.id; fillTray(); selected = -1; buildTray(true); showTray();
    } }, m.n, open ? null : h('em', {}, `あと${m.unlock - S.opened}箱`));
    wrap.append(c);
  }
  requestAnimationFrame(() => { const on = wrap.querySelector('.on'); if (on) wrap.scrollLeft = on.offsetLeft - 20; });
  return wrap;
}

function freeButton() {
  const now = Date.now();
  if (L.freeBoxReady(S, now)) return h('div', { class: 'free' }, h('button', { class: 'freeb', onclick: openFree }, 'ひろい物が届いた　無料で開ける'));
  const w = L.freeBoxWait(S, now);
  return h('div', { class: 'free' }, h('button', { class: 'freeb wait', disabled: true }, `次のひろい物まで ${Math.floor(w / 60)}:${String(w % 60).padStart(2, '0')}`));
}

function showTray() {
  mode = 'tray';
  trayVisible(true);
  stage.setView('tray');
  guide(null);
  if (selected < 0) {
    const cheapest = Math.min(...S.tray.map(b => b.price));
    const tip = S.opened === 0 && S.openedAll === 0
      ? h('p', { class: 'tip' }, '箱をタップすると振って、中の音を聞ける')
      : S.money < cheapest ? h('p', { class: 'tip' }, 'お金が足りない。棚の品が稼ぐのを待つか、ひろい物を開ける') : null;
    panel(tip, freeButton(), marketChips());
    return;
  }
  const t = trayObjs[selected];
  const b = t.box, sz = L.sizeOf(b.size);
  const can = S.money >= b.price;
  panel(
    h('div', { class: 'card' },
      h('h2', {}, `${BOX_LOOKS[b.look].n}（${sz.n}）`),
      h('div', { class: 'meta' }, `${L.marketOf(b.market).n}で仕入れ`),
      h('div', { class: 'hintline' }, h('em', {}, '振ってみると（手がかりは 8 割ほど当たる）'), L.HINT_TEXT[b.hint]),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', onclick: () => { SND.shake(b.hint); wobble(t.obj); } }, 'もう一度振る'),
        h('button', { class: 'btn gold', disabled: !can, onclick: () => buy(selected) }, `${yen(b.price)}円で買う`, h('small', {}, can ? `残り ${yen(S.money - b.price)}円` : 'お金が足りない')),
      ),
    ),
  );
}

function wobble(obj) {
  const r0 = obj.rotation.clone(), y0 = obj.position.y;
  tween(0.55, t => {
    const k = Math.sin(t * Math.PI * 7) * (1 - t);
    obj.rotation.z = r0.z + k * 0.12; obj.rotation.x = r0.x + k * 0.05;
    obj.position.y = y0 + Math.sin(t * Math.PI) * 0.12;
  }, () => { obj.rotation.copy(r0); obj.position.y = y0; });
}

// 箱から少し外れたタップでも、近い箱を選ぶ（値札を押しても選べる）
function nearestTray(x, y) {
  let best = -1, bd = Infinity;
  trayObjs.forEach((t, i) => {
    if (!t.obj || !t.obj.visible) return;
    const c = stage.toScreen(t.obj.position.clone().add(new THREE.Vector3(0, 0.2, 0.1)));
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bd) { bd = d; best = i; }
  });
  return bd < Math.min(110, stage.size.W / 5) ? best : -1;
}
function selectBox(i) {
  if (selected >= 0 && trayObjs[selected]) { const o = trayObjs[selected]; tween(0.2, t => { o.obj.position.z = o.base.z + 0.12 * (1 - t); }); }
  selected = i;
  const t = trayObjs[i];
  tween(0.2, k => { t.obj.position.z = t.base.z + 0.12 * k; });
  SND.shake(t.box.hint); wobble(t.obj);
  showTray();
}

// ---------- 買って開ける ----------
function buy(i) {
  const t = trayObjs[i];
  if (!t || S.money < t.box.price) { SND.denied(); return; }
  S.money -= t.box.price; flashMoney('down');
  SND.buy();
  S.opened++; S.openedAll++;
  const prevNext = MARKETS.filter(m => S.opened - 1 >= m.unlock).length;
  if (MARKETS.filter(m => S.opened >= m.unlock).length > prevNext) {
    const nm = MARKETS.filter(m => S.opened >= m.unlock).pop();
    setTimeout(() => { toast('新しい仕入れ先：', h('b', {}, nm.n)); SND.newKind(); }, 1200);
  }
  replaceTraySlot(i);
  save();
  startOpen(t.box, t.obj);
  trayObjs.splice(i, 1, { box: S.tray[i], obj: null, base: t.base, pending: true });
  selected = -1;
}

function openFree() {
  unlockAudio();
  S.lastFree = Date.now();
  const m = L.marketOf(S.market);
  const box = L.rollBox(m, 'S', rng, { free: true });
  S.opened++; S.openedAll++;
  save();
  const obj = makeBox(box.look, box.size, box.seed);
  obj.position.set(0, 1.6, LAYOUT.open.z);
  scene.add(obj);
  SND.place();
  startOpen(box, obj);
}

function startOpen(box, obj) {
  mode = 'latch';
  cur = { box, obj, latched: 0, lid: 0, item: null, itemObj: null, dirt: 1 };
  // 並んだ残りの箱を少し下げる
  trayObjs.forEach(t => { if (t.obj && t.obj !== obj) { const o = t.obj, y = o.position.y; tween(0.3, k => { o.position.y = y - 0.4 * ease(k); }, () => { o.visible = false; }); } });
  const from = obj.position.clone(), rot = obj.rotation.y;
  tween(0.55, t => { const k = easeIO(t); obj.position.lerpVectors(from, LAYOUT.open, k); obj.position.y += Math.sin(k * Math.PI) * 0.35; obj.rotation.y = rot * (1 - k); });
  stage.setView('open');
  panel();
  setTimeout(() => guide('留め具を 2 つタップして外す'), 450);
}

function unlatch(piv) {
  if (piv.userData.open) return;
  piv.userData.open = true;
  SND.latch();
  tween(0.25, t => { piv.rotation.x = -2.3 * ease(t); });
  cur.latched++;
  const wp = piv.getWorldPosition(new THREE.Vector3());
  stage.burst(wp, 0xffe0a0, 8, 0.6, { life: 0.4, gravity: 2 });
  if (cur.latched >= cur.obj.userData.latches.length) { mode = 'lid'; setTimeout(() => guide('ふたを上へなぞって開ける'), 250); }
}

function setLid(a) {
  cur.lid = a;
  cur.obj.userData.lid.rotation.x = -a;
  // 隙間から漏れる光
  const c = cur.box.contents;
  const g = c.type === 'item' ? c.item.grade : -1;
  stage.glow.position.copy(cur.obj.position).add(new THREE.Vector3(0, 0.3, 0));
  stage.glow.color.setHex(GLOW[Math.max(0, g)]);
  stage.glow.intensity = c.type === 'item' ? Math.min(1, a / 0.6) * (0.8 + g * 1.2) : 0;
}

function lidRelease() {
  if (cur.lid > 0.75) {
    mode = 'reveal'; guide(null);
    const a0 = cur.lid;
    tween(0.35, t => setLid(a0 + (1.95 - a0) * ease(t)), reveal);
  } else {
    const a0 = cur.lid;
    tween(0.3, t => setLid(a0 * (1 - ease(t))), () => { SND.latch(); });
  }
}

function reveal() {
  const c = cur.box.contents;
  const top = cur.obj.position.clone().add(new THREE.Vector3(0, cur.obj.userData.bh, 0));
  stage.shake(0.02, 0.2);
  if (c.type === 'empty') {
    SND.empty();
    stage.burst(top, 0x8a7a66, 40, 0.8, { life: 1.2, gravity: -0.2, spread: 0.3, up: 0.6 });
    stage.glow.intensity = 0;
    panel(h('div', { class: 'card' },
      h('h2', {}, '中は空っぽだった'),
      h('div', { class: 'meta' }, '底にほこりが積もっていただけ。そういう日もある'),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: closeOpen }, '次の箱へ')),
    ));
    mode = 'result';
    return;
  }
  if (c.type === 'junk') {
    SND.junk();
    const j = makeJunk(cur.box.seed);
    j.position.copy(cur.obj.position).add(new THREE.Vector3(0, cur.obj.userData.bh * 0.4, 0));
    scene.add(j); cur.itemObj = j;
    const y0 = j.position.y;
    tween(0.6, t => { j.position.y = y0 + 0.35 * ease(t); j.rotation.y = t * 2; });
    stage.burst(top, 0xa89070, 20, 0.9, { life: 0.8 });
    panel(h('div', { class: 'card' },
      h('h2', {}, `がらくた：${c.n}`),
      h('div', { class: 'meta' }, '古道具の仲買人が、まとめて引き取ってくれる'),
      h('div', { class: 'row' }, h('button', { class: 'btn gold', onclick: () => { L.earn(S, c.value); flashMoney('up'); SND.coins(3); popAt(j.position, `+${yen(c.value)}円`); save(); closeOpen(); } }, `引き取ってもらう +${yen(c.value)}円`)),
    ));
    mode = 'result';
    return;
  }
  // 品
  const it = c.item;
  cur.item = it;
  const g = makeItem(it);
  setDirt(g, it.dirt);
  cur.dirt = it.dirt;
  const sz = L.sizeOf(it.size);
  const fin = 0.55 * sz.scale;
  g.scale.setScalar(0.05);
  g.position.copy(cur.obj.position).add(new THREE.Vector3(0, 0.05, 0));
  scene.add(g); cur.itemObj = g;
  const grade = GRADES[it.grade];
  const col = GLOW[it.grade];
  SND.open(it.grade);
  // 光の柱
  stage.beam.position.copy(top).add(new THREE.Vector3(0, 0.8, 0));
  stage.halo.material.color.setHex(col);
  const start = g.position.clone(), end = new THREE.Vector3(LAYOUT.open.x, 0.62, LAYOUT.open.z + 0.05);
  tween(1.1, t => {
    const k = ease(t);
    g.position.lerpVectors(start, end, k);
    g.scale.setScalar(0.05 + (fin - 0.05) * k);
    g.rotation.y = (1 - k) * 4;
    stage.halo.position.copy(g.position).add(new THREE.Vector3(0, fin * 0.45, -0.1));
    stage.halo.material.opacity = 0.1 + grade.glow * 0.3 * (1 - t * 0.5);
    stage.halo.scale.setScalar(0.8 + grade.glow * 0.8);
  });
  stage.burst(top, col, 30 + it.grade * 40, 1.4 + it.grade * 0.4, { life: 1.1 + it.grade * 0.2 });
  if (it.grade >= 2) { stage.shake(0.05, 0.4); setTimeout(() => stage.burst(end.clone().add(new THREE.Vector3(0, 0.3, 0)), col, 80, 2.2, { life: 1.4, gravity: 1.5 }), 500); }
  if (it.grade >= 3) { flash(); setTimeout(() => SND.fanfare(), 400); }
  stage.setView('item');
  // 箱を少し後ろへ下げる
  const o = cur.obj, oz = o.position.z;
  const oy = o.position.y;
  tween(0.8, t => { const k = easeIO(t); o.position.z = oz - 0.5 * k; o.position.y = oy - 0.7 * k; });
  const isNew = L.addToBook(S, it);
  cur.isNew = isNew;
  save();
  if (isNew) setTimeout(() => { SND.newKind(); toast('図鑑に新しく載った：', h('b', {}, L.kindOf(it.kind).n)); }, 900);
  setTimeout(() => {
    mode = 'clean';
    guide('品をこすって、汚れを落とす');
    showItemCard(true);
  }, 1100);
}

function cleanBy(amount, at) {
  if (mode !== 'clean') return;
  cur.dirt = Math.max(0, cur.dirt - amount);
  setDirt(cur.itemObj, cur.dirt);
  if (at && Math.random() < 0.5) stage.burst(at, 0xd8c8a8, 2, 0.5, { life: 0.5, gravity: 1, up: 0.3 });
  if (cur.dirt < 0.04) {
    cur.dirt = 0; setDirt(cur.itemObj, 0);
    SND.clean();
    const p = cur.itemObj.position.clone().add(new THREE.Vector3(0, 0.3, 0.1));
    stage.burst(p, 0xffffff, 26, 1.1, { life: 0.8, gravity: 0.6, spread: 0.4 });
    mode = 'decide'; guide(null);
    showItemCard(false);
  }
}

function showItemCard(dirty) {
  const it = cur.item, k = L.kindOf(it.kind), sz = L.sizeOf(it.size);
  const v = L.itemValue(it), sell = L.sellPrice(it, S);
  const head = h('h2', {}, k.n, gradeBadge(it), it.scar ? h('span', { class: 'grade scar' }, '傷あり') : null, cur.isNew ? h('span', { class: 'newb' }, '図鑑に新しく') : null);
  const meta = h('div', { class: 'meta' }, `${L.catOf(k.cat).n}・${sz.n}から・${L.marketOf(it.market).n}`);
  const val = h('div', { class: 'val' }, h('span', { id: 'valN' }, yen(v)), h('small', {}, '円'), h('span', { class: 'delta', id: 'valD' }));
  if (dirty) {
    panel(h('div', { class: 'card' }, head, meta, h('div', { class: 'val' }, '評価額 ', h('small', {}, '汚れを落とすと分かる')), h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => cleanBy(1) }, 'まとめて拭く'))));
    return;
  }
  const steps = h('div', { class: 'steps' }, REPAIRS.map((r, i) => h('i', { class: i < it.repairs ? 'on' : (it.scar && i === it.repairs ? 'x' : '') })));
  let repairBtn = null;
  if (L.canRepair(it)) {
    const r = REPAIRS[it.repairs], fee = L.repairFee(it);
    const after = Math.round(v * r.m);
    repairBtn = h('button', { class: 'btn repair', disabled: S.money < fee, onclick: doRepair },
      h('span', { class: 'rk' }, `${r.n}をする`, h('em', {}, `代金 ${yen(fee)}円`)),
      h('span', { class: 'rr' }, h('b', {}, `→ ${yen(after)}円`), h('span', { class: 'risk' }, `${Math.round(r.p * 100)}%で傷が入る`)));
  }
  const full = S.shelf.length >= S.slots;
  panel(h('div', { class: 'card' },
    head, meta, val, steps, repairBtn,
    h('div', { class: 'row' },
      h('button', { class: 'btn gold', onclick: sellCur }, `売る +${yen(sell)}円`, h('small', {}, 'すぐお金になる')),
      h('button', { class: 'btn green', onclick: displayCur }, full ? '入れ替えて飾る' : '棚に飾る', h('small', {}, paceText(L.itemIncome(it, S)))),
    ),
    h('div', { class: 'row' }, h('button', { class: 'btn lite', style: 'margin:0 auto', onclick: () => shareItem(it) }, '画像で共有')),
  ));
}

function doRepair() {
  const it = cur.item;
  const fee = L.repairFee(it);
  if (S.money < fee || !L.canRepair(it)) return;
  S.money -= fee; flashMoney('down');
  mode = 'repairing';
  panel();
  const g = cur.itemObj, y0 = g.position.y;
  for (let i = 0; i < 3; i++) SND.hammer(i);
  tween(0.7, t => { g.position.y = y0 + Math.abs(Math.sin(t * Math.PI * 3)) * 0.06; g.rotation.y += 0.05; }, () => {
    g.position.y = y0;
    const before = L.itemValue(it);
    const res = L.tryRepair(it, rng);
    cur.item = res.item;
    cur.box.contents.item = res.item;
    const p = g.position.clone().add(new THREE.Vector3(0, 0.3, 0.1));
    if (res.ok) {
      SND.repairOk(res.item.repairs);
      stage.burst(p, 0xffd36a, 40 + res.item.repairs * 15, 1.4, { life: 1 });
      popAt(p, `+${yen(L.itemValue(res.item) - before)}円`);
      if (res.item.repairs >= 3) flash();
    } else {
      SND.crack(); flash(true); stage.shake(0.06, 0.4);
      addScar(g, it.seed);
      stage.burst(p, 0x6a4a3a, 40, 1.2, { life: 0.9 });
      popAt(p, `-${yen(before - L.itemValue(res.item))}円`, true);
    }
    if (L.itemValue(res.item) > L.itemValue(S.bestItem || res.item) || !S.bestItem) S.bestItem = { ...res.item };
    save();
    mode = 'decide';
    showItemCard(false);
  });
}

function sellCur() {
  const it = cur.item, price = L.sellPrice(it, S);
  L.earn(S, price); flashMoney('up');
  SND.coins(6);
  const g = cur.itemObj;
  popAt(g.position.clone().add(new THREE.Vector3(0, 0.4, 0)), `+${yen(price)}円`);
  stage.burst(g.position.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xffd76a, 30, 1.3);
  save();
  const from = g.position.clone();
  cur.itemObj = null;
  panel(); mode = 'busy';
  tween(0.5, t => { g.position.set(from.x + t * 2.4, from.y + Math.sin(t * Math.PI) * 0.3, from.z); g.scale.multiplyScalar(0.97); }, () => { disposeObj(g); closeOpen(); });
}

function displayCur() {
  if (S.shelf.length >= S.slots) { startShelfPick(); return; }
  putOnShelf(S.shelf.length);
}

function putOnShelf(slot) {
  const it = { ...cur.item, dirt: 0 };
  const g = cur.itemObj;
  cur.itemObj = null;
  S.shelf.splice(slot, 0, it);
  save();
  mode = 'busy'; panel(); guide(null);
  trayVisible(false);
  stage.setView('shelf');
  const from = g.position.clone(), s0 = g.scale.x;
  const to = slotPos(slot).add(new THREE.Vector3(0, 0.025, 0));
  tween(0.9, t => {
    const k = easeIO(t);
    g.position.lerpVectors(from, to, k); g.position.y += Math.sin(k * Math.PI) * 0.8;
    g.scale.setScalar(s0 + (0.46 - s0) * k);
  }, () => {
    disposeObj(g);
    shelfObjs.splice(slot, 0, placeOnShelf(it, slot));
    reindexShelf();
    SND.place();
    stage.burst(to.clone().add(new THREE.Vector3(0, 0.15, 0.1)), 0xffe2a8, 20, 0.8, { life: 0.8 });
    popAt(to.clone().add(new THREE.Vector3(0, 0.3, 0)), paceText(L.itemIncome(it, S)));
    setTimeout(closeOpen, 900);
  });
}

function startShelfPick() {
  mode = 'shelfPick'; selected = -1;
  trayVisible(false);
  stage.setView('shelf');
  guide('入れ替える品をタップ（その品は売る）');
  panel(h('div', { class: 'card' }, h('h2', {}, '棚がいっぱい'), h('div', { class: 'meta' }, '入れ替える品を選ぶと、その品を売って空いた所に飾る。棚は「店」で増やせる'),
    h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => { mode = 'decide'; guide(null); stage.setView('item'); showItemCard(false); } }, 'やめる'))));
}

function pickReplace(i) {
  const old = S.shelf[i];
  const price = L.sellPrice(old, S);
  L.earn(S, price); flashMoney('up'); SND.coins(4);
  popAt(shelfObjs[i].position.clone().add(new THREE.Vector3(0, 0.3, 0)), `+${yen(price)}円`);
  disposeObj(shelfObjs[i]);
  shelfObjs.splice(i, 1); S.shelf.splice(i, 1);
  putOnShelf(i);
}

function closeOpen() {
  guide(null);
  if (cur) {
    const o = cur.obj;
    disposeObj(cur.itemObj);
    const y = o.position.y;
    tween(0.35, t => { o.position.y = y - 1.2 * ease(t); }, () => disposeObj(o));
  }
  stage.glow.intensity = 0; stage.halo.material.opacity = 0; stage.beam.visible = false;
  cur = null;
  selected = -1;
  buildTray(true);
  showTray();
  save();
}

// ---------- 棚を見る ----------
function trayVisible(v) { trayObjs.forEach(t => { if (t.obj) t.obj.visible = v; }); }
function showShelf() {
  mode = 'shelf'; selected = -1;
  trayVisible(false);
  stage.setView('shelf');
  guide(null);
  shelfPanel();
}
function shelfPanel() {
  const back = h('button', { class: 'btn', onclick: () => { SND.tap(); showTray(); } }, 'カウンターへ戻る');
  if (selected < 0) {
    const r = L.incomePerSec(S);
    panel(h('div', { class: 'card' },
      h('h2', {}, `飾り棚　${S.shelf.length}/${S.slots}`),
      h('div', { class: 'meta' }, S.shelf.length ? `飾った品がお客を呼び、${paceText(r)} 稼いでいる。品をタップすると売れる` : 'まだ何も飾っていない。開けた品を「棚に飾る」と、お金を稼ぎ続ける'),
      h('div', { class: 'row' }, back)));
    return;
  }
  const it = S.shelf[selected], k = L.kindOf(it.kind);
  panel(h('div', { class: 'card' },
    h('h2', {}, k.n, gradeBadge(it), it.scar ? h('span', { class: 'grade scar' }, '傷あり') : null),
    h('div', { class: 'meta' }, `評価額 ${yen(L.itemValue(it))}円・${paceText(L.itemIncome(it, S))}`),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onclick: () => { selected = -1; shelfPanel(); } }, '閉じる'),
      h('button', { class: 'btn lite', onclick: () => shareItem(it) }, '共有'),
      h('button', { class: 'btn gold', onclick: () => sellShelf(selected) }, `売る +${yen(L.sellPrice(it, S))}円`)),
  ));
}
function sellShelf(i) {
  const it = S.shelf[i];
  const price = L.sellPrice(it, S);
  L.earn(S, price); flashMoney('up'); SND.coins(5);
  const g = shelfObjs[i];
  popAt(g.position.clone().add(new THREE.Vector3(0, 0.3, 0)), `+${yen(price)}円`);
  stage.burst(g.position.clone().add(new THREE.Vector3(0, 0.15, 0.1)), 0xffd76a, 20, 0.8);
  disposeObj(g); shelfObjs.splice(i, 1); S.shelf.splice(i, 1);
  reindexShelf(); save();
  selected = -1; shelfPanel();
}

// ---------- 図鑑 ----------
const thumbCache = new Map();
function thumbFor(kind, found) {
  const key = kind.id + (found ? '1' : '0');
  if (!thumbCache.has(key)) thumbCache.set(key, snapItem({ kind: kind.id, grade: 0, tint: 0, seed: 1, size: 'M' }, 160, { silhouette: !found }));
  return thumbCache.get(key);
}
function openBook() {
  SND.tap();
  const { kinds, cats } = L.bookStats(S);
  const body = [h('h3', {}, '図鑑'), h('p', { class: 'lead' }, `見つけた品 ${kinds}/${KINDS.length}種。1 種ごとに稼ぎ +${Math.round(KIND_ADD * 100)}%、系統をそろえるとさらに +${Math.round(CAT_ADD * 100)}%。図鑑は出店してもなくならない`)];
  for (const c of CATS) {
    const ks = KINDS.filter(k => k.cat === c.id);
    const got = ks.filter(k => S.book[k.id]).length;
    body.push(h('h4', {}, c.n, h('span', {}, got === ks.length ? 'そろった +' + Math.round(CAT_ADD * 100) + '%' : `${got}/${ks.length}`)));
    const grid = h('div', { class: 'grid' });
    for (const k of ks) {
      const b = S.book[k.id];
      grid.append(h('div', { class: 'cell' + (b ? '' : ' unk') },
        h('img', { src: thumbFor(k, !!b), alt: '' }),
        b ? h('i', { class: 'gd', style: `background:${['#bfb6a4', '#8fc0f0', '#f0c04a', '#f07ad0'][b.g]}` }) : null,
        b ? h('span', { class: 'cnt' }, `×${b.n}`) : null,
        h('p', {}, b ? k.n : '？？？')));
    }
    body.push(grid);
  }
  body.push(h('div', { class: 'bonus' }, '図鑑の効果：稼ぎ ', h('b', {}, `+${Math.round((kinds * KIND_ADD + cats * CAT_ADD) * 100)}%`)));
  openSheet(body);
}

// ---------- 店 ----------
function openShop() {
  SND.tap();
  const sc = L.shelfCost(S), ac = L.appealCost(S), add = L.starsFor(S.totalRun);
  const body = [
    h('h3', {}, `なぞ箱屋　${S.town}号店`),
    h('p', { class: 'lead' }, '稼いだお金で店を大きくする。'),
    h('div', { class: 'shopRow' }, h('div', {}, `飾り棚を増やす（${S.slots}/${SHELF.max}）`, h('small', {}, '飾れる品が 1 つ増える')),
      h('button', { class: 'btn gold', disabled: !sc || S.money < sc, onclick: () => { S.money -= sc; S.slots++; updateStands(); SND.place(); save(); openShop(); hud(); } }, sc ? `${yen(sc)}円` : 'いっぱい')),
    h('div', { class: 'shopRow' }, h('div', {}, `客寄せの看板を磨く（${S.appeal}段）`, h('small', {}, `飾った品の稼ぎ +${Math.round(APPEAL.add * 100)}%`)),
      h('button', { class: 'btn gold', disabled: S.money < ac, onclick: () => { S.money -= ac; S.appeal++; SND.repairOk(2); save(); openShop(); hud(); } }, `${yen(ac)}円`)),
    h('h4', {}, '別の町に新しく出店する', h('span', {}, `看板 ${S.stars}枚`)),
    h('p', { class: 'lead' }, `この店の売上が ${yen(PRESTIGE_MIN)}円を超えると出店できる。お金・棚・仕入れ先は最初に戻るが、看板 1 枚ごとに稼ぎと売値が永久に +${Math.round(STAR_ADD * 100)}%。図鑑は残る。`),
    h('div', { class: 'shopRow' }, h('div', {}, add ? `今出店すると看板 +${add}枚` : `この店の売上 ${yen(S.totalRun)} / ${yen(PRESTIGE_MIN)}円`, h('small', {}, add ? `稼ぎと売値が ${Math.round(S.stars * STAR_ADD * 100)}% → ${Math.round((S.stars + add) * STAR_ADD * 100)}% 増しに` : '売上がたまると看板がもらえる')),
      h('button', { class: 'btn red', disabled: !add, onclick: confirmPrestige }, '出店する')),
    h('h4', {}, '記録'),
    h('div', { class: 'stats' },
      h('div', {}, h('b', {}, yen(S.openedAll)), '開けた箱（通算）'),
      h('div', {}, h('b', {}, `${yen(S.best)}円`), '最高の所持金'),
      h('div', {}, h('b', {}, `${yen(S.totalAll)}円`), '稼いだお金（通算）'),
      h('div', {}, h('b', {}, S.bestItem ? `${L.kindOf(S.bestItem.kind).n}` : '―'), S.bestItem ? `一番の品 ${yen(L.itemValue(S.bestItem))}円` : '一番の品')),
    h('label', { class: 'toggle' }, '音を鳴らす', h('input', { type: 'checkbox', checked: !isMuted(), onchange: e => { setMuted(!e.target.checked); localStorage.setItem('nazobako:mute', e.target.checked ? '0' : '1'); } })),
  ];
  openSheet(body);
}
function confirmPrestige() {
  const add = L.starsFor(S.totalRun);
  openSheet([h('div', { class: 'modal' },
    h('h3', {}, `${S.town + 1}号店を出しますか`),
    h('div', { class: 'big' }, `看板 +${add}枚`),
    h('p', { class: 'lead' }, 'お金・飾った品・棚・仕入れ先は最初に戻ります。図鑑・看板・記録は残ります。'),
    h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: openShop }, 'やめる'), h('button', { class: 'btn red', onclick: doPrestige }, '出店する')))]);
}
function doPrestige() {
  const r = L.prestige(S, Date.now());
  if (!r) return;
  S = r.state;
  closeSheet();
  shelfObjs.forEach(o => disposeObj(o)); shelfObjs = [];
  updateStands();
  fillTray(); buildTray(true);
  SND.fanfare(); flash();
  toast(`${S.town}号店を開いた。看板 `, h('b', {}, `${S.stars}枚`), `（稼ぎ +${Math.round(S.stars * STAR_ADD * 100)}%）`);
  save(); showTray(); hud();
}

function openSheet(kids) { $('sheetBody').replaceChildren(...kids); $('sheet').hidden = false; $('sheet').querySelector('.sheetIn').scrollTop = 0; }
function closeSheet() { $('sheet').hidden = true; }
$('sheetClose').onclick = () => { SND.tap(); closeSheet(); };
$('sheet').addEventListener('pointerdown', e => { if (e.target === $('sheet')) closeSheet(); });

// ---------- 共有 ----------
async function shareItem(it) {
  SND.tap();
  const k = L.kindOf(it.kind), g = GRADES[it.grade];
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d');
  const bg = x.createRadialGradient(540, 520, 50, 540, 600, 900);
  bg.addColorStop(0, '#3a2a1c'); bg.addColorStop(1, '#0e0b09');
  x.fillStyle = bg; x.fillRect(0, 0, 1080, 1350);
  const glowC = ['#ffe2a8', '#8fd0ff', '#ffd36a', '#ff8ad8'][it.grade];
  const gl = x.createRadialGradient(540, 520, 10, 540, 520, 420);
  gl.addColorStop(0, glowC + '55'); gl.addColorStop(1, glowC + '00');
  x.fillStyle = gl; x.fillRect(0, 0, 1080, 1100);
  const img = new Image(); img.src = snapItem(it, 760, { dirt: 0 });
  await img.decode();
  x.drawImage(img, 160, 120, 760, 760);
  // 標本の札
  x.fillStyle = '#efe4cc'; x.beginPath(); x.roundRect(110, 900, 860, 340, 18); x.fill();
  x.fillStyle = '#2a2118'; x.font = '900 64px "Zen Maru Gothic", sans-serif'; x.textBaseline = 'top';
  x.fillText(k.n, 160, 940);
  x.font = '700 34px "Zen Maru Gothic", sans-serif'; x.fillStyle = '#6a5a44';
  x.fillText(`${g.n}${it.repairs ? '・' + REPAIRS[it.repairs - 1].n + '済み' : ''}${it.scar ? '・傷あり' : ''}　${L.marketOf(it.market).n}`, 160, 1025);
  x.fillStyle = '#2a2118'; x.font = '900 84px "Zen Maru Gothic", sans-serif';
  x.fillText(`${yen(L.itemValue(it))}円`, 160, 1085);
  x.font = '700 28px "Zen Maru Gothic", sans-serif'; x.fillStyle = '#8a7a62'; x.textAlign = 'right';
  x.fillText(`なぞ箱屋 ${S.town}号店`, 930, 1190);
  x.textAlign = 'left';
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const text = `なぞ箱屋で「${k.n}（${g.n}）」が出た。評価額 ${yen(L.itemValue(it))}円\n#なぞ箱屋 #ブラウザゲーム`;
  const url = location.origin + location.pathname;
  const file = new File([blob], 'nazobako.png', { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: text + '\n' + url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: 'nazobako.png' }); a.click();
  window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url), '_blank', 'noopener');
}

// ---------- 入力 ----------
const canvas = $('c');
let drag = null;
canvas.addEventListener('pointerdown', e => {
  unlockAudio();
  drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), lid0: cur ? cur.lid : 0, moved: 0 };
  canvas.setPointerCapture(e.pointerId);
  if (mode === 'clean') rubAt(e.clientX, e.clientY, 0);
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved += Math.hypot(dx, dy);
  drag.x = e.clientX; drag.y = e.clientY;
  if (mode === 'lid') {
    const a = Math.max(0, Math.min(1.6, drag.lid0 + (drag.y0 - e.clientY) / 160));
    if (Math.abs(a - cur.lid) > 0.08) SND.creak(a / 1.6);
    setLid(a);
  } else if (mode === 'clean') {
    rubAt(e.clientX, e.clientY, Math.hypot(dx, dy));
  } else if ((mode === 'decide' || mode === 'result') && cur && cur.itemObj) {
    cur.spin = dx * 0.012; cur.itemObj.rotation.y += dx * 0.012;
  }
});
let lastRub = 0;
function rubAt(x, y, dist) {
  if (!cur || !cur.itemObj) return;
  const hit = stage.pick(x, y, [cur.itemObj])[0];
  if (!hit) return;
  const now = performance.now();
  if (now - lastRub > 70 && dist > 2) { SND.rub(); lastRub = now; buzz(4); }
  cleanBy(dist / 900, hit.point);
}
canvas.addEventListener('pointerup', e => {
  if (!drag) return;
  const tap = drag.moved < 10 && performance.now() - drag.t < 450;
  const x = e.clientX, y = e.clientY;
  drag = null;
  if (mode === 'lid') { lidRelease(); return; }
  if (!tap) return;
  if (mode === 'tray') {
    const objs = trayObjs.filter(t => t.obj && t.obj.visible).map(t => t.obj);
    const hit = stage.pick(x, y, objs)[0];
    let idx = -1;
    if (hit) { let o = hit.object; while (o && o.userData.trayIndex === undefined) o = o.parent; if (o) idx = o.userData.trayIndex; }
    if (idx < 0) idx = nearestTray(x, y);
    if (idx >= 0) selectBox(idx);
    else if (selected >= 0) { const s = trayObjs[selected]; selected = -1; tween(0.2, t => { s.obj.position.z = s.base.z + 0.12 * (1 - t); }); showTray(); }
  } else if (mode === 'latch') {
    const hit = stage.pick(x, y, [cur.obj])[0];
    let piv = null;
    if (hit) { let o = hit.object; while (o && !o.userData.latchOf && !o.userData.latch) o = o.parent; piv = o ? (o.userData.latchOf || o) : null; }
    if (!piv) { // 箱のどこを押しても、近い方の留め具を外す
      const closed = cur.obj.userData.latches.filter(l => !l.userData.open);
      if (hit && closed.length) {
        piv = closed.sort((a, b) => a.getWorldPosition(new THREE.Vector3()).distanceTo(hit.point) - b.getWorldPosition(new THREE.Vector3()).distanceTo(hit.point))[0];
      }
    }
    if (piv) unlatch(piv);
  } else if (mode === 'shelf' || mode === 'shelfPick') {
    const hit = stage.pick(x, y, shelfObjs)[0];
    if (!hit) return;
    let o = hit.object; while (o && o.userData.shelfIndex === undefined) o = o.parent;
    if (!o) return;
    SND.tap();
    if (mode === 'shelfPick') pickReplace(o.userData.shelfIndex);
    else { selected = o.userData.shelfIndex; shelfPanel(); }
  }
});
canvas.addEventListener('pointercancel', () => { if (mode === 'lid' && drag) lidRelease(); drag = null; });

$('bShelf').onclick = () => { if (mode === 'tray' || mode === 'shelf') { SND.tap(); mode === 'shelf' ? showTray() : showShelf(); } else toast('箱を片づけてから見られる'); };
$('bBook').onclick = openBook;
$('bShop').onclick = () => { if (mode === 'tray' || mode === 'shelf') openShop(); else toast('箱を片づけてから開ける'); };

// ---------- 毎フレーム ----------
let last = performance.now(), hudT = 0, saveT = 0, freeT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i]; a.t += dt; const t = Math.min(1, a.t / a.dur);
    a.fn(t); if (t >= 1) { anims.splice(i, 1); a.done && a.done(); }
  }
  if (S && mode !== 'title') {
    const inc = L.incomePerSec(S);
    if (inc > 0) L.earn(S, inc * dt);
    shownMoney += (S.money - shownMoney) * Math.min(1, dt * 8);
    hudT += dt; if (hudT > 0.12) { hudT = 0; hud(); }
    saveT += dt; if (saveT > 5) { saveT = 0; save(); }
    freeT += dt; if (freeT > 1 && mode === 'tray' && selected < 0) { freeT = 0; const f = $('panel').querySelector('.free'); if (f) f.replaceWith(freeButton()); }
  }
  // 品のゆらぎと光
  const tt = now / 1000;
  if (cur && cur.itemObj && (mode === 'clean' || mode === 'decide' || mode === 'result' || mode === 'reveal')) {
    if (mode !== 'reveal' && !drag) cur.itemObj.rotation.y += dt * 0.5;
    const it = cur.item;
    if (it) {
      stage.halo.position.copy(cur.itemObj.position).add(new THREE.Vector3(0, 0.3, -0.15));
      stage.halo.material.opacity = 0.06 + GRADES[it.grade].glow * 0.18 + Math.sin(tt * 2) * 0.03;
      stage.glow.position.copy(cur.itemObj.position).add(new THREE.Vector3(0, 0.6, 0.4));
      stage.glow.intensity = 0.3 + GRADES[it.grade].glow * 1.2;
      if (it.grade >= 2 && Math.random() < dt * (it.grade * 3)) stage.burst(cur.itemObj.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.1 + Math.random() * 0.6, 0.05)), GLOW[it.grade], 1, 0.1, { life: 1.4, gravity: -0.15 });
    }
  }
  scene.traverse(o => {
    if (o.userData.flame) o.scale.x = 1 + Math.sin(tt * 20 + o.id) * 0.12;
    if (o.userData.pulse) o.scale.setScalar(1 + Math.sin(tt * 3 + o.id) * 0.15);
  });
  stage.update(dt);
  drawTags();
  stage.render();
  requestAnimationFrame(frame);
}

// ---------- はじまり ----------
function boot() {
  S = load();
  setMuted(localStorage.getItem('nazobako:mute') === '1');
  const now = Date.now();
  const off = L.offlineGain(S, now);
  fillTray();
  buildTray(false);
  buildShelf();
  shownMoney = S.money;
  requestAnimationFrame(frame);
  const go = $('go');
  go.disabled = false; go.textContent = S.openedAll ? 'つづける' : '店を開ける';
  go.onclick = () => {
    unlockAudio(); SND.place();
    $('start').classList.add('out'); setTimeout(() => $('start').remove(), 500);
    $('hud').hidden = false;
    if (off.gain >= 1 && off.dt > 60) {
      L.earn(S, off.gain); shownMoney = S.money - off.gain;
      const hrs = Math.floor(off.dt / 3600), mins = Math.floor(off.dt % 3600 / 60);
      setTimeout(() => { toast(`留守の${hrs ? hrs + '時間' : ''}${mins}分で、棚の品が `, h('b', {}, `${yen(off.gain)}円`), ' 稼いだ'); SND.coins(8); }, 600);
    }
    S.time = now; save();
    showTray(); hud();
  };
}
document.addEventListener('visibilitychange', () => { if (document.hidden && S) save(); });
window.addEventListener('pagehide', () => S && save());
window.__nazo = { get state() { return S; }, get mode() { return mode; }, get selected() { return selected; }, stage, trayCenter: i => stage.toScreen(trayObjs[i].obj.position.clone().add(new THREE.Vector3(0, 0.2, 0.05))) };
boot();
