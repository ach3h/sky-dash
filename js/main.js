// Sky Dash 主循环：状态机、模拟、HUD / 页面、调参面板
import { DEFAULT_CONFIG, VERSION, cloneConfig } from './config.js';
import { Course, tierAt } from './gen.js';
import { Renderer, themeFor } from './render.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import * as Board from './board.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const params = new URLSearchParams(location.search);
const TUNE_KEY = 'skydash.tune.v1';

// ---------- config（默认值 + 调参覆盖）----------
const cfg = cloneConfig();
function deepMerge(dst, src) { for (const k in src) { if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && dst[k]) deepMerge(dst[k], src[k]); else if (k in dst) dst[k] = src[k]; } }
try { const o = JSON.parse(localStorage.getItem(TUNE_KEY) || 'null'); if (o) deepMerge(cfg, o); } catch {}
const isTuned = () => JSON.stringify(cfg) !== JSON.stringify(DEFAULT_CONFIG);

// ---------- 资源 ----------
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load ' + src)); i.src = src; }); }
const [sheet, sheetMeta, stone, cloud, metal] = await Promise.all([
  loadImg('assets/plane/plane_chase_sheet.png'), fetch('assets/plane/plane_chase_sheet.json').then((r) => r.json()),
  loadImg('assets/walls/stone_tile32.png'), loadImg('assets/walls/cloud_tile32.png'), loadImg('assets/walls/metal_tile32.png'),
]);

const canvas = $('game'), app = $('app');
const R = new Renderer(canvas, cfg, { sheet, sheetMeta, tiles: { stone, cloud, metal } });
const input = new Input(app, $('joy'), cfg);
const sfx = new Sfx();

function resize() { R.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 3)); }
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200)); resize();

// ---------- 状态 ----------
const S = {
  mode: 'title', seed: 0, course: null, score: 0, level: 1, time: 0, play: 0, clock: 0,
  x: 0, y: 48, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0, camX: 0, camY: 96, speed: 120,
  shield: false, shrinkT: 0, invulnT: 0, scale: 1, visible: true,
  particles: [], shake: 0, hitstop: 0, dieT: 0, countT: 0, bannerT: 0, lastResult: null, autopilot: params.get('autopilot') || false, events: [],
};
window.__sky = { S, cfg, start: () => startGame(), get mode() { return S.mode; } };

function startGame() {
  sfx.unlock();
  S.seed = (crypto.getRandomValues(new Uint32Array(1))[0]) >>> 0;
  if (params.has('seed')) S.seed = (+params.get('seed')) >>> 0;
  S.course = new Course(cfg, S.seed);
  S.events = [];
  Object.assign(S, { score: 0, level: 1, play: 0, x: 0, y: (cfg.channel.yMin + cfg.channel.yMax) / 2, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0, shield: false, shrinkT: 0, invulnT: 0, scale: 1, visible: true, particles: [], shake: 0, hitstop: 0, dieT: 0 });
  S.camX = 0; S.camY = S.y + cfg.camera.up; S.speed = tierAt(cfg, 0).speed;
  S.mode = 'countdown'; S.countT = cfg.fx.countdown; S.lastTick = -1;
  showScreen(null); $('hud').classList.remove('hidden'); updateHud(true);
  input.setEnabled(true);
}

// ---------- 页面 ----------
const screens = ['scr-title', 'scr-pause', 'scr-result', 'scr-board'];
function showScreen(id) { for (const s of screens) $(s).classList.toggle('hidden', s !== id); }
function pause() { if (S.mode !== 'play' && S.mode !== 'countdown') return; S.prevMode = S.mode; S.mode = 'paused'; sfx.engineOff(); input.setEnabled(false); showScreen('scr-pause'); }
function resume() { if (S.mode !== 'paused') return; S.mode = S.prevMode || 'play'; showScreen(null); input.setEnabled(true); if (S.mode === 'play') sfx.engineOn(S.level); }
function goTitle() { S.mode = 'title'; sfx.engineOff(); input.setEnabled(false); $('hud').classList.add('hidden'); showScreen('scr-title'); S.course = null; S.particles = []; S.visible = true; S.scale = 1; S.shield = false; }

