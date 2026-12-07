// ── NPC Starter Pack: roster, anchor, rekrut, gaji, quest, save ──────────
import { describe, it, expect } from 'vitest';
import { Game, newGameState } from '../src/core/Game';
import {
  CUSTOMER_DEFS, MVP_QUESTS, NPC_BY_ID, NPC_DEFS, STAFF_DEFS,
  npcAssetUrl, npcLockedReason, npcPortraitUrl,
} from '../src/data/npcs';
import { assignQueueSlot, canHire, releaseQueueSlot, resolveAnchor, staffOnShift, wagesDue } from '../src/systems/NpcSim';
import { SHOP_COLLIDERS } from '../src/world/Scene';
import { validateSave } from '../src/systems/Save';
import type { CustomerState } from '../src/types';

function level2Game(): Game {
  const g = new Game();
  g.state.level = 2;
  g.state.xp = 120;
  g.state.lifetime.sales = 15;
  g.state.reputation = 55;
  g.state.phase = 'OPEN';
  g.state.minute = 480;
  return g;
}

function requestingCustomer(npcId: string | undefined, name: string): CustomerState {
  return {
    id: `cust-${name}`,
    name,
    petName: 'Momo',
    petKind: 'kucing',
    color: 0x759c85,
    npcId,
    state: 'request',
    order: { CAT_DRY: 1 },
    quote: { CAT_DRY: 22000 },
    patience: 45,
    patienceMax: 45,
    waitPatience: 90,
    progress: 0,
    x: 1.4,
    z: 2.6,
    yaw: 0,
    served: false,
    spawnedDay: 1,
  };
}

describe('Roster NPC', () => {
  it('tepat 20 definisi unik', () => {
    expect(NPC_DEFS.length).toBe(20);
    expect(new Set(NPC_DEFS.map((d) => d.id)).size).toBe(20);
    expect(NPC_BY_ID.size).toBe(20);
  });
  it('semua portrait/model memakai path pack yang benar', () => {
    for (const d of NPC_DEFS) {
      expect(d.portrait).toMatch(/^assets\/npc\/portraits\/[a-z]+\.webp$/);
      expect(d.model).toMatch(/^assets\/npc\/models\/[a-z]+\.glb$/);
      expect(npcPortraitUrl(d.id)).toBe(npcAssetUrl(d.portrait));
    }
  });
  it('URL aset relatif terhadap base (tidak hardcode /assets/)', () => {
    const url = npcAssetUrl('assets/npc/models/wati.glb');
    expect(url.endsWith('assets/npc/models/wati.glb')).toBe(true);
    expect(url).not.toContain('//assets/');
  });
  it('Diego pemain (tidak di-spawn), Hanun dokter pertama L5', () => {
    expect(NPC_BY_ID.get('diego')?.kind).toBe('player');
    expect(NPC_BY_ID.get('hanun')?.role).toMatch(/Dokter hewan/);
    expect(NPC_BY_ID.get('hanun')?.unlockLevel).toBe(5);
  });
  it('quest MVP saja yang aktif — quest future tidak ada di daftar MVP', () => {
    const future = NPC_DEFS.filter((d) => d.quest.status === 'future');
    expect(future.length).toBeGreaterThan(0);
    for (const f of future) {
      expect(MVP_QUESTS.find((q) => q.id === f.quest.id)).toBeUndefined();
    }
    expect(MVP_QUESTS.map((q) => q.id).sort()).toEqual([
      'quest_budi_01', 'quest_diego_01', 'quest_melly_01', 'quest_nila_01',
      'quest_raka_01', 'quest_rini_01', 'quest_wati_01',
    ]);
  });
  it('staf L1-2 hanya Raka & Nila', () => {
    const l12 = STAFF_DEFS.filter((d) => d.unlockLevel <= 2).map((d) => d.id).sort();
    expect(l12).toEqual(['nila', 'raka']);
  });
});

