// ── Input: keyboard, mouse (pointer lock), sentuhan ───────────────────────
export type InputContext = 'gameplay' | 'modal' | 'paused' | 'title';

export interface InputCallbacks {
  onInteract: () => void;
  onPhone: () => void;
  onInventory: () => void;
  onPause: () => void;
  onHotbar: (slot: number) => void;
  onReturnItem: () => void;
  onLook: (dx: number, dy: number) => void;
  onMoveKey: (code: string, down: boolean) => void;
  onWorldClick: (x: number, y: number) => void;
}

export class InputManager {
  context: InputContext = 'title';
  pointerLocked = false;
  private canvas: HTMLCanvasElement;
  private cb: InputCallbacks;
  private touchLook: { id: number; x: number; y: number } | null = null;
  // Drag-orbit fallback (bila pointer lock ditolak / tidak tersedia)
  private dragLook: { x: number; y: number } | null = null;
  private clickStart: { x: number; y: number } | null = null;
  // Ketuk singkat di layar sentuh (bukan drag lihat) = klik dunia
  private tapStart: { id: number; x: number; y: number; t: number } | null = null;

  constructor(canvas: HTMLCanvasElement, cb: InputCallbacks) {
    this.canvas = canvas;
    this.cb = cb;
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    document.addEventListener('mousemove', (e) => {
      if (this.pointerLocked && this.context === 'gameplay') this.cb.onLook(e.movementX, e.movementY);
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === canvas;
      if (!this.pointerLocked && this.context === 'gameplay') this.cb.onPause();
    });
    canvas.addEventListener('click', () => {
      if (this.context === 'gameplay' && !this.pointerLocked && !this.isTouch()) {
        canvas.requestPointerLock();
      }
    });
    // Drag orbit dengan mouse (tanpa pointer lock): klik-tahan lalu seret.
    // Klik singkat (tanpa seret) = klik dunia — dipakai untuk klik pelanggan.
    canvas.addEventListener('mousedown', (e) => {
      if (this.context === 'gameplay' && !this.isTouch() && e.button === 0) {
        this.dragLook = { x: e.clientX, y: e.clientY };
        this.clickStart = { x: e.clientX, y: e.clientY };
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (this.pointerLocked || this.context !== 'gameplay' || !this.dragLook) return;
      this.cb.onLook((e.clientX - this.dragLook.x) * 1.5, (e.clientY - this.dragLook.y) * 1.5);
      this.dragLook = { x: e.clientX, y: e.clientY };
    });
    document.addEventListener('mouseup', (e) => {
      if (this.clickStart && this.context === 'gameplay' && !this.pointerLocked) {
        const moved = Math.hypot(e.clientX - this.clickStart.x, e.clientY - this.clickStart.y);
        if (moved < 8) this.cb.onWorldClick(e.clientX, e.clientY);
      }
      this.clickStart = null;
      this.dragLook = null;
    });
    // Sentuhan: drag di kanan layar = lihat, joystick dikelola TouchControls
    canvas.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
    canvas.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    canvas.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
  }

  isTouch(): boolean {
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }

  private onKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.cb.onMoveKey(e.code, true);
    if (e.code === 'Escape') {
      if (this.context === 'gameplay') this.cb.onPause();
      return;
    }
    if (this.context !== 'gameplay') return;
    switch (e.code) {
      case 'KeyE': this.cb.onInteract(); break;
      case 'KeyH': this.cb.onPhone(); break;
      case 'Tab': e.preventDefault(); this.cb.onInventory(); break;
      case 'KeyQ': this.cb.onReturnItem(); break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4':
        this.cb.onHotbar(Number(e.code.slice(-1))); break;
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.cb.onMoveKey(e.code, false);
  }

  private onTouchStart(e: TouchEvent): void {
    if (this.context !== 'gameplay') return;
    for (const t of Array.from(e.changedTouches)) {
      // Sentuhan di separuh kanan layar = look
      if (t.clientX > window.innerWidth * 0.45 && !this.touchLook) {
        this.touchLook = { id: t.identifier, x: t.clientX, y: t.clientY };
        this.tapStart = { id: t.identifier, x: t.clientX, y: t.clientY, t: performance.now() };
      }
    }
  }
  private onTouchMove(e: TouchEvent): void {
    const tl = this.touchLook;
    if (!tl) return;
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === tl.id) {
        this.cb.onLook((t.clientX - tl.x) * 2.2, (t.clientY - tl.y) * 2.2);
        tl.x = t.clientX;
        tl.y = t.clientY;
        e.preventDefault();
      }
    }
  }
  private onTouchEnd(e: TouchEvent): void {
    const tl = this.touchLook;
    if (!tl) return;
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === tl.id) {
        if (this.tapStart && this.tapStart.id === tl.id) {
          const moved = Math.hypot(t.clientX - this.tapStart.x, t.clientY - this.tapStart.y);
          if (moved < 12 && performance.now() - this.tapStart.t < 350) {
            this.cb.onWorldClick(t.clientX, t.clientY);
          }
        }
        this.tapStart = null;
        this.touchLook = null;
      }
    }
  }

  releasePointer(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }
  lockPointer(): void {
    if (!this.isTouch()) this.canvas.requestPointerLock();
  }
}
