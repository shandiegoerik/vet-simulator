// ── Progresi level (plan §4) ─────────────────────────────────────────────

export interface LevelDef {
  level: number;
  name: string;
  xp: number;
  sales: number;
  rep: number;
}

export const LEVELS: LevelDef[] = [
  { level: 1, name: 'Pet Shop Pemula', xp: 0, sales: 0, rep: 0 },
  { level: 2, name: 'Pet Shop Berkembang', xp: 120, sales: 15, rep: 55 },
  { level: 3, name: 'Basic Grooming', xp: 350, sales: 40, rep: 60 },
  { level: 4, name: 'Pet Care Center', xp: 700, sales: 40, rep: 65 },
  { level: 5, name: 'Mini Vet Clinic', xp: 1200, sales: 40, rep: 70 },
  { level: 6, name: 'Veterinary Clinic', xp: 2000, sales: 40, rep: 75 },
  { level: 7, name: 'Advanced Vet Clinic', xp: 3200, sales: 40, rep: 80 },
  { level: 8, name: 'Animal Hospital', xp: 4800, sales: 40, rep: 85 },
  { level: 9, name: 'Pet Wellness Center', xp: 6500, sales: 40, rep: 88 },
  { level: 10, name: 'Pet Care Empire', xp: 9000, sales: 40, rep: 92 },
];

export interface UpgradeDef {
  id: string;
  name: string;
  cost: number;
  levelRequired: number;
  description: string;
  implemented: boolean; // false = ruangan masa depan, hanya tampil terkunci
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'extra_shelf',
    name: 'Rak tambahan + 6 SKU baru',
    cost: 200000,
    levelRequired: 2,
    description: 'Rak baru di toko + katalog shampoo, mangkuk, tali tuntun, kalung, sikat, dan carrier.',
    implemented: true,
  },
  {
    id: 'grooming_room',
    name: 'Ruang Grooming',
    cost: 450000,
    levelRequired: 3,
    description: 'Ruang grooming + perlengkapan. (Fase 3 — belum tersedia di MVP ini.)',
    implemented: false,
  },
  {
    id: 'daycare',
    name: 'Daycare + Stasiun Asisten',
    cost: 700000,
    levelRequired: 4,
    description: 'Penitipan hewan harian. (Fase 3 — belum tersedia di MVP ini.)',
    implemented: false,
  },
  {
    id: 'clinic_room',
    name: 'Ruang Konsultasi Vet',
    cost: 1500000,
    levelRequired: 5,
    description: 'Klinik mini + rekrut dokter hewan fiksi. (Fase 4 — belum tersedia di MVP ini.)',
    implemented: false,
  },
  {
    id: 'exam_room',
    name: 'Ruang Periksa',
    cost: 1800000,
    levelRequired: 6,
    description: 'Ruang periksa klinik. (Fase 4 — belum tersedia di MVP ini.)',
    implemented: false,
  },
  {
    id: 'hospital_wing',
    name: 'Sayap Rumah Sakit Hewan',
    cost: 4000000,
    levelRequired: 8,
    description: 'Sayap rumah sakit hewan. (Fase 5 — belum tersedia di MVP ini.)',
    implemented: false,
  },
];

export function levelDef(level: number): LevelDef {
  return LEVELS[Math.min(Math.max(level, 1), LEVELS.length) - 1];
}

export function nextLevelDef(level: number): LevelDef | null {
  return level < LEVELS.length ? LEVELS[level] : null;
}

/** Level tertinggi yang syaratnya terpenuhi (semua syarat AND). */
export function computeLevel(xp: number, lifetimeSales: number, reputation: number): number {
  let lvl = 1;
  for (const def of LEVELS) {
    if (xp >= def.xp && lifetimeSales >= def.sales && reputation >= def.rep) lvl = def.level;
  }
  return lvl;
}
