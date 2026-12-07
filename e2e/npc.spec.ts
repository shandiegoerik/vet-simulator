import { test, expect } from '@playwright/test';

// NPC Starter Pack: roster, pelanggan bernama, kurir, rekrut, dialog, kunci.
// Alur sim lewat hook debug window.__vet; UI nyata diverifikasi juga.

const NPC_IDS = [
  'diego', 'hanun', 'raka', 'sinta', 'budi', 'nila', 'fajar', 'lala', 'doni',
  'rini', 'tono', 'maya', 'arga', 'kevin', 'wati', 'zidan', 'melly', 'arif',
  'dinda', 'rio',
];

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('semua aset NPC (20 portrait + 20 GLB) termuat tanpa 404', async ({ page }) => {
  for (const id of NPC_IDS) {
    const portrait = await page.request.get(`/assets/npc/portraits/${id}.webp`);
    expect(portrait.status(), `portrait ${id}`).toBe(200);
    const model = await page.request.get(`/assets/npc/models/${id}.glb`);
    expect(model.status(), `model ${id}`).toBe(200);
  }
});

test('pelanggan bernama Tante Wati muncul & bisa dilayani lewat alur yang ada', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  // Seed Wati langsung di antrean (spawn acak tidak deterministik).
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: {
      state: { customers: unknown[] };
      openShop: () => unknown;
    } } }).__vet;
    v.game.state.customers.push({
      id: 'cust-wati', name: 'Tante Wati', petName: 'Momo', petKind: 'kucing',
      color: 0x759c85, npcId: 'wati', state: 'queue',
      order: { CAT_DRY: 1 }, quote: { CAT_DRY: 22000 },
      patience: 45, patienceMax: 45, waitPatience: 90, progress: 0,
      x: 1.4, z: 2.6, yaw: 0, served: false, spawnedDay: 1,
    });
    v.game.openShop();
  });
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { game: { frontCustomer: { name: string; state: string } | null } } }).__vet;
      return v.game.frontCustomer?.name === 'Tante Wati' && v.game.frontCustomer?.state === 'request';
    },
    { timeout: 15000 },
  );
  await expect(page.locator('#order-card')).toContainText('Tante Wati');
  // NPC Wati tampil di renderer (maks 5, pelanggan didahulukan).
  const visible = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { npcRenderer: { visibleIds: () => string[] } } }).__vet;
    return v.npcRenderer.visibleIds();
  });
  expect(visible).toContain('cust:cust-wati');
  await page.click('#btn-serve');
  await expect(page.locator('#modal')).toContainText('Tante Wati');
  await page.locator('[data-serve-add="CAT_DRY"]').first().click();
  // Otomatis terbayar, modal tertutup, +8 XP.
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#hud-xp')).toContainText('8 / 120 XP');
  const npc = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { npcState: () => {
      friendship: Record<string, number>; quests: Record<string, number>;
    } } } }).__vet;
    return v.game.npcState();
  });
  expect(npc.friendship.wati).toBe(5);
  expect(npc.quests.quest_wati_01).toBe(1);
  await page.screenshot({ path: 'test-results/npc-wati-served.png' });
});

