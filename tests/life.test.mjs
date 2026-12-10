// ライフ早回しの計算のテスト（node --test）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, stepYear, rollEvent, choose, eventOf, netWorth, verdict, fmt, END_AGE } from '../src/life/logic.js';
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


test('お金の表示', () => {
  assert.equal(fmt(30), '30万円');
  assert.equal(fmt(-12), '-12万円');
  assert.equal(fmt(1234), '1,234万円');
  assert.equal(fmt(12345), '1.2億円');
});

import { stepMonth, buySkill, build, skillCost, SKILLS, budget, heirEarned, project, restHours, setTime, wellbeing, studyOutlook, studyNeed, normalize } from '../src/life/logic.js';

test('12 か月で 1 年すすむ', () => {
  const s = newGame(9); choose(s, 'first', 1);
  for (let i = 0; i < 11; i++) assert.equal(stepMonth(s), null);
  const y = stepMonth(s);
  assert.equal(y.age, 23);
  assert.equal(s.month, 0);
});

test('お金で買うものは、買うほど高くなる', () => {
  const s = newGame(4); choose(s, 'first', 0);
  s.cash = 1000;
  const k = SKILLS.find(x => x.id === 'kakeibo');
  const before = budget(s).out;
  assert.ok(buySkill(s, 'kakeibo'));
  assert.equal(s.cash, 1000 - skillCost(k, 0));
  assert.ok(skillCost(k, 1) > skillCost(k, 0));
  assert.ok(budget(s).out < before);
});

test('1 日は 24 時間：自由時間を超えて振り分けられない', () => {
  const s = newGame(7); choose(s, 'first', 0);
  const free = restHours(s);
  assert.ok(free > 0);
  setTime(s, 'study', 99);
  assert.ok(restHours(s) >= -1e-9);
  assert.ok(s.time.study <= free + 1e-9);
  setTime(s, 'sleep', 2);
  assert.equal(s.time.sleep, 5);
});

test('勉強の時間がたまると資格が取れ、給料が上がる。代わりにしあわせの行き先は下がる', () => {
  const a = newGame(8); choose(a, 'first', 0);
  const b = newGame(8); choose(b, 'first', 0);
  setTime(b, 'play', 0); setTime(b, 'study', 3);
  assert.ok(wellbeing(b).happy < wellbeing(a).happy);
  const o = studyOutlook(b);
  assert.ok(o.months > 0 && o.months < 12 && o.gain > 0 && o.total > o.gain);
  assert.equal(studyOutlook(a).months, Infinity);
  for (let i = 0; i < 12; i++) { stepMonth(a); stepMonth(b); }
  assert.equal(a.skills.study || 0, 0);
  assert.ok(b.skills.study >= 1);
  assert.ok(budget(b).job > budget(a).job);
});

test('副業は時間を使ったぶん収入になる', () => {
  const s = newGame(9); choose(s, 'first', 0);
  assert.equal(budget(s).side, 0);
  setTime(s, 'side', 2);
  assert.ok(budget(s).side > 0);
});

test('睡眠を削るとからだが、働きすぎるとしあわせが下がっていく', () => {
  const a = newGame(10); choose(a, 'first', 0);
  const b = newGame(10); choose(b, 'first', 0);
  setTime(b, 'sleep', 5); setTime(b, 'play', 0); setTime(b, 'family', 0); setTime(b, 'side', 4); setTime(b, 'study', 4);
  for (let i = 0; i < 24; i++) { stepMonth(a); stepMonth(b); }
  assert.ok(b.health < a.health);
  assert.ok(b.happy < a.happy);
});

test('前の版の途中データにも時間が入る', () => {
  const s = newGame(11); delete s.time; delete s.studyHours; s.skills = { study: 2, side: 3 };
  normalize(s);
  assert.ok(s.time && s.studyHours === studyNeed(2) && !('side' in s.skills));
});

test('事業は総資産が足りるまで始められず、始めると収入になる', () => {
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
