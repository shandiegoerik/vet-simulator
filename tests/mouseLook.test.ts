// ── Unit test mouse PC: klik-vs-drag, drag-orbit, pointer lock opt-in ─────
import { describe, it, expect } from 'vitest';
import {
  DRAG_THRESHOLD_PX, gestureKind, DragOrbit, PointerLockMachine,
} from '../src/input/mouseLook';

describe('gestureKind (ambang klik-vs-drag)', () => {
  it('gerak 0–5 px = klik (tidak memutar kamera)', () => {
    expect(gestureKind(0)).toBe('click');
    expect(gestureKind(3)).toBe('click');
    expect(gestureKind(DRAG_THRESHOLD_PX)).toBe('click');
  });
  it('gerak >5 px = drag', () => {
    expect(gestureKind(5.1)).toBe('drag');
    expect(gestureKind(200)).toBe('drag');
  });
  it('ambang drag = 5 px', () => {
    expect(DRAG_THRESHOLD_PX).toBe(5);
  });
});

describe('DragOrbit (drag-orbit mouse, jalur yang sama seperti drag sentuh)', () => {
  it('gerakan kecil tidak menghasilkan delta look sama sekali', () => {
    const d = new DragOrbit();
    d.begin(100, 100);
    expect(d.move(102, 101)).toBeNull();
    expect(d.move(105, 100)).toBeNull(); // tepat di ambang: masih klik
    expect(d.isDragging).toBe(false);
    expect(d.end(105, 100)).toBe('click');
  });
  it('melewati ambang → drag, delta look dari titik terakhir', () => {
    const d = new DragOrbit();
    d.begin(100, 100);
    expect(d.move(103, 100)).toBeNull();
    const first = d.move(120, 110);
    expect(first).not.toBeNull();
    expect(first!.dx).toBe(20); // dari titik awal (belum ada delta sebelumnya)
    expect(first!.dy).toBe(10);
    expect(d.isDragging).toBe(true);
    expect(d.move(130, 115)).toEqual({ dx: 10, dy: 5 });
    expect(d.end(130, 115)).toBe('drag');
  });
  it('klik polos (tanpa gerak) = click, bukan drag', () => {
    const d = new DragOrbit();
    d.begin(640, 360);
    expect(d.end(640, 360)).toBe('click');
  });
  it('gerak diagonal kecil (3,4) = 5 px tepat = masih klik', () => {
    const d = new DragOrbit();
    d.begin(0, 0);
    expect(d.move(3, 4)).toBeNull();
    expect(d.end(3, 4)).toBe('click');
  });
  it('end tanpa begin = null; begin baru setelah end bisa dipakai lagi', () => {
    const d = new DragOrbit();
    expect(d.end(0, 0)).toBeNull();
    d.begin(0, 0);
    expect(d.end(0, 0)).toBe('click');
    d.begin(0, 0);
    d.move(50, 0);
    expect(d.end(50, 0)).toBe('drag');
  });
  it('cancel membatalkan drag tanpa klasifikasi', () => {
    const d = new DragOrbit();
    d.begin(0, 0);
    d.move(50, 0);
    d.cancel();
    expect(d.active).toBe(false);
    expect(d.end(50, 0)).toBeNull();
  });
});

describe('PointerLockMachine (pointer lock opt-in, bukan default)', () => {
  it('default = bebas (tidak terkunci), toggle pertama = request', () => {
    const m = new PointerLockMachine();
    expect(m.locked).toBe(false);
    expect(m.toggle(false)).toBe('request');
  });
  it('toggle di perangkat sentuh = tidak berlaku', () => {
    const m = new PointerLockMachine();
    expect(m.toggle(true)).toBeNull();
    expect(m.locked).toBe(false);
  });
  it('lock lalu toggle lagi = release; lockchange mengembalikan ke bebas', () => {
    const m = new PointerLockMachine();
    m.toggle(false);
    m.onLockChange(true);
    expect(m.locked).toBe(true);
    expect(m.toggle(false)).toBe('release');
    m.onLockChange(false);
    expect(m.locked).toBe(false);
    expect(m.wantsLock).toBe(false);
  });
  it('lepas kunci (Esc browser) TIDAK mengunci lagi dan tidak minta pause', () => {
    const m = new PointerLockMachine();
    m.toggle(false);
    m.onLockChange(true);
    m.onLockChange(false); // Esc browser → pointerlockchange
    expect(m.locked).toBe(false);
    expect(m.wantsLock).toBe(false);
    // Toggle berikutnya = request baru, bukan "lanjutkan lock lama"
    expect(m.toggle(false)).toBe('request');
  });
  it('gagal request (pointerlockerror / promise ditolak) = kembali bebas, tanpa throw', () => {
    const m = new PointerLockMachine();
    m.toggle(false);
    m.onLockError();
    expect(m.locked).toBe(false);
    expect(m.wantsLock).toBe(false);
    expect(() => m.toggle(false)).not.toThrow();
  });
  it('modal dibuka saat terkunci = release; modal dibuka saat bebas = null', () => {
    const m = new PointerLockMachine();
    expect(m.onModalOpen()).toBeNull();
    m.toggle(false);
    m.onLockChange(true);
    expect(m.onModalOpen()).toBe('release');
    expect(m.wantsLock).toBe(false);
  });
  it('setelah modal dibuka, tidak ada re-lock otomatis (wantsLock false)', () => {
    const m = new PointerLockMachine();
    m.toggle(false);
    m.onLockChange(true);
    m.onModalOpen();
    m.onLockChange(false);
    expect(m.wantsLock).toBe(false);
    expect(m.locked).toBe(false);
  });
});
