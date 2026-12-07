import { test, expect } from '@playwright/test';

// Alur retail end-to-end lewat hook debug window.__vet (simulasi murni).
// UI nyata (judul, HUD, modal) juga diverifikasi agar tidak ada layar kosong.

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('judul tampil, new game masuk ke toko 3D', async ({ page }) => {
  await expect(page.locator('.titlecard h2')).toContainText('Vet');
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#hud-cash')).toContainText('Rp 1.000.000');
  await expect(page.locator('#hud-day')).toContainText('HARI 1');
  // Canvas WebGL aktif
  const hasGl = await page.evaluate(() => {
    const c = document.getElementById('game-canvas') as HTMLCanvasElement;
    return !!c.getContext('webgl2');
  });
  expect(hasGl).toBe(true);
});

test('new game dengan save lama: konfirmasi inline dua ketukan, tanpa dialog native', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => dialogs.push(d.type()));
  // Buat save dulu lewat permainan baru
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeVisible();
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { state: unknown } } }).__vet;
    localStorage.setItem('vet-simulator.save.v1', JSON.stringify(v.game.state));
  });
  await page.reload();
  await expect(page.locator('#btn-continue')).toBeVisible();
  // Permainan Baru saat save lama ada: ketukan pertama hanya mempersenjatai
  await page.click('#btn-newgame');
  await page.fill('#input-shopname', 'Paw & Care');
  await page.click('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeHidden();
  await expect(page.locator('#btn-confirm-new')).toContainText('Yakin timpa');
  // Ketukan kedua: game baru jalan — Day 1, Rp 1.000.000, 0 XP
  await page.click('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#hud-cash')).toContainText('Rp 1.000.000');
  await expect(page.locator('#hud-day')).toContainText('HARI 1');
  await expect(page.locator('#hud-xp')).toContainText('0 / 120 XP');
  // Tidak ada dialog native sama sekali (dulu: window.confirm dibatalkan
  // otomatis sehingga tombol tampak tidak merespons)
  expect(dialogs).toEqual([]);
});

test('judul tidak bisa ditutup ke scene kosong', async ({ page }) => {
  await expect(page.locator('.titlecard')).toBeVisible();
  // Judul tidak punya tombol X
  await expect(page.locator('.modal .close')).toHaveCount(0);
  // Klik latar di luar kartu modal (overlay) tidak boleh menutup judul
  await page.mouse.click(40, 680);
  await expect(page.locator('.titlecard')).toBeVisible();
  await expect(page.locator('#overlay')).toHaveClass(/open/);
  await expect(page.locator('#hud')).toBeHidden();
});

test('alur retail baru: buka toko → pelanggan → Layani → klik katalog → otomatis terbayar', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  // Buka toko lewat sim (klik pintu butuh pointer lock; pakai command langsung)
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { openShop: () => unknown } } }).__vet;
    v.game.openShop();
  });
  await expect(page.locator('#hud-phase')).toContainText('Buka');
  // Majukan sim — tunggu pelanggan di kasir
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { game: { frontCustomer: { state: string } | null } } }).__vet;
      return v.game.frontCustomer?.state === 'request';
    },
    { timeout: 30000 },
  );
  await expect(page.locator('#order-card')).toBeVisible();
  await expect(page.locator('#btn-serve')).toBeVisible();
  // Buka panel layani lewat tombol di kartu pesanan
  await page.click('#btn-serve');
  await expect(page.locator('#modal')).toContainText('Layani Pelanggan');
  await expect(page.locator('#modal')).toContainText('Katalog');
  await page.screenshot({ path: 'test-results/serve-panel.png' });
  // Klik barang di katalog sesuai pesanan — tanpa tombol bayar
  const order = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { frontCustomer: { order: Record<string, number> } | null } } }).__vet;
    return v.game.frontCustomer!.order;
  });
  for (const [sku, qty] of Object.entries(order)) {
    for (let i = 0; i < qty; i++) {
      await page.locator(`[data-serve-add="${sku}"]`).first().click();
    }
  }
  // Penjualan selesai otomatis: modal tertutup, kas bertambah, +8 XP.
  // (Pakai expect() yang me-retry: HUD di-render di frame berikutnya,
  //  textContent() sekali baca bisa dapat nilai sebelum frame itu.)
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#hud-cash')).not.toContainText('Rp 1.000.000');
  await expect(page.locator('#hud-xp')).toContainText('8 / 120 XP');
  await expect(page.locator('#order-card')).toBeHidden();
});

test('jalur lama tetap jalan: pickup → kasir otomatis selesai tanpa completeSale', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { openShop: () => unknown } } }).__vet;
    v.game.openShop();
  });
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { game: { frontCustomer: { state: string } | null } } }).__vet;
      return v.game.frontCustomer?.state === 'request';
    },
    { timeout: 30000 },
  );
  const result = await page.evaluate(() => {
    const v = (window as unknown as {
      __vet: { game: {
        frontCustomer: { order: Record<string, number> } | null;
        pickup: (s: string) => { ok: boolean };
        placeCheckout: (s: string) => { ok: boolean };
        state: { lifetime: { sales: number } };
      } };
    }).__vet;
    const order = v.game.frontCustomer!.order;
    for (const [sku, qty] of Object.entries(order)) {
      for (let i = 0; i < qty; i++) {
        if (!v.game.pickup(sku).ok) return { ok: false, step: 'pickup ' + sku };
        if (!v.game.placeCheckout(sku).ok) return { ok: false, step: 'place ' + sku };
      }
    }
    return { ok: v.game.state.lifetime.sales === 1 };
  });
  expect(result.ok).toBe(true);
  await expect(page.locator('#hud-xp')).toContainText('8 / 120 XP');
});

