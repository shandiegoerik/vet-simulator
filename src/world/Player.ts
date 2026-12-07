// ── Pemain first-person: WASD + mouse look + tabrakan AABB geser ──────────
import { SHOP, type Collider } from './Scene';

export class Player {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  readonly eye = 1.65;
  readonly radius = 0.35;
  readonly speed = 2.5;
  keys = new Set<string>();

  constructor(x = 0, z = 3.6, yaw = Math.PI, pitch = 0) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.pitch = pitch;
  }

  look(dx: number, dy: number, sensitivity: number): void {
    this.yaw -= dx * 0.0022 * sensitivity;
    this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - dy * 0.0022 * sensitivity));
  }

  /** Gerak dengan tabrakan: coba sumbu X lalu Z (geser di dinding). */
  move(dt: number, colliders: Collider[]): void {
    let fx = 0;
    let fz = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) { fx -= Math.sin(this.yaw); fz -= Math.cos(this.yaw); }
    if (k.has('KeyS') || k.has('ArrowDown')) { fx += Math.sin(this.yaw); fz += Math.cos(this.yaw); }
    if (k.has('KeyA') || k.has('ArrowLeft')) { fx -= Math.cos(this.yaw); fz += Math.sin(this.yaw); }
    if (k.has('KeyD') || k.has('ArrowRight')) { fx += Math.cos(this.yaw); fz -= Math.sin(this.yaw); }
    const len = Math.hypot(fx, fz);
    if (len < 0.001) return;
    const vx = (fx / len) * this.speed * dt;
    const vz = (fz / len) * this.speed * dt;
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

  /** Interactable terdekat dalam jangkauan & di depan pemain. */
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