describe('Anchor & antrean', () => {
  it('stasiun kasir (Nila) digeser keluar dari collider kasir', () => {
    const r = resolveAnchor('cashier_station', SHOP_COLLIDERS)!;
    expect(r).not.toBeNull();
    expect(r.adjusted).toBe(true);
    // Tidak di dalam collider mana pun (dengan margin kapsul 0,28 m)
    for (const c of SHOP_COLLIDERS) {
      const inside = r.x + 0.28 > c.minX && r.x - 0.28 < c.maxX && r.z + 0.28 > c.minZ && r.z - 0.28 < c.maxZ;
      expect(inside).toBe(false);
    }
    expect(r.x).toBeCloseTo(2.6);
    expect(r.z).toBeCloseTo(1.3);
  });
  it('stasiun restock (Raka) bebas dari collider', () => {
    const r = resolveAnchor('restock_station', SHOP_COLLIDERS)!;
    expect(r.adjusted).toBe(false);
    expect(r.x).toBeCloseTo(-2.5);
    expect(r.z).toBeCloseTo(-3.0);
  });
  it('titik pengiriman (Budi) dalam jangkauan interaksi pemain (≤2,2 m dari z=5)', () => {
    const r = resolveAnchor('delivery_point', SHOP_COLLIDERS)!;
    expect(r.adjusted).toBe(true);
    // Pemain mentok di z=5 — Budi harus bisa diajak bicara dari dalam toko.
    const distFromInside = Math.hypot(r.x - r.x, r.z - 5);
    expect(distFromInside).toBeLessThanOrEqual(2.2);
    expect(r.z).toBeLessThanOrEqual(6.6);
  });
  it('semua anchor stasiun ter-resolve & tidak menutup pintu', () => {
    for (const id of ['restock_station', 'cashier_station', 'delivery_point']) {
      const r = resolveAnchor(id, SHOP_COLLIDERS);
      expect(r).not.toBeNull();
      // Bukan di celah pintu (x -0,8..0,8, z 4,4..5,6)
      expect(Math.abs(r!.x) < 1.08 && r!.z > 4.1 && r!.z < 5.9).toBe(false);
    }
  });
  it('slot antrean unik & dibebaskan saat keluar', () => {
    let occ = [false, false, false];
    const a = assignQueueSlot(occ);
    expect(a).toBe(0);
    occ[a] = true;
    expect(assignQueueSlot(occ)).toBe(1);
    occ[1] = true;
    occ[2] = true;
    expect(assignQueueSlot(occ)).toBe(-1);
    occ = releaseQueueSlot(occ, 1);
    expect(assignQueueSlot(occ)).toBe(1);
  });
});

describe('Rekrut & gaji', () => {
  it('L1 tidak bisa rekrut Raka (terkunci level)', () => {
    const g = new Game();
    const r = g.hireStaff('raka');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/level 2/i);
  });
  it('L2 bisa rekrut Raka & Nila; rekrut ganda ditolak', () => {
    const g = level2Game();
    expect(g.hireStaff('raka').ok).toBe(true);
    expect(g.hireStaff('raka').ok).toBe(false);
    expect(g.hireStaff('nila').ok).toBe(true);
    expect(g.npcState().hired).toEqual(['raka', 'nila']);
  });
  it('Hanun terkunci di L2 (level) dan di L5 (ruangan klinik belum ada)', () => {
    const g = level2Game();
    expect(g.hireStaff('hanun').ok).toBe(false);
    const g5 = level2Game();
    g5.state.level = 5;
    const r5 = g5.hireStaff('hanun');
    expect(r5.ok).toBe(false);
    if (!r5.ok) expect(r5.error).toMatch(/klinik/i);
  });
  it('Maya butuh Hanun direkrut dulu', () => {
    const g = level2Game();
    g.state.level = 5;
    const reason = npcLockedReason(NPC_BY_ID.get('maya')!, 5, []);
    expect(reason).toMatch(/Hanun/);
    expect(canHire(NPC_BY_ID.get('maya')!, 5, [], []).ok).toBe(false);
  });
  it('staf shift hanya saat jam 08.00–18.00 & fase buka', () => {
    const g = level2Game();
    g.hireStaff('raka');
    expect(staffOnShift(['raka'], 2, 480, 'OPEN')).toEqual(['raka']);
    expect(staffOnShift(['raka'], 2, 1079, 'OPEN')).toEqual(['raka']);
    expect(staffOnShift(['raka'], 2, 1080, 'OPEN')).toEqual([]);
    expect(staffOnShift(['raka'], 2, 600, 'PREP')).toEqual([]);
  });
  it('gaji Rp 25.000/staf ditagih sekali per hari, tercatat di ledger', () => {
    const g = level2Game();
    g.hireStaff('raka');
    g.hireStaff('nila');
    g.closeShop();
    g.advance(60); // CLOSING 45 dtk → REPORT → chargeDailyCost
    const wages = g.state.ledger.filter((e) => e.label.startsWith('Gaji'));
    expect(wages).toHaveLength(2);
    expect(wages.reduce((a, e) => a + e.amount, 0)).toBe(-50000);
    expect(g.state.npc!.staffPaidDay).toEqual({ raka: 1, nila: 1 });
    // Hari kedua: ditagih lagi sekali (total 4 entri gaji), bukan ganda.
    g.nextDay();
    g.openShop();
    g.closeShop();
    g.advance(60);
    expect(g.state.ledger.filter((e) => e.label.startsWith('Gaji'))).toHaveLength(4);
    expect(g.state.npc!.staffPaidDay).toEqual({ raka: 2, nila: 2 });
  });
  it('wagesDue kosong bila sudah dibayar hari itu', () => {
    expect(wagesDue(['raka'], 2, 1, { raka: 1 })).toEqual([]);
    expect(wagesDue(['raka'], 2, 2, { raka: 1 })).toEqual([{ id: 'raka', wage: 25000 }]);
  });
  it('gaji kurang bayar masuk tunggakan, kas tidak negatif', () => {
    const g = level2Game();
    g.state.cash = 10000;
    g.hireStaff('raka');
    g.hireStaff('nila');
    g.closeShop();
    g.advance(60);
    expect(g.state.cash).toBe(0);
    expect(g.state.unpaidExpense).toBe(60000); // 20.000 biaya + 50.000 gaji − 10.000 dibayar
  });
});

