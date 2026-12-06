# なぞ箱屋

中身の分からない箱を仕入れて開け、磨いて、売るか飾るか。飾った品が客を呼び、店が育っていく 3D のブラウザゲーム。

## 遊び方

1. 箱をタップすると振って、中の音を聞ける（手がかりは 8 割ほど当たる）
2. 買ったら留め具を 2 つ外し、ふたを上へなぞって開ける
3. 出てきた品をこすって汚れを落とす
4. 修理で値を上げる（段が上がるほど、傷が入って値が下がる確率が上がる）
5. 売ってすぐお金にするか、棚に飾って稼ぎ続けるか選ぶ
6. 開けた数で新しい仕入れ先が増える。図鑑をそろえると稼ぎが増える
7. 売上がたまったら、別の町に出店（やり直す代わりに看板で稼ぎが永久に増える）

閉じている間も、飾った品は最大 8 時間ぶん稼ぐ。データはブラウザの localStorage（`nazobako:v1`）に保存する。

## 作り

- ビルドなしの静的サイト。`index.html` ＋ `style.css` ＋ `src/*.js`（ES Modules）
- 3D は Three.js 0.170（`vendor/three/` に同梱、MIT）。品・箱・店はすべてコードで組み立てている
- 効果音は Web Audio で合成（音のファイルなし）
- `src/data.js` 数字と品の一覧／`src/logic.js` 計算（DOM なし、テストあり）／`src/models.js` 3D の模型／`src/stage.js` 舞台とカメラ／`src/audio.js` 音／`src/main.js` 画面と流れ

## 手元で動かす

```sh
npm run dev        # http://localhost:8123/
npm test           # 計算のテスト（node --test）
npm run test:e2e   # 通しの確かめ（Playwright と Chromium が要る）
```

## 公開（Cloudflare Pages）

ビルドの設定は要らない。Framework preset は None、Build command は空、Build output directory は `/`。

## なぞ箱街道（試作・`rpg.html`）

RPG に寄せた版。夜の街道で箱を背負った相手と戦い、奪った箱を開けて装備を育てる。

- 攻撃：縮む輪が白い円に重なった瞬間にタップ（会心・連撃）
- 防御：相手の番は、輪が重なる瞬間に矢印の向きへスワイプ（ちょうどなら見切って斬り返す）
- 町：宿・修行（Lv・能力・技 3 枠）・鍛冶（しくじると傷）・道具屋・装備・戦利品棚・図鑑
- 計算は `src/rpg/logic.js`（`npm test`）、通しの確かめは `npm run test:rpg`
