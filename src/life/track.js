// 遊び方の数字を集める（アクセス解析）。名前・メール・IP・自由入力は送らない。
// 出来事をためておき、まとめて /api/ev に送る。送れなかった分は端末に残して次に送る。
// 設定で止められる（止めると、ためていた分も消す）。

const AID_KEY = 'lifehaya:aid';
const Q_KEY = 'lifehaya:q';
const MAX_Q = 400;          // 端末にためておく上限（古いものから捨てる）
const BATCH = 60;           // 1 回に送る数
const EVERY = 15000;        // 送る間隔（ミリ秒）
export const ENDPOINT = '/api/ev';
export const SCHEMA = 1;

const rid = () => {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch { /* 古い端末 */ }
  return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
};
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 保存できなくても遊べる */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* 同上 */ } },
};

let on = true;
let aid = null;
const sid = rid();
const t0 = Date.now();
let seq = 0;
let queue = [];
let timer = null;
let sending = false;
let enabledHost = true;
let ctxSent = false;
let extra = {};             // 毎回の出来事に添える今の状態（年齢など）

// 送り先を使うか：本番だけ。手元とテストは ?track=1 のときだけ。
function hostOk() {
  if (location.protocol === 'file:') return false;
  if (/^(localhost|127\.)/.test(location.hostname)) return /[?&]track=1/.test(location.search);
  return true;
}

// 端末とブラウザの、人を特定しない大まかな数字。
export function context(version) {
  const n = navigator, sc = window.screen || {};
  const ua = n.userAgent || '';
  const os = /iPhone|iPad|iPod/.test(ua) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1) ? 'ios'
    : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac OS X/.test(ua) ? 'mac' : /CrOS/.test(ua) ? 'chromeos' : /Linux/.test(ua) ? 'linux' : 'other';
  const osv = (ua.match(/OS (\d+)[_.](\d+)/) || ua.match(/Android (\d+)(?:\.(\d+))?/) || [])
    .slice(1).filter(Boolean).join('.') || null;
  const br = /Edg\//.test(ua) ? 'edge' : /CriOS|Chrome\//.test(ua) ? 'chrome' : /FxiOS|Firefox\//.test(ua) ? 'firefox'
    : /Line\//.test(ua) ? 'line' : /Instagram|FBAN|FBAV/.test(ua) ? 'inapp' : /Safari\//.test(ua) ? 'safari' : 'other';
  const q = new URLSearchParams(location.search);
  let ref = null;
  try { ref = document.referrer ? new URL(document.referrer).hostname : null; } catch { /* 読めない */ }
  const c = n.connection || {};
  return {
    v: version, schema: SCHEMA,
    os, osv, br, mobile: /Mobi|Android|iPhone/.test(ua) ? 1 : 0,
    sw: sc.width || 0, sh: sc.height || 0, vw: window.innerWidth, vh: window.innerHeight,
    dpr: window.devicePixelRatio || 1, touch: n.maxTouchPoints || 0,
    cores: n.hardwareConcurrency || null, mem: n.deviceMemory || null,
    net: c.effectiveType || null, save: c.saveData ? 1 : 0,
    lang: (n.language || '').slice(0, 12), tz: -new Date().getTimezoneOffset(),
    dark: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 1 : 0,
    motion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 1 : 0,
    pwa: window.matchMedia?.('(display-mode: standalone)').matches || n.standalone === true ? 1 : 0,
    ref, path: location.pathname,
    utm: ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref'].reduce((o, k) => { const x = q.get(k); if (x) o[k] = x.slice(0, 40); return o; }, {}),
  };
}

let ctxCache = null;
export function initTrack({ version, enabled = true } = {}) {
  on = enabled;
  enabledHost = hostOk();
  aid = ls.get(AID_KEY);
  if (!aid) { aid = rid(); ls.set(AID_KEY, aid); }
  try { queue = JSON.parse(ls.get(Q_KEY) || '[]'); } catch { queue = []; }
  if (!Array.isArray(queue)) queue = [];
  ctxCache = context(version);
  if (!on) { queue = []; ls.del(Q_KEY); }
  timer = setInterval(() => flush(), EVERY);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(true); });
  window.addEventListener('pagehide', () => flush(true));
  return { aid, sid };
}

export function setTrackEnabled(v) {
  on = v;
  if (!v) { queue = []; ls.del(Q_KEY); }
}
export const trackEnabled = () => on;

// 今の状態（年齢など）を、以後の出来事に添える。
export function setExtra(o) { extra = o || {}; }

// 1 つの出来事を記録する。d は数字・短い文字・true/false だけ（ほかは捨てる）。
export function track(name, d = {}) {
  if (!on) return;
  const clean = {};
  for (const [k, v] of Object.entries(d)) {
    if (typeof v === 'number' && Number.isFinite(v)) clean[k] = Math.round(v * 1000) / 1000;
    else if (typeof v === 'boolean') clean[k] = v ? 1 : 0;
    else if (typeof v === 'string') clean[k] = v.slice(0, 60);
    else if (v && typeof v === 'object' && !Array.isArray(v)) clean[k] = flat(v);
  }
  queue.push({ n: name, t: Date.now() - t0, q: seq++, ...extraNow(), d: clean });
  if (queue.length > MAX_Q) queue.splice(0, queue.length - MAX_Q);
  ls.set(Q_KEY, JSON.stringify(queue));
}
function flat(o) {
  const r = {};
  for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && Number.isFinite(v)) r[k] = Math.round(v * 1000) / 1000; else if (typeof v === 'string') r[k] = v.slice(0, 40);
  return r;
}
function extraNow() {
  const r = {};
  for (const [k, v] of Object.entries(extra)) if (typeof v === 'number' && Number.isFinite(v)) r[k] = v;
  return r;
}

export const pending = () => queue.slice();

// まとめて送る。closing のときは sendBeacon（ページを閉じても届きやすい）。
export async function flush(closing = false) {
  if (!on || !enabledHost || (sending && !closing) || !queue.length) return false;
  const part = queue.slice(0, BATCH);
  const body = JSON.stringify({ aid, sid, ctx: ctxSent ? undefined : ctxCache, ev: part });
  const done = () => {
    ctxSent = true;
    queue.splice(0, part.length);
    if (queue.length) ls.set(Q_KEY, JSON.stringify(queue)); else ls.del(Q_KEY);
  };
  if (closing && navigator.sendBeacon) {
    try { if (navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) { done(); return true; } } catch { /* 下で fetch */ }
  }
  sending = true;
  try {
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: body.length < 60000 });
    if (res.ok || res.status === 204) { done(); return true; }
  } catch { /* 通信なし：端末に残して次に送る */ } finally { sending = false; }
  return false;
}

export function stopTrack() { if (timer) clearInterval(timer); timer = null; }
