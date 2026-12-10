// 画面と流れ。計算は logic.js、部屋の 3D は scene.js と room.js。
import { newGame, stepMonth, rollEvent, choose, eventOf, netWorth, verdict, fmt, SAVE_RATES, END_AGE, RETIRE_AGE,
  SKILLS, BUILDS, ACTS, WORK_HOURS, fixedHours, restHours, setTime, wellbeing, studyOutlook, sideRate, normalize, STYLES, RISKS, skillCost, buildCost, canBuySkill, buySkill, canBuild, build, budget, project, heirEarned, heirBonus } from './logic.js';
import { EVENTS } from './events.js';
import { createScene } from './scene.js';

const KEY = 'lifehaya:v1';
const $ = id => document.getElementById(id);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
let store = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* 保存できなくても遊べる */ } };

let s = null;
let town = null;
let busy = false;

// 人生の長さ：1 か月が何秒か（出来事を読む時間は別）。
const LENGTHS = [
  { name: '短め', note: '約 10 分', spm: 0.7 },
  { name: 'ふつう', note: '約 20 分', spm: 1.5 },
  { name: 'じっくり', note: '約 1 時間', spm: 4.8 },
];
const OFFLINE_MAX = 24;   // 閉じている間に進むのは 2 年まで（出来事が来たらそこで止まる）

let tab = 'home';
let paused = false;
let fast = 1;
const sign = n => (n >= 0 ? '+' : '') + fmt(n);

function seg(id, items, current, onPick) {
  return h('div', { class: 'seg', id }, items.map((label, i) => h('button', {
    class: 'opt' + (i === current ? ' on' : ''), 'data-i': i,
    onclick: () => { onPick(i); persist(); buildTab(); render(); },
  }, label)));
}

// タブの中身は切り替えたときだけ作り直し、毎フレームは数字とボタンの状態だけ更新する。
function buildTab() {
  if (!s) return;
  for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.tab === tab);
  $('sheet').hidden = tab === 'home';
  $('app').classList.toggle('sheetOpen', tab !== 'home');
  town?.resize();
  const body = $('tabBody');
  if (tab === 'home') { body.replaceChildren(); return; }
  if (tab === 'time') {
    const step = (id, d) => h('button', { class: 'stp', 'data-act': id, 'data-d': d, onclick: () => { setTime(s, id, s.time[id] + d); persist(); render(); } }, d > 0 ? '+' : '−');
    const row = (id, name, color) => h('div', { class: 'trow', 'data-row': id },
      h('i', { class: 'sw', style: `background:${color}` }),
      h('div', { class: 'what' }, h('b', {}, name), h('small', {})),
      step(id, -0.5), h('span', { class: 'hrs' }), step(id, 0.5));
    body.replaceChildren(
      h('div', { class: 'day', id: 'dayBar' }),
      h('p', { class: 'dayNote', id: 'dayNote' }),
      h('div', { class: 'wb', id: 'wb' }),
      row('sleep', '睡眠', '#9aa9bf'),
      ...ACTS.map(a => row(a.id, a.name, a.color)),
      h('p', { class: 'dayNote', id: 'fixedNote' }),
    );
  } else if (tab === 'money') {
    body.replaceChildren(
      h('div', { class: 'set' + (s.retired ? ' off' : ''), id: 'saveRow' }, h('span', {}, '積立'),
        seg('seg', SAVE_RATES.map(r => r === 0 ? 'なし' : Math.round(r * 100) + '%'), SAVE_RATES.findIndex(r => Math.abs(r - s.saveRate) < 0.001), i => { s.saveRate = SAVE_RATES[i]; })),
      h('div', { class: 'set' }, h('span', {}, '投資の中身'), seg('riskSeg', RISKS.map(r => r.name), s.risk, i => { s.risk = i; })),
      h('div', { class: 'set' }, h('span', {}, '暮らし'), seg('styleSeg', STYLES.map(r => r.name), s.style, i => { s.style = i; })),
      h('div', { class: 'proj', id: 'proj' }),
      h('ul', { class: 'flowList', id: 'flowList' }),
    );
  } else {
    const row = (attrs, name, onBuy) => h('div', { class: 'row', ...attrs },
      h('div', { class: 'what' }, h('b', {}, name, h('em', {})), h('small', {})),
      h('button', { class: 'buy', onclick: onBuy }));
    body.replaceChildren(
      h('div', { class: 'job', id: 'job' }),
      h('h4', {}, 'お金で時間と伸びを買う'),
      ...SKILLS.map(sk => row({ 'data-skill': sk.id }, sk.name, () => { if (buySkill(s, sk.id)) { toast(`${sk.name}をのばした`, 'up'); persist(); render(); } })),
      h('h4', {}, '自分の事業'),
      ...BUILDS.map(b => row({ 'data-build': b.id }, b.name, () => { if (build(s, b.id)) { toast(`${b.name}：1 ${b.unit}ふやした`, 'up'); persist(); render(); } })),
    );
  }
  lastProj = -1;
}

