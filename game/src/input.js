// Keyboard and mouse, reduced to one drive object per frame: throttle,
// brake, steer (-1..1), plus edge-triggered actions the shell consumes
// (start, pause, mute). Holding the left or right half of the track
// steers, so the mouse alone can drive.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseDown = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.clicked = null;
    canvas.addEventListener('pointerdown', (e) => {
      this.mouseDown = true;
      const r = canvas.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
      this.clicked = { x: this.mouseX, y: this.mouseY };
    });
    window.addEventListener('pointerup', () => { this.mouseDown = false; });
    window.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
    });
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
  }

  /** True once for the frame the key went down. */
  take(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  /** True once for the frame the canvas was clicked; returns the point. */
  takeClick() {
    const c = this.clicked;
    this.clicked = null;
    return c;
  }

  drive() {
    const k = this.keys;
    const throttle = k.has('ArrowUp') || k.has('KeyW');
    const brake = k.has('ArrowDown') || k.has('KeyS');
    let steer = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) steer -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) steer += 1;
    if (this.mouseDown && steer === 0) {
      // Steer toward the held half of the canvas, harder near the edge.
      const half = 480;
      const off = (this.mouseX - half) / half;
      steer = Math.max(-1, Math.min(1, off * 1.6));
      if (Math.abs(off) < 0.06) steer = 0;
    }
    return { throttle, brake, steer };
  }
}
