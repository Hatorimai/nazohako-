// 画面と流れ。計算は logic.js、部屋の 3D は scene.js と room.js。
import { newGame, stepMonth, rollEvent, choose, eventOf, netWorth, verdict, fmt, SAVE_RATES, END_AGE, RETIRE_AGE,
  SKILLS, BUILDS, ACTS, JOBS, jobOf, canChangeJob, changeJob, setOvertime, OVERTIME_MAX, HOUSES, rentNow, moveCost, moveHouse, fixedHours, restHours, setTime, wellbeing, studyOutlook, sideRate, normalize, STYLES, RISKS, skillCost, buildCost, canBuySkill, buySkill, canBuild, build, budget, project, heirEarned, heirBonus } from './logic.js';
import { EVENTS } from './events.js';
import { prefs, savePrefs, sfx, buzz, confetti, countTo, install, isStandalone, isIOS, registerSW } from './app.js';
import { initTrack, track, setExtra, setTrackEnabled, flush } from './track.js';

export const APP_VERSION = 'life-v3';   // life-sw.js の VERSION と合わせる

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
    onclick: () => { onPick(i); track('set', { what: id === 'seg' ? 'saveRate' : id, i }); persist(); buildTab(); render(); },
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
    const step = (id, d) => h('button', { class: 'stp', 'data-act': id, 'data-d': d, 'aria-label': d > 0 ? '増やす' : '減らす', onclick: () => { setTime(s, id, s.time[id] + d); sfx.tap(); buzz(6); timeChanged('step'); persist(); render(); } }, d > 0 ? '+' : '−');
    const card = (id, name, color) => h('div', { class: 'tcard', 'data-row': id, style: `--c:${color}` },
      h('div', { class: 'thead' }, h('i', { class: 'sw' }), h('b', {}, name), h('span', { class: 'hrs' })),
      h('div', { class: 'tctl' }, step(id, -0.5),
        h('input', { type: 'range', min: 0, max: 8, step: 0.5, class: 'slider', 'aria-label': name, oninput: e => { setTime(s, id, +e.target.value); persist(); render(); }, onchange: () => { sfx.tap(); buzz(6); timeChanged('slider'); } }),
        step(id, 0.5)),
      h('div', { class: 'chips' }));
    body.replaceChildren(
      h('div', { class: 'dayTop' }, h('div', { class: 'ring', id: 'ring' }), h('div', { class: 'fixedList', id: 'fixedList' })),
      h('div', { class: 'wb', id: 'wb' }),
      h('div', { class: 'presets' }, h('small', {}, 'おすすめの配分'), ...PRESETS.map(p => h('button', { class: 'chip', onclick: () => { applyPreset(p); sfx.tap(); buzz(8); track('preset', { name: p.name, ...s.time }); persist(); render(); } }, p.name))),
      card('sleep', '睡眠', '#9aa9bf'),
      ...ACTS.map(a => card(a.id, a.name, a.color)),
      h('p', { class: 'dayNote', id: 'fixedNote' }),
    );
  } else if (tab === 'money') {
    body.replaceChildren(
      h('div', { class: 'set' + (s.retired ? ' off' : ''), id: 'saveRow' }, h('span', {}, '積立'),
        seg('seg', SAVE_RATES.map(r => r === 0 ? 'なし' : Math.round(r * 100) + '%'), SAVE_RATES.findIndex(r => Math.abs(r - s.saveRate) < 0.001), i => { s.saveRate = SAVE_RATES[i]; })),
      h('div', { class: 'set' }, h('span', {}, '投資の中身'), seg('riskSeg', RISKS.map(r => r.name), s.risk, i => { s.risk = i; })),
      h('div', { class: 'set' }, h('span', {}, '暮らし'), seg('styleSeg', STYLES.map(r => r.name), s.style, i => { s.style = i; })),
      h('h4', {}, '住まい'),
      h('div', { id: 'houses' }),
      h('div', { class: 'proj', id: 'proj' }),
      h('ul', { class: 'flowList', id: 'flowList' }),
    );
  } else {
    const row = (attrs, name, onBuy) => h('div', { class: 'row', ...attrs },
      h('div', { class: 'what' }, h('b', {}, name, h('em', {})), h('small', {})),
      h('button', { class: 'buy', onclick: onBuy }));
    body.replaceChildren(
      h('div', { class: 'job', id: 'job' }),
      h('div', { class: 'tcard', 'data-row': 'overtime', style: '--c:#55606e' },
        h('div', { class: 'thead' }, h('b', {}, '残業'), h('span', { class: 'hrs' })),
        h('div', { class: 'tctl' },
          h('button', { class: 'stp', onclick: () => { setOvertime(s, s.overtime - 0.5); sfx.tap(); track('overtime', { h: s.overtime }); persist(); render(); } }, '−'),
          h('span', { class: 'otNote' }),
          h('button', { class: 'stp', onclick: () => { setOvertime(s, s.overtime + 0.5); sfx.tap(); track('overtime', { h: s.overtime }); persist(); render(); } }, '+'))),
      h('h4', {}, '転職する'),
      ...JOBS.map(j => row({ 'data-job': j.id }, j.name, () => { const from = s.job; if (changeJob(s, j.id)) { track('job', { from, to: j.id, salary: s.salary }); sfx.chime(); buzz([20, 40, 20]); toast(`${j.name}に転職した`, 'up'); persist(); buildTab(); render(); } })),
      h('h4', {}, 'お金で時間と伸びを買う'),
      ...SKILLS.map(sk => row({ 'data-skill': sk.id }, sk.name, () => { if (buySkill(s, sk.id)) { track('skill', { id: sk.id, lv: s.skills[sk.id] || 0, cash: s.cash }); sfx.coin(); buzz(15); toast(`${sk.name}をのばした`, 'up'); persist(); render(); } })),
      h('h4', {}, '自分の事業'),
      ...BUILDS.map(b => row({ 'data-build': b.id }, b.name, () => { if (build(s, b.id)) { track('build', { id: b.id, n: s.builds[b.id] || 0, cash: s.cash }); sfx.coin(); buzz(15); toast(`${b.name}：1 ${b.unit}ふやした`, 'up'); persist(); render(); } })),
    );
  }
  lastProj = -1;
}

