// Entrees unifiees : clavier + manette (Gamepad API, mapping standard) + tactile.
// Tout devient des "boutons virtuels" : held(name) = maintenu, pressed(name) = vient d'etre appuye (une frame).

const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump', KeyF: 'wave', KeyX: 'sit',
  Tab: 'next', KeyE: 'rotR', KeyR: 'rotL', KeyC: 'creator', KeyN: 'spawn', KeyM: 'edit',
  Equal: 'zoomIn', NumpadAdd: 'zoomIn', Minus: 'zoomOut', NumpadSubtract: 'zoomOut', KeyB: 'gestures',
  Digit1: 'g1', Digit2: 'g2', Digit3: 'g3', Digit4: 'g4', Digit5: 'g5', Digit6: 'g6', Digit7: 'g7', Digit8: 'g8', Digit9: 'g9',
  KeyP: 'pixel', KeyV: 'view', PageUp: 'catPrev', PageDown: 'catNext', Enter: 'ok', NumpadEnter: 'ok', Escape: 'back', Backspace: 'back', KeyG: 'random', Home: 'pageL', End: 'pageR',
  KeyI: 'armory', KeyT: 'take', KeyJ: 'hit', KeyL: 'heavy', KeyK: 'aim',
};
// mapping manette standard
const PAD = { 0: 'jump', 1: 'run', 2: 'hit', 3: 'next', 4: 'rotL', 5: 'rotR', 7: 'heavy', 6: 'aim', 8: 'spawn', 9: 'creator',
  12: 'up', 13: 'down', 14: 'left', 15: 'right', 10: 'pixel', 11: 'edit' };
// dans les menus, A/B/Y servent a valider / annuler / hasard
const PAD_MENU = { 0: 'pick', 1: 'back', 2: 'view', 3: 'random', 9: 'ok', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 4: 'catPrev', 5: 'catNext', 6: 'pageL', 7: 'pageR' };
const NAV = ['up', 'down', 'left', 'right'];

export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = new Set();
    this.padHeld = new Set();
    this.held_ = new Set();
    this.prev = new Set();
    this.holdTime = {};
    this.repeatFired = new Set();
    this.stick = { x: 0, y: 0 };
    this.rightX = 0;      // joystick tactile
    this.padStick = { x: 0, y: 0 };
    this.lastDevice = 'keyboard';
    this.menu = false;
    this.zoomDelta = 0;
    this.typing = false;

    addEventListener('keydown', (e) => {
      if (this.typing) return;
      const v = KEYS[e.code];
      if (v) { this.keys.add(v); e.preventDefault(); }
      this.lastDevice = 'keyboard';
    });
    addEventListener('keyup', (e) => { const v = KEYS[e.code]; if (v) this.keys.delete(v); });
    addEventListener('blur', () => { this.keys.clear(); this.touch.clear(); });
    // souris : clic droit maintenu = viser
    addEventListener('contextmenu', (e) => { if (e.target.id === 'game') e.preventDefault(); });
    addEventListener('mousedown', (e) => { if (e.button === 2 && e.target.id === 'game') this.keys.add('aim'); });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.keys.delete('aim'); });
    addEventListener('wheel', (e) => { this.zoomDelta += Math.sign(e.deltaY); }, { passive: true });
  }

  // --- tactile : joystick dynamique + boutons [data-act]
  bindTouch(stickZone, base, knob, buttonsRoot) {
    let id = null, ox = 0, oy = 0;
    const R = 56;
    const move = (e) => {
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.stick.x = dx / R; this.stick.y = -dy / R;
    };
    stickZone.addEventListener('pointerdown', (e) => {
      if (id !== null || e.pointerType === 'mouse') return;
      id = e.pointerId; ox = e.clientX; oy = e.clientY;
      base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('on');
      stickZone.setPointerCapture(id); move(e); this.lastDevice = 'touch';
    });
    stickZone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; base.classList.remove('on');
    };
    stickZone.addEventListener('pointerup', end);
    stickZone.addEventListener('pointercancel', end);

    for (const b of buttonsRoot.querySelectorAll('[data-act]')) {
      const act = b.dataset.act;
      const toggle = b.dataset.toggle !== undefined;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation(); this.lastDevice = 'touch';
        if (toggle) { b.classList.toggle('on'); if (b.classList.contains('on')) this.touch.add(act); else this.touch.delete(act); return; }
        this.touch.add(act); b.classList.add('down');
        b.setPointerCapture(e.pointerId);
      });
      const up = () => { if (!toggle) { this.touch.delete(act); b.classList.remove('down'); } };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
  }

  pollPad() {
    this.padHeld.clear();
    this.padStick.x = this.padStick.y = 0;
    this.rightX = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const map = this.menu ? PAD_MENU : PAD;
      p.buttons.forEach((b, i) => {
        if (b.pressed && map[i]) { this.padHeld.add(map[i]); this.lastDevice = 'pad'; }
      });
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const mag = Math.hypot(ax, ay);
      if (mag > 0.18) {
        const k = Math.min(1, (mag - 0.18) / 0.72) / mag;
        this.padStick.x = ax * k; this.padStick.y = -ay * k; this.lastDevice = 'pad';
        if (this.menu) {
          if (ay < -0.6) this.padHeld.add('up'); if (ay > 0.6) this.padHeld.add('down');
          if (ax < -0.6) this.padHeld.add('left'); if (ax > 0.6) this.padHeld.add('right');
        }
      }
      const rx = p.axes[2] || 0, ry = p.axes[3] || 0;
      if (Math.abs(rx) > 0.2) this.rightX = rx;
      if (!this.menu && Math.abs(ry) > 0.5) this.zoomDelta += ry * 0.08;
      if (!this.menu && Math.abs(rx) > 0.75) this.padHeld.add(rx > 0 ? 'rotR' : 'rotL');
    }
  }

  update(dt) {
    this.prev = this.held_;
    this.pollPad();
    this.held_ = new Set([...this.keys, ...this.touch, ...this.padHeld]);
    // auto-repeat de navigation dans les menus
    this.repeatFired.clear();
    for (const n of NAV) {
      if (this.held_.has(n)) {
        const t = (this.holdTime[n] || 0) + dt;
        const prevT = this.holdTime[n] || 0;
        this.holdTime[n] = t;
        if (t > 0.38) {
          const step = 0.09;
          if (Math.floor((t - 0.38) / step) !== Math.floor((prevT - 0.38) / step) || prevT <= 0.38) this.repeatFired.add(n);
        }
      } else this.holdTime[n] = 0;
    }
  }

  held(n) { return this.held_.has(n); }
  pressed(n) { return (this.held_.has(n) && !this.prev.has(n)) || this.repeatFired.has(n); }

  // deplacement (x droite, y haut ecran), magnitude 0..1
  move() {
    let x = 0, y = 0;
    if (!this.menu) {
      if (this.keys.has('left')) x -= 1; if (this.keys.has('right')) x += 1;
      if (this.keys.has('up')) y += 1; if (this.keys.has('down')) y -= 1;
      if (this.padHeld.has('left')) x -= 1; if (this.padHeld.has('right')) x += 1;
      if (this.padHeld.has('up')) y += 1; if (this.padHeld.has('down')) y -= 1;
    }
    x += this.stick.x + this.padStick.x; y += this.stick.y + this.padStick.y;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x, y, m: Math.min(1, m) };
  }

  takeZoom() { const z = this.zoomDelta; this.zoomDelta = 0; return z; }
}