test('panel layani terbuka: keranjang + katalog, tanpa tombol bayar', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { openShop: () => unknown } } }).__vet;
    v.game.openShop();
  });
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { game: { frontCustomer: { state: string } | null } } }).__vet;
      return v.game.frontCustomer?.state === 'request';
    },
    { timeout: 30000 },
  );
  await page.click('#btn-checkout');
  await expect(page.locator('#modal')).toContainText('Layani Pelanggan');
  await expect(page.locator('#modal')).toContainText('Total bayar');
  await expect(page.locator('#modal')).toContainText('otomatis terbayar');
  // Tidak ada lagi tombol bayar terpisah
  await expect(page.locator('[data-action="complete-sale"]')).toHaveCount(0);
  // Katalog menampilkan tombol tambah
  await expect(page.locator('.serve-add').first()).toBeVisible();
  await page.keyboard.press('Escape');
});

test('supplier: pesan stok, timer jalan, terima pengiriman', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  const ordered = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { orderStock: (i: Record<string, number>) => { ok: boolean } } } }).__vet;
    return v.game.orderStock({ CAT_DRY: 2 });
  });
  expect(ordered.ok).toBe(true);
  // Diskon Ibu Rini 5% (pesanan supplier pertama hari ini):
  // 2×16.000=32.000 − 1.600 + ongkir 5.000 = 35.400.
  await expect(page.locator('#hud-cash')).toContainText('Rp 964.600');
  // Tunggu pengiriman siap (ETA 20-35 detik aktif)
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { game: { state: { deliveries: { status: string }[] } } } }).__vet;
      return v.game.state.deliveries[0]?.status === 'ready';
    },
    { timeout: 60000 },
  );
  const received = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { state: { deliveries: { id: string }[] }, receiveDelivery: (id: string) => { ok: boolean } } } }).__vet;
    return v.game.receiveDelivery(v.game.state.deliveries[0].id);
  });
  expect(received.ok).toBe(true);
});

test('save tersimpan dan bisa dilanjutkan (reload)', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { openShop: () => unknown } } }).__vet;
    v.game.openShop();
  });
  // Tunggu autosave/inisialisasi lalu reload
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { state: { cash: number } } } }).__vet;
    v.game.state.cash = 777000;
    // paksa persist lewat beforeunload tidak andal di tes: tulis langsung
    localStorage.setItem('vet-simulator.save.v1', JSON.stringify(v.game.state));
  });
  await page.reload();
  await expect(page.locator('#btn-continue')).toBeVisible();
  await page.click('#btn-continue');
  await expect(page.locator('#hud-cash')).toContainText('Rp 777.000');
});

test('tpp: kamera di belakang karakter dan karakter terlihat', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeVisible();
  // Tidak ada lagi crosshair FPS; penanda titik kecil TPP yang tampil
  await expect(page.locator('.cross')).toHaveCount(0);
  await expect(page.locator('.tpp-dot')).toBeVisible();
  const cam = await page.evaluate(() => {
    const v = (window as unknown as { __vet: {
      player: { x: number; z: number };
      scene: { camera: { position: { x: number; y: number; z: number } }; playerModel: { visible: boolean; position: { x: number; z: number } } };
    } }).__vet;
    const c = v.scene.camera.position;
    const p = v.player;
    return {
      dist: Math.hypot(c.x - p.x, c.y - 1.3, c.z - p.z),
      camY: c.y,
      charVisible: v.scene.playerModel.visible,
      charX: v.scene.playerModel.position.x,
      charZ: v.scene.playerModel.position.z,
      playerX: p.x,
      playerZ: p.z,
    };
  });
  expect(cam.charVisible).toBe(true);
  expect(cam.dist).toBeGreaterThan(2); // kamera di belakang, bukan di kepala
  expect(cam.camY).toBeGreaterThan(1.5); // kamera di atas karakter
  expect(cam.charX).toBeCloseTo(cam.playerX);
  expect(cam.charZ).toBeCloseTo(cam.playerZ);
});

test('jendela sempit (potret) juga dapat overlay landscape', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 800 });
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await expect(page.locator('#rotate-overlay')).toBeVisible();
  const paused = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { paused: boolean } } }).__vet;
    return v.game.paused;
  });
  expect(paused).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('#rotate-overlay')).toBeHidden();
});

test('tidak ada error konsol & tidak ada request eksternal', async ({ page }) => {
  const errors: string[] = [];
  const external: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) external.push(url);
  });
  await page.goto('/');
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await page.waitForTimeout(3000);
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
