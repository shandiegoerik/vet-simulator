import { describe, it, expect } from 'vitest';
import { computeLevel, levelDef } from '../src/data/levels';
import { priceBounds, PRODUCT_MAP } from '../src/data/products';

describe('Progression', () => {
  it('Level 1 awal', () => {
    expect(computeLevel(0, 0, 50)).toBe(1);
  });
  it('Level 2 butuh XP 120 DAN 15 penjualan DAN rep 55', () => {
    expect(computeLevel(120, 15, 55)).toBe(2);
    expect(computeLevel(120, 14, 55)).toBe(1); // penjualan kurang
    expect(computeLevel(120, 15, 54)).toBe(1); // rep kurang
    expect(computeLevel(119, 15, 55)).toBe(1); // XP kurang
    expect(computeLevel(500, 50, 70)).toBe(3);
  });
  it('levelDef mengembalikan nama yang benar', () => {
    expect(levelDef(1).name).toBe('Pet Shop Pemula');
    expect(levelDef(2).xp).toBe(120);
  });
  it('batas harga 80%-200% modal referensi', () => {
    const b = priceBounds(PRODUCT_MAP.CAT_DRY);
    expect(b.min).toBe(12800);
    expect(b.max).toBe(32000);
  });
});
