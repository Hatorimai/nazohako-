// 出来事の一覧。go(s, r) は状態を変えて結果の文を返す（r は 0〜1 の乱数）。
// tip は選んだあとに出す「まめ知識」。数字はゲーム用に単純化している。
import { pay, adj, fmt } from './logic.js';

const crashHit = s => { const lost = Math.round(s.fund * 0.35); s.fund -= lost; s.boom = 3; return lost; };

export const EVENTS = [
  {
    id: 'first', min: 22, max: 22, forced: true, title: 'はじめての給料', short: '積立のはじまり',
    text: () => '社会人になった。手取りは年 300 万円。毎年いくらを投資に回す？（あとで下の「積立」でいつでも変えられる）',
    tip: '複利：増えた分がまた増える。同じ額でも、早く始めるほど 40 年後の差が大きくなる。',
    choices: [
      { label: '回さない', go: s => { s.saveRate = 0; return '全部を現金で持つことにした。'; } },
      { label: '1 割', go: s => { s.saveRate = 0.1; return '手取りの 1 割を積み立てる。'; } },
      { label: '2 割', go: s => { s.saveRate = 0.2; adj(s, 'happy', -3); return '手取りの 2 割を積み立てる。少しきつい。'; } },
    ],
  },
  {
    id: 'rescue', min: 23, max: 80, repeat: 6, forced: true, when: s => s.debt > 600, title: '借金がふくらんだ', short: '借金の相談',
    text: s => `借金が ${fmt(s.debt)}になった。金利で毎年さらに増えていく。`,
    tip: '借金が返せなくなったら、一人で抱えず公的な相談窓口へ。返し方を整理する手続きがある。',
    choices: [
      { label: '相談窓口に行く', go: s => { s.debt *= 0.4; s.debtRate = 0.03; s.living *= 0.85; adj(s, 'happy', -8); return '返し方を整理し、借金は減って金利も下がった。暮らしも切り詰めた。'; } },
    ],
  },
  {
    id: 'car', min: 23, max: 35, title: '同期が新車を買った', short: '車',
    text: () => 'ぴかぴかの新車。あなたも欲しくなってきた。',
    tip: 'ローンは金利の分だけ高い買い物になる。車は買った瞬間から値打ちが下がっていく。',
    choices: [
      { label: 'ローンで新車（300 万）', go: s => { s.debt += 300; s.debtRate = 0.06; adj(s, 'happy', 8); return '新車がやってきた。借金 300 万円（年 6%）。'; } },
      { label: '中古を現金で（80 万）', go: s => { pay(s, 80); adj(s, 'happy', 4); return '中古車を現金で買った。'; } },
      { label: '買わない', go: s => { adj(s, 'happy', -2); return '今回は見送った。'; } },
    ],
  },
  {
    id: 'revo', min: 22, max: 40, title: '毎月定額で払える、の案内', short: 'リボ払い',
    text: () => 'カード会社から「毎月の支払いが一定で安心」という案内が来た。欲しかった服と家電、合わせて 60 万円。',
    tip: 'リボ払いは年 15% ほどの金利がつくことが多い。毎月の額が少ないほど、残高がなかなか減らない。',
    choices: [
      { label: 'リボで買う', go: s => { s.debt += 60; s.debtRate = 0.15; adj(s, 'happy', 5); return '買えた。借金 60 万円（年 15%）。'; } },
      { label: '貯まってから買う', go: s => { adj(s, 'happy', -1); return '貯まるまで待つことにした。'; } },
    ],
  },
  {
    id: 'skill', min: 23, max: 40, title: '資格の勉強', short: '資格',
    text: () => '仕事に効く資格がある。学費は 40 万円、毎晩の勉強も要る。',
    tip: '自分への投資：知識や技能で収入が上がれば、それは長く効く「利回り」になる。',
    choices: [
      { label: '挑戦する', go: (s, r) => { pay(s, 40); adj(s, 'health', -3); if (r() < 0.75) { s.salary *= 1.1; return '合格！ 手取りが 1 割上がった。'; } return '惜しくも不合格。でも学んだことは残った。'; } },
      { label: 'やめておく', go: () => '今は見送った。' },
    ],
  },
  {
    id: 'job', min: 25, max: 45, title: '転職の誘い', short: '転職',
    text: () => '別の会社から声がかかった。給料は上がるが、新しい職場はまだ分からない。',
    choices: [
      { label: '転職する', go: (s, r) => { if (r() < 0.7) { s.salary *= 1.18; adj(s, 'happy', 5); return '当たりの職場だった。手取りが 18% 上がった。'; } s.salary *= 1.05; adj(s, 'happy', -8); return '思っていたのと違った。給料は少し上がったが疲れる。'; } },
      { label: '今の会社に残る', go: s => { adj(s, 'happy', 1); return '慣れた職場で続ける。'; } },
    ],
  },
  {
    id: 'phone', min: 22, max: 60, repeat: 9, w: 1.2, title: '急な出費', short: '急な出費',
    text: () => '冷蔵庫が壊れた。買い替えに 20 万円。',
    tip: '生活防衛資金：生活費の 3〜6 か月分を現金で持っておくと、急な出費で借金をしなくて済む。',
    choices: [
      { label: '払う', go: s => { const had = s.cash; pay(s, 20); return had >= 20 ? '現金で払えた。' : '現金が足りず、足りない分を借りた（年 15%）。'; } },
    ],
  },
  {
    id: 'scam', min: 22, max: 50, title: '「絶対もうかる」話', short: 'もうけ話',
    text: () => '知り合いが「元本保証で毎月 3% 増える」投資を勧めてきた。100 万円から。',
    tip: '「元本保証」と「高い利回り」がそろう話はまず無い。そろっていたら詐欺を疑う。',
    choices: [
      { label: '乗る', go: (s, r) => { pay(s, 100); if (r() < 0.9) { adj(s, 'happy', -10); return '数か月後、連絡が取れなくなった。100 万円は戻らない。'; } s.cash += 160; return '運よく抜け出せたが、危ない橋だった。'; } },
      { label: '断る', go: () => 'きっぱり断った。' },
    ],
  },
  {
    id: 'insure', min: 24, max: 45, title: '保険の相談', short: '医療保険',
    text: () => '医療保険を勧められた。年 5 万円で、入院のときの出費を大きく減らせる。',
    tip: '保険は「起きたら自分では払えない大きな損」に備えるもの。小さな出費は貯金で備えるほうが安く済むことが多い。',
    choices: [
      { label: '入る', go: s => { s.insured = true; return '医療保険に入った（年 5 万円）。'; } },
      { label: '入らない（貯金で備える）', go: () => '貯金で備えることにした。' },
    ],
  },
  {
    id: 'travel', min: 22, max: 70, repeat: 8, title: '長い休みが取れた', short: '旅行',
    text: () => '行ってみたかった遠くの国。旅費は 50 万円。',
    choices: [
      { label: '行く', go: s => { pay(s, 50); adj(s, 'happy', 10); return '一生ものの景色を見た。'; } },
      { label: '近場で過ごす', go: s => { pay(s, 5); adj(s, 'happy', 2); return 'のんびり過ごした。'; } },
    ],
  },
  {
    id: 'meet', min: 24, max: 40, w: 1.5, when: s => !s.partner, title: 'すてきな出会い', short: '出会い',
    text: () => '話していて楽しい人に出会った。',
    choices: [
      { label: '思いきって誘う', go: (s, r) => { if (r() < 0.7) { s.partner = true; adj(s, 'happy', 10); return '付き合うことになった。'; } adj(s, 'happy', -3); return '今回はご縁がなかった。'; } },
      { label: '今は仕事に集中', go: () => '仕事に集中することにした。' },
    ],
  },
  {
    id: 'wedding', min: 26, max: 45, w: 2, when: s => s.partner && !s.married, title: '結婚', short: '結婚',
    text: () => '二人で暮らすことに決めた。式はどうする？',
    tip: '結婚すると収入も出費も二人分になる。お金の話は早めに、正直に。',
    choices: [
      { label: '盛大に（300 万）', go: s => { s.married = true; pay(s, 300); s.salary *= 1.4; s.living += 90; s.rent += 30; adj(s, 'happy', 14); return '一生の思い出になった。二人で働いて収入も増えた。'; } },
      { label: '小さく（50 万）', go: s => { s.married = true; pay(s, 50); s.salary *= 1.4; s.living += 90; s.rent += 30; adj(s, 'happy', 10); return '家族だけで温かい式を挙げた。二人で働いて収入も増えた。'; } },
    ],
  },
  {
    id: 'baby', min: 27, max: 43, repeat: 3, w: 2, when: s => s.married && s.kids.length < 3, title: '子どもが生まれる', short: '子ども',
    text: () => '家族が増える。育休はどうする？',
    tip: '教育費は 22 年でおよそ 1,500〜2,000 万円とも言われる。早くから少しずつ積み立てると楽になる。',
    choices: [
      { label: '育休を取る', go: s => { s.kids.push(s.age); pay(s, 60); adj(s, 'happy', 15); return '赤ちゃんとの時間を大切にした。'; } },
      { label: 'すぐ仕事に戻る', go: s => { s.kids.push(s.age); adj(s, 'happy', 8); adj(s, 'health', -3); return '忙しいけれど、にぎやかになった。'; } },
    ],
  },
  {
    id: 'house', min: 30, max: 48, when: s => s.home === 0, title: '家を買う？', short: '家',
    text: () => '4,000 万円の家。頭金 400 万円、残りは 35 年のローン（年 1.5%）。買えば家賃はなくなる。',
    tip: '持ち家と賃貸はどちらにも良し悪しがある。持ち家は動きにくく、賃貸は住む場所を選びやすい。',
    choices: [
      { label: '買う', go: s => { pay(s, 400); s.mortgage = 3600; s.home = 3600; s.rent = 0; s.living += 25; adj(s, 'happy', 8); return '自分の家を手に入れた。'; } },
      { label: '賃貸を続ける', go: () => '身軽な賃貸のままにした。' },
    ],
  },
  {
    id: 'crash', min: 26, max: 78, repeat: 9, w: 1.1, when: s => s.fund > 30, title: '市場の大暴落', short: '暴落',
    text: s => `世界中で株が売られ、あなたの投資も 35% 下がった（${fmt(Math.round(s.fund * 0.35))}）。ニュースは毎日「まだ下がる」と言っている。`,
    tip: '暴落で売ると損が確定する。広く分けた投資は、長い目で見ると戻ってきたことが多い（ただし保証はない）。',
    choices: [
      { label: '怖いので全部売る', go: s => { crashHit(s); s.boom = 0; s.cash += s.fund; s.fund = 0; s.saveRate = 0; adj(s, 'happy', -4); return '全部売って現金にした。積立も止めた。'; } },
      { label: 'そのまま持つ', go: s => { crashHit(s); adj(s, 'happy', -4); return 'じっと持ち続けることにした。'; } },
      { label: '現金で買い増す', go: s => { crashHit(s); const add = Math.min(100, Math.max(0, s.cash - 30)); s.cash -= add; s.fund += add; return add > 0 ? `${fmt(add)}を買い増した。` : '買い増したかったが、手元の現金がなかった。'; } },
    ],
  },
  {
    id: 'hype', min: 25, max: 65, title: '話題の 1 社', short: '一点買い',
    text: () => 'ある会社の株が毎日のように上がり、周りはその話ばかり。投資を全部その 1 社に移す？',
    tip: '分散：1 社にまとめると、当たれば大きいが外れると戻らないこともある。広く分けると値動きがならされる。',
    choices: [
      { label: '全部移す', go: (s, r) => { if (r() < 0.4) { s.fund *= 1.8; adj(s, 'happy', 8); return '大当たり！ 投資が 1.8 倍になった。'; } s.fund *= 0.35; adj(s, 'happy', -10); return '人気が去り、株は大きく下がった。投資が 3 分の 1 に。'; } },
      { label: '広く分けたまま', go: () => '分散したまま持ち続けた。' },
    ],
  },
  {
    id: 'inflation', min: 28, max: 75, repeat: 12, title: '物価が上がった', short: '物価',
    text: () => '食べ物も電気代も値上がり。生活費が 8% 増えた。',
    tip: 'インフレ：物の値段が上がると、現金のままでは買える量が減っていく。',
    choices: [
      { label: '節約してやりくり', go: s => { s.living *= 1.04; adj(s, 'happy', -3); return '工夫して増え方を半分に抑えた。'; } },
      { label: 'そのまま受け入れる', go: s => { s.living *= 1.08; return '生活費が上がった。'; } },
    ],
  },
  {
    id: 'side', min: 24, max: 55, title: '副業の誘い', short: '副業',
    text: () => '得意なことを週末に仕事にできそう。',
    tip: '収入の柱を増やすと、本業に何かあったときにも慌てずに済む。',
    choices: [
      { label: '始める', go: (s, r) => { adj(s, 'health', -4); if (r() < 0.6) { s.salary += 30; return '軌道に乗った。年 30 万円ほど増えた。'; } return '思ったほど稼げなかったが、経験になった。'; } },
      { label: '休日は休む', go: s => { adj(s, 'happy', 2); return '休日はしっかり休む。'; } },
    ],
  },
  {
    id: 'sick', min: 35, max: 79, repeat: 10, w: 1.1, title: '入院', short: '入院',
    text: s => `体調を崩して入院することになった。${s.insured ? '保険に入っている。' : '保険には入っていない。'}`,
    tip: '公的な医療保険で、ひと月の自己負担には上限がある。それでも仕事を休む分の収入は減る。',
    choices: [
      { label: '治療に専念する', go: s => { adj(s, 'health', -8); const c = s.insured ? 15 : 80; pay(s, c); return `治療費などで ${fmt(c)}かかった。`; } },
    ],
  },
  {
    id: 'care', min: 45, max: 66, title: '親の介護', short: '介護',
    text: () => '親が一人で暮らすのが難しくなってきた。',
    tip: '公的な介護保険のサービスがある。一人で抱えず、まず地域の相談窓口へ。',
    choices: [
      { label: '仕事を減らして支える', go: s => { if (!s.retired) s.salary *= 0.8; adj(s, 'happy', 3); adj(s, 'health', -4); return '時間はできたが、収入は 2 割減った。'; } },
      { label: 'サービスを使う（150 万）', go: s => { pay(s, 150); return '介護サービスを使いながら、週末に会いに行く。'; } },
    ],
  },
  {
    id: 'promo', min: 33, max: 55, title: '昇進の話', short: '昇進',
    text: () => '責任ある立場を任されそうだ。給料は上がるが、忙しくなる。',
    choices: [
      { label: '引き受ける', go: s => { s.salary *= 1.14; adj(s, 'health', -5); adj(s, 'happy', 2); return '手取りが 14% 上がった。'; } },
      { label: '今の立場でいい', go: s => { adj(s, 'happy', 3); return '自分のペースを守った。'; } },
    ],
  },
  {
    id: 'early', min: 48, max: 58, when: s => !s.retired, title: '早期退職の募集', short: '早期退職',
    text: () => '会社が早期退職を募集している。退職金が 800 万円上乗せされるが、次の仕事の給料は下がりそうだ。',
    choices: [
      { label: '応募する', go: s => { const got = s.severance + 800; s.cash += got; s.severance = 0; s.salary *= 0.7; adj(s, 'happy', 2); return `退職金 ${fmt(got)}を受け取り、新しい職場へ。`; } },
      { label: '残る', go: () => '今の会社で定年まで働く。' },
    ],
  },
  {
    id: 'college', min: 40, max: 70, w: 3, when: s => s.kids.some(b => s.age - b === 18), title: '子どもの進学', short: '進学',
    text: () => '子どもが大学に行きたいと言っている。4 年で学費は 450 万円。',
    tip: '奨学金の多くは借金で、本人があとで返す。家族で早めに話しておくと選べる道が増える。',
    choices: [
      { label: '家から出す', go: s => { pay(s, 450); adj(s, 'happy', 5); return '学費を家から出した。'; } },
      { label: '半分ずつ', go: s => { pay(s, 225); adj(s, 'happy', 2); return '半分は家から、半分は奨学金にした。'; } },
      { label: '奨学金で', go: s => { adj(s, 'happy', -3); return '奨学金を借りて進学した。'; } },
    ],
  },
  {
    id: 'retire', min: 60, max: 60, forced: true, when: s => s.severance > 0, title: '退職金', short: '退職金',
    text: s => `定年が近づき、退職金 ${fmt(s.severance)}を受け取った。`,
    tip: 'まとまったお金を受け取ると、手数料の高い商品を勧められやすい。急いで決めない。',
    choices: [
      { label: '預金にしておく', go: s => { s.cash += s.severance; s.severance = 0; return '全額を預金にした。'; } },
      { label: '半分を投資に', go: s => { s.cash += s.severance / 2; s.fund += s.severance / 2; s.severance = 0; return '半分を広く分けた投資に回した。'; } },
      { label: 'ごほうびに使う', go: s => { s.cash += s.severance - 400; s.severance = 0; adj(s, 'happy', 12); return '400 万円で旅と車。残りは預金に。'; } },
    ],
  },
  {
    id: 'pension', min: 63, max: 63, forced: true, title: '年金はいつから？', short: '年金',
    text: () => '年金を受け取り始める年を選べる。遅くするほど 1 年の額が増える。',
    tip: '受け取り始めを遅らせると 1 回の額が増える。長生きするほど有利になる。',
    choices: [
      { label: '65 歳から（年 180 万）', go: s => { s.pensionAge = 65; s.pension = 180; return '65 歳から受け取る。'; } },
      { label: '70 歳から（年 255 万）', go: s => { s.pensionAge = 70; s.pension = 255; return '70 歳から、増えた額で受け取る。'; } },
    ],
  },
  {
    id: 'phonescam', min: 66, max: 79, title: '「お金が戻ります」の電話', short: '電話',
    text: () => '役所を名乗る電話。「払いすぎたお金が戻るので、今すぐ ATM へ」。',
    tip: '役所が ATM の操作をお願いすることはない。切って家族か警察の相談窓口へ。',
    choices: [
      { label: 'ATM へ行く', go: s => { pay(s, 200); adj(s, 'happy', -12); return 'だまされて 200 万円を振り込んでしまった。'; } },
      { label: '切って家族に相談', go: () => 'すぐ切って家族に相談した。詐欺だった。' },
    ],
  },
  {
    id: 'grandkid', min: 55, max: 80, when: s => s.kids.some(b => s.age - b >= 28), title: '孫が遊びに来た', short: '孫',
    text: () => '小さな手で「また来るね」。',
    choices: [
      { label: 'お小遣いをあげる（30 万）', go: s => { pay(s, 30); adj(s, 'happy', 8); return 'みんな笑顔になった。'; } },
      { label: '一緒に公園へ', go: s => { adj(s, 'happy', 6); return '日が暮れるまで遊んだ。'; } },
    ],
  },
  {
    id: 'hobby', min: 30, max: 75, title: '新しい趣味', short: '趣味',
    text: () => '前から気になっていた楽器を始めたい。道具に 20 万円。',
    choices: [
      { label: '始める', go: s => { pay(s, 20); adj(s, 'happy', 7); return '毎週の楽しみができた。'; } },
      { label: 'また今度', go: () => '今は見送った。' },
    ],
  },
  {
    id: 'lottery', min: 22, max: 80, repeat: 15, title: '宝くじ売り場', short: '宝くじ',
    text: () => '「1 等 7 億円」の大きな看板。10 枚で 3,000 円。',
    tip: '宝くじは、買ったお金のおよそ半分しか賞金として戻らない（期待値）。夢を買う遊びと考えよう。',
    choices: [
      { label: '買う', go: (s, r) => { pay(s, 0.3); if (r() < 0.02) { s.cash += 10; return '1 万円が当たった！'; } return '外れた。'; } },
      { label: '買わない', go: () => '買わずに通り過ぎた。' },
    ],
  },
  {
    id: 'leverage', min: 24, max: 55, title: '一発逆転のさそい', short: '高倍率の取引',
    text: () => 'ネットで「手元の 25 倍で取引できる、一晩で倍に」という広告を見た。',
    tip: 'レバレッジ：借りて大きく取引すると、もうけも損も何倍にもなる。手元以上に損することもある。',
    choices: [
      { label: '100 万でやってみる', go: (s, r) => { pay(s, 100); if (r() < 0.35) { s.cash += 260; adj(s, 'happy', 6); return '運よく 260 万円になった。でも次も勝てるとは限らない。'; } s.debt += 60; adj(s, 'happy', -10); return '相場が逆に動いて全部失い、さらに 60 万円の借金が残った。'; } },
      { label: 'やらない', go: () => '見なかったことにした。' },
    ],
  },
  {
    id: 'fee', min: 30, max: 65, when: s => s.fund > 100 && !s.highFee, title: '窓口のおすすめ', short: '手数料',
    text: () => '窓口で「人気の商品です」と、毎年 1.5% ほど手数料がかかる投資に乗り換えを勧められた。',
    tip: '手数料の差は小さく見えても、何十年も続くと大きな差になる。中身が同じなら安いほうを。',
    choices: [
      { label: '乗り換える', go: s => { s.highFee = true; return '乗り換えた。毎年 1.5% が引かれる。'; } },
      { label: '手数料の安いまま', go: () => '今のままにした。' },
    ],
  },
  {
    id: 'bonus', min: 23, max: 64, repeat: 6, w: 1.2, when: s => !s.retired, title: 'ボーナス', short: 'ボーナス',
    text: () => '今年はボーナスが 60 万円出た。',
    choices: [
      { label: '全部使う', go: s => { s.cash += 60; pay(s, 60); adj(s, 'happy', 6); return 'ほしかったものを買った。'; } },
      { label: '半分を投資に', go: s => { s.cash += 30; s.fund += 30; adj(s, 'happy', 3); return '半分は楽しみに、半分は将来に。'; } },
      { label: '全部を投資に', go: s => { s.fund += 60; return '全部を積み立てに回した。'; } },
    ],
  },
  {
    id: 'move', min: 24, max: 50, when: s => s.rent > 0, title: '引っ越し', short: '引っ越し',
    text: () => '少し郊外なら、広くて家賃も安い部屋がある。通勤は長くなる。',
    tip: '固定費（家賃・通信・保険）を下げると、毎月ずっと効く。',
    choices: [
      { label: '引っ越す', go: s => { pay(s, 30); s.rent *= 0.8; adj(s, 'happy', -2); return '家賃が 2 割下がった。'; } },
      { label: '今の部屋で', go: () => '便利な今の部屋にとどまった。' },
    ],
  },
  {
    id: 'gym', min: 28, max: 65, title: '健康診断の結果', short: '運動',
    text: () => '「少し運動しましょう」と書かれていた。',
    tip: '健康はいちばん大きな資産。働ける年数と医療費の両方に効く。',
    choices: [
      { label: 'ジムに通う（年 10 万）', go: s => { pay(s, 10); adj(s, 'health', 10); adj(s, 'happy', 3); return '体が軽くなった。'; } },
      { label: '歩くことから', go: s => { adj(s, 'health', 5); return '一駅歩くようにした。'; } },
      { label: '気にしない', go: s => { adj(s, 'health', -3); return '特に何もしなかった。'; } },
    ],
  },
  {
    id: 'taxplan', min: 25, max: 45, title: '税金が安くなる積立', short: '税の優遇',
    text: () => '会社で、積み立てると税金が少し安くなる老後用の制度を案内された。60 歳まで引き出せない。',
    tip: '税の優遇がある制度は、使える人ほど得をする。ただし引き出せる時期などの決まりを先に確かめる。',
    choices: [
      { label: '入る', go: s => { s.saveRate = Math.min(0.3, s.saveRate + 0.05); s.salary += 4; return '積立が 5% 増え、税金が少し減った。'; } },
      { label: '入らない', go: () => '今回は見送った。' },
    ],
  },
  {
    id: 'friendloan', min: 25, max: 70, title: 'お金を貸して', short: '貸し借り',
    text: () => '古い友だちから「50 万円だけ貸してほしい」と頼まれた。',
    choices: [
      { label: '貸す', go: (s, r) => { pay(s, 50); if (r() < 0.5) { s.cash += 50; adj(s, 'happy', 3); return '1 年後、ちゃんと返ってきた。'; } adj(s, 'happy', -6); return '返ってこなかった。友だちとも疎遠に。'; } },
      { label: '断る', go: s => { adj(s, 'happy', -2); return '気まずいが断った。'; } },
      { label: 'あげるつもりで 10 万', go: s => { pay(s, 10); adj(s, 'happy', 2); return '返さなくていいよ、と 10 万円渡した。'; } },
    ],
  },
  {
    id: 'downsize', min: 66, max: 78, when: s => s.cash + s.fund < 300, title: '老後の暮らし', short: '暮らしの見直し',
    text: () => '貯えが心細くなってきた。暮らしを見直す？',
    tip: '老後は「いくら持っているか」と同じくらい「毎年いくら使うか」が大事。',
    choices: [
      { label: '小さな部屋へ移る', go: s => { s.living *= 0.8; s.rent = Math.min(s.rent, 50); adj(s, 'happy', -3); return '出費が減って、少し安心した。'; } },
      { label: '少し働く', go: s => { s.cash += 80; adj(s, 'health', -3); return '週 3 日の仕事で 80 万円稼いだ。'; } },
    ],
  },
];
