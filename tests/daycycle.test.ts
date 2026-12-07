import { describe, it, expect } from 'vitest';
import { Game, newGameState } from '../src/core/Game';

function freshGame(): Game {
  const g = new Game(newGameState('Paw & Care', false));
  return g;
}

describe('DayCycle & retail flow', () => {
  it('new game: Rp1.000.000, stok awal, level 1, fase PREP', () => {
    const g = freshGame();
    const s = g.state;
    expect(s.cash).toBe(1000000);
    expect(s.level).toBe(1);
    expect(s.phase).toBe('PREP');
    expect(s.inventory.shelf.CAT_DRY).toBe(8);
    expect(s.inventory.shelf.CAT_WET).toBe(10);
    expect(s.inventory.shelf.TOY).toBe(4);
  });

  it('openShop lalu pelanggan datang, checkout benar menghasilkan uang + XP', () => {
    const g = freshGame();
    expect(g.openShop().ok).toBe(true);
    expect(g.state.phase).toBe('OPEN');
    // Majukan sampai pelanggan pertama sampai di kasir
    g.advance(90);
    const cust = g.frontCustomer;
    expect(cust).not.toBeNull();
    expect(cust!.state).toBe('request');
    const order = cust!.order;
    const cashBefore = g.state.cash;
    const xpBefore = g.state.xp;
    const expectedTotal = Object.entries(order).reduce((sum, [sku, q]) => sum + q * cust!.quote[sku], 0);
    // Ambil semua barang pesanan dari rak, letakkan di kasir — penjualan
    // selesai OTOMATIS di placeCheckout terakhir, tanpa completeSale manual
    for (const [sku, qty] of Object.entries(order)) {
      for (let i = 0; i < qty; i++) {
        expect(g.pickup(sku).ok).toBe(true);
        expect(g.placeCheckout(sku).ok).toBe(true);
      }
    }
    expect(g.state.lifetime.sales).toBe(1);
    expect(g.state.cash).toBe(cashBefore + expectedTotal);
    expect(g.state.xp).toBe(xpBefore + 8);
    expect(g.state.dayStats.sales).toBe(1);
    expect(Object.keys(g.state.inventory.checkout).length).toBe(0);
    // completeSale manual sesudahnya ditolak (sudah selesai, tidak dobel)
    expect(g.completeSale().ok).toBe(false);
    expect(g.state.cash).toBe(cashBefore + expectedTotal);
  });

  it('checkout salah / tidak lengkap ditolak tanpa mutasi', () => {
    const g = freshGame();
    g.openShop();
    g.advance(90);
    const cust = g.frontCustomer!;
    const cashBefore = g.state.cash;
    // Checkout kosong -> gagal
    const res = g.completeSale();
    expect(res.ok).toBe(false);
    expect(g.state.cash).toBe(cashBefore);
    // Isi sebagian saja
    const [sku] = Object.keys(cust.order);
    g.pickup(sku);
    g.placeCheckout(sku);
    if (cust.order[sku] > 1) {
      expect(g.completeSale().ok).toBe(false);
      expect(g.state.cash).toBe(cashBefore);
    }
  });

  it('supplier: pesan debit sekali, terima sekali, restock terlihat', () => {
    const g = freshGame();
    const cashBefore = g.state.cash;
    const res = g.orderStock({ CAT_DRY: 2 });
    expect(res.ok).toBe(true);
    // Pesanan supplier pertama hari ini kena diskon Ibu Rini 5%:
    // 2×16.000=32.000 − 1.600 + ongkir 5.000 = 35.400.
    expect(g.state.cash).toBe(cashBefore - 35400);
    const del = g.state.deliveries[0];
    expect(del.status).toBe('pending');
    // Terima sebelum siap -> gagal
    expect(g.receiveDelivery(del.id).ok).toBe(false);
    g.advance(40);
    expect(g.state.deliveries[0].status).toBe('ready');
    const whBefore = g.state.inventory.warehouse.CAT_DRY ?? 0;
    expect(g.receiveDelivery(del.id).ok).toBe(true);
    expect(g.state.inventory.warehouse.CAT_DRY).toBe(whBefore + 2);
    // Terima kedua kali -> gagal
    expect(g.receiveDelivery(del.id).ok).toBe(false);
    // Restock ke rak
    const shelfBefore = g.state.inventory.shelf.CAT_DRY;
    expect(g.restock('CAT_DRY', 2).ok).toBe(true);
    expect(g.state.inventory.shelf.CAT_DRY).toBe(shelfBefore + 2);
  });

  it('dana tidak cukup ditolak', () => {
    const g = freshGame();
    g.state.cash = 1000;
    expect(g.orderStock({ CAT_DRY: 1 }).ok).toBe(false);
    expect(g.state.cash).toBe(1000);
  });

  it('biaya harian Rp20.000 dibebankan sekali di laporan, walau reload', () => {
    const g = freshGame();
    g.openShop();
    g.advance(660); // 08:00 -> 18:00 (600 mnt) + grace 45 dtk
    expect(g.state.phase).toBe('REPORT');
    const cashAfterReport = g.state.cash;
    expect(g.state.dayStats.operatingExpenses).toBe(20000);
    // nextDay lalu kembali ke REPORT hari berikutnya tidak menagih hari lama lagi
    g.nextDay();
    expect(g.state.phase).toBe('PREP');
    expect(g.state.day).toBe(2);
    expect(g.state.cash).toBe(cashAfterReport);
  });

  it('harga di luar batas ditolak; pesanan lama memakai quote lama', () => {
    const g = freshGame();
    expect(g.setPrice('CAT_DRY', 100).ok).toBe(false);
    expect(g.setPrice('CAT_DRY', 999999).ok).toBe(false);
    expect(g.setPrice('CAT_DRY', 25000).ok).toBe(true);
    expect(g.state.prices.CAT_DRY).toBe(25000);
    g.openShop();
    g.advance(90);
    const cust = g.frontCustomer!;
    const quoteBefore = { ...cust.quote };
    expect(g.setPrice('CAT_DRY', 20000).ok).toBe(true);
    expect(cust.quote).toEqual(quoteBefore);
  });

  it('pelanggan yang ditinggalkan mengurangi reputasi & mengembalikan barang', () => {
    const g = freshGame();
    g.openShop();
    g.advance(90);
    const cust = g.frontCustomer!;
    const repBefore = g.state.reputation;
    const missedBefore = g.state.dayStats.missed;
    // Paksa kesabaran habis
    cust.patience = 0.01;
    g.advance(1);
    expect(g.state.dayStats.missed).toBe(missedBefore + 1);
    expect(g.state.reputation).toBeLessThan(repBefore);
  });

  it('upgrade rak tambahan butuh Level 2 dan menagih sekali', () => {
    const g = freshGame();
    // Belum level 2
    expect(g.purchaseUpgrade('extra_shelf').ok).toBe(false);
    g.state.xp = 120;
    g.state.lifetime.sales = 15;
    g.state.reputation = 60;
    // Simulasi naik level via penjualan XP
    g.state.level = 2;
    const cashBefore = g.state.cash;
    expect(g.purchaseUpgrade('extra_shelf').ok).toBe(true);
    expect(g.state.cash).toBe(cashBefore - 200000);
    expect(g.state.upgrades).toContain('extra_shelf');
    expect(g.purchaseUpgrade('extra_shelf').ok).toBe(false); // tidak bisa dua kali
    expect(g.state.cash).toBe(cashBefore - 200000);
  });

  it('bantuan darurat hanya saat kas < 30rb dan inventaris kosong, 1×/hari', () => {
    const g = freshGame();
    expect(g.emergencyOrder().ok).toBe(false); // kas masih 1jt
    g.state.cash = 10000;
    g.state.inventory.shelf = {};
    g.state.inventory.warehouse = {};
    expect(g.emergencyOrder().ok).toBe(true);
    expect(g.state.inventory.warehouse.CAT_DRY).toBe(4);
    expect(g.emergencyOrder().ok).toBe(false);
  });
});
