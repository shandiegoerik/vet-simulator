import { describe, it, expect } from 'vitest';
import { newGameState } from '../src/core/Game';
import { validateSave, parseSaveJson } from '../src/systems/Save';

describe('Save', () => {
  it('save baru valid', () => {
    const s = newGameState('Paw & Care');
    expect(validateSave(s).ok).toBe(true);
  });
  it('menolak skema masa depan', () => {
    const s = { ...newGameState('X'), schemaVersion: 99 };
    const r = validateSave(s);
    expect(r.ok).toBe(false);
  });
  it('menolak SKU tidak dikenal di inventaris', () => {
    const s = newGameState('X');
    s.inventory.shelf = { FAKE_SKU: 3 };
    expect(validateSave(s).ok).toBe(false);
  });
  it('menolak stok negatif / kas negatif', () => {
    const s = newGameState('X');
    s.inventory.shelf = { CAT_DRY: -1 };
    expect(validateSave(s).ok).toBe(false);
    const s2 = newGameState('X');
    s2.cash = -5;
    expect(validateSave(s2).ok).toBe(false);
  });
  it('menolak harga di luar batas', () => {
    const s = newGameState('X');
    s.prices.CAT_DRY = 999999;
    expect(validateSave(s).ok).toBe(false);
  });
  it('menolak JSON rusak', () => {
    expect(parseSaveJson('{bukan json').ok).toBe(false);
  });
  it('menolak ID pelanggan duplikat', () => {
    const s = newGameState('X');
    const c = {
      id: 'cust-1', name: 'Rina', petName: 'Mochi', petKind: 'kucing' as const, color: 1,
      state: 'queue' as const, order: { CAT_DRY: 1 }, quote: { CAT_DRY: 22000 },
      patience: 45, patienceMax: 45, waitPatience: 90, progress: 0, x: 0, z: 0, yaw: 0,
      served: false, spawnedDay: 1,
    };
    s.customers = [c, { ...c }];
    expect(validateSave(s).ok).toBe(false);
  });
});
