// POST /api/ev：ゲームが送る出来事を受け取り、D1 に入れる。
// 名前・メール・IP は保存しない（国だけ Cloudflare の判定を使う）。
import { ensure, jstDay } from '../_lib/db.js';

const MAX_BODY = 64 * 1024;
const MAX_EV = 80;
const NAME = /^[a-z][a-z0-9_]{0,31}$/;
const ID = /^[A-Za-z0-9-]{8,40}$/;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// 出来事の中身は、数字と短い文字だけを 1 段まで残す。
export function cleanData(d) {
  const out = {};
  if (!d || typeof d !== 'object') return out;
  let n = 0;
  for (const [k, v] of Object.entries(d)) {
    if (++n > 60 || !/^[A-Za-z0-9_]{1,32}$/.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 60);
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const o = {};
      let m = 0;
      for (const [k2, v2] of Object.entries(v)) {
        if (++m > 30 || !/^[A-Za-z0-9_]{1,32}$/.test(k2)) continue;
        if (typeof v2 === 'number' && Number.isFinite(v2)) o[k2] = v2;
        else if (typeof v2 === 'string') o[k2] = v2.slice(0, 40);
      }
      out[k] = o;
    }
  }
  return out;
}

export function parseBatch(text) {
  if (!text || text.length > MAX_BODY) return null;
  let b;
  try { b = JSON.parse(text); } catch { return null; }
  if (!b || !ID.test(b.aid || '') || !ID.test(b.sid || '') || !Array.isArray(b.ev)) return null;
  const ev = b.ev.slice(0, MAX_EV).filter(e => e && NAME.test(e.n || '')).map(e => ({
    name: e.n, q: num(e.q), t: num(e.t), age: num(e.age), worth: num(e.worth), data: cleanData(e.d),
  }));
  const ctx = b.ctx && typeof b.ctx === 'object' ? cleanData(b.ctx) : null;
  return { aid: b.aid, sid: b.sid, ctx, ev };
}

export async function onRequestPost({ request, env }) {
  const db = env.LIFE_DB;
  if (!db) return new Response(null, { status: 204 });   // 保存先をつなぐ前は捨てる
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return new Response(null, { status: 403 });
  const text = await request.text();
  const b = parseBatch(text);
  if (!b) return new Response(null, { status: 400 });
  const now = Date.now();
  const day = jstDay(now);
  const country = request.cf?.country || null;
  await ensure(db);
  const st = [
    db.prepare(`INSERT INTO sess (sid, aid, first_at, last_at, day, country, ctx, events) VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7)
      ON CONFLICT(sid) DO UPDATE SET last_at = ?3, events = events + ?7, ctx = COALESCE(sess.ctx, ?6)`)
      .bind(b.sid, b.aid, now, day, country, b.ctx ? JSON.stringify(b.ctx) : null, b.ev.length),
    ...b.ev.map(e => db.prepare('INSERT INTO ev (at, day, aid, sid, q, t, name, age, worth, data) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)')
      .bind(now, day, b.aid, b.sid, e.q, e.t, e.name, e.age, e.worth, JSON.stringify(e.data))),
  ];
  await db.batch(st);
  return new Response(null, { status: 204 });
}

