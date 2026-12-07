// ── Save / load: localStorage + validasi skema (plan §11.2) ───────────────
import type { SaveV1 } from '../types';
import { PRODUCT_MAP } from '../data/products';

export const SAVE_KEY = 'vet-simulator.save.v1';
export const BACKUP_KEY = 'vet-simulator.save.v1.backup';
export const SCHEMA_VERSION = 1;

const SKU_SET = new Set(Object.keys(PRODUCT_MAP));
const PHASES = new Set(['PREP', 'OPEN', 'CLOSING', 'REPORT']);
const CUSTOMER_STATES = new Set([
  'spawn', 'enter', 'queue', 'request', 'checkout', 'leave', 'abandoned',
]);

function isStock(v: unknown, max = 9999): v is Record<string, number> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  return Object.entries(v).every(
    ([k, n]) => SKU_SET.has(k) && Number.isInteger(n) && n >= 0 && n <= max,
  );
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Validasi ketat: tolak skema masa depan, SKU tak dikenal, nilai di luar batas. */
export function validateSave(data: unknown): { ok: true; save: SaveV1 } | { ok: false; error: string } {
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'Data bukan objek' };
  const d = data as Record<string, unknown>;
  if (d.schemaVersion !== 1) {
    return { ok: false, error: `Versi skema tidak didukung: ${String(d.schemaVersion)}` };
  }
  const num = (k: string, min = -1e12, max = 1e12): boolean =>
    isFiniteNum(d[k]) && (d[k] as number) >= min && (d[k] as number) <= max;
  if (!num('revision', 0) || !num('day', 1, 9999) || !num('minute', 0, 1439))
    return { ok: false, error: 'Angka hari/menit tidak valid' };
  if (!num('cash', 0) || !num('xp', 0) || !num('level', 1, 10) || !num('reputation', 0, 100))
    return { ok: false, error: 'Angka ekonomi tidak valid' };
  if (typeof d.shopName !== 'string' || d.shopName.length === 0 || d.shopName.length > 40)
    return { ok: false, error: 'Nama toko tidak valid' };
  if (typeof d.phase !== 'string' || !PHASES.has(d.phase))
    return { ok: false, error: 'Fase tidak valid' };
  const inv = d.inventory as Record<string, unknown> | undefined;
  if (!inv || !isStock(inv.warehouse) || !isStock(inv.shelf) || !isStock(inv.carry) || !isStock(inv.checkout) || !isStock(inv.costBasis, 1000000000))
    return { ok: false, error: 'Inventaris tidak valid' };
  // Harga: integer wajar per SKU (bukan batas stok 9999)
  if (typeof d.prices !== 'object' || d.prices === null || Array.isArray(d.prices))
    return { ok: false, error: 'Harga tidak valid' };
  for (const [sku, price] of Object.entries(d.prices as Record<string, unknown>)) {
    if (!SKU_SET.has(sku) || !Number.isInteger(price) || (price as number) < 0 || (price as number) > 1000000)
      return { ok: false, error: 'Harga tidak valid' };
  }
  // Harga harus dalam batas 80%-200% modal referensi
  for (const [sku, price] of Object.entries(d.prices as Record<string, number>)) {
    const p = PRODUCT_MAP[sku];
    if (price < Math.floor(p.cost * 0.8) || price > Math.floor(p.cost * 2))
      return { ok: false, error: `Harga ${sku} di luar batas` };
  }
  if (!Array.isArray(d.upgrades) || !d.upgrades.every((u) => typeof u === 'string'))
    return { ok: false, error: 'Upgrade tidak valid' };
  if (!Array.isArray(d.deliveries)) return { ok: false, error: 'Pengiriman tidak valid' };
  for (const del of d.deliveries as Record<string, unknown>[]) {
    if (!isStock(del.items)) return { ok: false, error: 'Item pengiriman tidak valid' };
    if (typeof del.id !== 'string' || !isFiniteNum(del.remainingSec) || (del.remainingSec as number) < 0)
      return { ok: false, error: 'Pengiriman tidak valid' };
    if (del.status !== 'pending' && del.status !== 'ready' && del.status !== 'received')
      return { ok: false, error: 'Status pengiriman tidak valid' };
  }
  if (!Array.isArray(d.customers)) return { ok: false, error: 'Pelanggan tidak valid' };
  const ids = new Set<string>();
  for (const c of d.customers as Record<string, unknown>[]) {
    if (typeof c.id !== 'string' || ids.has(c.id)) return { ok: false, error: 'ID pelanggan duplikat' };
    ids.add(c.id);
    if (!CUSTOMER_STATES.has(c.state as string) || !isStock(c.order) || !isStock(c.quote))
      return { ok: false, error: 'State pelanggan tidak valid' };
    // npcId pelanggan bernama: bila ada harus string; ID asing dibuang saat load.
    if (c.npcId !== undefined && typeof c.npcId !== 'string')
      return { ok: false, error: 'ID NPC pelanggan tidak valid' };
  }
  // Status NPC: opsional (save lama tidak punya). Bila ada harus objek
  // dengan tipe yang benar; nilai asing dibersihkan saat load, bukan di sini.
  if (d.npc !== undefined) {
    const n = d.npc as Record<string, unknown>;
    if (typeof n !== 'object' || n === null || Array.isArray(n))
      return { ok: false, error: 'Status NPC tidak valid' };
    if (!Array.isArray(n.hired) || !n.hired.every((x) => typeof x === 'string'))
      return { ok: false, error: 'Staf direkrut tidak valid' };
    if (!Array.isArray(n.questClaimed) || !n.questClaimed.every((x) => typeof x === 'string'))
      return { ok: false, error: 'Quest diklaim tidak valid' };
    for (const k of ['staffPaidDay', 'quests', 'friendship', 'flags'] as const) {
      const v = n[k];
      if (v !== undefined && (typeof v !== 'object' || v === null || Array.isArray(v)))
        return { ok: false, error: `Status NPC (${k}) tidak valid` };
    }
  }
  if (!Array.isArray(d.ledger)) return { ok: false, error: 'Buku kas tidak valid' };
  if (typeof d.settings !== 'object' || d.settings === null)
    return { ok: false, error: 'Pengaturan tidak valid' };
  const s = d.settings as Record<string, unknown>;
  if (!['low', 'medium', 'high'].includes(s.quality as string))
    return { ok: false, error: 'Kualitas tidak valid' };
  // Layout tombol: opsional (save lama tidak punya). Bila ada harus objek;
  // nilai per-kontrol dibersihkan (clamp/buang id asing) saat load, bukan
  // di sini — supaya save dengan layout rusak tetap bisa dibuka.
  if (s.layout !== undefined && (typeof s.layout !== 'object' || s.layout === null || Array.isArray(s.layout)))
    return { ok: false, error: 'Layout tombol tidak valid' };
  return { ok: true, save: data as SaveV1 };
}

export function parseSaveJson(text: string): { ok: true; save: SaveV1 } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File bukan JSON yang valid' };
  }
  return validateSave(data);
}

export interface SaveStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Tulis save baru; backup lama dipertahankan. Gagal halus bila storage penuh. */
export function writeSave(store: SaveStore, save: SaveV1): { ok: boolean; error?: string } {
  try {
    const prev = store.getItem(SAVE_KEY);
    const text = JSON.stringify(save);
    if (prev) {
      try {
        store.setItem(BACKUP_KEY, prev);
      } catch {
        /* backup opsional */
      }
    }
    store.setItem(SAVE_KEY, text);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Gagal menyimpan' };
  }
}

export function readSave(store: SaveStore): { ok: true; save: SaveV1 } | { ok: false; error: string } {
  const raw = store.getItem(SAVE_KEY);
  if (!raw) return { ok: false, error: 'Tidak ada save' };
  const parsed = parseSaveJson(raw);
  if (parsed.ok) return parsed;
  // Coba backup
  const backup = store.getItem(BACKUP_KEY);
  if (backup) {
    const b = parseSaveJson(backup);
    if (b.ok) return { ok: true, save: b.save };
  }
  return { ok: false, error: parsed.error };
}
