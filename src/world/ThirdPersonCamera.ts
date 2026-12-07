// ── Kamera third-person (TPP): matematika murni, bisa diuji tanpa Three.js ──
//    Kamera mengorbit di belakang + di atas karakter, menghadap ke arah yang
//    sama dengan arah pandang pemain. yaw = arah kamera, pitch = ketinggian
//    orbit (0 = sejajar, + = dari atas melihat ke bawah).
export interface Vec2 { x: number; z: number }
export interface Vec3 { x: number; y: number; z: number }
/**
 * Halangan 2D untuk kamera. `top` = tinggi atas halangan (meter); segmen
 * kamera yang lewat DI ATAS top tidak terhalang (mis. kamera y 2,5 di atas
 * rak setinggi 2,0). Tanpa `top`, halangan dianggap setinggi langit-langit.
 */
export interface Box2D { minX: number; maxX: number; minZ: number; maxZ: number; top?: number }

export const CAM_DISTANCE = 4.0;
export const CAM_TARGET_HEIGHT = 1.3;
export const CAM_PITCH_MIN = -0.15;
export const CAM_PITCH_MAX = 0.6;
export const CAM_PITCH_DEFAULT = 0.32;
export const CAM_MIN_HEIGHT = 0.4;
export const CAM_MAX_HEIGHT = 3.0;
/**
 * Jarak minimum kamera ke karakter. Tanpa ini, saat pemain menempel dinding
 * kamera darurat jatuh ke ~0,7 m dan topi/kepala karakter memenuhi layar
 * (glitch yang dilaporkan Erik: "pas liat tembok" layar jadi kepala raksasa).
 */
export const CAM_MIN_DISTANCE = 1.6;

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
    // Lewat di atas halangan tidak terhalang (kamera boleh mengintip dari atas rak).
    if (p.y > (b.top ?? Infinity) + 0.05) continue;
    if (p.x > b.minX - margin && p.x < b.maxX + margin && p.z > b.minZ - margin && p.z < b.maxZ + margin) return false;
  }
  return true;
}

/** Seluruh segmen a→b harus bebas (bukan hanya titik ujung). */
function segmentFree(a: Vec3, b: Vec3, boxes: Box2D[], bounds: Box2D, margin: number): boolean {
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    const s = i / steps;
    if (
      !pointFree(
        { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s, z: a.z + (b.z - a.z) * s },
        boxes,
        bounds,
        margin,
      )
    ) {
      return false;
    }
  }
  return true;
}

function clampToRoom(p: Vec3, bounds: Box2D, margin: number): Vec3 {
  return {
    x: Math.max(bounds.minX + margin, Math.min(bounds.maxX - margin, p.x)),
    y: Math.max(CAM_MIN_HEIGHT, Math.min(CAM_MAX_HEIGHT, p.y)),
    z: Math.max(bounds.minZ + margin, Math.min(bounds.maxZ - margin, p.z)),
  };
}

/**
 * Cari posisi kamera: coba boom penuh dulu, lalu alternatif yang tetap
 * menjaga jarak minimum ke karakter — naikkan pitch (lihat dari atas),
 * ayun yaw ke samping, dan terakhir posisi tinggi di atas-belakang karakter.
 * TIDAK PERNAH mengembalikan kamera lebih dekat dari CAM_MIN_DISTANCE:
 * itulah yang dulu membuat kepala karakter memenuhi layar saat pemain
 * menempel dinding.
 */
export function resolveCameraPosition(
  target: Vec3,
  yaw: number,
  pitch: number,
  boxes: Box2D[],
  bounds: Box2D,
  margin = 0.3,
): Vec3 {
  const candidates: Vec3[] = [desiredCameraPosition(target, yaw, pitch)];
  // Naik: pitch lebih tinggi + boom lebih pendek (melihat dari atas).
  for (const [dp, d] of [
    [0.25, 3.2],
    [0.45, 2.6],
  ] as const) {
    candidates.push(desiredCameraPosition(target, yaw, Math.min(CAM_PITCH_MAX, pitch + dp), d));
  }
  // Ayun ke samping: boom miring kiri/kanan, tetap di belakang-ish.
  // Ayunan 90° (±π/2) dicoba DULU: saat pemain menempel dinding, boom
  // ke samping masih muat di ruangan dan memberi pandangan profil
  // (toko tetap terlihat), sementara boom lurus/ diagonal mentok dinding.
  for (const dyaw of [Math.PI / 2, -Math.PI / 2]) {
    candidates.push(desiredCameraPosition(target, yaw + dyaw, Math.min(CAM_PITCH_MAX, pitch + 0.15), 2.6));
  }
  for (const dyaw of [0.6, -0.6, 1.2, -1.2]) {
    candidates.push(desiredCameraPosition(target, yaw + dyaw, Math.min(CAM_PITCH_MAX, pitch + 0.15), 2.6));
  }
  // Darurat: tinggi di atas-belakang karakter, melihat ke bawah.
  // y 2,95 memberi jarak ≥1,6 m dari target (1,3) walau offset horizontal
  // dijepit dinding sampai ~0.
  candidates.push(
    clampToRoom(
      { x: target.x + Math.sin(yaw) * 0.8, y: 2.95, z: target.z + Math.cos(yaw) * 0.8 },
      bounds,
      margin,
    ),
  );
  for (const c of candidates) {
    const clamped = clampToRoom(c, bounds, margin);
    const dist = Math.hypot(clamped.x - target.x, clamped.y - target.y, clamped.z - target.z);
    if (dist < CAM_MIN_DISTANCE) continue;
    if (segmentFree(target, clamped, boxes, bounds, margin)) return clamped;
  }
  // Terakhir: posisi darurat (sudah dijepit ruangan; segmennya pendek dan
  // vertikal sehingga praktis selalu bebas).
  const last = candidates[candidates.length - 1];
  return clampToRoom(last, bounds, margin);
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
  // Turunkan yaw/pitch dari vektor target→desired lalu selesaikan lewat
  // resolveCameraPosition (yang menjaga jarak minimum + mencoba alternatif).
  const dx = desired.x - target.x;
  const dy = desired.y - target.y;
  const dz = desired.z - target.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.001) return resolveCameraPosition(target, 0, CAM_PITCH_DEFAULT, boxes, bounds, margin);
  const yaw = Math.atan2(dx, dz);
  const pitch = clampPitch(Math.asin(Math.max(-1, Math.min(1, dy / dist))));
  return resolveCameraPosition(target, yaw, pitch, boxes, bounds, margin);
}

/** Putar sudut ke target lewat jalur terpendek, dibatasi maxStep radian. */
export function turnToward(current: number, target: number, maxStep: number): number {
  let d = target - current;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}
