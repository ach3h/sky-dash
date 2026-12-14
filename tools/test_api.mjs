// node tools/test_api.mjs [base] —— 排行榜接口自检（默认本地起一个临时服务）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
let base = process.argv[2], child;
if (!base) {
  const db = '/tmp/skydash-test-' + process.pid + '.db';
  child = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: '8799', DB: db }, stdio: 'inherit' });
  base = 'http://127.0.0.1:8799';
  await new Promise((r) => setTimeout(r, 800));
  process.on('exit', () => { child.kill(); try { fs.rmSync(db); fs.rmSync(db + '-wal', { force: true }); fs.rmSync(db + '-shm', { force: true }); } catch {} });
}
let fail = 0; const ok = (c, m, x) => { console.log(c ? 'PASS' : 'FAIL', m, x === undefined ? '' : JSON.stringify(x)); if (!c) fail++; };
const post = (body, ip) => fetch(base + '/api/skydash/score', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(ip && child ? { 'X-Real-IP': ip } : {}) }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, j: await r.json() }));
const nm = 'T' + Math.floor(Math.random() * 1e6);
let r = await post({ name: '  <b>' + nm + '</b> ', score: 12, seed: 123, durationMs: 60000, version: '0.1.0' }, '1.1.1.1');
ok(r.status === 200 && r.j.best === 12 && r.j.rank >= 1, 'post ok', r);
r = await post({ name: nm, score: 13, seed: 1, durationMs: 60000, version: '0.1.0' }, '1.1.1.1');
ok(r.status === 429, 'same ip within 10s rejected', r.status);
if (child) {
  r = await post({ name: nm, score: 5, seed: 1, durationMs: 30000, version: '0.1.0' }, '2.2.2.2');
  ok(r.status === 200 && r.j.best === 12, 'lower score keeps best', r);
  r = await post({ name: 'cheat', score: 500, seed: 1, durationMs: 30000, version: '0.1.0' }, '3.3.3.3');
  ok(r.status === 422, 'impossible score rejected', r);
  r = await post({ name: 'x'.repeat(13), score: 1, seed: 1, durationMs: 30000 }, '4.4.4.4');
  ok(r.status === 400, 'name too long rejected', r.status);
  r = await post({ name: '<i></i>  ', score: 1, seed: 1, durationMs: 30000 }, '5.5.5.5');
  ok(r.status === 400, 'empty-after-clean rejected', r.status);
  r = await post({ name: '飞行员', score: 30, seed: 9, durationMs: 60000 }, '6.6.6.6');
  ok(r.status === 200 && r.j.rank === 1, 'chinese name, rank 1', r);
}
const top = await fetch(base + '/api/skydash/top?limit=50').then((x) => x.json());
ok(Array.isArray(top) && top.length <= 50 && top.some((e) => e.name === nm) && top.every((e) => 'rank' in e && 'name' in e && 'score' in e && 'date' in e), 'top contains entry', top.slice(0, 3));
ok(!top.some((e) => /[<>]/.test(e.name)), 'no html in names');
console.log(fail ? 'FAILED ' + fail : 'ALL PASS'); process.exit(fail ? 1 : 0);
