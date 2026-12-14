// Sky Dash · 全部数值（docs/mvp_spec.md）。调参面板改的是 config 的副本，默认值以此文件为准。
export const VERSION = '0.1.0';

export const DEFAULT_CONFIG = {
  // §2 飞行通道（u）
  channel: { xMin: -80, xMax: 80, yMin: 0, yMax: 96 },
  // §3 操作手感
  move: { maxSpeed: 110, accel: 600, decel: 800, maxRoll: 35, maxPitch: 15, visualLerp: 10 },
  input: { joyRadius: 56, deadzone: 0.12 },
  // 追尾相机 v2（previews/README §4.1）
  camera: { back: 170, up: 48, pitchDeg: 7.2, focalLandscape: 205, focalPortrait: 175, follow: 0.6, followRate: 8, horizonFrac: 0.355, portraitHorizonFrac: 0.42 },
  // §4 门墙
  wall: { thickness: 8, halfWidth: 88, yTop: 106, firstDist: 260, viewDist: 1700, reachFactor: 0.7, tutorialCount: 3, tutorialGapW: 80, tutorialGapH: 56, minOffsetFrac: 0.35 },
  // §5 碰撞
  hitbox: { w: 20, h: 10 },
  // §6 道具
  powerup: { startIndex: 5, chance: 0.08, minGap: 6, size: 12, offset: 6, shrinkScale: 0.6, shrinkTime: 6, shrinkBlink: 1.5, invulnTime: 1 },
  // 表现
  fx: { hitstop: 0.3, shake: 3, bannerTime: 1, countdown: 3, resultDelay: 0.9 },
  // §4 档位表：at = 触发时已过墙数
  tiers: [
    { at: 0,  speed: 120, spacing: 240, gapW: 64, gapH: 44, maxOffset: 30 },
    { at: 10, speed: 135, spacing: 240, gapW: 60, gapH: 41, maxOffset: 40 },
    { at: 20, speed: 150, spacing: 250, gapW: 56, gapH: 38, maxOffset: 50 },
    { at: 30, speed: 165, spacing: 250, gapW: 52, gapH: 36, maxOffset: 60 },
    { at: 40, speed: 180, spacing: 260, gapW: 48, gapH: 34, maxOffset: 70 },
    { at: 50, speed: 195, spacing: 260, gapW: 45, gapH: 32, maxOffset: 80 },
    { at: 60, speed: 210, spacing: 270, gapW: 42, gapH: 30, maxOffset: 90 },
    { at: 70, speed: 225, spacing: 270, gapW: 40, gapH: 28, maxOffset: 100 },
  ],
  // Lv8+：每 10 面再升一档，速度 +5，封顶 260，其余不变
  tierAfter: { every: 10, speedStep: 5, speedCap: 260 },
};

export function cloneConfig(c = DEFAULT_CONFIG) { return JSON.parse(JSON.stringify(c)); }