$('btn-start').onclick = startGame;
$('btn-again').onclick = startGame;
$('btn-again-board').onclick = startGame;
$('btn-restart-pause').onclick = startGame;
$('btn-pause').onclick = (e) => { e.stopPropagation(); pause(); };
$('btn-resume').onclick = resume;
$('btn-home').onclick = goTitle;
$('btn-board-title').onclick = () => openBoard('local', 'scr-title');
$('btn-board-res').onclick = () => openBoard('online', 'scr-result');
$('btn-board-back').onclick = () => showScreen(S.boardBack || 'scr-title');
$('btn-mute').onclick = () => { sfx.unlock(); sfx.setMuted(!sfx.muted); $('btn-mute').textContent = sfx.muted ? '🔇' : '🔊'; };
$('btn-mute').textContent = sfx.muted ? '🔇' : '🔊';
$('ver').textContent = 'v' + VERSION + (isTuned() ? ' · 调参中' : '');
const touchDev = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
$('help-text').innerHTML = touchDev
  ? '按住左半屏任意位置出现摇杆，拖动控制上下左右<br>穿过墙上的缺口得 1 分，撞墙结束'
  : 'WASD / 方向键 控制上下左右 · Esc / P 暂停<br>穿过墙上的缺口得 1 分，撞墙结束 · 回车 开始';
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (S.mode === 'paused') resume(); else pause(); e.preventDefault(); }
  else if (e.code === 'Enter' || e.code === 'Space') {
    if (S.mode === 'title' && $('scr-title').offsetParent !== null) { startGame(); e.preventDefault(); }
    else if (S.mode === 'result') { startGame(); e.preventDefault(); }
    else if (S.mode === 'paused') { resume(); e.preventDefault(); }
  } else if (e.code === 'Backquote' || e.code === 'F2') { toggleTune(); e.preventDefault(); }
});

// ---------- 结算 & 排行榜 ----------
function fmtTime(ms) { const s = Math.round(ms / 1000); return s >= 60 ? Math.floor(s / 60) + '分' + String(s % 60).padStart(2, '0') + '秒' : s + '秒'; }
function finishRun() {
  const durationMs = Math.round(S.play * 1000);
  const loc = Board.addLocal(S.score, S.level, durationMs);
  S.lastResult = { score: S.score, level: S.level, durationMs, seed: S.seed, entryT: loc.entryT, uploaded: false };
  $('res-score').textContent = S.score; $('res-best').textContent = loc.best; $('res-lv').textContent = 'LV.' + S.level; $('res-time').textContent = fmtTime(durationMs);
  $('res-new').classList.toggle('hidden', !loc.isNew);
  const nameEl = $('res-name'); nameEl.value = Board.getName();
  S.mode = 'result'; input.setEnabled(false); $('hud').classList.add('hidden'); showScreen('scr-result');
  const st = $('res-status'); st.className = 'status';
  if (isTuned()) { setStatus('调参模式：本局成绩只存本地，不上传在线榜', ''); $('btn-upload').disabled = true; }
  else if (S.score <= 0) { setStatus('0 分不上传在线榜', ''); $('btn-upload').disabled = true; }
  else { $('btn-upload').disabled = false; setStatus(nameEl.value ? '正在上传…' : '输入昵称后上传到在线排行榜', ''); if (nameEl.value) upload(); }
}
function setStatus(t, cls) { const st = $('res-status'); st.textContent = t; st.className = 'status ' + (cls || ''); }
async function upload() {
  const r = S.lastResult; if (!r || r.uploaded || isTuned() || r.score <= 0) return;
  const name = Board.cleanName($('res-name').value);
  if ([...name].length < 1 || [...name].length > 12) { setStatus('昵称需 1–12 个字符', 'err'); return; }
  Board.setName(name); $('res-name').value = name;
  $('btn-upload').disabled = true; setStatus('正在上传…', '');
  try {
    const res = await Board.submitOnline({ name, score: r.score, seed: r.seed, durationMs: r.durationMs, version: VERSION });
    if (res.ok && res.j) { r.uploaded = true; setStatus('已上传！在线第 ' + res.j.rank + ' 名（你的最佳 ' + res.j.best + '）', 'ok'); return; }
    if (res.status === 429) setStatus('提交太频繁，请 ' + Math.ceil((res.j?.retryAfterMs || 10000) / 1000) + ' 秒后再点上传', 'err');
    else if (res.status === 422) setStatus('成绩未通过校验，未上传（已保存到本地）', 'err');
    else if (res.status === 400) setStatus('昵称或数据不合法：' + (res.j?.message || res.j?.error || ''), 'err');
    else setStatus('上传失败，已保存到本地', 'err');
  } catch { setStatus('上传失败，已保存到本地', 'err'); }
  $('btn-upload').disabled = false;
}
$('res-form').onsubmit = (e) => { e.preventDefault(); $('res-name').blur(); upload(); };