let lastProj = -1;
const SEG = { sleep: '#9aa9bf', work: '#55606e', chores: '#b9a07e', business: '#8a6040', rest: '#e6dccb' };
function renderTab() {
  if (tab === 'home') return;
  if (tab === 'time') {
    const f = fixedHours(s), t = s.time, rest = Math.max(0, restHours(s));
    const segs = [['sleep', t.sleep, SEG.sleep], ['work', f.work, SEG.work], ['chores', f.chores, SEG.chores], ['business', f.business, SEG.business],
      ...ACTS.map(a => [a.id, t[a.id], a.color]), ['rest', rest, SEG.rest]];
    $('dayBar').replaceChildren(...segs.filter(x => x[1] > 0).map(([id, v, c]) => h('i', { style: `width:${v / 24 * 100}%;background:${c}`, title: id })));
    $('dayNote').textContent = `1 日 24 時間：睡眠 ${t.sleep}・仕事 ${f.work}・家事 ${+f.chores.toFixed(1)}${f.business ? `・事業 ${+f.business.toFixed(1)}` : ''}・自由に使う ${+(24 - t.sleep - f.work - f.chores - f.business).toFixed(1)} 時間（のんびり ${+rest.toFixed(1)}）`;
    const wb = wellbeing(s);
    $('wb').replaceChildren(...[
      h('span', {}, 'しあわせの行き先 ', h('b', { class: wb.happy < s.happy - 1 ? 'neg' : wb.happy > s.happy + 1 ? 'up' : '' }, Math.round(wb.happy)), `（いま ${Math.round(s.happy)}）`),
      h('span', {}, 'からだ ', h('b', { class: wb.healthYear < 0 ? 'neg' : 'up' }, `年 ${wb.healthYear >= 0 ? '+' : ''}${wb.healthYear.toFixed(1)}`), s.age > 45 ? '（年齢で −' + (s.age > 65 ? 1.6 : 0.8) + '）' : ''),
      wb.over > 0 ? h('span', { class: 'neg' }, `働きすぎ ${+wb.over.toFixed(1)} 時間`) : null,
    ].filter(Boolean));
    const fam = s.married || s.partner || s.kids.length > 0;
    const pm = n => (n >= 0 ? '+' : '−') + Math.abs(Math.round(n * 10) / 10);
    const effect = {
      sleep: `からだ 年 ${pm(Math.min(0, t.sleep - 7) * 3 + Math.max(0, t.sleep - 7) * 0.5)}（7 時間より少ないと弱る）`,
      study: (() => {
        if (s.retired) return '引退したので給料は上がらない';
        const o = studyOutlook(s);
        if (!o) return '資格はいちばん上まで取った';
        if (o.months === Infinity) return `0 時間だと資格は増えない（次まで ${o.left} 時間）`;
        return `次の資格まで あと ${o.months} か月 → 手取り 年 +${fmt(o.gain)}・65 歳までで +${fmt(o.total)}`;
      })(),
      side: t.side > 0 ? `月 +${fmt(t.side * 30 * sideRate(s))}（時給 ${Math.round(sideRate(s) * 10000).toLocaleString()} 円、続けると上がる）` : '0 時間：副業の収入なし',
      exercise: `からだ 年 ${pm((t.exercise - 0.5) * 2)}`,
      play: `しあわせ ${pm((t.play - 2) * 5)}`,
      family: fam ? `しあわせ ${pm((t.family - 1.5) * 5)}（家族がいると大きい）` : `しあわせ ${pm((t.family - 1) * 1.5)}`,
    };
    for (const id of ['sleep', ...ACTS.map(a => a.id)]) {
      const r = $('tabBody').querySelector(`[data-row="${id}"]`);
      r.querySelector('.hrs').textContent = `${+t[id].toFixed(1)} 時間`;
      r.querySelector('small').textContent = effect[id];
      r.querySelectorAll('.stp')[0].disabled = t[id] <= (id === 'sleep' ? 5 : 0);
      r.querySelectorAll('.stp')[1].disabled = rest < 0.5 || t[id] >= (id === 'sleep' ? 9 : 8);
    }
    $('fixedNote').textContent = s.retired ? '引退したので仕事の 9 時間が自由になった。' : `仕事は通勤を含めて ${WORK_HOURS} 時間。家事は子どもがいると増え、時短家電で減らせる（「仕事」タブ）。`;
    return;
  }
  if (tab === 'money') {
    const b = budget(s);
    const li = (k, v, cls = '') => h('li', { class: cls }, h('span', {}, k), h('span', {}, (v >= 0 ? '' : '-') + fmt(Math.abs(v))));
    const rows = [];
    if (b.job > 0) { rows.push(li('給料（額面）', b.gross)); rows.push(li('　税金と社会保険', -b.tax, 'minus')); rows.push(li('　手取り', b.job)); }
    if (b.pension > 0) rows.push(li('年金', b.pension));
    if (b.side > 0) rows.push(li('副業', b.side));
    if (b.build > 0) rows.push(li('事業の収入', b.build));
    rows.push(li('生活費', -b.living, 'minus'));
    if (b.rent > 0) rows.push(li('家賃', -b.rent, 'minus'));
    if (b.mortgage > 0) rows.push(li('家のローン', -b.mortgage, 'minus'));
    if (b.kids > 0) rows.push(li('子ども', -b.kids, 'minus'));
    if (b.ins > 0) rows.push(li('保険', -b.ins, 'minus'));
    rows.push(li('ひと月に残る', b.income - b.out, 'sum' + (b.income - b.out < 0 ? ' minus' : '')));
    $('flowList').replaceChildren(...rows);
    // 見込みは年に 1 回だけ計算し直す
    const key = s.age * 100 + s.saveRate * 10 + s.risk + s.style * 3 + Object.values(s.skills).reduce((a, x) => a + x, 0) * 7 + Object.values(s.builds).reduce((a, x) => a + x, 0) * 11;
    if (key !== lastProj) {
      lastProj = key;
      const target = s.age < RETIRE_AGE ? RETIRE_AGE : END_AGE;
      const p = project(s, target);
      $('proj').replaceChildren('このまま続けると ', h('b', { class: p < 0 ? 'neg' : '' }, `${target} 歳で ${fmt(p)}`), h('br'), h('small', {}, '出来事が無く、投資がならした伸びのときの見込み'));
    }
  } else {
    const b = budget(s);
    $('job').replaceChildren(
      h('b', {}, s.retired ? '引退した' : '会社員'),
      h('small', {}, s.retired
        ? `年金 月 ${fmt(b.pension)}${b.side + b.build > 0 ? `・副業と事業 月 ${fmt(b.side + b.build)}` : ''}`
        : `給料 月 ${fmt(b.gross)} → 手取り ${fmt(b.job)}${b.side + b.build > 0 ? `・副業と事業 月 ${fmt(b.side + b.build)}` : ''}`),
    );
    for (const sk of SKILLS) {
      const row = $('tabBody').querySelector(`[data-skill="${sk.id}"]`);
      const lv = s.skills[sk.id] || 0;
      row.querySelector('em').textContent = `Lv ${lv}`;
      const locked = sk.need && !sk.need(s);
      row.querySelector('small').textContent = locked ? '副業を Lv 2 にすると選べる' : (sk.work && s.retired) ? '引退したので伸ばせない' : sk.desc(lv);
      const btn = row.querySelector('.buy');
      btn.textContent = lv >= sk.max ? 'いっぱい' : fmt(skillCost(sk, lv));
      btn.disabled = !canBuySkill(s, sk.id);
    }
    const w = netWorth(s);
    for (const bz of BUILDS) {
      const row = $('tabBody').querySelector(`[data-build="${bz.id}"]`);
      const n = s.builds[bz.id] || 0;
      row.querySelector('em').textContent = `${n} ${bz.unit}`;
      row.querySelector('small').textContent = w < bz.need ? `総資産 ${fmt(bz.need)}になると始められる` : `${bz.desc}。1 ${bz.unit}で年 +${bz.income}万円・手間 1 日 ${bz.hours * 60} 分（いま年 ${Math.round(n * bz.income * heirBonus(s))}万円）`;
      const btn = row.querySelector('.buy');
      btn.textContent = fmt(buildCost(bz, n));
      btn.disabled = !canBuild(s, bz.id);
      if (w >= bz.need && restHours(s) < bz.hours) row.querySelector('small').textContent = `時間が足りない（1 日 ${bz.hours * 60} 分いる）。「時間」タブで空ける`;
    }
  }
}