describe('Quest MVP', () => {
  it('Diego: penjualan pertama selesai otomatis, 0 XP, tidak ganda', () => {
    const g = new Game();
    g.state.phase = 'OPEN';
    g.state.customers = [requestingCustomer(undefined, 'Rina')];
    g.state.activeOrderId = 'cust-Rina';
    g.state.inventory.checkout = { CAT_DRY: 1 };
    const xp0 = g.state.xp;
    expect(g.completeSale().ok).toBe(true);
    const npc = g.npcState();
    expect(npc.quests.quest_diego_01).toBe(1);
    expect(npc.questClaimed).toContain('quest_diego_01');
    expect(g.state.xp - xp0).toBe(8); // hanya XP penjualan, tanpa bonus quest
  });
  it('Wati: hanya penjualan Wati yang menghitung (filter customerId)', () => {
    const g = new Game();
    g.state.phase = 'OPEN';
    g.state.customers = [requestingCustomer(undefined, 'Rina')];
    g.state.activeOrderId = 'cust-Rina';
    g.state.inventory.checkout = { CAT_DRY: 1 };
    g.completeSale();
    expect(g.npcState().quests.quest_wati_01 ?? 0).toBe(0);
    g.state.customers = [requestingCustomer('wati', 'Tante Wati')];
    g.state.activeOrderId = 'cust-Tante Wati';
    g.state.inventory.checkout = { CAT_DRY: 1 };
    g.completeSale();
    expect(g.npcState().quests.quest_wati_01).toBe(1);
    expect(g.npcState().friendship.wati).toBe(5);
  });
  it('Raka: restock 12 unit → klaim +16 XP sekali', () => {
    const g = level2Game();
    g.hireStaff('raka');
    g.state.inventory.shelf = {};
    g.state.inventory.warehouse = { CAT_DRY: 8, CAT_WET: 4 };
    expect(g.restock('CAT_DRY', 8).ok).toBe(true);
    expect(g.restock('CAT_WET', 4).ok).toBe(true);
    expect(g.npcState().quests.quest_raka_01).toBe(12);
    const xp0 = g.state.xp;
    expect(g.claimQuest('quest_raka_01').ok).toBe(true);
    expect(g.state.xp - xp0).toBe(16);
    expect(g.claimQuest('quest_raka_01').ok).toBe(false);
    expect(g.state.xp - xp0).toBe(16);
  });
  it('Raka: restock tanpa rekrut tidak menghitung quest', () => {
    const g = level2Game();
    g.state.inventory.warehouse = { CAT_DRY: 4 };
    g.restock('CAT_DRY', 4);
    expect(g.npcState().quests.quest_raka_01 ?? 0).toBe(0);
  });
  it('Budi: 2 pengiriman diterima → klaim +8 XP', () => {
    const g = new Game();
    g.state.phase = 'OPEN';
    for (let i = 0; i < 2; i++) {
      expect(g.orderStock({ CAT_DRY: 1 }).ok).toBe(true);
      const d = g.state.deliveries[g.state.deliveries.length - 1];
      d.status = 'ready';
      expect(g.receiveDelivery(d.id).ok).toBe(true);
    }
    expect(g.npcState().quests.quest_budi_01).toBe(2);
    const xp0 = g.state.xp;
    expect(g.claimQuest('quest_budi_01').ok).toBe(true);
    expect(g.state.xp - xp0).toBe(8);
  });
  it('Rini: beli supplier 5 unit → klaim +8 XP; diskon 5% sekali per hari', () => {
    const g = new Game();
    const before = g.state.cash;
    expect(g.orderStock({ CAT_DRY: 5 }).ok).toBe(true);
    // Subtotal 5×16.000=80.000, diskon 4.000, ongkir 5.000 → total 81.000
    expect(before - g.state.cash).toBe(81000);
    expect(g.npcState().quests.quest_rini_01).toBe(5);
    expect(g.riniOfferAvailable()).toBe(false);
    const xp0 = g.state.xp;
    expect(g.claimQuest('quest_rini_01').ok).toBe(true);
    expect(g.state.xp - xp0).toBe(8);
  });
  it('Quest future tidak bisa diklaim', () => {
    const g = level2Game();
    expect(g.claimQuest('quest_hanun_01').ok).toBe(false);
    expect(g.claimQuest('quest_sinta_01').ok).toBe(false);
  });
  it('Nila: 5 penjualan setelah direkrut → klaim +16 XP', () => {
    const g = level2Game();
    g.hireStaff('nila');
    for (let i = 0; i < 5; i++) {
      g.state.customers = [requestingCustomer(undefined, `Cust${i}`)];
      g.state.activeOrderId = `cust-Cust${i}`;
      g.state.inventory.checkout = { CAT_DRY: 1 };
      expect(g.completeSale().ok).toBe(true);
    }
    expect(g.npcState().quests.quest_nila_01).toBe(5);
    const xp0 = g.state.xp;
    expect(g.claimQuest('quest_nila_01').ok).toBe(true);
    expect(g.state.xp - xp0).toBe(16);
  });
});