let boardTab = 'local';
function openBoard(tab, back) { S.boardBack = back; showScreen('scr-board'); setTab(tab); }
for (const t of document.querySelectorAll('.tab')) t.onclick = () => setTab(t.dataset.tab);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function setTab(tab) {
  boardTab = tab;
  for (const t of document.querySelectorAll('.tab')) t.classList.toggle('active', t.dataset.tab === tab);
  const L = $('board-list');
  if (tab === 'local') {
    const list = Board.getLocal();
    if (!list.length) { L.innerHTML = '<div class="empty">还没有记录，来一局吧！</div>'; return; }
    const me = S.lastResult?.entryT;
    L.innerHTML = '<table><tr><th>#</th><th>分数</th><th>档位</th><th>日期</th></tr>' + list.map((e, i) => '<tr' + (e.t === me ? ' class="me"' : '') + '><td class="r">' + (i + 1) + '</td><td class="s">' + e.score + '</td><td>LV.' + e.level + '</td><td>' + esc(e.date) + '</td></tr>').join('') + '</table>';
  } else {
    L.innerHTML = '<div class="empty">加载中…</div>';
    try {
      const r = await Board.fetchTop(50);
      if (boardTab !== 'online') return;
      if (!r.ok || !Array.isArray(r.j)) throw new Error('bad');
      if (!r.j.length) { L.innerHTML = '<div class="empty">在线榜还没有人，快来当第一名！</div>'; return; }
      const me = Board.getName().toLowerCase();
      L.innerHTML = '<table><tr><th>#</th><th>昵称</th><th>分数</th><th>日期</th></tr>' + r.j.map((e) => '<tr' + (me && String(e.name).toLowerCase() === me ? ' class="me"' : '') + '><td class="r">' + e.rank + '</td><td class="n">' + esc(e.name) + '</td><td class="s">' + e.score + '</td><td>' + esc(e.date) + '</td></tr>').join('') + '</table>';
    } catch { if (boardTab === 'online') L.innerHTML = '<div class="empty">在线排行榜暂时连不上（可能断网），本地记录不受影响。</div>'; }
  }
}

