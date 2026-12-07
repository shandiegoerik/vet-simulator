// ── Ekonomi: harga pokok rata-rata tertimbang, penjualan, biaya ───────────
import { PRODUCT_MAP, DELIVERY_FEE } from '../data/products';
import type { Stock } from '../types';

/**
 * Hitung landed cost per SKU untuk pesanan supplier.
 * Fee Rp5.000 dialokasikan proporsional ke nilai barang; sisa pembulatan
 * dibebankan ke SKU terakhir agar total integer persis.
 * Bila `total` diisi, alokasikan jumlah itu (mis. setelah diskon supplier).
 * Mengembalikan map sku -> total biaya (integer).
 */
export function allocateLandedCost(items: Stock, total?: number): Record<string, number> {
  const skus = Object.keys(items).filter((s) => items[s] > 0);
  const goodsValue = skus.reduce((sum, s) => sum + items[s] * PRODUCT_MAP[s].cost, 0);
  const totalToAllocate = total ?? goodsValue + DELIVERY_FEE;
  const out: Record<string, number> = {};
  if (skus.length === 0) return out;
  let allocated = 0;
  skus.forEach((sku, i) => {
    if (i === skus.length - 1) {
      out[sku] = totalToAllocate - allocated;
    } else {
      const share = Math.round(((items[sku] * PRODUCT_MAP[sku].cost) / goodsValue) * totalToAllocate);
      out[sku] = share;
      allocated += share;
    }
  });
  return out;
}

/** Rata-rata biaya per unit dari total costBasis dan jumlah unit yang dipegang. */
export function unitCost(costBasis: Record<string, number>, sku: string, unitsHeld: number): number {
  if (unitsHeld <= 0) return PRODUCT_MAP[sku].cost;
  return (costBasis[sku] ?? 0) / unitsHeld;
}

/**
 * COGS untuk penjualan qty unit: pakai rata-rata tertimbang.
 * Mengembalikan { cogs, newBasis } — basis berkurang proporsional.
 */
export function cogsForSale(
  costBasis: Record<string, number>,
  sku: string,
  unitsHeld: number,
  qty: number,
): { cogs: number; newBasis: number } {
  const totalBasis = costBasis[sku] ?? 0;
  if (unitsHeld <= 0 || qty <= 0) return { cogs: 0, newBasis: totalBasis };
  const cogs = Math.round((totalBasis / unitsHeld) * qty);
  return { cogs, newBasis: Math.max(0, totalBasis - cogs) };
}

export function orderSubtotal(items: Stock): number {
  return Object.entries(items).reduce(
    (sum, [sku, qty]) => sum + qty * PRODUCT_MAP[sku].cost,
    0,
  );
}

export function orderTotalWithFee(items: Stock): number {
  const sub = orderSubtotal(items);
  return sub > 0 ? sub + DELIVERY_FEE : 0;
}

export function totalUnits(items: Stock): number {
  return Object.values(items).reduce((a, b) => a + b, 0);
}
