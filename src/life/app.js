// アプリらしさ：効果音・振動・演出・設定・はじめての説明・ホーム画面への追加。
// DOM とブラウザの機能だけを使い、ゲームの計算には触れない。

const KEY = 'lifehaya:prefs';
export const prefs = (() => {
  try { return { sound: true, vibrate: true, stats: true, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { sound: true, vibrate: true, stats: true }; }
})();
export const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* 保存できなくても動く */ } };

// ── 効果音（音のファイルは使わず、その場で作る） ──
let ctx = null;
function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, start, dur, type = 'sine', vol = 0.12) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + start;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  tap() { if (prefs.sound) tone(660, 0, 0.06, 'triangle', 0.05); },
  coin() { if (prefs.sound) { tone(988, 0, 0.08, 'square', 0.04); tone(1319, 0.07, 0.18, 'square', 0.04); } },
  chime() { if (prefs.sound) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.35, 'triangle', 0.08)); },
  pop() { if (prefs.sound) { tone(440, 0, 0.1, 'sine', 0.08); tone(660, 0.06, 0.14, 'sine', 0.07); } },
  down() { if (prefs.sound) { tone(392, 0, 0.18, 'sine', 0.06); tone(294, 0.12, 0.3, 'sine', 0.06); } },
};
export function buzz(ms = 12) { if (prefs.vibrate && navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* 対応していない端末 */ } } }

// ── 演出 ──
export function confetti(root = document.body) {
  const colors = ['#e9785b', '#3f8f8a', '#f0c14b', '#5b7fa6', '#c97fb0'];
  const box = document.createElement('div');
  box.className = 'confetti';
  for (let i = 0; i < 36; i++) {
    const p = document.createElement('i');
    p.style.left = 50 + (Math.random() - 0.5) * 60 + '%';
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', (Math.random() - 0.5) * 260 + 'px');
    p.style.setProperty('--dy', 180 + Math.random() * 260 + 'px');
    p.style.setProperty('--r', (Math.random() - 0.5) * 900 + 'deg');
    p.style.animationDelay = Math.random() * 0.15 + 's';
    box.appendChild(p);
  }
  root.appendChild(box);
  setTimeout(() => box.remove(), 1800);
}

// 数字をすっと動かす（同じ値なら何もしない）。
const shown = new WeakMap();
export function countTo(el, value, format) {
  const cur = shown.get(el);
  if (cur && cur.target === value) return;
  const from = cur ? cur.now : value;
  const start = performance.now(), dur = Math.abs(value - from) < 1 ? 0 : 450;
  const st = { target: value, now: from };
  shown.set(el, st);
  const step = t => {
    if (shown.get(el) !== st) return;
    const k = dur ? Math.min(1, (t - start) / dur) : 1;
    st.now = from + (value - from) * (1 - Math.pow(1 - k, 3));
    el.textContent = format(st.now);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ── ホーム画面に追加 ──
let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export async function install() {
  if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch { /* 閉じられた */ } deferred = null; return 'prompted'; }
  return isIOS() ? 'ios' : 'manual';
}
export function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  if (/^(localhost|127\.)/.test(location.hostname) && !location.search.includes('sw=1')) return;   // 手元とテストでは使わない
  navigator.serviceWorker.register('./life-sw.js', { scope: './life' }).catch(() => { /* 使えなくても遊べる */ });
}
