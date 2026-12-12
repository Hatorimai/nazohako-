// GET /api/stats?key=…：集計の一覧（JSON）。
// GET /api/stats?key=…&export=ev&since=YYYY-MM-DD：生の出来事を CSV で（あとで表計算や SQL で分析する用）。
// key は Cloudflare の環境変数 STATS_KEY（秘密）。無ければ何も見せない。
import { ensure } from '../_lib/db.js';

const SUMMARY = {
  days: `SELECT day,
      COUNT(DISTINCT aid) AS people, COUNT(*) AS sessions
    FROM sess GROUP BY day ORDER BY day DESC LIMIT 60`,
  funnel: `SELECT name, COUNT(*) AS n, COUNT(DISTINCT aid) AS people FROM ev
    WHERE name IN ('open','tutorial_done','start','year','finish','share','again') GROUP BY name`,
  reach: `SELECT (age / 10) * 10 AS decade, COUNT(DISTINCT sid || ':' || json_extract(data,'$.life')) AS lives
    FROM ev WHERE name = 'year' GROUP BY decade ORDER BY decade`,
  quitAge: `SELECT age, COUNT(*) AS n FROM ev WHERE name = 'leave' AND json_extract(data,'$.inGame') = 1 GROUP BY age ORDER BY age`,
  picks: `SELECT json_extract(data,'$.id') AS event, json_extract(data,'$.i') AS choice, COUNT(*) AS n,
      ROUND(AVG(json_extract(data,'$.ms'))) AS avg_ms
    FROM ev WHERE name = 'pick' GROUP BY event, choice ORDER BY event, choice`,
  finishes: `SELECT json_extract(data,'$.title') AS title, COUNT(*) AS n, ROUND(AVG(worth)) AS avg_worth,
      ROUND(AVG(json_extract(data,'$.happy'))) AS avg_happy, ROUND(AVG(json_extract(data,'$.playMin')),1) AS avg_min
    FROM ev WHERE name = 'finish' GROUP BY title ORDER BY n DESC`,
  jobs: `SELECT json_extract(data,'$.to') AS job, COUNT(*) AS n, ROUND(AVG(age)) AS avg_age FROM ev WHERE name = 'job' GROUP BY job`,
  tabs: `SELECT json_extract(data,'$.tab') AS tab, COUNT(*) AS n FROM ev WHERE name = 'tab' GROUP BY tab`,
  devices: `SELECT json_extract(ctx,'$.os') AS os, json_extract(ctx,'$.br') AS browser, COUNT(*) AS sessions FROM sess GROUP BY os, browser ORDER BY sessions DESC`,
  countries: `SELECT country, COUNT(*) AS sessions FROM sess GROUP BY country ORDER BY sessions DESC LIMIT 20`,
  referrers: `SELECT json_extract(ctx,'$.ref') AS ref, json_extract(ctx,'$.utm.utm_source') AS src, COUNT(*) AS sessions
    FROM sess GROUP BY ref, src ORDER BY sessions DESC LIMIT 30`,
  errors: `SELECT json_extract(data,'$.msg') AS msg, COUNT(*) AS n FROM ev WHERE name = 'error' GROUP BY msg ORDER BY n DESC LIMIT 20`,
};

const csvCell = v => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const key = env.STATS_KEY;
  if (!key || !env.LIFE_DB || url.searchParams.get('key') !== key) return new Response('not found', { status: 404 });
  const db = env.LIFE_DB;
  await ensure(db);
  const head = { 'cache-control': 'no-store' };
  if (url.searchParams.get('export') === 'ev' || url.searchParams.get('export') === 'sess') {
    const table = url.searchParams.get('export');
    const since = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('since') || '') ? url.searchParams.get('since') : '2000-01-01';
    const { results } = await db.prepare(`SELECT * FROM ${table} WHERE day >= ?1 ORDER BY ${table === 'ev' ? 'id' : 'first_at'} LIMIT 100000`).bind(since).all();
    const cols = results.length ? Object.keys(results[0]) : [];
    const body = [cols.join(','), ...results.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n');
    return new Response(body, { headers: { ...head, 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="life-${table}-${since}.csv"` } });
  }
  const out = {};
  for (const [k, q] of Object.entries(SUMMARY)) out[k] = (await db.prepare(q).all()).results;
  return new Response(JSON.stringify(out, null, 1), { headers: { ...head, 'content-type': 'application/json; charset=utf-8' } });
}
