// ── Unit test kamera third-person & gerak relatif kamera ───────────────────
import { describe, it, expect } from 'vitest';
import {
  moveDirection, desiredCameraPosition, clampCameraPosition, turnToward,
  clampPitch, CAM_DISTANCE, CAM_PITCH_MIN, CAM_PITCH_MAX,
} from '../src/world/ThirdPersonCamera';
import { Player } from '../src/world/Player';

const BOUNDS = { minX: -4, maxX: 4, minZ: -5, maxZ: 5 };

describe('moveDirection (relatif kamera)', () => {
  it('W dengan yaw 0 berjalan ke -z (menjauhi kamera)', () => {
    const d = moveDirection(0, new Set(['KeyW']));
    expect(d.x).toBeCloseTo(0);
    expect(d.z).toBeCloseTo(-1);
  });
  it('W dengan yaw π berjalan ke +z', () => {
    const d = moveDirection(Math.PI, new Set(['KeyW']));
    expect(d.z).toBeCloseTo(1);
  });
  it('W dengan yaw π/2 berjalan ke -x', () => {
    const d = moveDirection(Math.PI / 2, new Set(['KeyW']));
    expect(d.x).toBeCloseTo(-1);
    expect(d.z).toBeCloseTo(0);
  });
  it('D dengan yaw 0 berjalan ke +x', () => {
    const d = moveDirection(0, new Set(['KeyD']));
    expect(d.x).toBeCloseTo(1);
    expect(d.z).toBeCloseTo(0);
  });
  it('diagonal dinormalisasi (panjang 1)', () => {
    const d = moveDirection(0, new Set(['KeyW', 'KeyD']));
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
  });
  it('tanpa tombol = diam', () => {
    expect(moveDirection(0, new Set())).toEqual({ x: 0, z: 0 });
  });
});

describe('kamera TPP', () => {
  it('posisi yang diinginkan berjarak ~4 m di belakang karakter', () => {
    const t = { x: 0, y: 1.3, z: 0 };
    const cam = desiredCameraPosition(t, 0, 0.32);
    expect(Math.hypot(cam.x - t.x, cam.y - t.y, cam.z - t.z)).toBeCloseTo(CAM_DISTANCE, 5);
    expect(cam.z).toBeGreaterThan(t.z); // di belakang (yaw 0 → kamera di +z)
    expect(cam.y).toBeGreaterThan(t.y); // di atas karakter
  });
  it('pitch dijepit ke rentang orbit', () => {
    expect(clampPitch(5)).toBe(CAM_PITCH_MAX);
    expect(clampPitch(-5)).toBe(CAM_PITCH_MIN);
    expect(clampPitch(0.3)).toBe(0.3);
  });
  it('kamera di luar dinding ditarik ke dalam ruangan', () => {
    const t = { x: 0, y: 1.3, z: 4.6 }; // pemain dekat pintu selatan
    const desired = desiredCameraPosition(t, 0, 0.32); // kamera makin ke selatan
    expect(desired.z).toBeGreaterThan(5);
    const clamped = clampCameraPosition(desired, t, [], BOUNDS);
    expect(clamped.z).toBeLessThanOrEqual(5 - 0.3);
    expect(clamped.x).toBeGreaterThanOrEqual(-4 + 0.3);
  });
  it('rak di antara kamera dan pemain memperpendek jarak kamera', () => {
    const t = { x: 0, y: 1.3, z: 0 };
    const desired = desiredCameraPosition(t, 0, 0.1);
    const shelf: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
      { minX: -1.3, maxX: 1.3, minZ: 2.6, maxZ: 3.4 }, // rak tepat di jalur kamera
    ];
    const clamped = clampCameraPosition(desired, t, shelf, BOUNDS);
    const full = Math.hypot(desired.x - t.x, desired.z - t.z);
    const got = Math.hypot(clamped.x - t.x, clamped.z - t.z);
    expect(got).toBeLessThan(full);
  });
  it('tanpa halangan, posisi kamera tidak berubah', () => {
    const t = { x: 0, y: 1.3, z: 0 };
    const desired = desiredCameraPosition(t, Math.PI, 0.32);
    const clamped = clampCameraPosition(desired, t, [], BOUNDS);
    expect(clamped.x).toBeCloseTo(desired.x);
    expect(clamped.z).toBeCloseTo(desired.z);
  });
});

