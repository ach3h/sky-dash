// 低分辨率像素缓冲渲染（320×180 级别，整数倍放大）：天空海面、堆叠小岛与云、门墙、主角机、道具、特效
const SKY = ['#2E7FD8', '#4C9BE6', '#79B8F0', '#A5D4F6', '#CDEBFA', '#EAF8FC'];
const SEA = ['#C4EAF2', '#86D6E2', '#4DBCDC', '#2D97D0', '#2470BE', '#1D54A4'];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const THEMES = [
  { name: 'stone', tile: 'stone', frame: '#FFD23F', hi: '#FFF4B0', dark: '#C98A0A', top: '#E6D6BC', inLight: '#D8C6AB', inMid: '#B9A287', inDark: '#8E7B63', debris: ['#C9B49A', '#B9A287', '#D8C6AB', '#5BC46A'] },
  { name: 'cloud', tile: 'cloud', frame: '#FF5A36', hi: '#FFC2A8', dark: '#A82A14', top: '#FFFFFF', inLight: '#E1EEF9', inMid: '#A9C6E6', inDark: '#7E9CC4', debris: ['#A9C6E6', '#E1EEF9', '#FFFFFF'] },
  { name: 'metal', tile: 'metal', frame: '#7CFF3D', hi: '#E4FFC8', dark: '#2E8A10', top: '#A4B2C8', inLight: '#8A98AE', inMid: '#6C7A90', inDark: '#4A5668', debris: ['#7C8AA0', '#6C7A90', '#8A98AE', '#3B3F4A'] },
];
export const themeFor = (level) => THEMES[(level - 1) % 3];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; }
function rngf(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** 堆叠小岛：一层层椭圆往上叠（sprite stacking） */
function makeIsland(seed) {
  const r = rngf(seed), w = 60 + Math.floor(r() * 70), layers = 6 + Math.floor(r() * 10), peak = r() < 0.5;
  const [c, x] = mk(w + 4, layers + Math.ceil(w * 0.22) + 8);
  const base = c.height - 2, cxp = c.width / 2;
  const pal = [['#F2DFA0', '#C9B070'], ['#5BC46A', '#2E8F55'], ['#8FE07A', '#2FA368'], ['#9AA5B8', '#6B7488']];
  for (let i = 0; i <= layers; i++) {
    const t = i / layers, rw = (w / 2) * (1 - t * (peak ? 0.85 : 0.55)) * (0.9 + 0.1 * Math.sin(i + seed)), rh = rw * 0.22;
    const p = i < 2 ? pal[0] : peak && t > 0.65 ? pal[3] : t > 0.45 ? pal[2] : pal[1];
    const y = base - rh - i;
    x.fillStyle = p[1]; x.beginPath(); x.ellipse(cxp, y + 1, rw, rh, 0, 0, 7); x.fill();
    x.fillStyle = p[0]; x.beginPath(); x.ellipse(cxp - 1, y, rw - 1, Math.max(1, rh - 1), 0, 0, 7); x.fill();
  }
  // 椰树
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) {
    const tx = Math.round(cxp + (r() - 0.5) * w * 0.4), ty = base - Math.round(w * 0.1) - layers + Math.floor(r() * 4);
    x.fillStyle = '#7a5a2a'; x.fillRect(tx, ty - 5, 1, 6); x.fillStyle = '#1C6E4C'; x.fillRect(tx - 2, ty - 6, 5, 1); x.fillRect(tx - 1, ty - 7, 3, 1);
  }
  return c;
}
function makeCloud(seed) {
  const r = rngf(seed), w = 50 + Math.floor(r() * 60), h = Math.ceil(w * 0.45);
  const [c, x] = mk(w, h);
  const puffs = [];
  for (let i = 0; i < 6; i++) puffs.push([w * (0.15 + 0.7 * r()), h * (0.45 + 0.25 * r()), h * (0.22 + 0.2 * r())]);
  x.fillStyle = '#9EC4EA'; for (const [px, py, pr] of puffs) { x.beginPath(); x.arc(px, py + 2, pr, 0, 7); x.fill(); }
  x.fillStyle = '#E4F2FC'; for (const [px, py, pr] of puffs) { x.beginPath(); x.arc(px, py + 1, pr, 0, 7); x.fill(); }
  x.fillStyle = '#FFFFFF'; for (const [px, py, pr] of puffs) { x.beginPath(); x.arc(px - 1, py - 1, pr * 0.8, 0, 7); x.fill(); }
  x.clearRect(0, h - 2, w, 2);
  return c;
}
function makePU(type) {
  const [c, x] = mk(16, 16);
  const px = (s) => { s.forEach((row, j) => [...row].forEach((ch, i) => { const col = { o: '#14233F', b: '#5FC8FF', d: '#2A83C8', w: '#FFFFFF', y: '#FFD23F', k: '#C98A0A' }[ch]; if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } })); };
  if (type === 'shield') px([
    '................', '...oooooooooo...', '..obbbbbbbbbbo..', '..obbbbwwbbbdo..', '..obbbbwwbbbdo..', '..obwwwwwwwwdo..', '..obwwwwwwwwdo..', '..obbbbwwbbbdo..',
    '...obbbwwbbdo...', '...obbbwwbbdo...', '....obbbbbdo....', '.....obbbdo.....', '......obdo......', '.......oo.......', '................', '................']);
  else px([
    '................', '.oooo......oooo.', '.oyyo......oyyo.', '.oyyyo....oyyyo.', '.ooyyyo..oyyyoo.', '...oyyko.kyyo...', '....okyo.oyko...', '................',
    '................', '....okyo.oyko...', '...oyyko.kyyo...', '.ooyyyo..oyyyoo.', '.oyyyo....oyyyo.', '.oyyo......oyyo.', '.oooo......oooo.', '................']);
  return c;
}

