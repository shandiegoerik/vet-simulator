// ── Kamera third-person (TPP): matematika murni, bisa diuji tanpa Three.js ──
//    Kamera mengorbit di belakang + di atas karakter, menghadap ke arah yang
//    sama dengan arah pandang pemain. yaw = arah kamera, pitch = ketinggian
//    orbit (0 = sejajar, + = dari atas melihat ke bawah).
export interface Vec2 { x: number; z: number }
export interface Vec3 { x: number; y: number; z: number }
export interface Box2D { minX: number; maxX: number; minZ: number; maxZ: number }

export const CAM_DISTANCE = 4.0;
export const CAM_TARGET_HEIGHT = 1.3;
export const CAM_PITCH_MIN = -0.15;
export const CAM_PITCH_MAX = 0.6;
export const CAM_PITCH_DEFAULT = 0.32;
export const CAM_MIN_HEIGHT = 0.4;
export const CAM_MAX_HEIGHT = 3.0;

export function clampPitch(p: number): number {
  return Math.max(CAM_PITCH_MIN, Math.min(CAM_PITCH_MAX, p));
}

/** Arah gerak relatif terhadap arah kamera. W = menjauhi kamera. */
export function moveDirection(yaw: number, keys: Set<string>): Vec2 {
  const fwd = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  let fx = 0;
  let fz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) { fx += fwd.x; fz += fwd.z; }
  if (keys.has('KeyS') || keys.has('ArrowDown')) { fx -= fwd.x; fz -= fwd.z; }
  if (keys.has('KeyA') || keys.has('ArrowLeft')) { fx -= right.x; fz -= right.z; }
  if (keys.has('KeyD') || keys.has('ArrowRight')) { fx += right.x; fz += right.z; }
  const len = Math.hypot(fx, fz);
  if (len < 0.001) return { x: 0, z: 0 };
  return { x: fx / len, z: fz / len };
}

/** Posisi kamera yang diinginkan (belum dijepit): di belakang karakter. */
export function desiredCameraPosition(target: Vec3, yaw: number, pitch: number, distance = CAM_DISTANCE): Vec3 {
  const cp = Math.cos(pitch);
  return {
    x: target.x + Math.sin(yaw) * distance * cp,
    y: target.y + Math.sin(pitch) * distance,
    z: target.z + Math.cos(yaw) * distance * cp,
  };
}

function pointFree(p: Vec3, boxes: Box2D[], bounds: Box2D, margin: number): boolean {
  if (p.x < bounds.minX + margin || p.x > bounds.maxX - margin) return false;
  if (p.z < bounds.minZ + margin || p.z > bounds.maxZ - margin) return false;
  if (p.y < CAM_MIN_HEIGHT || p.y > CAM_MAX_HEIGHT) return false;
  for (const b of boxes) {
    if (p.x > b.minX - margin && p.x < b.maxX + margin && p.z > b.minZ - margin && p.z < b.maxZ + margin) return false;
  }
  return true;
}

/**
 * Jepit kamera: bila posisi yang diinginkan menembus dinding/rak, tarik
 * kamera mendekati karakter sampai seluruh segmen target→kamera bebas.
 * Bila tidak ada titik bebas (karakter menempel dinding), kembalikan posisi
 * dekat karakter.
 */
export function clampCameraPosition(
  desired: Vec3,
  target: Vec3,
  boxes: Box2D[],
  bounds: Box2D,
  margin = 0.3,
): Vec3 {
  const dx = desired.x - target.x;
  const dy = desired.y - target.y;
  const dz = desired.z - target.z;
  // Seluruh segmen harus bebas — bukan hanya titik ujung — supaya kamera
  // tidak "melompati" rak yang berada di tengah jalan.
  const segmentFree = (t: number): boolean => {
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const s = (t * i) / steps;
      if (!pointFree({ x: target.x + dx * s, y: target.y + dy * s, z: target.z + dz * s }, boxes, bounds, margin)) return false;
    }
    return true;
  };
  for (let t = 1; t >= 0.2; t -= 0.05) {
    if (segmentFree(t)) {
      return { x: target.x + dx * t, y: target.y + dy * t, z: target.z + dz * t };
    }
  }
  // Darurat: tepat di atas-belakang karakter, masih di dalam ruangan.
  return {
    x: Math.max(bounds.minX + margin, Math.min(bounds.maxX - margin, target.x + dx * 0.15)),
    y: Math.max(CAM_MIN_HEIGHT, Math.min(CAM_MAX_HEIGHT, target.y + 0.6)),
    z: Math.max(bounds.minZ + margin, Math.min(bounds.maxZ - margin, target.z + dz * 0.15)),
  };
}

/** Putar sudut ke target lewat jalur terpendek, dibatasi maxStep radian. */
export function turnToward(current: number, target: number, maxStep: number): number {
  let d = target - current;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}