let lastProj = -1;
const PRESETS = [
  { name: 'バランス', t: { sleep: 7, study: 0.5, side: 0, exercise: 0.5, play: 1.5, family: 1 } },
  { name: '勉強に集中', t: { sleep: 7, study: 2.5, side: 0, exercise: 0.5, play: 0.5, family: 0.5 } },
  { name: '副業で稼ぐ', t: { sleep: 6.5, study: 0, side: 2.5, exercise: 0, play: 1, family: 0.5 } },
  { name: 'からだ第一', t: { sleep: 8, study: 0, side: 0, exercise: 1.5, play: 1, family: 1 } },
  { name: '家族と遊び', t: { sleep: 7, study: 0, side: 0, exercise: 0.5, play: 2, family: 2.5 } },
];
function applyPreset(p) {
  for (const id of ['study', 'side', 'exercise', 'play', 'family']) s.time[id] = 0;
  setTime(s, 'sleep', p.t.sleep);
  for (const id of ['study', 'side', 'exercise', 'family', 'play']) setTime(s, id, p.t[id]);
}
// 1 日の円グラフ（SVG）。
function donut(segs, rest) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  let a0 = -Math.PI / 2;
  for (const [, v, c] of segs) {
    const a1 = a0 + v / 24 * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (r, a) => `${60 + r * Math.cos(a)} ${60 + r * Math.sin(a)}`;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', `M${p(54, a0)} A54 54 0 ${large} 1 ${p(54, a1)} L${p(36, a1)} A36 36 0 ${large} 0 ${p(36, a0)} Z`);
    path.setAttribute('fill', c);
    svg.appendChild(path);
    a0 = a1;
  }
  const t1 = document.createElementNS(NS, 'text');
  t1.setAttribute('x', 60); t1.setAttribute('y', 58); t1.setAttribute('class', 'rbig'); t1.textContent = `${+rest.toFixed(1)}`;
  const t2 = document.createElementNS(NS, 'text');
  t2.setAttribute('x', 60); t2.setAttribute('y', 74); t2.setAttribute('class', 'rsmall'); t2.textContent = '時間のこり';
  svg.append(t1, t2);
  return svg;
}
const SEG = { sleep: '#9aa9bf', work: '#55606e', chores: '#b9a07e', business: '#8a6040', rest: '#e6dccb' };
function renderTab() {
  if (tab === 'home') return;
  if (tab === 'time') {
    const f = fixedHours(s), t = s.time, rest = Math.max(0, restHours(s));
    const segs = [['睡眠', t.sleep, SEG.sleep], [s.retired ? '' : '仕事', f.work, SEG.work], ['家事', f.chores, SEG.chores], ['事業', f.business, SEG.business],
      ...ACTS.map(a => [a.name, t[a.id], a.color]), ['のこり', rest, SEG.rest]].filter(x => x[1] > 0);
    $('ring').replaceChildren(donut(segs, rest));
    const fx = (label, v) => h('span', {}, h('i', { style: `background:${SEG[label[1]]}` }), `${label[0]} ${+v.toFixed(1)} 時間`);
    $('fixedList').replaceChildren(
      h('small', {}, '決まっている時間'),
      fx(['睡眠', 'sleep'], t.sleep),
      s.retired ? h('span', {}, '仕事 なし（引退）') : fx(['仕事', 'work'], f.work),
      fx(['家事', 'chores'], f.chores),
      f.business ? fx(['事業', 'business'], f.business) : null,
      h('small', {}, `自由に使える時間 ${+(24 - t.sleep - f.work - f.chores - f.business).toFixed(1)}`),
    );
    const wb = wellbeing(s), bud = budget(s);
    const trend = (cur, to) => to > cur + 1 ? '↑' : to < cur - 1 ? '↓' : '→';
    $('wb').replaceChildren(
      h('div', {}, h('small', {}, 'しあわせ'), h('b', { class: wb.happy < s.happy - 1 ? 'neg' : wb.happy > s.happy + 1 ? 'up' : '' }, `${Math.round(s.happy)} ${trend(s.happy, wb.happy)} ${Math.round(wb.happy)}`)),
      h('div', {}, h('small', {}, 'からだ（年）'), h('b', { class: wb.healthYear < 0 ? 'neg' : 'up' }, `${wb.healthYear >= 0 ? '+' : ''}${wb.healthYear.toFixed(1)}`)),
      h('div', {}, h('small', {}, 'お金（月）'), h('b', { class: bud.income - bud.out < 0 ? 'neg' : 'up' }, sign(bud.income - bud.out))),
    );
    const fam = s.married || s.partner || s.kids.length > 0;
    const chip = (text, good) => h('span', { class: 'fx ' + (good === true ? 'good' : good === false ? 'bad' : '') }, text);
    const pm = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(Math.round(n * 10) / 10);
    const o = studyOutlook(s);
    const chips = {
      sleep: [chip(`からだ ${pm(Math.min(0, t.sleep - 7) * 3 + Math.max(0, t.sleep - 7) * 0.5)}/年`, t.sleep >= 7 ? true : false), chip('7 時間より少ないと弱る')],
      study: s.retired ? [chip('引退したので給料は上がらない')] : !o ? [chip('資格はいちばん上まで取った', true)]
        : o.months === Infinity ? [chip(`0 時間：資格は増えない`), chip(`次まで ${o.left} 時間`)]
        : [chip(`次の資格まで ${o.months} か月`, true), chip(`手取り +${fmt(o.gain)}/年`, true), chip(`65 歳までで +${fmt(o.total)}`, true)],
      side: t.side > 0 ? [chip(`+${fmt(t.side * 30 * sideRate(s))}/月`, true), chip(`時給 ${Math.round(sideRate(s) * 10000).toLocaleString()} 円`)] : [chip('0 時間：収入なし')],
      exercise: [chip(`からだ ${pm((t.exercise - 0.5) * 2)}/年`, t.exercise >= 0.5)],
      play: [chip(`しあわせ ${pm((t.play - 2) * 5)}`, t.play >= 2)],
      family: [chip(`しあわせ ${pm(fam ? (t.family - 1.5) * 5 : (t.family - 1) * 1.5)}`, t.family >= (fam ? 1.5 : 1)), fam ? chip('家族がいると大きい') : null],
    };
    if (wb.over > 0) for (const id of ['study', 'side']) if (t[id] > 0) chips[id].push(chip(`働きすぎ ${+wb.over.toFixed(1)} 時間`, false));
    for (const id of ['sleep', ...ACTS.map(a => a.id)]) {
      const r = $('tabBody').querySelector(`[data-row="${id}"]`);
      r.querySelector('.hrs').textContent = `${+t[id].toFixed(1)} 時間`;
      const lo = id === 'sleep' ? 5 : 0, hi = Math.min(id === 'sleep' ? 9 : 8, t[id] + rest);
      const sl = r.querySelector('.slider');
      sl.min = lo; sl.max = id === 'sleep' ? 9 : 8; sl.value = t[id];
      sl.style.setProperty('--cap', ((hi - lo) / ((id === 'sleep' ? 9 : 8) - lo) * 100) + '%');
      r.querySelector('.chips').replaceChildren(...chips[id].filter(Boolean));
      r.querySelectorAll('.stp')[0].disabled = t[id] <= lo;
      r.querySelectorAll('.stp')[1].disabled = rest < 0.5 || t[id] >= (id === 'sleep' ? 9 : 8);
    }
    $('fixedNote').textContent = s.retired ? '引退したので、仕事の時間がまるごと自由になった。' : `仕事は ${jobOf(s).name}（通勤込み ${jobOf(s).hours} 時間${s.overtime ? `＋残業 ${s.overtime} 時間` : ''}）。家事は子どもがいると増え、時短家電で減らせる。`;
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
    $('houses').replaceChildren(...(s.home > 0 ? [h('p', { class: 'dayNote' }, '持ち家に住んでいる（家賃なし・しあわせ +6）。')] : HOUSES.map((hs, g) => {
      const cur = g === (s.house ?? 1);
      const c = moveCost(s, g);
      return h('div', { class: 'row', 'data-house': g },
        h('div', { class: 'what' }, h('b', {}, hs.name, h('em', {}, cur ? 'いま' : '')),
          h('small', {}, `家賃 月 ${fmt(s.rent * hs.mul / 12)}・しあわせ ${hs.happy >= 0 ? '+' : ''}${hs.happy}・部屋の広さ ${'■'.repeat(hs.room + 1)}${'□'.repeat(3 - hs.room)}`)),
        h('button', { class: 'buy', disabled: cur || s.cash < c, onclick: () => { const from = s.house; if (moveHouse(s, g)) { track('move', { from, to: g, cost: c }); sfx.chime(); buzz([20, 40, 20]); toast(`${hs.name}に引っ越した`, 'up'); persist(); render(); } } }, cur ? 'いま' : `引っ越す ${fmt(c)}`));
    })));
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
      h('b', {}, s.retired ? '引退した' : jobOf(s).name),
      h('small', {}, s.retired
        ? `年金 月 ${fmt(b.pension)}${b.side + b.build > 0 ? `・副業と事業 月 ${fmt(b.side + b.build)}` : ''}`
        : `給料 月 ${fmt(b.gross)} → 手取り ${fmt(b.job)}${b.side + b.build > 0 ? `・副業と事業 月 ${fmt(b.side + b.build)}` : ''}`),
    );
    const ot = $('tabBody').querySelector('[data-row="overtime"]');
    ot.querySelector('.hrs').textContent = s.retired ? '—' : `${s.overtime} 時間`;
    ot.querySelector('.otNote').textContent = s.retired ? '引退した' : `給料 +${Math.round(s.overtime * 10)}%・自由時間 −${s.overtime}`;
    ot.querySelectorAll('.stp').forEach((b, i) => { b.disabled = s.retired || (i === 0 ? s.overtime <= 0 : s.overtime >= OVERTIME_MAX || restHours(s) < 0.5); });
    const cur = jobOf(s);
    for (const j of JOBS) {
      const r = $('tabBody').querySelector(`[data-job="${j.id}"]`);
      const pay = Math.round((j.pay / cur.pay - 1) * 100);
      r.querySelector('em').textContent = j.id === s.job ? 'いまの仕事' : '';
      const lock = s.retired ? '引退した' : (s.skills.study || 0) < j.need ? `資格 ${j.need} 段目から（いま ${s.skills.study || 0}）` : s.age < (j.minAge || 0) ? `${j.minAge} 歳から` : '';
      r.querySelector('small').textContent = `${j.note}。給料 ${j.id === s.job ? '—' : (pay >= 0 ? '+' : '') + pay + '%'}・${j.hours} 時間・気苦労 ${j.stress > 0 ? '+' + j.stress : j.stress}${lock ? '｜' + lock : ''}`;
      const btn = r.querySelector('.buy');
      btn.textContent = j.id === s.job ? 'いま' : '転職';
      btn.disabled = !canChangeJob(s, j.id);
      if (!lock && j.id !== s.job && s.age - (s.jobSince ?? 0) < 1) r.querySelector('small').textContent += '｜入って 1 年は続ける';
    }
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
  setExtra({ age: s.age, worth: Math.round(w) });
  countTo($('worth'), w, fmt);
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
  let tier = s.home > 0 ? (w >= 5000 ? 3 : 2) : HOUSES[s.house ?? 1].room;
  tier = Math.max(0, Math.min(3, tier + (s.style === 2 && tier < 3 ? 1 : 0)));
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
      track('year', yearSnap(y));
      const ev = rollEvent(s);
      if (ev) { s.pending = ev; break; }
    }
    if (s.done) break;
  }
  if (s.news) { toast(s.news, 'up'); s.news = null; sfx.chime(); buzz([20, 40, 20]); confetti($('stage')); }
  else if (last) { toast(yearText(last), last.delta >= 0 ? 'up' : 'down'); if (last.delta < 0) sfx.down(); }
  render();
  if (s.pending) { persist(); showEvent(s.pending); }
  else if (s.done) { persist(); finish(); }
}

