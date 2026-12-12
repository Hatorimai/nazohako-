// ライフ早回しの通しの確かめ：はじめる → 積立を選ぶ → 自動で進む・止める → 稼ぐ力と事業を買う → 出来事を選ぶ → 80 歳の結果 → もう一度。
// 使い方：npm run test:life（scripts/serve.mjs を空いたポートで起動し、Chromium で動かす）
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const port = 8100 + Math.floor(Math.random() * 800);
const srv = spawn(process.execPath, ['scripts/serve.mjs', String(port)], { stdio: 'pipe' });
await new Promise(r => srv.stdout.once('data', r));
const fail = msg => { console.error('NG:', msg); process.exitCode = 1; };
const shots = process.env.SHOTS;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 640 }, { width: 1280, height: 800 }]) {
    const p = await browser.newPage({ viewport: vp });
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|fonts/.test(m.text())) errs.push(m.text()); });
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto(`http://localhost:${port}/life.html`);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    if (shots) await p.screenshot({ path: `${shots}/title-${vp.width}.png` });
    await p.click('#start');
    await p.waitForSelector('#card:not([hidden]) .choice');
    await p.click('#card .choice[data-i="1"]');
    await p.waitForSelector('#next');
    if (!(await p.$('#card .tip'))) fail('まめ知識が出る');
    await p.click('#next');
    // はじめての説明（4 枚）
    await p.waitForSelector('#coach:not([hidden]) #coachNext', { timeout: 3000 }).catch(() => fail('はじめての説明が出る'));
    for (let i = 0; i < 4; i++) if (await p.$('#coach:not([hidden]) #coachNext')) await p.click('#coachNext');
    if (!(await p.$('#coach[hidden]'))) fail('説明を最後まで進めると閉じる');
    // 設定
    await p.click('#gear');
    await p.click('#pref-sound');
    if (await p.evaluate(() => JSON.parse(localStorage.getItem('lifehaya:prefs')).sound) !== false) fail('効果音を切れる');
    await p.click('#closeSettings');
    if (await p.evaluate(() => window.__life.s.saveRate) !== 0.1) fail('積立 1 割');
    await p.click('#tabs [data-tab="money"]');
    await p.click('#seg [data-i="2"]');
    if (await p.evaluate(() => window.__life.s.saveRate) !== 0.2) fail('積立を変えられる');
    // 時間がひとりでに進む
    await p.waitForFunction(() => window.__life.s.month > 0 || window.__life.s.age > 22, null, { timeout: 8000 }).catch(() => fail('自動で進む'));
    await p.click('#pause');
    const m0 = await p.evaluate(() => window.__life.s.month + window.__life.s.age * 12);
    await p.waitForTimeout(2500);
    if (await p.evaluate(() => window.__life.s.month + window.__life.s.age * 12) !== m0) fail('止めると止まる');
    if (!(await p.$('#flowList .sum'))) fail('家計の内訳が出る');
    if (!(await p.$('#proj b'))) fail('見込みが出る');
    // 稼ぐ力を買う
    await p.evaluate(() => { window.__life.s.cash = 500; });
    // 時間を振り分ける
    await p.click('#tabs [data-tab="time"]');
    const st0 = await p.evaluate(() => window.__life.s.time.study);
    await p.click('[data-row="study"] .stp[data-d="0.5"]');
    if (await p.evaluate(() => window.__life.s.time.study) !== st0 + 0.5) fail('勉強の時間を増やせる');
    if (!/次の資格まで/.test(await p.textContent('[data-row="study"] .chips'))) fail('勉強の見返りが数字で出る');
    await p.click('[data-row="study"] .slider').catch(() => {});
    await p.click('.presets .chip');
    if (await p.evaluate(() => window.__life.s.time.study) !== 0.5) fail('おすすめの配分を選べる');
    await p.click('#tabs [data-tab="money"]');
    if (!(await p.$('[data-house="2"] .buy'))) fail('住まいを選べる');
    await p.click('#tabs [data-tab="work"]');
    if (!(await p.$('#job small'))) fail('いまの仕事が出る');
    if (!(await p.$('[data-job="sales"] .buy:disabled'))) fail('入って 1 年は転職できない');
    await p.click('[data-skill="kakeibo"] .buy');
    if (await p.evaluate(() => window.__life.s.skills.kakeibo) !== 1) fail('家計の見直しを買える');
    await p.click('[data-build="stall"] .buy');
    if (await p.evaluate(() => window.__life.s.builds.stall) !== 1) fail('屋台を始められる');
    if (shots) await p.screenshot({ path: `${shots}/play-${vp.width}.png` });
    await p.click('#tabs [data-tab="home"]');
    if (!(await p.$('#sheet[hidden]'))) fail('ホームのタブで板が閉じる');
    let guard = 0, shotCard = false;
    while (guard++ < 300) {
      if (await p.$('#end:not([hidden])')) break;
      if (await p.$('#next')) { await p.click('#next'); continue; }
      const choice = await p.$('#card:not([hidden]) .choice');
      if (choice) {
        if (shots && !shotCard) { await p.waitForTimeout(400); await p.screenshot({ path: `${shots}/event-${vp.width}.png` }); shotCard = true; }
        await choice.click(); await p.waitForSelector('#next'); continue;
      }
      await p.evaluate(() => window.__life.advance(60));
    }
    await p.waitForSelector('#end:not([hidden]) #share', { timeout: 5000 }).catch(() => fail('80 歳で結果が出る'));
    const age = await p.evaluate(() => window.__life.s.age);
    if (age !== 80) fail('80 歳で終わる ' + age);
    if (shots) await p.screenshot({ path: `${shots}/end-${vp.width}.png` });
    const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('lifehaya:v1')));
    if (!stored.best || stored.plays !== 1 || stored.game) fail('記録が残り、途中のデータは消える');
    if (!(stored.heir > 0)) fail('家訓が残る');
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflow) fail('横にはみ出さない ' + vp.width);
    await p.click('#again');
    if (await p.evaluate(() => window.__life.s.age) !== 22) fail('もう一度で 22 歳から');
    if (await p.evaluate(() => window.__life.s.heir) !== stored.heir) fail('家訓を受け継ぐ');
    // 途中で読み直すと「つづきから」
    await p.click('#card .choice'); await p.click('#next');
    await p.evaluate(() => window.__life.advance(14));
    if (await p.$('#card:not([hidden]) .choice')) { await p.click('#card .choice'); await p.click('#next'); }
    await p.reload();
    await p.waitForSelector('#resume:not([hidden])').catch(() => fail('つづきからが出る'));
    await p.click('#resume');
    if (await p.evaluate(() => window.__life.s.age) < 23) fail('続きの年齢');
    if (errs.length) fail(vp.width + ' のエラー: ' + errs.join(' / '));
    await p.close();
  }
  // アクセス解析：?track=1 のときだけ /api/ev に送る。オフにすると止まり、ためた分も消える。
  {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const got = [];
    let ctx = null;
    await p.route('**/api/ev', async r => { const b = JSON.parse(r.request().postData()); if (b.ctx) ctx = b.ctx; got.push(...b.ev); await r.fulfill({ status: 204 }); });
    await p.goto(`http://localhost:${port}/life.html?track=1`);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await p.evaluate(() => window.__life.skipTutorial());
    await p.click('#start');
    await p.click('#card .choice');
    await p.click('#next');
    await p.click('#tabs [data-tab="work"]');
    await p.evaluate(() => { window.__life.setPaused(true); window.__life.advance(30); });
    await p.evaluate(() => import('./src/life/track.js').then(m => m.flush()));
    await p.waitForTimeout(300);
    const names = new Set(got.map(e => e.n));
    for (const n of ['open', 'start', 'event', 'pick', 'tab', 'year']) if (!names.has(n)) fail('解析の出来事が送られる: ' + n + '（届いたもの ' + [...names].join(',') + '）');
    if (!ctx || !ctx.vw || !ctx.os) fail('端末の大まかな情報が 1 回送られる');
    const y = got.find(e => e.n === 'year');
    if (!y || typeof y.age !== 'number' || typeof y.d.salary !== 'number' || !y.d.t) fail('1 年ごとの様子に年齢・給料・時間の配分が入る');
    if (JSON.stringify(got).includes('@')) fail('メールのようなものを送らない');
    const before = got.length;
    await p.click('#gear');
    await p.click('#pref-stats');
    await p.click('#closeSettings');
    await p.evaluate(() => window.__life.advance(12));
    await p.evaluate(() => import('./src/life/track.js').then(m => m.flush()));
    await p.waitForTimeout(300);
    const after = got.slice(before).map(e => e.n);
    if (after[after.length - 1] !== 'stats_off' || after.includes('year')) fail('オフにしたら送らない（届いた ' + after.join(',') + '）');
    if (await p.evaluate(() => localStorage.getItem('lifehaya:q'))) fail('オフにしたらためた分も消える');
    await p.close();
  }
  if (!process.exitCode) console.log('OK: ライフ早回しの通し');
} finally {
  await browser.close();
  srv.kill();
}
