import { describe, it, expect } from 'vitest';
import { transfer, addStock, removeStock, shelfRoom, warehouseRoom, carryRoom, stockTotal } from '../src/systems/Inventory';

describe('Inventory', () => {
  it('transfer memindahkan unit dan menjaga konservasi', () => {
    const from = { CAT_DRY: 5 };
    const to = {};
    expect(transfer(from, to, 'CAT_DRY', 3)).toBe(true);
    expect(from).toEqual({ CAT_DRY: 2 });
    expect(to).toEqual({ CAT_DRY: 3 });
  });
  it('transfer gagal tanpa mutasi bila stok kurang', () => {
    const from = { CAT_DRY: 1 };
    const to = {};
    expect(transfer(from, to, 'CAT_DRY', 2)).toBe(false);
    expect(from).toEqual({ CAT_DRY: 1 });
    expect(to).toEqual({});
  });
  it('transfer menolak jumlah tidak valid', () => {
    const from = { CAT_DRY: 5 };
    expect(transfer(from, {}, 'CAT_DRY', 0)).toBe(false);
    expect(transfer(from, {}, 'CAT_DRY', -1)).toBe(false);
    expect(transfer(from, {}, 'CAT_DRY', 1.5)).toBe(false);
  });
  it('removeStock tidak pernah membuat negatif', () => {
    const s = { TOY: 2 };
    expect(removeStock(s, 'TOY', 3)).toBe(false);
    expect(s).toEqual({ TOY: 2 });
    expect(removeStock(s, 'TOY', 2)).toBe(true);
    expect(s).toEqual({});
  });
  it('kapasitas rak 12/SKU, gudang 120, tangan 4', () => {
    expect(shelfRoom({ CAT_DRY: 10 }, 'CAT_DRY')).toBe(2);
    expect(shelfRoom({ CAT_DRY: 12 }, 'CAT_DRY')).toBe(0);
    expect(warehouseRoom({ CAT_DRY: 119 })).toBe(1);
    expect(carryRoom({ CAT_DRY: 4 })).toBe(0);
    expect(carryRoom({})).toBe(4);
    expect(stockTotal({ A: 1 })).toBe(1); // sku bebas untuk total
    void addStock;
  });
});