export class Renderer {
  constructor(canvas, cfg, assets) {
    this.cv = canvas; this.ctx = canvas.getContext('2d', { alpha: false }); this.cfg = cfg; this.assets = assets;
    this.islands = []; for (let i = 0; i < 6; i++) this.islands.push(makeIsland(1000 + i * 77));
    this.clouds = []; for (let i = 0; i < 5; i++) this.clouds.push(makeCloud(500 + i * 31));
    this.puImg = { shield: makePU('shield'), shrink: makePU('shrink') };
    const r = rngf(7);
    this.isleObjs = []; for (let i = 0; i < 18; i++) { const side = i % 2 ? 1 : -1; this.isleObjs.push({ x: side * (150 + r() * 650), z: r() * 3600, img: i % 6 }); }
    this.cloudObjs = []; for (let i = 0; i < 12; i++) this.cloudObjs.push({ x: (r() - 0.5) * 2200, y: 170 + r() * 160, z: r() * 5000, img: i % 5 });
    this.dashes = []; for (let i = 0; i < 110; i++) this.dashes.push({ x: (r() - 0.5) * 1400, z: r() * 1600, l: 3 + r() * 7 });
    this.speedLines = []; for (let i = 0; i < 48; i++) this.speedLines.push({ a: r() * Math.PI * 2, d: r(), v: 0.6 + r() * 0.8 });
    this.patterns = {};
  }
  resize(vw, vh, dpr) {
    const portrait = vh > vw * 1.05, pw = vw * dpr, ph = vh * dpr;
    let s = Math.max(1, Math.round((portrait ? pw : ph) / 180));
    let W = Math.ceil(pw / s), H = Math.ceil(ph / s);
    while ((W > 440 || H > 440) && s < 64) { s++; W = Math.ceil(pw / s); H = Math.ceil(ph / s); }
    this.W = W; this.H = H; this.scale = s; this.portrait = portrait;
    const C = this.cfg.camera, p = (C.pitchDeg * Math.PI) / 180;
    this.F = portrait ? C.focalPortrait * (W / 180) : C.focalLandscape * (H / 180);
    this.cp = Math.cos(p); this.sp = Math.sin(p);
    this.hy = Math.round(H * (portrait ? C.portraitHorizonFrac : C.horizonFrac));
    this.cy = this.hy + this.F * Math.tan(p); this.cx = W / 2;
    this.cv.width = W; this.cv.height = H;
    this.cv.style.width = (W * s) / dpr + 'px'; this.cv.style.height = (H * s) / dpr + 'px';
    this.ctx.imageSmoothingEnabled = false;
    this.bg = this._bg();
    this.patterns = {};
  }
  _bg() {
    const { W, H, hy } = this, [c, x] = mk(W, H), img = x.createImageData(W, H), d = img.data;
    const sky = SKY.map(hex), sea = SEA.map(hex);
    for (let y = 0; y < H; y++) {
      const isSky = y < hy, pal = isSky ? sky : sea;
      let t = isSky ? Math.pow(y / Math.max(1, hy), 1.3) : Math.pow((y - hy) / Math.max(1, H - hy), 0.7);
      const f = t * (pal.length - 1), i0 = Math.min(pal.length - 2, Math.floor(f)), fr = f - i0;
      for (let xx = 0; xx < W; xx++) {
        const col = fr > BAYER[(y & 3) * 4 + (xx & 3)] ? pal[i0 + 1] : pal[i0], k = (y * W + xx) * 4;
        d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    // 太阳
    x.fillStyle = '#FFF6C8'; x.beginPath(); x.arc(W * 0.8, hy * 0.35, 9, 0, 7); x.fill(); x.fillStyle = 'rgba(255,246,200,.35)'; x.beginPath(); x.arc(W * 0.8, hy * 0.35, 14, 0, 7); x.fill();
    x.fillStyle = '#FFFFFF'; x.fillRect(0, hy, W, 1);
    return c;
  }
  setCamera(x, y, z) { this.camX = x; this.camY = y; this.camZ = z; }
  proj(x, y, z) {
    const dx = x - this.camX, dy = y - this.camY, dz = z - this.camZ;
    const zp = dz * this.cp - dy * this.sp; if (zp < 2) return null;
    const yp = dy * this.cp + dz * this.sp, s = this.F / zp;
    return [this.cx + dx * s, this.cy - yp * s, s, zp];
  }
  pattern(name, s, ox, oy) {
    let p = this.patterns[name];
    if (!p) { p = this.patterns[name] = this.ctx.createPattern(this.assets.tiles[name], 'repeat'); }
    p.setTransform(new DOMMatrix([s, 0, 0, s, ox, oy]));
    return p;
  }
  /** 主绘制。st = 游戏状态快照 */
  draw(st) {
    const g = this.ctx, { W, H } = this, cfg = this.cfg;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    if (st.shake > 0) g.setTransform(1, 0, 0, 1, Math.round((Math.random() - 0.5) * 2 * st.shake), Math.round((Math.random() - 0.5) * 2 * st.shake));
    g.drawImage(this.bg, 0, 0);
    this._clouds(st); this._sea(st); this._islands(st);
    // 远 → 近：墙、道具、飞机
    const items = [];
    for (const w of st.walls) items.push({ z: w.z, k: 0, w });
    for (const w of st.walls) if (w.pu && !w.pu.taken) items.push({ z: w.z - 6, k: 1, w });
    if (st.plane.visible) items.push({ z: st.plane.z, k: 2 });
    items.sort((a, b) => b.z - a.z);
    for (const it of items) { if (it.k === 0) this._wall(it.w, st); else if (it.k === 1) this._pu(it.w, st); else this._plane(st); }
    this._particles(st);
    if (st.speedLines) this._speedLines(st);
  }
  _clouds(st) {
    const g = this.ctx, R = 5000;
    for (const c of this.cloudObjs) {
      const z = this.camZ + 800 + ((((c.z - this.camZ * 0.25) % R) + R) % R);
      const p = this.proj(c.x + this.camX * 0.7, c.y + this.camY - 48, z); if (!p) continue;
      const img = this.clouds[c.img], k = Math.max(0.25, p[2] * 2.2);
      const w = Math.round(img.width * k), h = Math.round(img.height * k);
      g.globalAlpha = clamp((R + 800 - (z - this.camZ)) / 900, 0, 1);
      g.drawImage(img, Math.round(p[0] - w / 2), Math.round(Math.min(p[1], this.hy - 2) - h), w, h);
    }
    g.globalAlpha = 1;
  }
  _sea(st) {
    const g = this.ctx, R = 1600;
    for (const d of this.dashes) {
      const z = this.camZ + 40 + ((((d.z - this.camZ) % R) + R) % R);
      const p = this.proj(d.x + Math.round(this.camX / 200) * 200, 0, z); if (!p || p[1] < this.hy + 1) continue;
      const l = Math.max(1, Math.round(d.l * p[2]));
      g.fillStyle = p[3] > 700 ? 'rgba(255,255,255,.55)' : '#FFFFFF';
      g.fillRect(Math.round(p[0] - l / 2), Math.round(p[1]), l, p[3] < 260 ? 2 : 1);
    }
  }
  _islands(st) {
    const g = this.ctx, R = 3600;
    const list = [];
    for (const o of this.isleObjs) {
      const z = this.camZ + 300 + ((((o.z - this.camZ) % R) + R) % R);
      const p = this.proj(o.x, 0, z); if (!p) continue; list.push([z, o, p]);
    }
    list.sort((a, b) => b[0] - a[0]);
    for (const [z, o, p] of list) {
      const img = this.islands[o.img], k = p[2] * 1.6, w = Math.max(2, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
      g.globalAlpha = clamp((R + 300 - (z - this.camZ)) / 600, 0, 1);
      g.drawImage(img, Math.round(p[0] - w / 2), Math.round(p[1] - h + Math.max(1, k * 2)), w, h);
    }
    g.globalAlpha = 1;
  }
  _quad(pts, fill) {
    const g = this.ctx; if (pts.some((p) => !p)) return;
    g.fillStyle = fill; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fill();
  }
  _wall(w, st) {
    if (w.broken) return;
    const cfg = this.cfg, g = this.ctx, th = cfg.wall.thickness / 2, HW = cfg.wall.halfWidth, YT = cfg.wall.yTop;
    const zf = w.z - th, zb = w.z + th, rel = w.z - this.camZ;
    if (rel > cfg.wall.viewDist + cfg.camera.back) return;
    let alpha = clamp((cfg.wall.viewDist + cfg.camera.back - rel) / 260, 0, 1);
    if (st.plane.z > w.z) alpha *= clamp(1 - (st.plane.z - w.z) / 25, 0, 1);
    if (alpha <= 0.01) return;
    const P = (x, y, z) => this.proj(x, y, z);
    const x0 = w.cx - w.gw / 2, x1 = w.cx + w.gw / 2, y0 = w.cy - w.gh / 2, y1 = w.cy + w.gh / 2;
    const A = P(-HW, YT, zf), B = P(HW, YT, zf), Cc = P(HW, 0, zf), Dd = P(-HW, 0, zf);
    const a = P(x0, y1, zf), b = P(x1, y1, zf), c = P(x1, y0, zf), d = P(x0, y0, zf);
    if (!A || !B || !Cc || !Dd || !a || !b || !c || !d) return;
    const T = themeFor(w.level), mid = P(0, 48, zf), s = mid[2];
    g.globalAlpha = alpha;
    // 墙顶面
    if (this.camY > YT) this._quad([A, B, P(HW, YT, zb), P(-HW, YT, zb)], T.top);
    // 缺口内壁
    const ab = P(x0, y1, zb), bb = P(x1, y1, zb), cb = P(x1, y0, zb), db = P(x0, y0, zb);
    if (this.camY > y0) this._quad([d, c, cb, db], T.inLight);
    if (this.camY < y1) this._quad([a, b, bb, ab], T.inDark);
    if (this.camX > x0) this._quad([a, d, db, ab], T.inMid);
    if (this.camX < x1) this._quad([b, c, cb, bb], T.inDark);
    // 正面（外框减缺口，evenodd）
    g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(Cc[0], Cc[1]); g.lineTo(Dd[0], Dd[1]); g.closePath();
    g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath();
    g.fillStyle = this.pattern(T.tile, s, A[0], A[1]); g.fill('evenodd');
    // 远处雾化
    const fog = clamp((rel - 350) / (cfg.wall.viewDist), 0, 0.65);
    if (fog > 0) { g.fillStyle = 'rgba(205,235,250,' + fog.toFixed(3) + ')'; g.fill('evenodd'); }
    // 轮廓 + 海面浪花
    g.fillStyle = '#14233F'; g.fillRect(Math.round(A[0]) - 1, Math.round(A[1]), 1, Math.round(Dd[1] - A[1])); g.fillRect(Math.round(B[0]), Math.round(B[1]), 1, Math.round(Cc[1] - B[1]));
    g.fillRect(Math.round(A[0]), Math.round(A[1]) - 1, Math.round(B[0] - A[0]), 1);
    g.fillStyle = '#FFFFFF'; g.fillRect(Math.round(Dd[0]) - 2, Math.round(Dd[1]), Math.round(Cc[0] - Dd[0]) + 4, Math.max(1, Math.round(s * 2)));
    // 缺口边框：高对比亮色框 + 高光 + 深色描边 + 角标
    const t = Math.max(1, Math.round(5 * s)), L = Math.round(a[0]), R = Math.round(b[0]), Tp = Math.round(a[1]), Bt = Math.round(d[1]);
    g.globalAlpha = alpha * (0.35 + 0.15 * Math.sin(st.time * 8));
    g.fillStyle = T.frame; { const o = t + 3, X = L - o, Y = Tp - o, WW = R - L + 2 * o, HH = Bt - Tp + 2 * o; g.fillRect(X, Y, WW, 2); g.fillRect(X, Y + HH - 2, WW, 2); g.fillRect(X, Y, 2, HH); g.fillRect(X + WW - 2, Y, 2, HH); }
    g.globalAlpha = alpha;
    g.fillStyle = '#14233F'; g.fillRect(L - t - 1, Tp - t - 1, R - L + 2 * t + 2, t + 1); g.fillRect(L - t - 1, Bt, R - L + 2 * t + 2, t + 1); g.fillRect(L - t - 1, Tp, t + 1, Bt - Tp); g.fillRect(R, Tp, t + 1, Bt - Tp);
    g.fillStyle = T.frame; g.fillRect(L - t, Tp - t, R - L + 2 * t, t); g.fillRect(L - t, Bt, R - L + 2 * t, t); g.fillRect(L - t, Tp, t, Bt - Tp); g.fillRect(R, Tp, t, Bt - Tp);
    if (t >= 3) { g.fillStyle = T.hi; g.fillRect(L - t, Tp - t, R - L + 2 * t, 1); g.fillRect(L - t, Tp - t, 1, Bt - Tp + 2 * t); g.fillStyle = T.dark; g.fillRect(L - t, Bt + t - 1, R - L + 2 * t, 1); g.fillRect(R + t - 1, Tp - t, 1, Bt - Tp + 2 * t); }
    const m = Math.max(1, Math.round(t * 0.8));
    g.fillStyle = '#FFFFFF'; g.fillRect(L - t, Tp - t, m, m); g.fillRect(R + t - m, Tp - t, m, m); g.fillRect(L - t, Bt + t - m, m, m); g.fillRect(R + t - m, Bt + t - m, m, m);
    g.globalAlpha = 1;
  }
  _pu(w, st) {
    const g = this.ctx, pu = w.pu, bob = Math.sin(st.time * 4 + w.i) * 2;
    const p = this.proj(pu.x, pu.y + bob, w.z - 6); if (!p) return;
    if (st.plane.z > w.z + 10) return;
    const sz = Math.max(4, Math.round(this.cfg.powerup.size * p[2] * 1.3));
    const glow = pu.type === 'shield' ? '95,200,255' : '255,210,63';
    g.fillStyle = 'rgba(' + glow + ',' + (0.25 + 0.15 * Math.sin(st.time * 6)).toFixed(2) + ')';
    g.beginPath(); g.arc(Math.round(p[0]), Math.round(p[1]), sz * 0.75, 0, 7); g.fill();
    g.drawImage(this.puImg[pu.type], Math.round(p[0] - sz / 2), Math.round(p[1] - sz / 2), sz, sz);
  }
  _plane(st) {
    const g = this.ctx, pl = st.plane, sh = this.assets.sheet, meta = this.assets.sheetMeta;
    const sp = this.proj(pl.x, 0, pl.z);
    if (sp) { g.fillStyle = 'rgba(20,60,120,.35)'; const w = Math.round(20 * sp[2] * pl.scale); g.fillRect(Math.round(sp[0] - w / 2), Math.round(sp[1]), w, Math.max(1, Math.round(2 * sp[2]))); }
    const p = this.proj(pl.x, pl.y, pl.z); if (!p) return;
    if (pl.blink && Math.floor(st.time * 12) % 2 === 0) return;
    const [cw, ch] = meta.cell, [ax, ay] = meta.anchor;
    const col = clamp(Math.round((pl.roll + 35) / 7), 0, 10);
    const pi = pl.pitch > 5 ? 2 : pl.pitch < -5 ? 0 : 1;
    const row = (Math.floor(st.time * 14) % 4) * 3 + pi;
    let k = this.portrait ? p[2] * this.cfg.camera.back / 205 : 1;
    if (Math.abs(k - 1) < 0.2) k = 1;
    k *= pl.scale;
    const dw = Math.round(cw * k), dh = Math.round(ch * k);
    g.drawImage(sh, col * cw, row * ch, cw, ch, Math.round(p[0] - ax * k), Math.round(p[1] - ay * k), dw, dh);
    if (pl.shield) {
      const r = Math.round(19 * k / pl.scale * (pl.scale < 1 ? 0.75 : 1));
      g.globalAlpha = 0.18 + 0.06 * Math.sin(st.time * 10); g.fillStyle = '#8FD3FF';
      g.beginPath(); g.arc(Math.round(p[0]), Math.round(p[1]), r, 0, 7); g.fill();
      g.globalAlpha = 0.85; g.strokeStyle = '#C8F4FF'; g.lineWidth = 1;
      g.beginPath(); g.arc(Math.round(p[0]) + 0.5, Math.round(p[1]) + 0.5, r, st.time * 3, st.time * 3 + 4.4); g.stroke();
      g.globalAlpha = 1;
    }
  }
  _particles(st) {
    const g = this.ctx;
    for (const q of st.particles) {
      const p = this.proj(q.x, q.y, q.z); if (!p) continue;
      const s = Math.max(1, Math.round(q.size * p[2]));
      g.globalAlpha = clamp(q.life / q.max * 1.5, 0, 1); g.fillStyle = q.color;
      g.fillRect(Math.round(p[0] - s / 2), Math.round(p[1] - s / 2), s, s);
    }
    g.globalAlpha = 1;
  }
  _speedLines(st) {
    const g = this.ctx, n = Math.min(this.speedLines.length, 6 + st.level * 4), R = Math.hypot(this.W, this.H) / 2;
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const L = this.speedLines[i]; L.d += st.dt * L.v * (st.speed / 160); if (L.d > 1) { L.d -= 1; L.a = Math.random() * Math.PI * 2; }
      const r0 = R * (0.35 + L.d * 0.9), r1 = r0 + R * 0.12 * (0.5 + L.d);
      const cx = Math.cos(L.a), cy = Math.sin(L.a);
      g.moveTo(Math.round(this.cx + cx * r0) + 0.5, Math.round(this.hy + cy * r0 * 0.8) + 0.5); g.lineTo(Math.round(this.cx + cx * r1) + 0.5, Math.round(this.hy + cy * r1 * 0.8) + 0.5);
    }
    g.stroke();
  }
}