describe('resolveCameraPosition (anti-glitch dinding)', () => {
  it('pemain menempel dinding: kamera tidak jatuh ke kepala pemain (jarak ≥ 1,6 m)', () => {
    for (const [x, z, yaw] of [
      [0, -4.4, Math.PI], // punggung ke dinding belakang
      [0, 4.4, 0], // punggung ke pintu selatan
      [3.4, 0, Math.PI / 2], // punggung ke dinding kanan
      [-3.4, 0, -Math.PI / 2], // punggung ke dinding kiri
      [-3.4, -4.4, Math.PI * 0.75], // sudut toko
    ] as const) {
      const t = { x, y: 1.3, z };
      const cam = clampCameraPosition(desiredCameraPosition(t, yaw, 0.32), t, [], BOUNDS);
      const dist = Math.hypot(cam.x - t.x, cam.y - t.y, cam.z - t.z);
      expect(dist).toBeGreaterThanOrEqual(1.6);
      expect(cam.x).toBeGreaterThanOrEqual(BOUNDS.minX + 0.3);
      expect(cam.x).toBeLessThanOrEqual(BOUNDS.maxX - 0.3);
      expect(cam.z).toBeGreaterThanOrEqual(BOUNDS.minZ + 0.3);
      expect(cam.z).toBeLessThanOrEqual(BOUNDS.maxZ - 0.3);
      expect(cam.y).toBeLessThanOrEqual(3.0);
    }
  });
  it('pemain di luar (ambil pengiriman): kamera tidak menembus dinding depan', () => {
    const outside = { minX: -4, maxX: 4, minZ: -5, maxZ: 8 };
    const wallBoxes = [
      { minX: -4, maxX: -0.8, minZ: 5.0, maxZ: 5.2, top: 3.2 },
      { minX: 0.8, maxX: 4, minZ: 5.0, maxZ: 5.2, top: 3.2 },
    ];
    const t = { x: 1.6, y: 1.3, z: 6.2 }; // di trotoar, ambil pengiriman
    const cam = clampCameraPosition(desiredCameraPosition(t, 0, 0.32), t, wallBoxes, outside);
    const dist = Math.hypot(cam.x - t.x, cam.y - t.y, cam.z - t.z);
    expect(dist).toBeGreaterThanOrEqual(1.6);
    // Kamera di luar tembok (z > 5,2) atau di dalam toko — tidak di DALAM tembok
    const inWall =
      cam.z > 5.0 - 0.3 && cam.z < 5.2 + 0.3 && cam.y < 3.2 && (cam.x < -0.8 + 0.3 || cam.x > 0.8 - 0.3);
    expect(inWall).toBe(false);
  });
  it('kamera di atas rak tidak ditarik masuk (halangan punya tinggi)', () => {
    const t = { x: 0, y: 1.3, z: 0 };
    const shelf = [{ minX: -1.3, maxX: 1.3, minZ: 2.6, maxZ: 3.4, top: 2.0 }];
    // Pitch tinggi → kamera y ~2,5, di atas rak 2,0: boom penuh dipertahankan
    const desired = desiredCameraPosition(t, 0, 0.5);
    expect(desired.y).toBeGreaterThan(2.0);
    const clamped = clampCameraPosition(desired, t, shelf, BOUNDS);
    expect(Math.hypot(clamped.x - t.x, clamped.z - t.z)).toBeCloseTo(
      Math.hypot(desired.x - t.x, desired.z - t.z),
      5,
    );
  });
  it('rak setinggi langit (tanpa top) tetap memendekkan boom', () => {
    const t = { x: 0, y: 1.3, z: 0 };
    const shelf = [{ minX: -1.3, maxX: 1.3, minZ: 2.6, maxZ: 3.4 }];
    const desired = desiredCameraPosition(t, 0, 0.1);
    const clamped = clampCameraPosition(desired, t, shelf, BOUNDS);
    expect(Math.hypot(clamped.x - t.x, clamped.z - t.z)).toBeLessThan(
      Math.hypot(desired.x - t.x, desired.z - t.z),
    );
  });
});

describe('turnToward (putar badan lewat jalur terpendek)', () => {
  it('memilih putaran pendek melewati ±π', () => {
    const next = turnToward(3.1, -3.1, 0.5);
    expect(next).toBeGreaterThan(3.1); // lewat +π, bukan memutar jauh ke bawah
  });
  it('tidak melampaui target', () => {
    expect(turnToward(0, 0.2, 0.5)).toBeCloseTo(0.2);
  });
});

describe('Player TPP', () => {
  it('W bergerak relatif kamera dan badan menghadap arah gerak', () => {
    const p = new Player(0, 0, 0);
    p.keys = new Set(['KeyW']);
    p.move(0.5, []);
    expect(p.z).toBeLessThan(0);
    expect(p.facing).toBeCloseTo(Math.PI, 1); // menghadap -z
    expect(p.moving).toBe(true);
  });
  it('W dengan yaw π/2 bergerak ke -x', () => {
    const p = new Player(0, 0, Math.PI / 2);
    p.keys = new Set(['KeyW']);
    p.move(0.5, []);
    expect(p.x).toBeLessThan(0);
  });
  it('pitch orbit dijepit saat look ekstrem', () => {
    const p = new Player();
    p.look(0, -10000, 1);
    expect(p.pitch).toBe(CAM_PITCH_MAX);
    p.look(0, 10000, 1);
    expect(p.pitch).toBe(CAM_PITCH_MIN);
  });
  it('spawn default: agak ke utara + yaw sedikit ke kanan supaya label pintu kanan tidak kepotong', () => {
    const p = new Player();
    expect(p.z).toBeCloseTo(1.0);
    expect(p.yaw).toBeCloseTo(-0.1);
  });
  it('diam bila tidak ada tombol', () => {
    const p = new Player(0, 0, 0);
    p.move(0.5, []);
    expect(p.moving).toBe(false);
    expect(p.x).toBe(0);
  });
});
