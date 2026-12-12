// ライフ早回しのアクセス解析の保存先（Cloudflare D1、バインド名 LIFE_DB）。
// 表は最初に書くときに作る（ダッシュボードで SQL を流さなくてよい）。

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sess (
    sid TEXT PRIMARY KEY, aid TEXT NOT NULL, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL,
    day TEXT NOT NULL, country TEXT, ctx TEXT, events INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS ev (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, day TEXT NOT NULL,
    aid TEXT NOT NULL, sid TEXT NOT NULL, q INTEGER, t INTEGER, name TEXT NOT NULL,
    age INTEGER, worth REAL, data TEXT)`,
  'CREATE INDEX IF NOT EXISTS ev_name_day ON ev(name, day)',
  'CREATE INDEX IF NOT EXISTS ev_aid ON ev(aid, at)',
  'CREATE INDEX IF NOT EXISTS sess_day ON sess(day)',
];

let ready = false;
export async function ensure(db) {
  if (ready) return;
  await db.batch(SCHEMA.map(q => db.prepare(q)));
  ready = true;
}
export function resetReady() { ready = false; }

// 日本時間の日付（集計の区切り）。
export const jstDay = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