// ---------- HUD ----------
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHud(force) {
  if (force) for (const k in hudCache) delete hudCache[k];
  setText('hud-score', String(S.score)); setText('hud-lv', 'LV.' + S.level);
  const prog = S.level >= cfg.tiers.length ? (S.score - cfg.tiers[cfg.tiers.length - 1].at) % cfg.tierAfter.every : S.score - cfg.tiers[S.level - 1].at;
  const per = S.level < cfg.tiers.length ? cfg.tiers[S.level].at - cfg.tiers[S.level - 1].at : cfg.tierAfter.every;
  const key = prog + '/' + per;
  if (hudCache.bar !== key) { hudCache.bar = key; $('hud-lvbar').innerHTML = Array.from({ length: per }, (_, i) => '<i' + (i < prog ? ' class="on"' : '') + '></i>').join(''); }
  $('hud-shield').classList.toggle('on', S.shield);
  const sh = $('hud-shrink'); sh.classList.toggle('on', S.shrinkT > 0); sh.classList.toggle('blink', S.shrinkT > 0 && S.shrinkT < cfg.powerup.shrinkBlink);
  $('hud-shrinkbar').style.width = (S.shrinkT > 0 ? (S.shrinkT / cfg.powerup.shrinkTime) * 100 : 0) + '%';
}
function banner(text) { const b = $('banner'); b.textContent = text; b.classList.remove('hidden'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; S.bannerT = cfg.fx.bannerTime; }
function flash() { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = '0.8'; void f.offsetWidth; f.style.transition = ''; f.style.opacity = '0'; }

// ---------- 模拟 ----------
function burst(x, y, z, colors, n, spd, size, vzBias = 0) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * Math.PI, v = spd * (0.3 + Math.random());
    const life = 0.6 + Math.random() * 0.8;
    S.particles.push({ x, y, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v + vzBias, color: colors[i % colors.length], life, max: life, size });
  }
}
function autopilotInput() {
  const w = S.course.get(S.score), tx = w.pu && !w.pu.taken && S.autopilot === 'pu' ? w.pu.x : w.cx, ty = w.cy;
  return { x: clamp((tx - S.x) / 6, -1, 1), y: clamp((ty - S.y) / 6, -1, 1) };
}
function stepMove(dt, inp) {
  const M = cfg.move, C = cfg.channel;
  for (const ax of ['x', 'y']) {
    const v = ax === 'x' ? 'vx' : 'vy', want = inp[ax] * M.maxSpeed, cur = S[v];
    const rate = inp[ax] === 0 || Math.sign(want) !== Math.sign(cur) && cur !== 0 ? M.decel : M.accel;
    const d = want - cur, step = rate * dt;
    S[v] = Math.abs(d) <= step ? want : cur + Math.sign(d) * step;
  }
  const hw = cfg.hitbox.w * S.scale / 2, hh = cfg.hitbox.h * S.scale / 2;
  S.x += S.vx * dt; S.y += S.vy * dt;
  if (S.x < C.xMin + hw) { S.x = C.xMin + hw; S.vx = Math.max(0, S.vx); } if (S.x > C.xMax - hw) { S.x = C.xMax - hw; S.vx = Math.min(0, S.vx); }
  if (S.y < C.yMin + hh) { S.y = C.yMin + hh; S.vy = Math.max(0, S.vy); } if (S.y > C.yMax - hh) { S.y = C.yMax - hh; S.vy = Math.min(0, S.vy); }
}
function stepVisual(dt) {
  const M = cfg.move, k = 1 - Math.exp(-M.visualLerp * dt);
  S.roll += ((S.vx / M.maxSpeed) * M.maxRoll - S.roll) * k;
  S.pitch += ((S.vy / M.maxSpeed) * M.maxPitch - S.pitch) * k;
  const C = cfg.camera, kc = 1 - Math.exp(-C.followRate * dt);
  S.camX += (S.x * C.follow - S.camX) * kc;
  S.camY += (S.y + C.up - S.camY) * kc;
  const target = S.shrinkT > 0 ? cfg.powerup.shrinkScale : 1;
  S.scaleVis = S.scaleVis ?? 1; S.scaleVis += (target - S.scaleVis) * (1 - Math.exp(-12 * dt));
}
function crossWall(w) {
  const P = cfg.powerup;
  const hw = cfg.hitbox.w * S.scale / 2, hh = cfg.hitbox.h * S.scale / 2;
  if (w.pu && !w.pu.taken) {
    const r = P.size / 2;
    if (Math.abs(S.x - w.pu.x) <= hw + r && Math.abs(S.y - w.pu.y) <= hh + r) {
      w.pu.taken = true; sfx.pickup(); S.events.push({ t: 'pickup', type: w.pu.type, wall: w.i });
      if (w.pu.type === 'shield') S.shield = true; else { S.shrinkT = P.shrinkTime; S.scale = P.shrinkScale; }
      burst(w.pu.x, w.pu.y, w.z, w.pu.type === 'shield' ? ['#5FC8FF', '#FFFFFF'] : ['#FFD23F', '#FFFFFF'], 14, 40, 2);
    }
  }
  const inside = Math.abs(S.x - w.cx) <= w.gw / 2 - hw && Math.abs(S.y - w.cy) <= w.gh / 2 - hh;
  w.passed = true;
  if (inside || S.invulnT > 0) { S.score++; sfx.pass(); return true; }
  if (S.shield) {
    S.shield = false; S.invulnT = P.invulnTime; w.broken = true; S.score++; S.events.push({ t: 'shatter', wall: w.i, score: S.score });
    const T = themeFor(w.level); sfx.shatter(); flash(); S.shake = cfg.fx.shake * 0.7;
    burst(S.x, S.y, w.z, T.debris, 70, 90, 4, S.speed * 0.6); burst(S.x, S.y, w.z, [T.frame, '#C8F4FF'], 20, 60, 2, S.speed * 0.5);
    return true;
  }
  // 撞墙
  S.events.push({ t: 'crash', wall: w.i, score: S.score, x: S.x, y: S.y, gap: [w.cx, w.cy, w.gw, w.gh] });
  S.mode = 'dying'; S.hitstop = cfg.fx.hitstop; S.dieT = cfg.fx.resultDelay; S.shake = cfg.fx.shake; S.visible = false;
  sfx.engineOff(); sfx.crash();
  burst(S.x, S.y, S.z, ['#D63A3A', '#F47060', '#FFB09A', '#F2F0E6', '#FFC83A', '#3B3F4A', '#8E2330'], 60, 70, 3, -20);
  return false;
}
function stepPlay(dt) {
  S.play += dt;
  const inp = S.autopilot ? autopilotInput() : input.read();
  stepMove(dt, inp);
  const t = tierAt(cfg, S.score); S.speed = t.speed;
  S.z += S.speed * dt;
  if (S.invulnT > 0) S.invulnT -= dt;
  if (S.shrinkT > 0) { S.shrinkT -= dt; if (S.shrinkT <= 0) { S.shrinkT = 0; S.scale = 1; } }
  let guard = 0;
  while (S.mode === 'play' && S.course.get(S.score).z <= S.z && guard++ < 4) {
    if (!crossWall(S.course.get(S.score))) break;
    const nt = tierAt(cfg, S.score);
    if (nt.level !== S.level) { S.level = nt.level; S.events.push({ t: 'level', level: S.level, score: S.score, speed: nt.speed }); banner('Lv.' + S.level); sfx.levelUp(); sfx.engineLevel(S.level); }
  }
}
function stepParticles(dt) {
  for (const q of S.particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vy -= 140 * dt; if (q.y < 0) { q.y = 0; q.vy *= -0.3; } q.life -= dt; }
  if (S.particles.length) S.particles = S.particles.filter((q) => q.life > 0);
}

