// 浮动虚拟摇杆（左半屏任意位置按下出现）+ WASD / 方向键
export class Input {
  constructor(root, joyEl, cfg) {
    this.cfg = cfg; this.root = root; this.joyEl = joyEl; this.knob = joyEl.querySelector('.knob');
    this.keys = new Set(); this.joy = null; this.jx = 0; this.jy = 0; this.enabled = false; this.usedTouch = false;
    addEventListener('keydown', (e) => { if (this._key(e.code)) { this.keys.add(this._key(e.code)); e.preventDefault(); } });
    addEventListener('keyup', (e) => { const k = this._key(e.code); if (k) this.keys.delete(k); });
    addEventListener('blur', () => { this.keys.clear(); this._end(); });
    root.addEventListener('pointerdown', (e) => this._down(e));
    root.addEventListener('pointermove', (e) => this._move(e));
    root.addEventListener('pointerup', (e) => this._up(e));
    root.addEventListener('pointercancel', (e) => this._up(e));
  }
  _key(code) {
    return { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' }[code];
  }
  _down(e) {
    if (!this.enabled || this.joy) return;
    if (e.target.closest('button,input,.screen,#tune')) return;
    const w = this.root.clientWidth;
    if (e.clientX > w / 2) return; // 左半屏
    if (e.pointerType === 'touch') this.usedTouch = true;
    const R = this.cfg.input.joyRadius, h = this.root.clientHeight;
    const bx = Math.max(R + 4, Math.min(w - R - 4, e.clientX)), by = Math.max(R + 4, Math.min(h - R - 4, e.clientY));
    this.joy = { id: e.pointerId, bx, by };
    try { this.root.setPointerCapture(e.pointerId); } catch {}
    this.joyEl.style.left = bx + 'px'; this.joyEl.style.top = by + 'px';
    this.joyEl.classList.remove('hidden');
    this._move(e);
  }
  _move(e) {
    if (!this.joy || e.pointerId !== this.joy.id) return;
    const R = this.cfg.input.joyRadius, dz = this.cfg.input.deadzone;
    let dx = (e.clientX - this.joy.bx) / R, dy = (e.clientY - this.joy.by) / R;
    let l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; l = 1; }
    this.knob.style.transform = 'translate(' + (dx * R) + 'px,' + (dy * R) + 'px)';
    if (l < dz) { this.jx = 0; this.jy = 0; return; }
    const k = (l - dz) / (1 - dz) / l;
    this.jx = dx * k; this.jy = -dy * k; // 向上推 = 上升
  }
  _up(e) { if (this.joy && e.pointerId === this.joy.id) this._end(); }
  _end() { this.joy = null; this.jx = 0; this.jy = 0; this.knob.style.transform = ''; this.joyEl.classList.add('hidden'); }
  setEnabled(v) { this.enabled = v; if (!v) this._end(); }
  /** 返回 [-1,1] 的 (x, y)；键盘按下即满输入，对角归一化 */
  read() {
    let kx = (this.keys.has('r') ? 1 : 0) - (this.keys.has('l') ? 1 : 0);
    let ky = (this.keys.has('u') ? 1 : 0) - (this.keys.has('d') ? 1 : 0);
    if (kx || ky) { const l = Math.hypot(kx, ky); return { x: kx / l, y: ky / l }; }
    return { x: this.jx, y: this.jy };
  }
}
