// ── Mouse PC: klik bebas vs drag-orbit vs pointer lock (logika murni) ──────
//    Modul ini tidak menyentuh DOM sama sekali sehingga bisa diuji Vitest
//    tanpa browser. InputManager hanya memasang hasilnya ke event DOM.
//
//    Aturan (hasil laporan Erik, main di PC):
//    - Default = kursor BEBAS. Klik canvas TIDAK PERNAH mengunci mouse.
//    - Drag mouse di canvas = putar kamera (orbit TPP, sama seperti drag
//      sentuh di mobile). Klik polos (gerak kecil) = klik dunia (raycast:
//      bicara ke NPC / layani pelanggan), bukan putar kamera.
//    - Pointer lock hanya OPT-IN (tombol HUD / tombol L). Esc (browser)
//      atau toggle lagi = lepas. Modal yang terbuka = lepas otomatis.

/** Gerakan mouse di atas ambang ini dihitung drag, di bawahnya klik. */
export const DRAG_THRESHOLD_PX = 5;

export type GestureKind = 'click' | 'drag';

/** Klasifikasi klik-vs-drag dari jarak gerak total (px). */
export function gestureKind(movedPx: number): GestureKind {
  return movedPx > DRAG_THRESHOLD_PX ? 'drag' : 'click';
}

/**
 * Pelacak drag-orbit mouse. `move()` mengembalikan delta look HANYA setelah
 * ambang drag terlampaui — gerakan kecil (klik polos) tidak memutar kamera
 * sedikit pun. `end()` mengklasifikasikan gestur untuk klik dunia.
 */
export class DragOrbit {
  private start: { x: number; y: number } | null = null;
  private last: { x: number; y: number } | null = null;
  private dragging = false;

  get active(): boolean {
    return this.start !== null;
  }

  get isDragging(): boolean {
    return this.dragging;
  }

  begin(x: number, y: number): void {
    this.start = { x, y };
    this.last = { x, y };
    this.dragging = false;
  }

  /** Delta look sejak posisi terakhir, atau null bila belum melewati ambang. */
  move(x: number, y: number): { dx: number; dy: number } | null {
    if (!this.start || !this.last) return null;
    if (!this.dragging) {
      if (Math.hypot(x - this.start.x, y - this.start.y) <= DRAG_THRESHOLD_PX) return null;
      this.dragging = true;
    }
    const d = { dx: x - this.last.x, dy: y - this.last.y };
    this.last = { x, y };
    return d;
  }

  /** Klasifikasi gestur saat tombol dilepas; null bila tidak ada drag aktif. */
  end(x: number, y: number): GestureKind | null {
    if (!this.start) return null;
    const kind: GestureKind = this.dragging
      ? 'drag'
      : gestureKind(Math.hypot(x - this.start.x, y - this.start.y));
    this.start = null;
    this.last = null;
    this.dragging = false;
    return kind;
  }

  cancel(): void {
    this.start = null;
    this.last = null;
    this.dragging = false;
  }
}

export type PointerLockAction = 'request' | 'release' | null;

/**
 * Mesin state pointer lock (opt-in). DOM hanya memanggil `toggle()` /
 * `onLockChange()` / `onLockError()` / `onModalOpen()`; permintaan ke
 * browser dilakukan pemanggil, dan kegagalan API tidak pernah melempar —
 * fallback-nya selalu drag-orbit.
 */
export class PointerLockMachine {
  locked = false;
  private wantLock = false;

  /** Toggle dari tombol HUD / tombol L. Sentuh = tidak berlaku. */
  toggle(isTouch: boolean): PointerLockAction {
    if (isTouch) return null;
    if (this.locked) {
      this.wantLock = false;
      return 'release';
    }
    this.wantLock = true;
    return 'request';
  }

  get wantsLock(): boolean {
    return this.wantLock;
  }

  /** Dipanggil dari event `pointerlockchange` browser. */
  onLockChange(locked: boolean): void {
    this.locked = locked;
    if (!locked) this.wantLock = false;
  }

  /** Dipanggil dari `pointerlockerror` / promise request yang ditolak. */
  onLockError(): void {
    this.locked = false;
    this.wantLock = false;
  }

  /**
   * Modal / HP / dialog / panel layani dibuka: lepas kunci supaya panel
   * bisa diklik. Tidak pernah mengunci lagi saat modal ditutup.
   */
  onModalOpen(): PointerLockAction {
    if (!this.locked) {
      this.wantLock = false;
      return null;
    }
    this.wantLock = false;
    return 'release';
  }
}