let acc = 0, prev = 0, saveAcc = 0;
let frames = 0, frameSec = 0, activeSec = 0;
function loop(now) {
  const raw = (now - (prev || now)) / 1000;
  if (raw > 0 && raw < 1) { frames++; frameSec += raw; }
  const dt = Math.min(0.5, raw);
  prev = now;
  const running = s && !s.pending && !s.done && !paused && $('title').hidden && $('end').hidden && $('settings').hidden;
  if (running) {
    activeSec += dt;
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

let shownAt = 0;
const lifeNo = () => (store.plays || 0) + 1;

// 1 年ごとの様子（分析の中心）。
function yearSnap(y) {
  const b = budget(s), wb = wellbeing(s);
  return {
    life: lifeNo(), delta: Math.round(y.delta), ret: y.ret, cash: Math.round(s.cash), fund: Math.round(s.fund), debt: Math.round(s.debt),
    mortgage: Math.round(s.mortgage), home: Math.round(s.home), estate: Math.round(s.estate || 0), salary: Math.round(s.salary),
    income: Math.round(b.income), out: Math.round(b.out), happy: Math.round(s.happy), health: Math.round(s.health), over: wb.over,
    job: s.job, ot: s.overtime, house: s.house, style: s.style, risk: s.risk, saveRate: s.saveRate, studyLv: s.skills.study || 0,
    studyH: Math.round(s.studyHours), sideH: Math.round(s.sideHours), builds: Object.values(s.builds).reduce((a, n) => a + n, 0),
    skills: Object.values(s.skills).reduce((a, n) => a + n, 0), kids: s.kids.length, married: s.married, retired: s.retired,
    heir: s.heir, len: s.len, fast, paused, t: { ...s.time },
  };
}

// 時間の配分は、さわり終えて 2 秒たったら 1 回だけ記録する。
let timeTimer = null, timeHow = '';
function timeChanged(how) {
  timeHow = how;
  clearTimeout(timeTimer);
  timeTimer = setTimeout(() => { if (s) track('time', { how: timeHow, ...s.time, rest: restHours(s) }); }, 2000);
}

function leaveInfo() {
  return {
    inGame: s && !s.done ? 1 : 0, tab, screen: !$('title').hidden ? 'title' : !$('end').hidden ? 'end' : !$('card').hidden ? 'card' : !$('settings').hidden ? 'settings' : 'game',
    activeSec: Math.round(activeSec), fps: frameSec ? Math.round(frames / frameSec) : null, len: s?.len ?? null, life: lifeNo(),
  };
}

function showEvent(id) {
  sfx.pop(); buzz(20);
  const e = eventOf(id);
  shownAt = performance.now();
  track('event', { id });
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
  sfx.tap();
  const e = eventOf(id);
  track('pick', { id, i, ms: Math.round(performance.now() - shownAt) });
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
  sfx.tap();
  setTimeout(() => { if (s && !s.pending && !s.done) startTutorial(); }, 50);
  $('card').hidden = true;
  $('card').replaceChildren();
  render();
  if (s.done) finish();
}

function finish() {
  const v = verdict(s);
  const w = netWorth(s);
  const gain = heirEarned(s);
  track('finish', { title: v.title, happy: s.happy, health: s.health, gain, heir: s.heir, job: s.job, house: s.house, home: s.home > 0,
    kids: s.kids.length, married: s.married, cash: s.cash, fund: s.fund, debt: s.debt, studyLv: s.skills.study || 0, builds: Object.values(s.builds).reduce((a, b) => a + b, 0),
    len: s.len, life: lifeNo(), playMin: Math.round((Date.now() - (s.startedAt || Date.now())) / 6000) / 10, tips: s.tips.length });
  flush();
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
      h('button', { class: 'btn main', id: 'share', onclick: () => { track('share_tap', {}); share(v, w); } }, '結果を画像で共有'),
      h('button', { class: 'btn lite', id: 'again', onclick: () => { track('again', {}); end.hidden = true; startNew(); } }, '次の人生へ（家訓を受け継ぐ）'),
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
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: text + '\n' + url }); track('share', { how: 'sheet' }); return; }
  } catch { track('share', { how: 'cancel' }); return; }
  track('share', { how: 'download' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'life.png' });
  document.body.append(a); a.click(); a.remove();
}

