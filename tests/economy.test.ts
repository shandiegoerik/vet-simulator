import { describe, it, expect } from 'vitest';
import { allocateLandedCost, cogsForSale, orderTotalWithFee, orderSubtotal } from '../src/systems/Economy';

describe('Economy', () => {
  it('landed cost total persis = nilai barang + ongkir 5000', () => {
    const items = { CAT_DRY: 2, CAT_WET: 3 };
    const landed = allocateLandedCost(items);
    const total = Object.values(landed).reduce((a, b) => a + b, 0);
    expect(total).toBe(orderSubtotal(items) + 5000);
    expect(orderTotalWithFee(items)).toBe(total);
    for (const v of Object.values(landed)) expect(Number.isInteger(v)).toBe(true);
  });
  it('pesanan kosong total 0', () => {
    expect(orderTotalWithFee({})).toBe(0);
    expect(allocateLandedCost({})).toEqual({});
  });
  it('COGS rata-rata tertimbang mengurangi basis secara proporsional', () => {
    // basis 10 unit @16000 = 160000
    const { cogs, newBasis } = cogsForSale({ CAT_DRY: 160000 }, 'CAT_DRY', 10, 2);
    expect(cogs).toBe(32000);
    expect(newBasis).toBe(128000);
  });
  it('COGS 0 bila tidak ada unit', () => {
    const { cogs } = cogsForSale({}, 'CAT_DRY', 0, 1);
    expect(cogs).toBe(0);
  });
});
