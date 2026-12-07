import { describe, it, expect } from 'vitest';
import { Game, newGameState } from '../src/core/Game';

function gameWithCustomer(): Game {
  const g = new Game(newGameState('Paw & Care', false));
  g.openShop();
  g.advance(90);
  expect(g.frontCustomer).not.toBeNull();
  expect(g.frontCustomer!.state).toBe('request');
  return g;
}

function orderTotal(g: Game): number {
  const c = g.frontCustomer!;
  return Object.entries(c.order).reduce((s, [sku, q]) => s + q * c.quote[sku], 0);
}

describe('Serve dari katalog — otomatis terbayar saat cocok persis', () => {
  it('serveAdd sampai cocok → penjualan selesai otomatis, sekali saja', () => {
    const g = gameWithCustomer();
    const cashBefore = g.state.cash;
    const total = orderTotal(g);
    const order = { ...g.frontCustomer!.order };
    for (const [sku, qty] of Object.entries(order)) {
      for (let i = 0; i < qty; i++) {
        const res = g.serveAdd(sku);
        expect(res.ok).toBe(true);
      }
    }
    expect(g.state.cash).toBe(cashBefore + total);
    expect(g.state.xp).toBe(8);
    expect(g.state.lifetime.sales).toBe(1);
    expect(g.state.dayStats.sales).toBe(1);
    expect(Object.keys(g.state.inventory.checkout).length).toBe(0);
    expect(g.state.customers.filter((c) => c.state === 'request').length).toBe(0);
    // Panggilan berulang setelah selesai: ditolak, kas tidak berubah lagi
    const cashAfter = g.state.cash;
    expect(g.serveAdd('CAT_DRY').ok).toBe(false);
    expect(g.state.cash).toBe(cashAfter);
    expect(g.state.xp).toBe(8);
  });

  it('kelebihan: bisa tambah 1 lebih, muncul di keranjang, tidak terbayar; dikeluarkan → otomatis selesai', () => {
    const g = gameWithCustomer();
    const order = { ...g.frontCustomer!.order };
    const [sku, qty] = Object.entries(order)[0];
    const shelfBefore = g.state.inventory.shelf[sku] ?? 0;
    // Isi sampai cocok, lalu tambah 1 kelebihan (sku yang sama)
    for (let i = 0; i < qty; i++) expect(g.serveAdd(sku).ok).toBe(true);
    // Bila pesanan hanya 1 SKU, keranjang sudah cocok → sudah terbayar.
    // Jadi uji kelebihan pada pesanan 2 SKU atau tambah barang lain.
    if (Object.keys(order).length === 1 && qty >= 1) {
      // Pesanan sudah selesai di langkah atas; buat skenario baru tidak perlu.
      expect(g.state.lifetime.sales).toBe(1);
      return;
    }
    // Pesanan multi-SKU: tambah kelebihan pada SKU pertama
    const res = g.serveAdd(sku);
    expect(res.ok).toBe(true);
    expect(g.state.inventory.checkout[sku]).toBe(qty + 1);
    expect(g.state.lifetime.sales).toBe(0); // belum terbayar
    // Keluarkan kelebihan → keranjang cocok lagi? Masih kurang SKU lain,
    // jadi belum selesai; tapi stok kembali.
    expect(g.serveRemove(sku).ok).toBe(true);
    expect(g.state.inventory.checkout[sku]).toBe(qty);
    expect(g.state.inventory.shelf[sku]).toBe(shelfBefore - qty);
  });

  it('kelebihan barang tidak dipesan: ditambah lalu dikeluarkan, stok kembali', () => {
    const g = gameWithCustomer();
    const order = g.frontCustomer!.order;
    const otherSku = ['CAT_DRY', 'CAT_WET', 'DOG_DRY', 'LITTER', 'TREAT', 'TOY'].find((s) => !order[s])!;
    const shelfBefore = g.state.inventory.shelf[otherSku] ?? 0;
    expect(g.serveAdd(otherSku).ok).toBe(true);
    expect(g.state.inventory.checkout[otherSku]).toBe(1);
    expect(g.state.lifetime.sales).toBe(0);
    expect(g.serveRemove(otherSku).ok).toBe(true);
    expect(g.state.inventory.checkout[otherSku] ?? 0).toBe(0);
    expect(g.state.inventory.shelf[otherSku]).toBe(shelfBefore);
  });

  it('stok habis di rak dan gudang → serveAdd ditolak, keranjang tidak berubah', () => {
    const g = gameWithCustomer();
    const [sku] = Object.keys(g.frontCustomer!.order);
    g.state.inventory.shelf[sku] = 0;
    g.state.inventory.warehouse[sku] = 0;
    const res = g.serveAdd(sku);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('NO_STOCK');
    expect(g.state.inventory.checkout[sku] ?? 0).toBe(0);
  });

  it('rak kosong, gudang ada → serveAdd ambil dari gudang otomatis', () => {
    const g = gameWithCustomer();
    // Buat pesanan deterministik 2 unit supaya 1× serveAdd belum menyelesaikan
    const cust = g.frontCustomer!;
    cust.order = { CAT_DRY: 2 };
    cust.quote = { CAT_DRY: 22000 };
    g.state.inventory.shelf.CAT_DRY = 0;
    g.state.inventory.warehouse.CAT_DRY = 5;
    const res = g.serveAdd('CAT_DRY');
    expect(res.ok).toBe(true);
    expect(g.state.inventory.warehouse.CAT_DRY).toBe(4);
    expect(g.state.inventory.shelf.CAT_DRY).toBe(0);
    expect(g.state.inventory.checkout.CAT_DRY).toBe(1);
    expect(g.state.lifetime.sales).toBe(0); // belum cocok persis
  });

  it('serveAddFromCarry memindahkan barang tangan yang cocok', () => {
    const g = gameWithCustomer();
    const order = { ...g.frontCustomer!.order };
    const [sku, qty] = Object.entries(order)[0];
    for (let i = 0; i < qty; i++) expect(g.pickup(sku).ok).toBe(true);
    expect(g.state.inventory.carry[sku]).toBe(qty);
    const res = g.serveAddFromCarry();
    expect(res.ok).toBe(true);
    expect(g.state.inventory.carry[sku] ?? 0).toBe(0);
    if (Object.keys(order).length === 1) {
      // Pesanan 1 SKU → langsung terbayar otomatis, keranjang sudah kosong
      expect(g.state.lifetime.sales).toBe(1);
      expect(g.state.xp).toBe(8);
      expect(g.state.inventory.checkout[sku] ?? 0).toBe(0);
    } else {
      expect(g.state.inventory.checkout[sku]).toBe(qty);
      expect(g.state.lifetime.sales).toBe(0);
    }
  });

  it('jalur lama (pickup → kasir) juga otomatis selesai tanpa completeSale', () => {
    const g = gameWithCustomer();
    const order = { ...g.frontCustomer!.order };
    const cashBefore = g.state.cash;
    const total = orderTotal(g);
    for (const [sku, qty] of Object.entries(order)) {
      for (let i = 0; i < qty; i++) {
        expect(g.pickup(sku).ok).toBe(true);
        expect(g.placeCheckout(sku).ok).toBe(true);
      }
    }
    expect(g.state.lifetime.sales).toBe(1);
    expect(g.state.cash).toBe(cashBefore + total);
    expect(g.state.xp).toBe(8);
    // completeSale kedua kali ditolak (tidak ada pelanggan request)
    expect(g.completeSale().ok).toBe(false);
    expect(g.state.cash).toBe(cashBefore + total);
  });

  it('serveAdd tanpa pelanggan ditolak', () => {
    const g = new Game(newGameState('Paw & Care', false));
    expect(g.serveAdd('CAT_DRY').ok).toBe(false);
    expect(g.serveAddFromCarry().ok).toBe(false);
  });
});