function startNew() {
  s = newGame(undefined, store.heir || 0);
  s.len = store.len ?? 1;
  s.startedAt = Date.now();
  paused = false; fast = 1;
  track('start', { life: lifeNo(), heir: s.heir, len: s.len, plays: store.plays || 0 });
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
  track('resume', { awayMin: Math.round(away / 60), months: n, len: s.len });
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
    onclick: () => { store.len = i; save(); lenSeg(); track('len', { i, where: 'title' }); },
  }, l.name, h('br'), h('small', {}, l.note))));
}

// ── 設定 ──
function setupSettings() {
  const sheet = $('settings');
  const toggle = (key, label) => h('label', { class: 'tog' }, h('span', {}, label),
    h('input', { type: 'checkbox', id: 'pref-' + key, checked: prefs[key], onchange: e => { prefs[key] = e.target.checked; savePrefs(); sfx.tap(); if (key === 'stats') { if (e.target.checked) { setTrackEnabled(true); track('stats_on', {}); } else { track('stats_off', {}); flush(true); setTrackEnabled(false); } } else track('pref', { key, on: e.target.checked }); } }));
  let wipeArmed = false;
  const draw = () => {
    sheet.replaceChildren(h('div', { class: 'sheet' },
      h('h2', {}, '設定'),
      toggle('sound', '効果音'),
      toggle('vibrate', '振動（Android）'),
      h('p', { class: 'small left' }, '人生の長さ（いま遊んでいる人生にも効く）'),
      h('div', { class: 'seg', id: 'lenSeg2' }, LENGTHS.map((l, i) => h('button', {
        class: 'opt' + (i === (s ? s.len ?? 1 : store.len ?? 1) ? ' on' : ''),
        onclick: () => { store.len = i; if (s) { s.len = i; persist(); } save(); draw(); lenSeg(); track('len', { i, where: 'settings' }); },
      }, l.name, h('br'), h('small', {}, l.note)))),
      isStandalone() ? null : h('button', { class: 'btn lite wide', id: 'install', onclick: async () => {
        const r = await install();
        track('install', { r });
        if (r === 'ios') $('installNote').textContent = '下の共有ボタン（□に↑）→「ホーム画面に追加」で、アプリのように全画面で遊べます。';
        else if (r === 'manual') $('installNote').textContent = 'ブラウザのメニューから「ホーム画面に追加」または「アプリをインストール」を選んでください。';
      } }, 'ホーム画面に追加する'),
      h('p', { class: 'small left', id: 'installNote' }, isStandalone() ? 'アプリとして開いています。' : 'ホーム画面に置くと、全画面で開け、通信がなくても遊べます。'),
      h('button', { class: 'btn lite wide', onclick: () => { sheet.hidden = true; track('tutorial_again', {}); startTutorial(true); } }, '遊び方をもう一度見る'),
      h('button', { class: 'btn lite wide danger', id: 'wipe', onclick: () => {
        if (!wipeArmed) { wipeArmed = true; $('wipe').textContent = 'もう一度押すと、記録と家訓もすべて消えます'; return; }
        track('wipe', { plays: store.plays || 0 });
        store = {}; save(); s = null; sheet.hidden = true; $('end').hidden = true; $('title').hidden = false; titleScreen();
      } }, 'データを消して最初から'),
      h('button', { class: 'btn main wide', id: 'closeSettings', onclick: () => { sheet.hidden = true; } }, '閉じる'),
      toggle('stats', '遊び方の数字を送る'),
      h('p', { class: 'small left', id: 'statsNote' }, 'ゲームをよくするために、年齢・資産・選んだ答え・押したボタン・画面の大きさなどの数字を送ります。名前・メール・IP アドレスなど、あなたが誰かが分かるものは送りません。オフにすると、まだ送っていない分も消します。'),
      h('p', { class: 'note' }, '数字はゲーム用に単純化しています。'),
    ));
  };
  for (const id of ['gear', 'gear2']) $(id)?.addEventListener('click', () => { wipeArmed = false; draw(); sheet.hidden = false; sfx.tap(); track('settings', { from: id }); });
}

