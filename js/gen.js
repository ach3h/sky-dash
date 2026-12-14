// 带种子的门墙生成 + 档位查询 + 理论最多墙数（客户端与服务端共用，纯函数，无 DOM）
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 已过 passed 面墙时的档位参数（§4 档位表，Lv8+ 每 10 面 +5 速度封顶） */
export function tierAt(cfg, passed) {
  const T = cfg.tiers;
  let i = 0;
  for (let k = 0; k < T.length; k++) if (passed >= T[k].at) i = k;
  const row = T[i];
  let extra = 0, speed = row.speed;
  if (i === T.length - 1) {
    extra = Math.floor((passed - row.at) / cfg.tierAfter.every);
    speed = Math.min(cfg.tierAfter.speedCap, row.speed + extra * cfg.tierAfter.speedStep);
  }
  return { level: i + 1 + extra, speed, spacing: row.spacing, gapW: row.gapW, gapH: row.gapH, maxOffset: row.maxOffset };
}

/** 一局的赛道：按需生成第 i 面墙 */
export class Course {
  constructor(cfg, seed) {
    this.cfg = cfg; this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.rngPU = mulberry32((this.seed ^ 0x9E3779B9) >>> 0);
    this.walls = []; this.lastPU = -1e9;
  }
  get(i) { while (this.walls.length <= i) this._gen(); return this.walls[i]; }
  _gen() {
    const cfg = this.cfg, C = cfg.channel, W = cfg.wall, P = cfg.powerup;
    const i = this.walls.length, t = tierAt(cfg, i), prev = this.walls[i - 1];
    const z = i === 0 ? W.firstDist : prev.z + t.spacing;
    let gw, gh, cx, cy, rmax = 0, dist = 0;
    if (i < W.tutorialCount) {
      gw = W.tutorialGapW; gh = W.tutorialGapH; cx = (C.xMin + C.xMax) / 2; cy = (C.yMin + C.yMax) / 2;
    } else {
      gw = t.gapW; gh = t.gapH;
      // 可达性：偏移 ≤ min(最大偏移, 0.7 × 最大横向速度 × 墙间距 / 当前速度)
      const reach = W.reachFactor * cfg.move.maxSpeed * (t.spacing / t.speed);
      rmax = Math.min(t.maxOffset, reach);
      const d = rmax * (W.minOffsetFrac + (1 - W.minOffsetFrac) * this.rng());
      const ang = this.rng() * Math.PI * 2;
      cx = prev.cx + Math.cos(ang) * d; cy = prev.cy + Math.sin(ang) * d;
      // 缺口完整在通道内（逐轴夹紧只会把点拉向上一缺口，不会变远）
      cx = Math.min(C.xMax - gw / 2, Math.max(C.xMin + gw / 2, cx));
      cy = Math.min(C.yMax - gh / 2, Math.max(C.yMin + gh / 2, cy));
      dist = Math.hypot(cx - prev.cx, cy - prev.cy);
      if (dist > rmax + 1e-6) { const k = rmax / dist; cx = prev.cx + (cx - prev.cx) * k; cy = prev.cy + (cy - prev.cy) * k; dist = rmax; }
    }
    let pu = null;
    const roll = this.rngPU(), kind = this.rngPU(), ox = this.rngPU(), oy = this.rngPU();
    if (i >= Math.max(P.startIndex, W.tutorialCount) && i - this.lastPU >= P.minGap && roll < P.chance) {
      const mx = Math.max(0, Math.min(P.offset, (gw - P.size) / 2)), my = Math.max(0, Math.min(P.offset, (gh - P.size) / 2));
      pu = { type: kind < 0.5 ? 'shield' : 'shrink', x: cx + (ox * 2 - 1) * mx, y: cy + (oy * 2 - 1) * my, taken: false };
      this.lastPU = i;
    }
    this.walls.push({ i, z, cx, cy, gw, gh, level: t.level, rmax, dist, pu, broken: false, passed: false });
  }
}

/** 给定局内时长（ms），按档位表理论上最多能过多少面墙（防刷用） */
export function maxWallsInTime(cfg, durationMs) {
  const tmax = durationMs / 1000;
  let t = 0, z = 0, n = 0;
  const course = new Course(cfg, 1);
  while (n < 100000) {
    const w = course.get(n);
    t += (w.z - z) / tierAt(cfg, n).speed;
    if (t > tmax) break;
    z = w.z; n++;
  }
  return n;
}
