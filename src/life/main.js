// 画面と流れ。計算は logic.js、町は town.js。
import { newGame, stepYear, rollEvent, choose, eventOf, netWorth, townLevel, verdict, fmt, SAVE_RATES, END_AGE } from './logic.js';
import { EVENTS } from './events.js';
import { createTown } from './town.js';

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

function render() {
  if (!s) return;
  $('age').textContent = s.age;
  $('worth').textContent = fmt(netWorth(s));
  $('worth').classList.toggle('neg', netWorth(s) < 0);
  $('cash').textContent = fmt(s.cash);
  $('fund').textContent = fmt(s.fund);
  $('debt').textContent = fmt(s.debt + s.mortgage);
  $('debt').classList.toggle('neg', s.debt > 0);
  $('incomeLabel').textContent = s.retired ? '年金／年' : '手取り／年';
  $('salary').textContent = fmt(s.retired ? (s.age >= s.pensionAge ? s.pension : 0) : s.salary);
  $('happyBar').style.width = s.happy + '%';
  $('healthBar').style.width = s.health + '%';
  const seg = $('seg');
  seg.replaceChildren(...SAVE_RATES.map(r => h('button', {
    class: 'opt' + (Math.abs(s.saveRate - r) < 0.001 ? ' on' : ''),
    'data-rate': r,
    onclick: () => { s.saveRate = r; persist(); render(); },
  }, r === 0 ? 'なし' : Math.round(r * 100) + '%')));
  $('saveRow').classList.toggle('off', s.retired);
  const blocked = !!s.pending || s.done || busy;
  $('step').disabled = blocked;
  $('step5').disabled = blocked;
  town?.setLevel(townLevel(s));
  town?.setAge(s.age);
}

function persist() { store.game = s; save(); }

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

function advance(years) {
  if (!s || s.pending || s.done) return;
  let last = null;
  for (let i = 0; i < years; i++) {
    last = stepYear(s);
    const ev = rollEvent(s);
    if (ev) { s.pending = ev; break; }
    if (s.done) break;
  }
  if (last) toast(yearText(last), last.delta >= 0 ? 'up' : 'down');
  persist();
  render();
  if (s.pending) showEvent(s.pending);
  else if (s.done) finish();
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
    h('h3', {}, '年表'),
    h('ol', { class: 'log' }, s.log.slice(-14).map(x => h('li', {}, h('span', {}, `${x.age}歳`), x.text))),
    h('p', { class: 'small' }, `集めたまめ知識 ${learned} / ${total}`),
    h('div', { class: 'col' },
      h('button', { class: 'btn main', id: 'share', onclick: () => share(v, w) }, '結果を画像で共有'),
      h('button', { class: 'btn lite', id: 'again', onclick: () => { end.hidden = true; startNew(); } }, 'もう一度、別の人生を'),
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
  s = newGame();
  persist();
  $('title').hidden = true;
  render();
  showEvent(s.pending);
}

function resume() {
  s = store.game;
  $('title').hidden = true;
  render();
  if (s.pending) showEvent(s.pending);
}

function titleScreen() {
  const r = [];
  if (store.best) r.push(`いちばん：${store.best.title}（${fmt(store.best.worth)}）`);
  if (store.plays) r.push(`${store.plays} 回の人生`);
  $('records').textContent = r.join('・');
  $('resume').hidden = !(store.game && !store.game.done);
}

$('start').addEventListener('click', startNew);
$('resume').addEventListener('click', resume);
$('step').addEventListener('click', () => advance(1));
$('step5').addEventListener('click', () => advance(5));

try {
  town = createTown($('town'));
  town.setLevel(1); town.setAge(22);
} catch (e) {
  console.warn('3D を使えないので町なしで遊ぶ', e);
  $('stage').classList.add('flat');
}
titleScreen();

window.__life = { get s() { return s; }, advance, pick, closeCard };