// ── はじめての説明 ──
const TUTORIAL = [
  ['home', '時間はひとりでに進む', '1 か月ずつ進み、出来事が来たら止まって選びます。右上で止める・速くするができます。'],
  ['time', '1 日 24 時間の使い方', '勉強・副業・運動・遊び・家族に時間を分けます。勉強は将来の給料に、遊びはしあわせに。何かを増やすと、何かが減ります。'],
  ['money', '家計', '毎月の手取りと出ていくお金、積立と投資の中身。「このまま続けると 65 歳でいくら」も見られます。'],
  ['work', '仕事と事業', 'お金で時間や伸びを買ったり、屋台・ものづくり・部屋を貸すなど自分の事業を始めたりできます。'],
];
let tut = -1;
function startTutorial(force = false) {
  if (!force && store.tutorialDone) return;
  tut = 0; paused = true; showTut();
}
function showTut() {
  const box = $('coach');
  if (tut < 0 || tut >= TUTORIAL.length) {
    if (tut >= TUTORIAL.length) track('tutorial_done', {});
    box.hidden = true; tut = -1; paused = false; store.tutorialDone = true; save();
    tab = 'home'; buildTab(); render(); return;
  }
  const [t, title, text] = TUTORIAL[tut];
  tab = t; buildTab(); render();
  box.replaceChildren(h('div', { class: 'coachCard' },
    h('p', { class: 'kicker' }, `遊び方 ${tut + 1} / ${TUTORIAL.length}`),
    h('h3', {}, title), h('p', {}, text),
    h('div', { class: 'row2' },
      h('button', { class: 'btn lite', onclick: () => { track('tutorial_skip', { at: tut }); tut = -1; showTut(); } }, 'とばす'),
      h('button', { class: 'btn main', id: 'coachNext', onclick: () => { sfx.tap(); tut++; showTut(); } }, tut === TUTORIAL.length - 1 ? 'はじめる' : 'つぎへ'))));
  box.hidden = false;
  box.classList.toggle('low', t === 'home');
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
$('pause').addEventListener('click', () => { paused = !paused; track('pause', { on: paused }); sfx.tap(); buzz(8); render(); });
$('fast').addEventListener('click', () => { fast = fast === 1 ? 3 : fast === 3 ? 10 : 1; track('speed', { x: fast }); sfx.tap(); buzz(8); render(); });
$('tabs').addEventListener('click', e => { const t = e.target.closest('button')?.dataset.tab; if (t && tut < 0) { sfx.tap(); buzz(6); if (t !== tab) track('tab', { tab: t, from: tab }); tab = t; buildTab(); render(); } });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { persist(); track('leave', leaveInfo()); }
  else track('back', { inGame: s && !s.done ? 1 : 0 });
});