// ---------- 主循环 ----------
let last = performance.now(), fpsAcc = 0, fpsN = 0;
const TS = Math.max(0.1, Math.min(20, +(params.get('ts') || 1))); // 仅测试用：时间倍率
window.__sky.fps = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000) * TS; last = now;
  fpsAcc += dt / TS; fpsN++; if (fpsAcc >= 1) { window.__sky.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  S.clock += dt;
  if (S.mode === 'title' || S.mode === 'board-title') {
    S.z += 110 * dt; S.time += dt;
    const tx = Math.sin(S.clock * 0.6) * 40, ty = 48 + Math.sin(S.clock * 0.9) * 14;
    stepMove(dt, { x: clamp((tx - S.x) / 20, -1, 1), y: clamp((ty - S.y) / 20, -1, 1) }); stepVisual(dt);
  } else if (S.mode === 'countdown') {
    S.time += dt; S.countT -= dt; stepVisual(dt);
    const n = Math.ceil(S.countT);
    if (n !== S.lastTick) { S.lastTick = n; const c = $('countdown'); if (n > 0) { c.textContent = n; c.classList.remove('hidden'); sfx.tick(false); } }
    if (S.countT <= 0) { $('countdown').textContent = 'GO!'; sfx.tick(true); setTimeout(() => $('countdown').classList.add('hidden'), 450); S.mode = 'play'; sfx.engineOn(1); }
  } else if (S.mode === 'play') {
    S.time += dt;
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
    for (let i = 0; i < n && S.mode === 'play'; i++) stepPlay(h);
    stepVisual(dt); stepParticles(dt);
  } else if (S.mode === 'dying') {
    if (S.hitstop > 0) { S.hitstop -= dt; }
    else { S.time += dt; stepParticles(dt); S.dieT -= dt; if (S.dieT <= 0) finishRun(); }
  } else if (S.mode === 'result') {
    S.time += dt; stepParticles(dt);
  }
  if (S.shake > 0 && S.hitstop <= 0) S.shake = Math.max(0, S.shake - dt * 8);
  if (S.bannerT > 0) { S.bannerT -= dt; if (S.bannerT <= 0) $('banner').classList.add('hidden'); }
  if (S.mode === 'play' || S.mode === 'countdown') updateHud();
  render(dt);
}
function render(dt) {
  R.setCamera(S.camX, S.camY, S.z - cfg.camera.back);
  const walls = [];
  if (S.course) {
    const lim = S.z + cfg.wall.viewDist;
    for (let i = Math.max(0, S.score - 1); ; i++) { const w = S.course.get(i); if (w.z > lim) break; walls.push(w); }
  }
  R.draw({
    time: S.time, dt: S.mode === 'dying' && S.hitstop > 0 ? 0 : dt, walls, particles: S.particles, shake: S.shake, level: S.level, speed: S.mode === 'play' ? S.speed : 60,
    speedLines: S.mode === 'play', plane: { x: S.x, y: S.y, z: S.z, roll: S.roll, pitch: S.pitch, scale: S.scaleVis ?? 1, visible: S.visible, shield: S.shield, blink: S.invulnT > 0 || (S.shrinkT > 0 && S.shrinkT < cfg.powerup.shrinkBlink) },
  });
}
requestAnimationFrame(frame);

