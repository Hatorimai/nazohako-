// 通しの確かめ：はじめる → 箱を選ぶ → 買う → 留め具 → ふた → 磨く → 修理 → 飾る → 棚 → 図鑑 → 店 → 読み直し。
// 使い方：npm run test:e2e（scripts/serve.mjs を空いたポートで起動し、Chromium で動かす）
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const port = 8100 + Math.floor(Math.random() * 800);
const srv = spawn(process.execPath, ['scripts/serve.mjs', String(port)], { stdio: 'pipe' });
await new Promise(r => srv.stdout.once('data', r));
const fail = msg => { console.error('NG:', msg); process.exitCode = 1; };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|fonts/.test(m.text())) errs.push(m.text()); });
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto(`http://localhost:${port}/`);
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 30000 });
  await p.click('#go');
  await p.waitForTimeout(1200);
  const mode = () => p.evaluate(() => window.__nazo.mode);
  if (await mode() !== 'tray') fail('はじめると箱の並びになる');
  // 中身が品の箱にしておく（決まった流れで確かめるため）
  await p.evaluate(() => {
    const S = window.__nazo.state;
    S.tray[1].contents = { type: 'item', item: { uid: 't1', kind: 'globe', grade: 2, size: 'M', market: 'flea', v0: 900, repairs: 0, scar: false, dirt: 0.8, tint: 0, seed: 3 } };
    S.tray[1].price = 100;
  });
  const tags = await p.$$eval('.tag', ts => ts.map(t => { const r = t.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y }; }));
  if (tags.length !== 3) fail('値札が 3 つ出る');
  // 箱の真ん中をタップすると、その箱が選ばれる（左の箱で確かめる）
  const c0 = await p.evaluate(() => window.__nazo.trayCenter(0));
  await p.mouse.click(c0.x, c0.y);
  await p.waitForTimeout(400);
  if (await p.evaluate(() => window.__nazo.selected) !== 0) fail('箱の真ん中をタップすると選ばれる');
  // 値札をタップしても、その上の箱が選ばれる
  await p.mouse.click(tags[1].x, tags[1].y + 12);
  await p.waitForTimeout(500);
  if (await p.evaluate(() => window.__nazo.selected) !== 1) fail('値札をタップすると、その箱が選ばれる');
  await p.click('.btn.gold');
  await p.waitForTimeout(1000);
  if (await mode() !== 'latch') fail('買うと留め具を外す段になる');
  const { W, H } = await p.evaluate(() => window.__nazo.stage.size);
  for (let i = 0; i < 8 && await mode() === 'latch'; i++) { await p.mouse.click(W / 2 + (i % 2 ? 45 : -45), H * 0.5); await p.waitForTimeout(300); }
  if (await mode() !== 'lid') fail('留め具を 2 つ外すとふたの段になる');
  await p.mouse.move(W / 2, H * 0.65); await p.mouse.down();
  for (let i = 0; i < 12; i++) { await p.mouse.move(W / 2, H * 0.65 - i * 25); await p.waitForTimeout(25); }
  await p.mouse.up();
  await p.waitForFunction(() => window.__nazo.mode === 'clean', null, { timeout: 8000 }).catch(() => {});
  if (await mode() !== 'clean') fail('ふたを開けると磨く段になる: ' + await mode());
  await p.mouse.move(W / 2 - 40, H * 0.33); await p.mouse.down();
  for (let i = 0; i < 80 && await mode() === 'clean'; i++) { await p.mouse.move(W / 2 + (i % 2 ? 45 : -45), H * (0.3 + (i % 3) * 0.03)); await p.waitForTimeout(12); }
  await p.mouse.up();
  if (await mode() === 'clean') await p.click('.btn.ghost');
  await p.waitForTimeout(400);
  if (await mode() !== 'decide') fail('磨き終えると売るか飾るかの段になる');
  const before = await p.evaluate(() => window.__nazo.state.money);
  await p.click('.btn.repair');
  await p.waitForTimeout(1200);
  const after = await p.evaluate(() => window.__nazo.state.money);
  if (!(after < before)) fail('修理で代金が引かれる');
  await p.click('.btn.green');
  await p.waitForFunction(() => window.__nazo.mode === 'tray', null, { timeout: 10000 }).catch(() => {});
  const st = await p.evaluate(() => ({ shelf: window.__nazo.state.shelf.length, book: Object.keys(window.__nazo.state.book).length, opened: window.__nazo.state.opened }));
  if (st.shelf !== 1 || st.book !== 1 || st.opened !== 1) fail('飾ると棚と図鑑に載る ' + JSON.stringify(st));
  if (await mode() !== 'tray') fail('飾ったあと箱の並びに戻る');
  await p.click('#bShelf'); await p.waitForTimeout(800);
  if (await mode() !== 'shelf') fail('棚を見られる');
  await p.click('#bShelf'); await p.waitForTimeout(500);
  await p.click('#bBook'); await p.waitForTimeout(1000);
  if ((await p.$$('.cell')).length !== 24) fail('図鑑に 24 種が並ぶ');
  await p.click('#sheetClose');
  await p.click('#bShop'); await p.waitForTimeout(300);
  if (!(await p.$('.shopRow'))) fail('店の札が開く');
  // 保存と読み直し
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.reload();
  await p.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 30000 });
  const kept = await p.evaluate(() => window.__nazo.state.shelf.length);
  if (kept !== 1) fail('読み直しても棚の品が残る');
  if (errs.length) fail('エラーが出ない: ' + errs.join(' / '));
  if (!process.exitCode) console.log('OK: 通しの流れ');
} finally {
  await browser.close();
  srv.kill();
}
