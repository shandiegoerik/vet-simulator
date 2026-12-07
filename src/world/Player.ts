// ── Pemain third-person: WASD relatif kamera + orbit kamera + tabrakan ───
import { SHOP, type Collider } from './Scene';
import { clampPitch, moveDirection, turnToward, CAM_PITCH_DEFAULT } from './ThirdPersonCamera';

export class Player {
  x: number;
  z: number;
  /** yaw = arah kamera (dan arah pandang). pitch = ketinggian orbit kamera. */
  yaw: number;
  pitch: number;
  /** Arah hadap badan karakter (halus mengikuti arah gerak). */
  facing: number;
  walkPhase = 0;
  moving = false;
  readonly radius = 0.35;
  readonly speed = 2.5;
  keys = new Set<string>();

  // Spawn TPP: di tengah toko menghadap ke rak belakang (yaw -0,10 = kamera
  // sedikit mengarah ke dinding kanan) supaya toko langsung terlihat
  // keseluruhan dan label pintu Grooming/Klinik tidak kepotong tepi layar.
  // z 1,0 memberi jarak kamera penuh (~4 m) tanpa dijepit dinding selatan.
  constructor(x = 0, z = 1.0, yaw = -0.1, pitch = CAM_PITCH_DEFAULT) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.pitch = clampPitch(pitch);
    this.facing = yaw + Math.PI; // badan menghadap menjauhi kamera (ke arah jalan)
  }

  look(dx: number, dy: number, sensitivity: number): void {
    this.yaw -= dx * 0.0022 * sensitivity;
    // Seret mouse ke atas (dy negatif) → kamera naik, melihat toko dari atas.
    this.pitch = clampPitch(this.pitch - dy * 0.0022 * sensitivity);
  }

  /** Gerak relatif kamera dengan tabrakan: coba sumbu X lalu Z (geser). */
  move(dt: number, colliders: Collider[]): void {
    const dir = moveDirection(this.yaw, this.keys);
    if (Math.hypot(dir.x, dir.z) < 0.001) {
      this.moving = false;
      return;
    }
    this.moving = true;
    this.walkPhase += dt * 9;
    // Badan berputar halus ke arah gerak (bukan langsung lompat).
    this.facing = turnToward(this.facing, Math.atan2(dir.x, dir.z), dt * 10);
    const vx = dir.x * this.speed * dt;
    const vz = dir.z * this.speed * dt;
    const nx = this.x + vx;
    if (!this.hits(nx, this.z, colliders)) this.x = nx;
    const nz = this.z + vz;
    if (!this.hits(this.x, nz, colliders)) this.z = nz;
  }

  hits(x: number, z: number, colliders: Collider[]): boolean {
    const r = this.radius;
    if (x - r < SHOP.minX || x + r > SHOP.maxX || z - r < SHOP.minZ || z + r > SHOP.maxZ) return true;
    for (const c of colliders) {
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
    }
    return false;
  }

  /** Interactable terdekat dalam jangkauan & di depan arah kamera. */
  nearestInteractable<T extends { x: number; z: number }>(items: T[], maxDist = 2.2): T | null {
    let best: T | null = null;
    let bestD = maxDist;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    for (const it of items) {
      const dx = it.x - this.x;
      const dz = it.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d > bestD) continue;
      // Harus cukup di depan (dot > 0.2) kecuali sangat dekat
      const dot = d > 0.001 ? (dx * fx + dz * fz) / d : 1;
      if (d > 0.8 && dot < 0.2) continue;
      best = it;
      bestD = d;
    }
    return best;
  }
}