// ---------- 调参面板 ----------
const GROUPS = { move: '操作手感', input: '摇杆', camera: '相机', wall: '门墙', hitbox: '碰撞盒', powerup: '道具', fx: '表现', tierAfter: 'Lv8+ 规则' };
function buildTune() {
  const body = $('tune-body'); body.innerHTML = '';
  for (const g in GROUPS) {
    const fs = document.createElement('fieldset'); fs.innerHTML = '<legend>' + GROUPS[g] + ' · ' + g + '</legend>';
    for (const k in cfg[g]) {
      const lab = document.createElement('label'), inp = document.createElement('input');
      inp.type = 'number'; inp.step = 'any'; inp.value = cfg[g][k];
      inp.onchange = () => { const v = parseFloat(inp.value); if (Number.isFinite(v)) { cfg[g][k] = v; saveTune(); if (g === 'camera') resize(); } };
      lab.append(k, inp); fs.append(lab);
    }
    body.append(fs);
  }
  const fs = document.createElement('fieldset'); fs.innerHTML = '<legend>档位表 · tiers（JSON，失焦生效，下一局起效）</legend>';
  const ta = document.createElement('textarea'); ta.value = JSON.stringify(cfg.tiers).replace(/\},/g, '},\n');
  ta.onchange = () => { try { const v = JSON.parse(ta.value); if (Array.isArray(v) && v.length) { cfg.tiers = v; saveTune(); ta.style.borderColor = ''; } } catch { ta.style.borderColor = '#f55'; } };
  fs.append(ta); body.append(fs);
  tuneNote();
}
function saveTune() { localStorage.setItem(TUNE_KEY, JSON.stringify(cfg)); tuneNote(); }
function tuneNote() { const t = isTuned(); $('tune-note').textContent = t ? '已修改：成绩不上传在线榜' : ''; $('ver').textContent = 'v' + VERSION + (t ? ' · 调参中' : ''); }
function toggleTune() { const el = $('tune'); if (el.classList.contains('hidden')) { buildTune(); el.classList.remove('hidden'); } else el.classList.add('hidden'); }
$('btn-tune-title').onclick = toggleTune; $('btn-tune-pause').onclick = toggleTune; $('tune-close').onclick = toggleTune;
$('tune-reset').onclick = () => { localStorage.removeItem(TUNE_KEY); location.reload(); };
$('tune-copy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(cfg, null, 2)); $('tune-copy').textContent = '已复制'; } catch { prompt('config JSON', JSON.stringify(cfg)); } };
if (params.has('tune')) toggleTune();
showScreen('scr-title');