function render() {
  if (!s) return;
  $('age').textContent = s.age;
  $('month').textContent = s.month;
  const w = netWorth(s);
  $('worth').textContent = fmt(w);
  $('worth').classList.toggle('neg', w < 0);
  $('cash').textContent = fmt(s.cash);
  $('fund').textContent = fmt(s.fund);
  $('debt').textContent = fmt(s.debt + s.mortgage);
  $('debt').classList.toggle('neg', s.debt > 0);
  const b = budget(s), f = b.income - b.out;
  $('flow').textContent = `ひと月 ${sign(f)}`;
  $('flow').className = f < 0 ? 'neg' : 'up';
  $('payLabel').textContent = b.job > 0 ? '次の給料日まで' : b.pension > 0 ? '次の年金の日まで' : '次の月まで';
  $('payAmt').textContent = '+' + fmt(b.income);
  $('happyBar').style.width = s.happy + '%';
  $('healthBar').style.width = s.health + '%';
  $('pause').textContent = paused ? '▶' : '❚❚';
  $('pause').classList.toggle('on', paused);
  $('fast').textContent = '×' + fast;
  $('fast').classList.toggle('on', fast > 1);
  renderTab();
  town?.setAge(s.age);
  town?.setLife?.(lifeInfo());
}

// 部屋に出すもの：家具の段（お金と暮らしの水準）、家族、年齢、働いているか。
function lifeInfo() {
  const w = netWorth(s);
  let tier = w < 300 ? 0 : w < 1500 ? 1 : w < 5000 ? 2 : 3;
  tier = Math.max(0, Math.min(3, tier + (s.style - 1)));
  return { tier, owned: s.home > 0, age: s.age, working: !s.retired, married: s.married, partner: s.partner, kids: s.kids.map(b => s.age - b), time: s.time };
}

