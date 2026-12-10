// ライフ早回しの通しの確かめ：はじめる → 積立を選ぶ → 1 年・5 年すすむ → 出来事を選ぶ → 80 歳の結果 → もう一度。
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
    if (await p.evaluate(() => window.__life.s.saveRate) !== 0.1) fail('積立 1 割');
    await p.click('#seg [data-rate="0.2"]');
    if (await p.evaluate(() => window.__life.s.saveRate) !== 0.2) fail('積立を変えられる');
    await p.click('#step');
    if (await p.evaluate(() => window.__life.s.age) !== 23) fail('1 年すすむ');
    if (shots) await p.screenshot({ path: `${shots}/play-${vp.width}.png` });
    let guard = 0, shotCard = false;
    while (guard++ < 200) {
      if (await p.$('#end:not([hidden])')) break;
      if (await p.$('#next')) { await p.click('#next'); continue; }
      const choice = await p.$('#card:not([hidden]) .choice');
      if (choice) {
        if (shots && !shotCard) { await p.screenshot({ path: `${shots}/event-${vp.width}.png` }); shotCard = true; }
        await choice.click(); await p.waitForSelector('#next'); continue;
      }
      await p.click('#step5');
    }
    await p.waitForSelector('#end:not([hidden]) #share', { timeout: 5000 }).catch(() => fail('80 歳で結果が出る'));
    const age = await p.evaluate(() => window.__life.s.age);
    if (age !== 80) fail('80 歳で終わる ' + age);
    if (shots) await p.screenshot({ path: `${shots}/end-${vp.width}.png` });
    const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('lifehaya:v1')));
    if (!stored.best || stored.plays !== 1 || stored.game) fail('記録が残り、途中のデータは消える');
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflow) fail('横にはみ出さない ' + vp.width);
    await p.click('#again');
    if (await p.evaluate(() => window.__life.s.age) !== 22) fail('もう一度で 22 歳から');
    // 途中で読み直すと「つづきから」
    await p.click('#card .choice'); await p.click('#next'); await p.click('#step');
    await p.reload();
    await p.waitForSelector('#resume:not([hidden])').catch(() => fail('つづきからが出る'));
    await p.click('#resume');
    if (await p.evaluate(() => window.__life.s.age) < 23) fail('続きの年齢');
    if (errs.length) fail(vp.width + ' のエラー: ' + errs.join(' / '));
    await p.close();
  }
  if (!process.exitCode) console.log('OK: ライフ早回しの通し');
} finally {
  await browser.close();
  srv.kill();
}