// 3D は後から読む。古い端末で読めなくても、ゲームは遊べる。
import('./scene.js').then(m => {
  town = m.createScene($('town'));
  track('3d', { ok: 1, ms: Math.round(performance.now()) });
  town.setAge(s ? s.age : 22);
  if (s) render();
}).catch(e => {
  console.warn('3D を使えないので部屋なしで遊ぶ', e);
  track('3d', { ok: 0 });
  $('stage').classList.add('flat');
});
initTrack({ version: APP_VERSION, enabled: prefs.stats !== false });
track('open', { hasSave: store.game && !store.game.done ? 1 : 0, plays: store.plays || 0, heir: store.heir || 0, tutorialDone: store.tutorialDone ? 1 : 0,
  len: store.len ?? 1, best: store.best ? Math.round(store.best.worth) : null, sound: prefs.sound, loadMs: Math.round(performance.now()) });
window.addEventListener('error', e => track('error', { msg: String(e.message || '').slice(0, 120), line: e.lineno || 0, file: String(e.filename || '').split('/').pop() }));
window.addEventListener('unhandledrejection', e => track('error', { msg: String(e.reason?.message || e.reason || '').slice(0, 120), kind: 'promise' }));
titleScreen();
setupSettings();
registerSW();
requestAnimationFrame(loop);

window.__life = { get s() { return s; }, advance, pick, closeCard, skipTutorial: () => { store.tutorialDone = true; save(); }, setPaused: v => { paused = v; render(); } };