let lastDoing = '';
function showDoing() {
  const a = town?.activity?.() || '';
  if (a === lastDoing) return;
  lastDoing = a;
  $('doing').textContent = a;
  $('doing').hidden = !a;
}

function persist() { if (s) s.savedAt = Date.now(); store.game = s; save(); }

let toastTimer = 0;
function toast(text, cls = '') {
  const t = $('toast');
  t.textContent = text; t.className = cls; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

function yearText(r) {
  const pct = (r.ret * 100).toFixed(1);
  const sign = r.delta >= 0 ? '+' : '';
  return `${r.age} 歳：総資産 ${sign}${fmt(r.delta)}（投資 ${r.ret >= 0 ? '+' : ''}${pct}%）`;
}

// n か月すすめる。年の終わりに出来事が来たら止まる。
function advance(months) {
  if (!s || s.pending || s.done) return;
  let last = null;
  for (let i = 0; i < months; i++) {
    const y = stepMonth(s);
    if (y) {
      last = y;
      const ev = rollEvent(s);
      if (ev) { s.pending = ev; break; }
    }
    if (s.done) break;
  }
  if (s.news) { toast(s.news, 'up'); s.news = null; }
  else if (last) toast(yearText(last), last.delta >= 0 ? 'up' : 'down');
  render();
  if (s.pending) { persist(); showEvent(s.pending); }
  else if (s.done) { persist(); finish(); }
}

let acc = 0, prev = 0, saveAcc = 0;
function loop(now) {
  const dt = Math.min(0.5, (now - (prev || now)) / 1000);
  prev = now;
  const running = s && !s.pending && !s.done && !paused && $('title').hidden && $('end').hidden;
  if (running) {
    const spm = LENGTHS[s.len ?? 1].spm / fast;
    acc += dt;
    let n = 0;
    while (acc >= spm && n < 6) { acc -= spm; n++; }
    if (n) advance(n);
    $('payBar').style.width = Math.min(100, acc / spm * 100) + '%';
    saveAcc += dt;
    if (saveAcc > 4) { saveAcc = 0; persist(); }
  } else acc = 0;
  if (s) showDoing();
  requestAnimationFrame(loop);
}

function showEvent(id) {
  const e = eventOf(id);
  const card = $('card');
  const text = typeof e.text === 'function' ? e.text(s) : e.text;
  card.replaceChildren(
    h('p', { class: 'when' }, `${s.age} 歳`),
    h('h2', {}, e.title),
    h('p', { class: 'body' }, text),
    h('div', { class: 'choices' }, e.choices.map((c, i) => h('button', { class: 'btn choice', 'data-i': i, onclick: () => pick(id, i) }, c.label))),
  );
  card.hidden = false;
  card.scrollTop = 0;
  render();
}

function pick(id, i) {
  const e = eventOf(id);
  const result = choose(s, id, i);
  store.tips = Array.from(new Set([...(store.tips || []), ...s.tips]));
  persist();
  const card = $('card');
  card.replaceChildren(
    h('p', { class: 'when' }, `${s.age} 歳`),
    h('h2', {}, e.title),
    h('p', { class: 'body result' }, result),
    e.tip ? h('div', { class: 'tip' }, h('b', {}, 'まめ知識'), h('p', {}, e.tip)) : null,
    h('button', { class: 'btn main', id: 'next', onclick: closeCard }, s.done ? '一生をふりかえる' : 'つぎへ'),
  );
  render();
}

function closeCard() {
  $('card').hidden = true;
  $('card').replaceChildren();
  render();
  if (s.done) finish();
}

function finish() {
  const v = verdict(s);
  const w = netWorth(s);
  const gain = heirEarned(s);
  store.heir = (store.heir || 0) + gain;
  store.plays = (store.plays || 0) + 1;
  if (!store.best || w > store.best.worth) store.best = { worth: w, title: v.title };
  store.game = null;
  save();
  const learned = (store.tips || []).length;
  const total = EVENTS.filter(e => e.tip).length;
  const end = $('end');
  end.replaceChildren(h('div', { class: 'sheet' },
    h('p', { class: 'kicker' }, `${END_AGE} 歳、一生をふりかえる`),
    h('h1', {}, v.title),
    h('p', { class: 'lead' }, v.text),
    h('div', { class: 'grid big' },
      h('div', {}, h('small', {}, '残した資産'), h('b', { class: w < 0 ? 'neg' : '' }, fmt(w))),
      h('div', {}, h('small', {}, 'しあわせ'), h('b', {}, Math.round(s.happy))),
    ),
    h('p', { class: 'heir', id: 'heirGain' }, `家訓を ${gain} つ残した（合わせて ${store.heir}・次の人生の収入 +${store.heir * 2}%）`),
    h('h3', {}, '年表'),
    h('ol', { class: 'log' }, s.log.slice(-14).map(x => h('li', {}, h('span', {}, `${x.age}歳`), x.text))),
    h('p', { class: 'small' }, `集めたまめ知識 ${learned} / ${total}`),
    h('div', { class: 'col' },
      h('button', { class: 'btn main', id: 'share', onclick: () => share(v, w) }, '結果を画像で共有'),
      h('button', { class: 'btn lite', id: 'again', onclick: () => { end.hidden = true; startNew(); } }, '次の人生へ（家訓を受け継ぐ）'),
    ),
  ));
  end.hidden = false;
}

async function share(v, w) {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1350;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf6ee'; g.fillRect(0, 0, 1080, 1350);
  try {
    const img = new Image();
    img.src = town.snapshot();
    await img.decode();
    const ih = 640, iw = ih * img.width / img.height;
    g.drawImage(img, (1080 - iw) / 2, 120, iw, ih);
  } catch { /* 町の絵が取れなくても文字だけで作る */ }
  g.fillStyle = '#3b3026'; g.textAlign = 'center';
  g.font = '700 40px "Zen Maru Gothic", sans-serif';
  g.fillText('ライフ早回し', 540, 80);
  g.font = '900 88px "Zen Maru Gothic", sans-serif';
  g.fillText(v.title, 540, 880);
  g.font = '700 48px "Zen Maru Gothic", sans-serif';
  g.fillText(`80 歳で残した資産 ${fmt(w)}`, 540, 970);
  g.fillText(`しあわせ ${Math.round(s.happy)}`, 540, 1040);
  g.font = '500 34px "Zen Maru Gothic", sans-serif';
  const keys = s.log.filter(x => !/宝くじ|急な出費/.test(x.text)).slice(-4).map(x => `${x.age}歳 ${x.text}`);
  keys.forEach((t, i) => g.fillText(t.length > 26 ? t.slice(0, 26) + '…' : t, 540, 1120 + i * 48));
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const url = location.href.split('#')[0];
  const text = `ライフ早回しで「${v.title}」になった。80 歳で ${fmt(w)}。`;
  const file = new File([blob], 'life.png', { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: text + '\n' + url }); return; }
  } catch { return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: 'life.png' });
  document.body.append(a); a.click(); a.remove();
}

