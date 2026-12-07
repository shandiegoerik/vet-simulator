// ── Vet Simulator — shared types (plan §11.2) ─────────────────────────────

export type Phase = 'PREP' | 'OPEN' | 'CLOSING' | 'REPORT';
export type Quality = 'low' | 'medium' | 'high';
export type Stock = Record<string, number>;

export interface DayStats {
  revenue: number;
  cogs: number;
  operatingExpenses: number;
  purchasesOutflow: number;
  capitalOutflow: number;
  sales: number;
  missed: number;
  xpEarned: number;
  openingCash: number;
  restocks: number;
}

export interface LedgerEntry {
  id: string;
  day: number;
  label: string;
  amount: number; // + masuk, - keluar
  category: 'sale' | 'purchase' | 'expense' | 'upgrade' | 'mission' | 'other';
}

export type DeliveryStatus = 'pending' | 'ready' | 'received';
export interface Delivery {
  id: string;
  items: Stock;
  landedCost: number;
  remainingSec: number;
  status: DeliveryStatus;
}

export type CustomerStateName =
  | 'spawn'
  | 'enter'
  | 'queue'
  | 'request'
  | 'checkout'
  | 'leave'
  | 'abandoned';

export interface NpcSaveState {
  /** ID staf yang sudah direkrut (hanya kind=staff). */
  hired: string[];
  /** Hari terakhir gaji dibayar per staf (cegah tagih ganda). */
  staffPaidDay: Record<string, number>;
  /** Progres quest MVP per quest id (0..target). */
  quests: Record<string, number>;
  /** Quest yang hadiahnya sudah diklaim. */
  questClaimed: string[];
  /** Kedekatan pelanggan bernama (0–100), +5 per transaksi yang dilayani. */
  friendship: Record<string, number>;
  /** Flag sekali-pakai: penawaran Rini per hari, toast quest, dsb. */
  flags: Record<string, boolean | number>;
}

export function emptyNpcState(): NpcSaveState {
  return { hired: [], staffPaidDay: {}, quests: {}, questClaimed: [], friendship: {}, flags: {} };
}

export interface CustomerState {
  id: string;
  name: string;
  petName: string;
  petKind: 'kucing' | 'anjing';
  color: number; // shirt colour
  /** ID NPC bernama (wati/melly/...) — pelanggan generik tidak punya. */
  npcId?: string;
  state: CustomerStateName;
  order: Stock; // sku -> qty
  quote: Record<string, number>; // sku -> unit price snapshot at spawn
  patience: number; // seconds remaining (front of queue)
  patienceMax: number;
  waitPatience: number; // waiting (not front) patience
  progress: number; // 0..1 along waypoint path
  x: number;
  z: number;
  yaw: number;
  served: boolean;
  spawnedDay: number;
}

export interface MissionDef {
  id: string;
  title: string;
  target: number;
  xp: number;
  kind: 'sales' | 'restocks' | 'repeat';
}

import type { LayoutMap } from './systems/Layout';

export interface Settings {
  quality: Quality;
  volume: number; // 0..100
  sensitivity: number; // 0.5..2
  reducedMotion: boolean;
  /** Posisi tombol kustom (% viewport). Tidak ada = posisi CSS bawaan. */
  layout?: LayoutMap;
}

export interface SaveV1 {
  schemaVersion: 1;
  revision: number;
  savedAt: string;
  shopName: string;
  day: number;
  minute: number; // sim minute of day (480 = 08:00)
  phase: Phase;
  cash: number;
  xp: number;
  level: number;
  reputation: number;
  lifetime: { sales: number; grooming: number; clinic: number };
  inventory: {
    warehouse: Stock;
    shelf: Stock;
    carry: Stock;
    checkout: Stock;
    costBasis: Record<string, number>; // total landed cost held per sku
  };
  prices: Record<string, number>;
  upgrades: string[];
  deliveries: Delivery[];
  customers: CustomerState[];
  activeOrderId: string | null;
  /** Status NPC (staf, quest, kedekatan). Opsional agar save lama tetap valid. */
  npc?: NpcSaveState;
  dayStats: DayStats;
  ledger: LedgerEntry[];
  reportChargedDay: number | null;
  unpaidExpense: number;
  missionClaims: string[];
  emergencyStockDay: number | null;
  tutorial: { step: number; complete: boolean };
  rngState: number;
  player: { x: number; z: number; yaw: number; pitch: number };
  settings: Settings;
  simTimeSec: number; // accumulated active seconds today (drives spawn clock)
  missionProgress: Record<string, number>;
  closingTimer: number;
}

export type CommandResult =
  | { ok: true; message?: string; data?: unknown }
  | { ok: false; error: string; code: string };

export function emptyDayStats(openingCash: number): DayStats {
  return {
    revenue: 0,
    cogs: 0,
    operatingExpenses: 0,
    purchasesOutflow: 0,
    capitalOutflow: 0,
    sales: 0,
    missed: 0,
    xpEarned: 0,
    openingCash,
    restocks: 0,
  };
}
