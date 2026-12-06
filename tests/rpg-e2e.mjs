// なぞ箱街道の通しの確かめ：はじめる → 街道へ → 出会う → 戦う（輪・受け）→ 勝つ → 箱を開ける → 装備 → 町（修行・鍛冶・棚）→ 読み直し。
// 使い方：npm run test:rpg（scripts/serve.mjs を空いたポートで起動し、Chromium で動かす）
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
  await p.goto(`http://localhost:${port}/rpg.html`);
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 30000 });
  const R = () => p.evaluate(() => ({ mode: window.__rpg.mode, phase: window.__rpg.phase }));
  await p.click('#go');
  await p.waitForTimeout(800);
  if ((await R()).mode !== 'town') fail('はじめると町');
  await p.click('#bRoad'); await p.waitForTimeout(300);
  await p.click('[data-road="r1"]');
  await p.waitForFunction(() => window.__rpg.mode === 'walk', null, { timeout: 5000 });
  // 体力を多めにして、必ず勝てる流れにする
  await p.evaluate(() => { const s = window.__rpg.state; s.player.stats.vit = 60; s.player.stats.str = 40; s.player.hp = 9999; });
  await p.evaluate(() => window.__rpg.meet(false));
  await p.waitForSelector('#bFight', { timeout: 5000 });
  await p.click('#bShake');
  if (!(await p.$('.hintline'))) fail('箱の音を聞くと手がかりが出る');
  await p.click('#bFight');
  // 本物の操作で 1 回：輪が的に来たらタップ
  await p.waitForFunction(() => window.__rpg.phase === 'menu' || window.__rpg.phase === 'enemy', null, { timeout: 8000 });
  let tappedReal = false, guarded = false;
  for (let i = 0; i < 80; i++) {
    const s = await R();
    if (s.mode !== 'battle') break;
    if (s.phase === 'menu') {
      await p.click('#bAttack');
      if (!tappedReal) {
        tappedReal = true;
        // 輪を止めて、的に重なった所でタップする
        await p.waitForFunction(() => window.__rpg.battle.ring, null, { timeout: 3000 });
        await p.evaluate(() => { const r = window.__rpg.battle.ring; r.dur = 60000; r.t0 = performance.now() - 60000 * (2 / 3); });
        const hp0 = await p.evaluate(() => window.__rpg.battle.e.hp);
        await p.mouse.click(195, 600);
        await p.waitForTimeout(600);
        const hp1 = await p.evaluate(() => window.__rpg.battle.e.hp);
        if (!(hp1 < hp0)) fail('輪が重なったときのタップで相手に当たる');
      }
    } else if (s.phase === 'ring') {
      await p.evaluate(() => window.__rpg.hit('good'));
    } else if (s.phase === 'enemy') {
      const has = await p.evaluate(() => !!(window.__rpg.battle.atk && !window.__rpg.battle.atk.res));
      if (has && !guarded) {
        // 本物のスワイプで受ける
        guarded = true;
        const dir = await p.evaluate(() => { const a = window.__rpg.battle.atk; a.dur = 60000; a.t0 = performance.now() - 59700; a.strike = performance.now() + 320; return a.dir; });
        const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
        await p.mouse.move(195, 500); await p.mouse.down(); await p.mouse.move(195 + v[0] * 80, 500 + v[1] * 80, { steps: 3 }); await p.mouse.up();
        const res = await p.evaluate(() => window.__rpg.battle.atk && window.__rpg.battle.atk.res);
        if (res !== 'just' && res !== 'guard') fail(`矢印の向きへのスワイプで受けられる（${res}）`);
      } else if (has) await p.evaluate(() => window.__rpg.guard('guard'));
    }
    await p.waitForTimeout(250);
  }
  await p.waitForFunction(() => window.__rpg.mode === 'box', null, { timeout: 10000 }).catch(() => fail('勝つと箱が落ちる'));
  if (await p.evaluate(() => window.__rpg.state.wins) !== 1) fail('勝ちが記録される');
  await p.waitForTimeout(900);
  // 中身を装備にして開ける
  await p.evaluate(() => { window.__rpg.battle.loot = { type: 'gear', gear: { uid: 'tg', slot: 'weapon', base: 'saber', grade: 2, tier: 0, forge: 0, scar: false, seed: 5 } }; });
  // (箱を開ける流れは cur.loot を見るので、cur も合わせる)
  await p.evaluate(() => window.__rpg._setLoot && window.__rpg._setLoot());
  for (let i = 0; i < 3; i++) { const c = await p.evaluate(() => window.__rpg.boxCenter()); await p.mouse.click(c.x, c.y); await p.waitForTimeout(400); }
  await p.waitForSelector('#bEquip', { timeout: 6000 }).catch(() => fail('開けると装備の札が出る'));
  if (await p.$('#bSell')) fail('箱を開けたその場では売れない');
  await p.click('#bEquip');
  await p.waitForTimeout(300);
  if (await p.evaluate(() => window.__rpg.state.player.gear.weapon.base) !== 'saber') fail('装備すると武器が替わる');
  if ((await R()).mode !== 'walk') fail('箱のあとは街道を歩く');
  // 町へ
  await p.click('#bHome');
  await p.waitForFunction(() => window.__rpg.mode === 'town', null, { timeout: 5000 });
  // 修行：点を振る
  const pts = await p.evaluate(() => window.__rpg.state.player.pts);
  await p.click('[data-t="修行"]');
  if (pts > 0) { const s0 = await p.evaluate(() => window.__rpg.state.player.stats.tec); await p.click('[data-stat="tec"]'); if (await p.evaluate(() => window.__rpg.state.player.stats.tec) !== s0 + 1) fail('点を振ると能力が上がる'); }
  await p.click('#sheetClose');
  // 鍛冶
  await p.evaluate(() => { window.__rpg.state.money = 100000; });
  await p.click('[data-t="鍛冶"]');
  await p.click('[data-forge="tg"]');
  await p.waitForTimeout(1200);
  const g = await p.evaluate(() => window.__rpg.state.player.gear.weapon);
  if (!(g.forge === 1 || g.scar)) fail('鍛えると +1 か傷になる');
  await p.click('#sheetClose');
  // 棚
  await p.evaluate(() => { window.__rpg.state.bag.push({ uid: 'ti', kind: 'globe', grade: 1, size: 'M', market: 'r1', v0: 500, repairs: 0, scar: false, dirt: 0.5, tint: 0, seed: 3 }); });
  await p.click('[data-t="棚"]');
  await p.click('#bDisplay');
  await p.click('#sheetBody .btn.green');
  await p.waitForTimeout(300);
  if (await p.evaluate(() => window.__rpg.state.shelf.length) !== 1) fail('棚に飾れる');
  // 商店で持ち物を売る
  await p.evaluate(() => { window.__rpg.state.bag.push({ uid: 'ts', kind: 'key', grade: 0, size: 'S', market: 'r1', v0: 40, repairs: 0, scar: false, dirt: 0.5, tint: 0, seed: 4 }); });
  await p.click('#panel button:has-text("戻る")');
  await p.waitForTimeout(300);
  await p.click('[data-t="商店"]').catch(() => fail('町に商店がある'));
  const n0 = await p.evaluate(() => window.__rpg.state.bag.length), m0 = await p.evaluate(() => window.__rpg.state.money);
  await p.click('#sheetBody .ibox .slot');
  await p.click('#bSellSel');
  if (await p.evaluate(() => window.__rpg.state.bag.length) !== n0 - 1 || !(await p.evaluate(() => window.__rpg.state.money) > m0)) fail('商店で持ち物を売れる');
  await p.click('#sheetClose');
  // 読み直しても残る
  await p.waitForTimeout(500);
  await p.evaluate(() => window.__rpg._save && window.__rpg._save());
  await p.reload();
  await p.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 30000 });
  const st = await p.evaluate(() => window.__rpg.state);
  if (st.wins !== 1 || st.shelf.length !== 1 || st.player.gear.weapon.base !== 'saber') fail('読み直しても続きから');
  // 横向きの小さい画面でも崩れない
  await p.setViewportSize({ width: 320, height: 568 });
  await p.click('#go'); await p.waitForTimeout(600);
  const over = await p.evaluate(() => [...document.querySelectorAll('#panel button')].some(b => b.getBoundingClientRect().right > innerWidth + 1));
  if (over) fail('320px で札がはみ出さない');
  if (errs.length) fail('エラー: ' + errs.join(' / '));
  if (!process.exitCode) console.log('OK: rpg e2e');
} finally {
  await browser.close();
  srv.kill();
}
