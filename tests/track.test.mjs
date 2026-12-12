// アクセス解析の受け取り口（functions/api）のテスト。D1 は偽物を使う。
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost, parseBatch, cleanData } from '../functions/api/ev.js';
import { onRequestGet } from '../functions/api/stats.js';
import { resetReady, jstDay } from '../functions/_lib/db.js';

function fakeDb() {
  const all = q => async () => { db.runs.push({ q }); return { results: q.includes('FROM ev WHERE day') ? [{ id: 1, name: 'open', data: '{"a":"x,y"}' }] : [] }; };
  const db = { runs: [], prepare(q) { return { q, a: [], bind(...a) { return { q, a, all: all(q) }; }, all: all(q) }; },
    async batch(list) { db.runs.push(...list); return []; } };
  return db;
}
const req = (body, extra = {}) => new Request('https://nazohako.pages.dev/api/ev', { method: 'POST', body, headers: { 'content-type': 'application/json', ...extra } });
const AID = '0f3c2a1e-1111-4222-8333-444455556666', SID = 'a1b2c3d4-aaaa-4bbb-8ccc-ddddeeeeffff';

test('保存先がつながっていなければ 204 で捨てる', async () => {
  const r = await onRequestPost({ request: req('{}'), env: {} });
  assert.equal(r.status, 204);
});

test('出来事を表に入れる（表は最初に作る）', async () => {
  resetReady();
  const db = fakeDb();
  const body = JSON.stringify({ aid: AID, sid: SID, ctx: { os: 'ios', vw: 390 }, ev: [
    { n: 'open', t: 1, q: 0, d: { plays: 2 } },
    { n: 'year', t: 900, q: 1, age: 23, worth: 120, d: { cash: 50, t: { sleep: 7 }, job: 'office' } },
  ] });
  const r = await onRequestPost({ request: req(body, { origin: 'https://nazohako.pages.dev' }), env: { LIFE_DB: db } });
  assert.equal(r.status, 204);
  assert.ok(db.runs.some(x => /CREATE TABLE IF NOT EXISTS ev/.test(x.q)));
  const ins = db.runs.filter(x => /INSERT INTO ev/.test(x.q));
  assert.equal(ins.length, 2);
  assert.equal(ins[1].a[6], 'year');
  assert.equal(ins[1].a[7], 23);
  assert.deepEqual(JSON.parse(ins[1].a[9]), { cash: 50, t: { sleep: 7 }, job: 'office' });
  const sess = db.runs.find(x => /INSERT INTO sess/.test(x.q));
  assert.equal(sess.a[1], AID);
  assert.equal(JSON.parse(sess.a[5]).os, 'ios');
});

test('ほかのサイトからは受け取らない・壊れた中身は 400', async () => {
  const db = fakeDb();
  const ok = JSON.stringify({ aid: AID, sid: SID, ev: [] });
  assert.equal((await onRequestPost({ request: req(ok, { origin: 'https://evil.example' }), env: { LIFE_DB: db } })).status, 403);
  assert.equal((await onRequestPost({ request: req('not json'), env: { LIFE_DB: db } })).status, 400);
  assert.equal((await onRequestPost({ request: req(JSON.stringify({ aid: 'x', sid: SID, ev: [] })), env: { LIFE_DB: db } })).status, 400);
});

test('中身は数字と短い文字だけ残す', () => {
  const d = cleanData({ a: 1, b: 'x'.repeat(100), c: [1, 2], 'bad key': 1, n: { x: 1, y: { deep: 1 } }, f: () => 1, inf: Infinity });
  assert.deepEqual(d, { a: 1, b: 'x'.repeat(60), n: { x: 1 } });
  const b = parseBatch(JSON.stringify({ aid: AID, sid: SID, ev: [{ n: 'Bad-Name' }, { n: 'ok_1', age: 'x' }] }));
  assert.equal(b.ev.length, 1);
  assert.equal(b.ev[0].age, null);
});

test('集計は鍵が合うときだけ見せる', async () => {
  const db = fakeDb();
  const get = q => new Request('https://nazohako.pages.dev/api/stats' + q);
  assert.equal((await onRequestGet({ request: get('?key=no'), env: { LIFE_DB: db, STATS_KEY: 'k' } })).status, 404);
  assert.equal((await onRequestGet({ request: get('?key=k'), env: { LIFE_DB: db } })).status, 404);
  const r = await onRequestGet({ request: get('?key=k'), env: { LIFE_DB: db, STATS_KEY: 'k' } });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.ok('funnel' in j && 'reach' in j && 'picks' in j);
  const csv = await (await onRequestGet({ request: get('?key=k&export=ev&since=2026-12-01'), env: { LIFE_DB: db, STATS_KEY: 'k' } })).text();
  assert.equal(csv, 'id,name,data\n1,open,"{""a"":""x,y""}"');
});

test('日付は日本時間で区切る', () => {
  assert.equal(jstDay(Date.UTC(2026, 11, 12, 15, 30)), '2026-12-13');
});
