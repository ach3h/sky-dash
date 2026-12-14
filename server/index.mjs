// Sky Dash 在线排行榜（docs/mvp_spec.md §10）。零依赖：Node ≥ 22.13 内置 node:sqlite。
//   POST /api/skydash/score  {name, score, seed, durationMs, version} → {rank, best}
//   GET  /api/skydash/top?limit=50 → [{rank, name, score, date}]
// 环境变量：PORT(8791) HOST(127.0.0.1) DB(/var/lib/skydash/skydash.db) STATIC_DIR(仅本地调试时同时托管静态文件)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_CONFIG, VERSION } from '../js/config.js';
import { maxWallsInTime } from '../js/gen.js';

const PORT = +(process.env.PORT || 8791);
const HOST = process.env.HOST || '127.0.0.1';
const DB_PATH = process.env.DB || '/var/lib/skydash/skydash.db';
const STATIC_DIR = process.env.STATIC_DIR || '';
const RATE_MS = 10_000;          // 同一 IP 每 10 秒最多 1 次
const MAX_DURATION = 6 * 3600e3; // 单局最长 6 小时
const TOL_TIME = 1.05, TOL_WALLS = 1; // 防刷容差（时钟误差）

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;');
db.exec(`CREATE TABLE IF NOT EXISTS scores (
  name TEXT PRIMARY KEY COLLATE NOCASE,
  score INTEGER NOT NULL,
  seed INTEGER, duration_ms INTEGER, version TEXT,
  ip TEXT, created_at TEXT NOT NULL, date TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_scores_score ON scores(score DESC, created_at ASC);
CREATE TABLE IF NOT EXISTS submissions (id INTEGER PRIMARY KEY, name TEXT, score INTEGER, seed INTEGER, duration_ms INTEGER, version TEXT, ip TEXT, ok INTEGER, reason TEXT, at TEXT);`);
const qGet = db.prepare('SELECT score FROM scores WHERE name = ?');
const qUpsert = db.prepare('INSERT INTO scores(name,score,seed,duration_ms,version,ip,created_at,date) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET score=excluded.score, seed=excluded.seed, duration_ms=excluded.duration_ms, version=excluded.version, ip=excluded.ip, created_at=excluded.created_at, date=excluded.date, name=excluded.name');
const qRank = db.prepare('SELECT COUNT(*) AS n FROM scores WHERE score > ?');
const qTop = db.prepare('SELECT name, score, date FROM scores ORDER BY score DESC, created_at ASC LIMIT ?');
const qLog = db.prepare('INSERT INTO submissions(name,score,seed,duration_ms,version,ip,ok,reason,at) VALUES(?,?,?,?,?,?,?,?,?)');

const lastByIp = new Map();
setInterval(() => { const now = Date.now(); for (const [k, t] of lastByIp) if (now - t > RATE_MS) lastByIp.delete(k); }, 60_000).unref();

const dateCN = (d = new Date()) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10); // Asia/Shanghai
export function cleanName(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw.replace(/<[^>]*>/g, '').replace(/[<>&"'\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029]/g, '').trim();
  return s;
}
const send = (res, code, obj, extra = {}) => {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body), ...extra });
  res.end(body);
};
const clientIp = (req) => (req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress || '').trim();

function readBody(req, limit = 2048) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('too_large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function postScore(req, res) {
  const ip = clientIp(req), now = Date.now();
  let b;
  try { b = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: 'bad_json' }); }
  const name = cleanName(b && b.name), score = b && b.score, seed = b && b.seed, dur = b && b.durationMs;
  const version = typeof b?.version === 'string' ? b.version.slice(0, 16) : '';
  const log = (ok, reason) => { try { qLog.run(name.slice(0, 32), Number.isFinite(score) ? score : null, Number.isFinite(seed) ? seed : null, Number.isFinite(dur) ? Math.round(dur) : null, version, ip, ok ? 1 : 0, reason, new Date().toISOString()); } catch {} };
  const len = [...name].length;
  if (len < 1 || len > 12) { log(0, 'name'); return send(res, 400, { error: 'bad_name', message: '昵称需 1–12 个字符' }); }
  if (!Number.isInteger(score) || score < 0 || score > 100000) { log(0, 'score'); return send(res, 400, { error: 'bad_score' }); }
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xFFFFFFFF) { log(0, 'seed'); return send(res, 400, { error: 'bad_seed' }); }
  if (!Number.isFinite(dur) || dur < 0 || dur > MAX_DURATION) { log(0, 'duration'); return send(res, 400, { error: 'bad_duration' }); }
  const last = lastByIp.get(ip);
  if (last && now - last < RATE_MS) { log(0, 'rate'); return send(res, 429, { error: 'rate_limited', retryAfterMs: RATE_MS - (now - last) }, { 'Retry-After': String(Math.ceil((RATE_MS - (now - last)) / 1000)) }); }
  lastByIp.set(ip, now);
  const cap = maxWallsInTime(DEFAULT_CONFIG, dur * TOL_TIME + 500) + TOL_WALLS;
  if (score > cap) { log(0, 'impossible:' + cap); return send(res, 422, { error: 'impossible_score', max: cap }); }
  const prev = qGet.get(name);
  if (!prev || score > prev.score) qUpsert.run(name, score, seed, Math.round(dur), version, ip, new Date().toISOString(), dateCN());
  const best = Math.max(score, prev ? prev.score : 0);
  const rank = qRank.get(best).n + 1;
  log(1, 'ok');
  send(res, 200, { rank, best });
}

function getTop(req, res, url) {
  let limit = parseInt(url.searchParams.get('limit') || '50', 10);
  if (!Number.isFinite(limit) || limit < 1) limit = 50;
  limit = Math.min(50, limit);
  const rows = qTop.all(limit);
  // 同分同名次
  let rank = 0, lastScore = null;
  const out = rows.map((r, i) => { if (r.score !== lastScore) { rank = i + 1; lastScore = r.score; } return { rank, name: r.name, score: r.score, date: r.date }; });
  send(res, 200, out);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname).replace(/^\/sky-dash/, '');
  if (p.endsWith('/')) p += 'index.html';
  const root = path.resolve(STATIC_DIR), f = path.join(root, path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/skydash/score' && req.method === 'POST') return await postScore(req, res);
    if (url.pathname === '/api/skydash/top' && (req.method === 'GET' || req.method === 'HEAD')) return getTop(req, res, url);
    if (url.pathname === '/api/skydash/health') return send(res, 200, { ok: true, version: VERSION });
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not_found' });
    if (STATIC_DIR) return serveStatic(req, res, url);
    send(res, 404, { error: 'not_found' });
  } catch (e) {
    console.error(new Date().toISOString(), 'error', e && e.stack || e);
    if (!res.headersSent) send(res, 500, { error: 'server_error' });
  }
});
server.listen(PORT, HOST, () => console.log(new Date().toISOString(), 'skydash-api listening', HOST + ':' + PORT, 'db', DB_PATH, 'node', process.version));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { server.close(); try { db.close(); } catch {} process.exit(0); });
