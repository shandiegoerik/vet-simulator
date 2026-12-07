// ── Pelanggan & misi (plan §5, §8) ────────────────────────────────────────

import type { MissionDef } from '../types';

export interface NpcDef {
  name: string;
  petName: string;
  petKind: 'kucing' | 'anjing';
  color: number;
}

export const NPC_POOL: NpcDef[] = [
  { name: 'Rina', petName: 'Mochi', petKind: 'kucing', color: 0xd4a074 },
  { name: 'Bimo', petName: 'Bruno', petKind: 'anjing', color: 0x7fa8c9 },
  { name: 'Sari', petName: 'Luna', petKind: 'kucing', color: 0xc98b7b },
  { name: 'Andi', petName: 'Max', petKind: 'anjing', color: 0x97b199 },
  { name: 'Dewi', petName: 'Kiki', petKind: 'kucing', color: 0xd7c084 },
  { name: 'Rudi', petName: 'Rocky', petKind: 'anjing', color: 0x8baaa4 },
  { name: 'Mira', petName: 'Milo', petKind: 'kucing', color: 0xcc8b76 },
  { name: 'Agus', petName: 'Bella', petKind: 'anjing', color: 0xaab7cb },
];

/** Misi harian berputar berdasarkan nomor hari (deterministik). */
export const MISSION_POOL: MissionDef[] = [
  { id: 'sales_3', title: 'Layani 3 pelanggan', target: 3, xp: 40, kind: 'sales' },
  { id: 'sales_5', title: 'Layani 5 pelanggan', target: 5, xp: 60, kind: 'sales' },
  { id: 'restock_2', title: 'Isi ulang rak 2 kali', target: 2, xp: 25, kind: 'restocks' },
  { id: 'restock_3', title: 'Isi ulang rak 3 kali', target: 3, xp: 35, kind: 'restocks' },
  { id: 'repeat_1', title: 'Layani 1 pelanggan puas', target: 1, xp: 30, kind: 'repeat' },
];

export function missionsForDay(day: number): MissionDef[] {
  const a = MISSION_POOL[(day - 1) % MISSION_POOL.length];
  const b = MISSION_POOL[(day + 1) % MISSION_POOL.length];
  return a.id === b.id ? [a, MISSION_POOL[(day + 2) % MISSION_POOL.length]] : [a, b];
}

/** RNG mulberry32 — deterministik & bisa di-serialisasi via rngState. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function dayName(day: number): string {
  // Hari 1 = Senin
  return DAY_NAMES[day % 7];
}

export function fmtRp(n: number): string {
  const v = Math.round(n);
  return 'Rp ' + v.toLocaleString('id-ID');
}

export function fmtClock(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = Math.floor(minute % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
