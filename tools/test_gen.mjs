// node tools/test_gen.mjs —— 生成 / 可达性 / 档位 / 防刷上限自检
import { DEFAULT_CONFIG as cfg } from '../js/config.js';
import { Course, tierAt, maxWallsInTime } from '../js/gen.js';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
// 档位
const exp = [[0,1,120],[9,1,120],[10,2,135],[69,7,210],[70,8,225],[80,9,230],[150,16,260],[400,41,260]];
for (const [p, lv, sp] of exp) { const t = tierAt(cfg, p); ok(t.level === lv && t.speed === sp, 'tier ' + p + ' -> ' + JSON.stringify(t)); }
// 可达性：1000 个种子 × 300 面墙
let maxRatio = 0, pus = 0, minPUgap = 1e9;
for (let s = 1; s <= 1000; s++) {
  const c = new Course(cfg, s * 7919); let lastPU = -1e9;
  for (let i = 0; i < 300; i++) {
    const w = c.get(i), C = cfg.channel;
    ok(w.cx - w.gw / 2 >= C.xMin - 1e-9 && w.cx + w.gw / 2 <= C.xMax + 1e-9 && w.cy - w.gh / 2 >= C.yMin - 1e-9 && w.cy + w.gh / 2 <= C.yMax + 1e-9, 'inside ' + s + ':' + i);
    if (i > 0) {
      const p = c.get(i - 1), t = tierAt(cfg, i);
      const lim = Math.min(t.maxOffset, 0.7 * cfg.move.maxSpeed * t.spacing / t.speed);
      const d = Math.hypot(w.cx - p.cx, w.cy - p.cy);
      maxRatio = Math.max(maxRatio, d / lim); ok(d <= lim + 1e-6, 'reach ' + s + ':' + i);
      ok(w.z - p.z === t.spacing, 'spacing');
    }
    if (i < 3) ok(w.gw === 80 && w.cx === 0 && !w.pu, 'tutorial');
    if (w.pu) { pus++; ok(i >= 5, 'pu start'); minPUgap = Math.min(minPUgap, i - lastPU); lastPU = i; }
  }
}
ok(minPUgap >= 6, 'pu gap ' + minPUgap);
// 确定性
const a = new Course(cfg, 42), b = new Course(cfg, 42);
ok(JSON.stringify(a.get(100)) === JSON.stringify(b.get(100)), 'deterministic');
console.log('maxDist/limit', maxRatio.toFixed(3), 'powerups per wall', (pus / 300000).toFixed(4), 'min pu gap', minPUgap);
console.log('maxWalls 30s', maxWallsInTime(cfg, 30000), '60s', maxWallsInTime(cfg, 60000), '300s', maxWallsInTime(cfg, 300000));
console.log(fail ? 'FAILED ' + fail : 'ALL PASS'); process.exit(fail ? 1 : 0);
