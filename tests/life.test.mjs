// ライフ早回しの計算のテスト（node --test）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, stepYear, rollEvent, choose, eventOf, netWorth, townLevel, verdict, fmt, END_AGE } from '../src/life/logic.js';
import { EVENTS } from '../src/life/events.js';

// 出来事は毎回最初の選択肢か乱数で選び、最後まで遊ぶ。
function playThrough(seed, policy = () => 0) {
  const s = newGame(seed);
  let guard = 0;
  if (s.pending) choose(s, s.pending, policy(s, eventOf(s.pending)));
  while (!s.done && guard++ < 200) {
    stepYear(s);
    const ev = rollEvent(s);
    if (ev) { s.pending = ev; choose(s, ev, policy(s, eventOf(ev))); }
  }
  return s;
}

test('出来事の id は重ならず、どれも選択肢を持つ', () => {
  const ids = new Set();
  for (const e of EVENTS) {
    assert.ok(!ids.has(e.id), e.id);
    ids.add(e.id);
    assert.ok(e.choices.length >= 1, e.id);
    assert.ok(e.min <= e.max, e.id);
  }
});

test('22 歳から 80 歳まで、数字が壊れずに遊び切れる（いろいろな種と選び方）', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const s = playThrough(seed, (st, e) => (seed * 7 + st.age) % e.choices.length);
    assert.equal(s.age, END_AGE);
    assert.ok(s.done);
    for (const k of ['cash', 'fund', 'debt', 'mortgage', 'home', 'salary', 'happy', 'health']) {
      assert.ok(Number.isFinite(s[k]), `${seed} ${k}=${s[k]}`);
      assert.ok(s[k] >= 0, `${seed} ${k}=${s[k]}`);
    }
    assert.ok(s.happy <= 100 && s.health <= 100);
    assert.equal(s.history.length, END_AGE - 22);
    assert.ok(typeof verdict(s).title === 'string');
  }
});

test('同じ種なら同じ一生になる（続きから遊んでも流れが変わらない）', () => {
  const a = playThrough(42), b = playThrough(42);
  assert.deepEqual(a.history, b.history);
  const c = newGame(42); choose(c, 'first', 0);
  for (let i = 0; i < 10; i++) { stepYear(c); const ev = rollEvent(c); if (ev) choose(c, ev, 0); }
  const copy = JSON.parse(JSON.stringify(c));
  stepYear(c); stepYear(copy);
  assert.deepEqual(c.history, copy.history);
});

test('最初は積立を選ぶ出来事から始まる', () => {
  const s = newGame(1);
  assert.equal(s.pending, 'first');
  choose(s, 'first', 2);
  assert.equal(s.saveRate, 0.2);
  assert.equal(s.pending, null);
  assert.ok(s.tips.includes('first'));
});

test('積み立てる人は、積み立てない人より平均で多く残す', () => {
  let saver = 0, spender = 0;
  for (let seed = 1; seed <= 200; seed++) {
    saver += netWorth(playThrough(seed, (st, e) => e.id === 'first' ? 2 : e.choices.length - 1));
    spender += netWorth(playThrough(seed, (st, e) => e.id === 'first' ? 0 : e.choices.length - 1));
  }
  assert.ok(saver > spender, `${saver} > ${spender}`);
});

test('現金が足りない支払いは借金になる', () => {
  const s = newGame(3);
  s.cash = 10;
  choose(s, 'phone', 0);
  assert.equal(s.cash, 0);
  assert.equal(s.debt, 10);
});

test('暴落で売ると投資は 0 になり、持つと 35% 減る', () => {
  const a = newGame(5); a.fund = 1000; choose(a, 'crash', 0);
  assert.equal(a.fund, 0); assert.equal(a.cash, 30 + 650);
  const b = newGame(5); b.fund = 1000; choose(b, 'crash', 1);
  assert.equal(b.fund, 650); assert.equal(b.boom, 3);
});

test('町の段は総資産で決まる', () => {
  const s = newGame(1);
  s.cash = 0; s.debt = 10; assert.equal(townLevel(s), 0);
  s.debt = 0; s.cash = 50; assert.equal(townLevel(s), 1);
  s.cash = 600; assert.equal(townLevel(s), 3);
  s.cash = 9000; assert.equal(townLevel(s), 6);
});

test('お金の表示', () => {
  assert.equal(fmt(30), '30万円');
  assert.equal(fmt(-12), '-12万円');
  assert.equal(fmt(1234), '1,234万円');
  assert.equal(fmt(12345), '1.2億円');
});

import { stepMonth, buySkill, build, skillCost, SKILLS, budget, heirEarned, project } from '../src/life/logic.js';

test('12 か月で 1 年すすむ', () => {
  const s = newGame(9); choose(s, 'first', 1);
  for (let i = 0; i < 11; i++) assert.equal(stepMonth(s), null);
  const y = stepMonth(s);
  assert.equal(y.age, 23);
  assert.equal(s.month, 0);
});

test('稼ぐ力は買うほど高くなり、収入が増える', () => {
  const s = newGame(4); choose(s, 'first', 0);
  s.cash = 1000;
  const side = SKILLS.find(x => x.id === 'side');
  const before = budget(s).income;
  assert.ok(buySkill(s, 'side'));
  assert.equal(s.cash, 1000 - skillCost(side, 0));
  assert.ok(skillCost(side, 1) > skillCost(side, 0));
  assert.ok(budget(s).income > before);
  assert.equal(buySkill(s, 'tools'), false, '副業 Lv 2 までは道具を買えない');
});

test('建物は島が育つまで建てられず、建てると収入になる', () => {
  const s = newGame(5); choose(s, 'first', 0);
  s.cash = 80;
  assert.equal(build(s, 'room'), false);
  assert.ok(build(s, 'stall'));
  assert.ok(budget(s).build > 0);
});

test('家訓を受け継ぐと収入が増え、終わりに家訓が残る', () => {
  const a = newGame(6, 0), b = newGame(6, 10);
  assert.ok(budget(b).job > budget(a).job);
  const s = playThrough(6);
  assert.ok(heirEarned(s) >= 0);
  assert.ok(Number.isFinite(project(newGame(1))));
});
