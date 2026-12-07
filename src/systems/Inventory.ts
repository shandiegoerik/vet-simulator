// ── Inventaris: transfer stok antar bucket, konservasi unit ───────────────
import type { Stock } from '../types';
import { CARRY_CAPACITY, SHELF_CAPACITY, WAREHOUSE_CAPACITY } from '../data/products';

export function stockTotal(s: Stock): number {
  return Object.values(s).reduce((a, b) => a + b, 0);
}

export function stockOf(s: Stock, sku: string): number {
  return s[sku] ?? 0;
}

/** Pindahkan qty unit sku dari `from` ke `to`. Gagal tanpa mutasi bila tidak cukup. */
export function transfer(from: Stock, to: Stock, sku: string, qty: number): boolean {
  if (!Number.isInteger(qty) || qty <= 0) return false;
  if ((from[sku] ?? 0) < qty) return false;
  from[sku] = (from[sku] ?? 0) - qty;
  if (from[sku] === 0) delete from[sku];
  to[sku] = (to[sku] ?? 0) + qty;
  return true;
}

export function addStock(s: Stock, sku: string, qty: number): void {
  if (qty <= 0) return;
  s[sku] = (s[sku] ?? 0) + qty;
}

export function removeStock(s: Stock, sku: string, qty: number): boolean {
  if (qty <= 0 || (s[sku] ?? 0) < qty) return false;
  s[sku] = (s[sku] ?? 0) - qty;
  if (s[sku] === 0) delete s[sku];
  return true;
}

/** Kapasitas tersisa rak untuk satu SKU. */
export function shelfRoom(shelf: Stock, sku: string): number {
  return Math.max(0, SHELF_CAPACITY - (shelf[sku] ?? 0));
}

export function warehouseRoom(warehouse: Stock): number {
  return Math.max(0, WAREHOUSE_CAPACITY - stockTotal(warehouse));
}

export function carryRoom(carry: Stock): number {
  return Math.max(0, CARRY_CAPACITY - stockTotal(carry));
}