test('Budi kurir muncul saat pengiriman ready; dialog menampilkan portrait', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  const ordered = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { orderStock: (i: Record<string, number>) => { ok: boolean } } } }).__vet;
    return v.game.orderStock({ CAT_DRY: 1 });
  });
  expect(ordered.ok).toBe(true);
  // Budi belum tampil sebelum pengiriman tiba.
  const before = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { npcRenderer: { visibleIds: () => string[] } } }).__vet;
    return v.npcRenderer.visibleIds();
  });
  expect(before).not.toContain('npc:budi');
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { game: { state: { deliveries: { status: string }[] } } } }).__vet;
      return v.game.state.deliveries[0]?.status === 'ready';
    },
    { timeout: 60000 },
  );
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { npcRenderer: { visibleIds: () => string[] } } }).__vet;
      return v.npcRenderer.visibleIds().includes('npc:budi');
    },
    { timeout: 15000 },
  );
  // Dialog Budi: portrait + tombol ambil pengiriman.
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { menus: { showDialogue: (id: string) => void } } }).__vet;
    v.menus.showDialogue('budi');
  });
  await expect(page.locator('#modal')).toContainText('Budi');
  const img = page.locator('#modal img.dlg-portrait');
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute('src', /budi\.webp$/);
  await expect(page.locator('#modal')).toContainText('Ambil pengiriman');
  await page.screenshot({ path: 'test-results/npc-budi-dialog.png' });
  await page.locator('[data-action="dlg-delivery"]').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('rekrut Raka & Nila di Level 2 lewat HP; gaji sekali per hari di ledger', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { state: {
      level: number; xp: number; lifetime: { sales: number }; reputation: number;
    } } } }).__vet;
    v.game.state.level = 2;
    v.game.state.xp = 120;
    v.game.state.lifetime.sales = 15;
    v.game.state.reputation = 55;
  });
  await page.click('#btn-phone');
  await page.click('[data-tab="staff"]');
  await expect(page.locator('#modal')).toContainText('Raka');
  await expect(page.locator('#modal')).toContainText('Nila');
  // Rekrut Raka (konfirmasi dua ketukan, tanpa window.confirm).
  await page.locator('[data-action="hire-staff"][data-id="raka"]').click();
  await expect(page.locator('[data-action="hire-staff"][data-id="raka"]')).toContainText('Yakin rekrut');
  await page.locator('[data-action="hire-staff"][data-id="raka"]').click();
  await expect(page.locator('#modal')).toContainText('✓ Direkrut');
  // Rekrut Nila juga.
  await page.locator('[data-action="hire-staff"][data-id="nila"]').click();
  await page.locator('[data-action="hire-staff"][data-id="nila"]').click();
  const hired = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { npcState: () => { hired: string[] } } } }).__vet;
    return v.game.npcState().hired;
  });
  expect(hired).toEqual(['raka', 'nila']);
  await page.keyboard.press('Escape');
  // Tutup hari → laporan → gaji Rp 25.000 × 2 tercatat sekali.
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: {
      openShop: () => unknown; closeShop: () => unknown; advance: (s: number) => void;
      state: { ledger: { label: string; amount: number }[] };
    } } }).__vet;
    v.game.openShop();
    v.game.closeShop();
    v.game.advance(60);
  });
  const wages = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { state: { ledger: { label: string; amount: number }[] } } } }).__vet;
    return v.game.state.ledger.filter((e) => e.label.startsWith('Gaji'));
  });
  expect(wages).toHaveLength(2);
  expect(wages.reduce((a, e) => a + e.amount, 0)).toBe(-50000);
  // Hari kedua: buka lagi — staf tampil di stasiun (shift 08.00–18.00).
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: {
      nextDay: () => unknown; openShop: () => unknown;
    } } }).__vet;
    v.game.nextDay();
    v.game.openShop();
  });
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { npcRenderer: { visibleIds: () => string[] } } }).__vet;
      const ids = v.npcRenderer.visibleIds();
      return ids.includes('npc:raka') && ids.includes('npc:nila');
    },
    { timeout: 15000 },
  );
  await page.screenshot({ path: 'test-results/npc-staff-on-shift.png' });
});

test('Hanun L5 terkunci: tidak bisa direkrut, tidak spawn, dialog menunjukkan alasan', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { state: { level: number } } } }).__vet;
    v.game.state.level = 2;
  });
  const hire = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { hireStaff: (id: string) => { ok: boolean; error?: string } } } }).__vet;
    return v.game.hireStaff('hanun');
  });
  expect(hire.ok).toBe(false);
  await page.click('#btn-phone');
  await page.click('[data-tab="staff"]');
  await expect(page.locator('#modal')).toContainText('drh. Hanun');
  await expect(page.locator('#modal')).toContainText('🔒');
  await expect(page.locator('#modal')).not.toContainText('Rekrut · Rp 60.000');
  await page.keyboard.press('Escape');
  // Dialog Hanun: kalimat terkunci, tanpa tombol rekrut.
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { menus: { showDialogue: (id: string) => void } } }).__vet;
    v.menus.showDialogue('hanun');
  });
  await expect(page.locator('#modal')).toContainText('Tersedia mulai level 5');
  await expect(page.locator('[data-action="dlg-hire"]')).toHaveCount(0);
  // Tidak ada instance Hanun di renderer.
  const visible = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { npcRenderer: { visibleIds: () => string[] } } }).__vet;
    return v.npcRenderer.visibleIds();
  });
  expect(visible).not.toContain('npc:hanun');
});

test('dialog staf menampilkan portrait; quest terlihat di HP', async ({ page }) => {
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await page.evaluate(() => {
    const v = (window as unknown as { __vet: { menus: { showDialogue: (id: string) => void } } }).__vet;
    v.menus.showDialogue('raka');
  });
  await expect(page.locator('#modal')).toContainText('Raka');
  await expect(page.locator('#modal img.dlg-portrait')).toHaveAttribute('src', /raka\.webp$/);
  await expect(page.locator('#modal')).toContainText('Tersedia mulai level 2');
  await page.keyboard.press('Escape');
  await page.click('#btn-phone');
  await page.click('[data-tab="quest"]');
  await expect(page.locator('#modal')).toContainText('Selesaikan transaksi pertama');
  await expect(page.locator('#modal')).toContainText('Isi ulang 12 unit stok');
  await expect(page.locator('#modal')).toContainText('Selesaikan 5 transaksi');
  // Quest future (Hanun/Maya) tidak muncul di panel quest MVP.
  await expect(page.locator('#modal')).not.toContainText('konsultasi fiktif');
  await expect(page.locator('#modal')).not.toContainText('kunjungan klinik');
});