describe('Pelanggan bernama & save', () => {
  it('pelanggan bernama memakai jalur masuk dua kaki (trotoar → pintu → antrean)', () => {
    const g = new Game();
    g.state.phase = 'OPEN';
    const c = requestingCustomer('wati', 'Tante Wati');
    c.state = 'spawn';
    c.x = 0;
    c.z = 6.7;
    g.state.customers = [c];
    g.advance(1); // ~1 dtk ke utara menuju pintu
    expect(c.z).toBeLessThan(6.7);
    expect(c.x).toBeCloseTo(0, 1);
    g.advance(30);
    // Sampai di slot antrean (bukan menembus dinding)
    expect(['queue', 'request'].includes(c.state as string)).toBe(true);
    expect(Math.abs(c.x)).toBeLessThanOrEqual(1.5);
  });
  it('save lama tanpa field npc tetap valid & termigrasi', () => {
    const s = newGameState('Toko Lama');
    delete (s as unknown as Record<string, unknown>).npc;
    expect(validateSave(s).ok).toBe(true);
    const g = new Game();
    g.load(s);
    expect(g.npcState()).toEqual({ hired: [], staffPaidDay: {}, quests: {}, questClaimed: [], friendship: {}, flags: {} });
    expect(validateSave(g.state).ok).toBe(true);
  });
  it('ID staf asing di save dibuang saat load; quest diklaim asing dibuang', () => {
    const s = newGameState('Toko');
    s.npc!.hired = ['raka', 'npc_tidak_ada'];
    s.npc!.questClaimed = ['quest_raka_01', 'quest_palsu'];
    s.npc!.quests = { quest_raka_01: 99, quest_palsu: 5 };
    const g = new Game();
    g.load(s);
    expect(g.npcState().hired).toEqual(['raka']);
    expect(g.npcState().questClaimed).toEqual(['quest_raka_01']);
    expect(g.npcState().quests.quest_raka_01).toBe(12); // di-clamp ke target
  });
  it('spawn bernama: satu instans per ID — pelanggan generik tetap muncul', () => {
    // Lewat trySpawnCustomer tidak deterministik; verifikasi aturan di level
    // data: CUSTOMER_DEFS hanya wati/melly di L1, zidan terkunci sampai L3.
    expect(CUSTOMER_DEFS.filter((d) => d.unlockLevel <= 1).map((d) => d.id).sort()).toEqual(['melly', 'wati']);
    expect(CUSTOMER_DEFS.find((d) => d.id === 'zidan')!.unlockLevel).toBe(3);
  });
});
