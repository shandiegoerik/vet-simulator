// ── Logika NPC murni (tanpa Three.js): anchor, antrean, rekrut, gaji ──────
import { NPC_BY_ID, WORLD_ANCHORS, roomLabel, type NpcDef } from '../data/npcs';
import { SHOP, type Collider } from '../world/Scene';

export const NPC_RADIUS = 0.28;
export const NPC_HEIGHT = 1.8;
export const MAX_VISIBLE_NPC = 5;

export interface ResolvedAnchor {
  x: number;
  z: number;
  yaw: number;
  /** true bila titik akhir digeser dari anchor usulan. */
  adjusted: boolean;
  reason?: string;
}

function pointFree(x: number, z: number, colliders: Collider[], margin = NPC_RADIUS): boolean {
  if (x - margin < SHOP.minX || x + margin > SHOP.maxX) return false;
  // z boleh sampai trotoar (maxZ 8) untuk anchor exterior seperti Budi.
  if (z - margin < SHOP.minZ || z + margin > 8) return false;
  for (const c of colliders) {
    if (x + margin > c.minX && x - margin < c.maxX && z + margin > c.minZ && z - margin < c.maxZ) return false;
  }
  return true;
}

/**
 * Selesaikan anchor ke posisi dunia yang valid: tidak di dalam collider
 * (dengan margin radius kapsul), tidak menutup pintu masuk (celah x -0,8..0,8
 * di z≈5 harus bebas), dan di dalam batas jalan. Bila titik usulan tidak
 * bebas, cari titik bebas terdekat dengan spiral (langkah 0,2 m, radius 1,6 m).
 */
export function resolveAnchor(
  anchorId: string,
  colliders: Collider[],
): ResolvedAnchor | null {
  const a = WORLD_ANCHORS[anchorId];
  if (!a) return null;
  const blocked = (x: number, z: number): boolean => {
    if (!pointFree(x, z, colliders)) return true;
    // Jangan berdiri di celah pintu (x -0,8..0,8, z 4,4..5,6).
    if (Math.abs(x) < 0.8 + NPC_RADIUS && z > 4.4 - NPC_RADIUS && z < 5.6 + NPC_RADIUS) return true;
    return false;
  };
  if (!blocked(a.x, a.z)) {
    return { x: a.x, z: a.z, yaw: a.yaw, adjusted: Boolean(a.adjustedFrom), reason: a.adjustedFrom?.reason };
  }
  for (let r = 0.2; r <= 1.6; r += 0.2) {
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2;
      const x = Math.round((a.x + Math.cos(ang) * r) * 100) / 100;
      const z = Math.round((a.z + Math.sin(ang) * r) * 100) / 100;
      if (!blocked(x, z)) {
        return { x, z, yaw: a.yaw, adjusted: true, reason: `Anchor ${anchorId} digeser ${r.toFixed(1)} m (titik usulan terhalang)` };
      }
    }
  }
  return null;
}

/** Slot antrean bebas pertama (false = kosong). Slot unik per pelanggan. */
export function assignQueueSlot(occupied: boolean[]): number {
  const i = occupied.indexOf(false);
  return i; // -1 bila penuh
}

export function releaseQueueSlot(occupied: boolean[], idx: number): boolean[] {
  if (idx < 0 || idx >= occupied.length) return occupied;
  const next = [...occupied];
  next[idx] = false;
  return next;
}

// ── Rekrutmen ─────────────────────────────────────────────────────────────

export interface HireCheck {
  ok: boolean;
  reason?: string;
}

/** Satu staf per stasiun (anchorId unik antar staf yang direkrut). */
export function canHire(
  def: NpcDef,
  level: number,
  hired: string[],
  upgrades: string[],
): HireCheck {
  if (def.kind !== 'staff' || !def.requiresHire) return { ok: false, reason: 'NPC ini tidak bisa direkrut.' };
  if (hired.includes(def.id)) return { ok: false, reason: `${def.name} sudah direkrut.` };
  if (level < def.unlockLevel) return { ok: false, reason: def.dialogue.locked || `Tersedia mulai level ${def.unlockLevel}.` };
  if (def.id === 'maya' && !hired.includes('hanun'))
    return { ok: false, reason: 'Butuh drh. Hanun direkrut dulu sebelum layanan klinik aktif.' };
  if (def.requiredRoom !== 'retail' && def.requiredRoom !== 'exterior') {
    return { ok: false, reason: `Butuh ruangan ${roomLabel(def.requiredRoom)} (belum dibangun — fase berikutnya).` };
  }
  void upgrades;
  const stationTaken = hired.some((id) => NPC_BY_ID.get(id)?.anchorId === def.anchorId);
  if (stationTaken) return { ok: false, reason: 'Stasiun ini sudah terisi staf lain.' };
  return { ok: true };
}

/** Staf yang sedang shift: direkrut + level cukup + jam 08.00–18.00. */
export function staffOnShift(hired: string[], level: number, minute: number, phase: string): string[] {
  if (phase !== 'OPEN' && phase !== 'CLOSING') return [];
  if (minute < 480 || minute >= 1080) return [];
  return hired.filter((id) => {
    const d = NPC_BY_ID.get(id);
    return d && level >= d.unlockLevel && (d.requiredRoom === 'retail' || d.requiredRoom === 'exterior');
  });
}

/** Gaji yang jatuh tempo hari ini (belum dibayar pada hari `day`). */
export function wagesDue(
  hired: string[],
  level: number,
  day: number,
  staffPaidDay: Record<string, number>,
): Array<{ id: string; wage: number }> {
  const out: Array<{ id: string; wage: number }> = [];
  for (const id of hired) {
    const d = NPC_BY_ID.get(id);
    if (!d || level < d.unlockLevel) continue;
    if ((staffPaidDay[id] ?? 0) === day) continue;
    if (d.dailyWage > 0) out.push({ id, wage: d.dailyWage });
  }
  return out;
}
