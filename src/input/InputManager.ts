// ── Input: keyboard, mouse (kursor bebas + drag-orbit + pointer lock opt-in), sentuhan ──
//    Desktop default = KURSOR BEBAS: klik canvas tidak pernah mengunci mouse,
//    semua tombol HUD/menu/katalog/dialog selalu bisa diklik. Putar kamera
//    dengan tahan + seret mouse di canvas (drag-orbit, ambang 5 px).
//    Klik polos (gerak ≤5 px) = klik dunia (raycast NPC/pelanggan).
//    Pointer lock hanya opt-in: tombol HUD "Kunci Mouse" / tombol L;
//    Esc (browser) atau toggle lagi = lepas; modal dibuka = lepas otomatis.
import { DragOrbit, PointerLockMachine } from './mouseLook';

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
  /** Dipanggil setiap kali status pointer lock berubah (untuk label HUD). */
  onPointerLockChange?: (locked: boolean) => void;
}

export class InputManager {
  context: InputContext = 'title';
  pointerLocked = false;
  private canvas: HTMLCanvasElement;
  private cb: InputCallbacks;
  private touchLook: { id: number; x: number; y: number } | null = null;
  // Drag-orbit mouse (jalur yang sama seperti drag sentuh di mobile).
  private dragOrbit = new DragOrbit();
  private lockMachine = new PointerLockMachine();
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
      this.lockMachine.onLockChange(document.pointerLockElement === this.canvas);
      this.pointerLocked = this.lockMachine.locked;
      this.cb.onPointerLockChange?.(this.pointerLocked);
      // SENGAJA tidak memanggil onPause di sini: Esc pertama hanya
      // melepas kunci mouse (perilaku browser); jeda butuh Esc kedua
      // saat mouse sudah bebas. Dulu, lepas kunci = jeda otomatis,
      // sehingga pemain tidak bisa keluar dari mouse-look tanpa jeda.
    });
    document.addEventListener('pointerlockerror', () => {
      // Gagal kunci (mis. izin iframe) = diam-diam fallback ke drag-orbit.
      this.lockMachine.onLockError();
      this.pointerLocked = false;
      this.cb.onPointerLockChange?.(false);
    });
    // TIDAK ADA lagi click-to-lock di canvas: klik polos harus sampai ke
    // raycast (bicara NPC / layani pelanggan), bukan mencuri kursor.
    // Drag orbit dengan mouse: tahan tombol kiri lalu seret di canvas.
    // Klik singkat (gerak ≤5 px) = klik dunia.
    canvas.addEventListener('mousedown', (e) => {
      if (this.context !== 'gameplay' || this.isTouch() || e.button !== 0) return;
      if (this.pointerLocked) return; // saat terkunci, mouse-look pakai movementX/Y
      this.dragOrbit.begin(e.clientX, e.clientY);
    });
    document.addEventListener('mousemove', (e) => {
      if (this.pointerLocked || this.context !== 'gameplay' || !this.dragOrbit.active) return;
      const d = this.dragOrbit.move(e.clientX, e.clientY);
      if (d) this.cb.onLook(d.dx * 1.5, d.dy * 1.5);
    });
    document.addEventListener('mouseup', (e) => {
      if (!this.dragOrbit.active) return;
      const kind = this.dragOrbit.end(e.clientX, e.clientY);
      if (kind === 'click' && this.context === 'gameplay' && !this.pointerLocked) {
        this.cb.onWorldClick(e.clientX, e.clientY);
      }
    });
    // Sentuhan: drag di kanan layar = lihat, joystick dikelola TouchControls
    canvas.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
    canvas.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    canvas.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
  }

  isTouch(): boolean {
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }

  /** Toggle pointer lock opt-in (tombol HUD / tombol L). Gagal = diam, drag tetap jalan. */
  togglePointerLock(): void {
    const action = this.lockMachine.toggle(this.isTouch());
    if (action === 'request') this.requestLock();
    else if (action === 'release') this.releasePointer();
  }

  private requestLock(): void {
    if (this.isTouch()) return;
    try {
      const res = this.canvas.requestPointerLock() as unknown;
      // Chrome mengembalikan Promise yang bisa ditolak (mis. tanpa gestur);
      // tolak diam-diam — drag-orbit tetap jadi fallback.
      if (res && typeof res === 'object' && 'catch' in res) {
        (res as Promise<void>).catch(() => {
          this.lockMachine.onLockError();
          this.pointerLocked = false;
          this.cb.onPointerLockChange?.(false);
        });
      }
    } catch {
      // requestPointerLock bisa melempar (izin iframe, dsb.) — jangan beku.
      this.lockMachine.onLockError();
      this.pointerLocked = false;
      this.cb.onPointerLockChange?.(false);
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.cb.onMoveKey(e.code, true);
    if (e.code === 'Escape') {
      // Saat mouse terkunci, Esc adalah milik browser: ia melepas kunci
      // dan (biasanya) tidak sampai ke halaman — jangan jeda di sini.
      // Esc saat mouse bebas = jeda (atau tutup modal, ditangani main.ts).
      if (this.pointerLocked) return;
      if (this.context === 'gameplay') this.cb.onPause();
      return;
    }
    if (this.context !== 'gameplay') return;
    switch (e.code) {
      case 'KeyE': this.cb.onInteract(); break;
      case 'KeyH': this.cb.onPhone(); break;
      case 'KeyL': this.togglePointerLock(); break;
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

  /** Lepas pointer lock (modal dibuka / jeda / potret / keluar). Tidak pernah mengunci lagi. */
  releasePointer(): void {
    this.lockMachine.onModalOpen(); // bersihkan wantLock; tidak re-lock saat tutup
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch { /* abaikan */ }
  }

  lockPointer(): void {
    if (!this.isTouch()) this.requestLock();
  }
}