function startNew() {
  s = newGame(undefined, store.heir || 0);
  s.len = store.len ?? 1;
  paused = false; fast = 1;
  persist();
  $('title').hidden = true;
  buildTab();
  render();
  showEvent(s.pending);
}

function resume() {
  s = normalize(store.game);
  if (s.len == null) s.len = 1;
  paused = false; fast = 1;
  $('title').hidden = true;
  buildTab();
  // 閉じていた間も少し進む（出来事が来たらそこで止まる）
  const away = s.savedAt ? (Date.now() - s.savedAt) / 1000 : 0;
  const n = Math.min(OFFLINE_MAX, Math.floor(away / LENGTHS[s.len].spm));
  const before = netWorth(s);
  if (n > 0 && !s.pending) {
    advance(n);
    toast(`留守のあいだに ${sign(netWorth(s) - before)}`, 'up');
  }
  render();
  if (s.pending) showEvent(s.pending);
}

function lenSeg() {
  const cur = store.len ?? 1;
  $('lenSeg').replaceChildren(...LENGTHS.map((l, i) => h('button', {
    class: 'opt' + (i === cur ? ' on' : ''), 'data-i': i,
    onclick: () => { store.len = i; save(); lenSeg(); },
  }, l.name, h('br'), h('small', {}, l.note))));
}

function titleScreen() {
  const r = [];
  if (store.best) r.push(`いちばん：${store.best.title}（${fmt(store.best.worth)}）`);
  if (store.plays) r.push(`${store.plays} 回の人生`);
  if (store.heir) r.push(`家訓 ${store.heir}（収入 +${store.heir * 2}%）`);
  $('records').textContent = r.join('・');
  $('resume').hidden = !(store.game && !store.game.done && store.game.v === 2);
  lenSeg();
}

$('start').addEventListener('click', startNew);
$('resume').addEventListener('click', resume);
$('pause').addEventListener('click', () => { paused = !paused; render(); });
$('fast').addEventListener('click', () => { fast = fast === 1 ? 3 : fast === 3 ? 10 : 1; render(); });
$('tabs').addEventListener('click', e => { const t = e.target.closest('button')?.dataset.tab; if (t) { tab = t; buildTab(); render(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });

try {
  town = createScene($('town'));
  town.setAge(22);
} catch (e) {
  console.warn('3D を使えないので町なしで遊ぶ', e);
  $('stage').classList.add('flat');
}
titleScreen();
requestAnimationFrame(loop);

window.__life = { get s() { return s; }, advance, pick, closeCard, setPaused: v => { paused = v; render(); } };
