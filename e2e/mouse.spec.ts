import { test, expect } from '@playwright/test';

// Mouse PC: kursor bebas default, drag-orbit, klik NPC, pointer lock opt-in.
// Hanya proyek desktop (chromium); mobile-landscape punya jalur sentuh sendiri.
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'hanya desktop chromium');
  test.setTimeout(60_000);
});

async function startGame(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeVisible();
}

async function isLocked(page: import('@playwright/test').Page): Promise<boolean> {
  return page.evaluate(() => document.pointerLockElement !== null);
}

/** Proyeksikan titik dunia 3D ke koordinat layar (px) lewat matriks kamera. */
async function projectToScreen(page: import('@playwright/test').Page, x: number, y: number, z: number) {
  return page.evaluate(([wx, wy, wz]) => {
    const v = (window as unknown as { __vet: { scene: { camera: {
      projectionMatrix: { elements: number[] };
      matrixWorldInverse: { elements: number[] };
    } } } }).__vet;
    const cam = v.scene.camera;
    const mv = cam.matrixWorldInverse.elements;
    const p = cam.projectionMatrix.elements;
    const mul = (m: number[], vec: number[]) => [
      m[0] * vec[0] + m[4] * vec[1] + m[8] * vec[2] + m[12] * vec[3],
      m[1] * vec[0] + m[5] * vec[1] + m[9] * vec[2] + m[13] * vec[3],
      m[2] * vec[0] + m[6] * vec[1] + m[10] * vec[2] + m[14] * vec[3],
      m[3] * vec[0] + m[7] * vec[1] + m[11] * vec[2] + m[15] * vec[3],
    ];
    const view = mul(mv, [wx, wy, wz, 1]);
    const clip = mul(p, view);
    const ndcX = clip[0] / clip[3];
    const ndcY = clip[1] / clip[3];
    return {
      x: ((ndcX + 1) / 2) * window.innerWidth,
      y: ((1 - ndcY) / 2) * window.innerHeight,
      behind: clip[3] <= 0,
    };
  }, [x, y, z] as [number, number, number]);
}

test('default: kursor bebas — klik canvas tidak mengunci mouse, tidak menjeda', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await startGame(page);
  expect(await isLocked(page)).toBe(false);
  // Klik di tengah canvas (area dunia 3D, bukan tombol HUD)
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  expect(await isLocked(page)).toBe(false);
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  // Klik lagi beberapa kali — tetap tidak terkunci, game tidak jeda
  await page.mouse.click(400, 300);
  await page.mouse.click(800, 400);
  await page.waitForTimeout(300);
  expect(await isLocked(page)).toBe(false);
  const paused = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { paused: boolean } } }).__vet;
    return v.game.paused;
  });
  expect(paused).toBe(false);
  expect(errors).toEqual([]);
});

test('tombol HUD bisa diklik tanpa pointer lock: HP, Pengaturan, Kasir', async ({ page }) => {
  await startGame(page);
  expect(await isLocked(page)).toBe(false);
  await page.click('#btn-phone');
  await expect(page.locator('#modal')).toContainText('PawPhone');
  expect(await isLocked(page)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  await page.click('#btn-settings');
  await expect(page.locator('#modal')).toContainText('Pengaturan');
  await expect(page.locator('#modal')).toContainText('Kunci Mouse');
  await page.click('[data-action="close"]');
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  // Tombol Kasir (belum ada pesanan → panel info, tetap bisa diklik & ditutup)
  await page.click('#btn-checkout');
  await expect(page.locator('#modal')).toContainText('Belum ada pesanan');
  await page.click('[data-action="close"]');
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  expect(await isLocked(page)).toBe(false);
});

test('drag di canvas memutar kamera (yaw berubah), tanpa membuka modal', async ({ page }) => {
  await startGame(page);
  const yaw0 = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { player: { yaw: number } } }).__vet;
    return v.player.yaw;
  });
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(840, 360, { steps: 10 });
  await page.mouse.up();
  const yaw1 = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { player: { yaw: number } } }).__vet;
    return v.player.yaw;
  });
  expect(Math.abs(yaw1 - yaw0)).toBeGreaterThan(0.1);
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  // Drag vertikal mengubah pitch orbit (bukan yaw saja)
  const pitch0 = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { player: { pitch: number } } }).__vet;
    return v.player.pitch;
  });
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(640, 260, { steps: 10 });
  await page.mouse.up();
  const pitch1 = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { player: { pitch: number } } }).__vet;
    return v.player.pitch;
  });
  expect(Math.abs(pitch1 - pitch0)).toBeGreaterThan(0.05);
});

test('klik kecil (≤5 px) tidak memutar kamera', async ({ page }) => {
  await startGame(page);
  const yaw0 = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { player: { yaw: number } } }).__vet;
    return v.player.yaw;
  });
  // Gerakan 3 px lalu lepas = klik, bukan drag
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(643, 360, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const yaw1 = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { player: { yaw: number } } }).__vet;
    return v.player.yaw;
  });
  expect(yaw1).toBeCloseTo(yaw0, 10);
});

test('klik polos pada pelanggan di kasir membuka panel layani', async ({ page }) => {
  await startGame(page);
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
  await page.waitForFunction(
    () => {
      const v = (window as unknown as { __vet: { npcRenderer: { visibleIds: () => string[] } } }).__vet;
      return v.npcRenderer.visibleIds().includes('cust:cust-wati');
    },
    { timeout: 15000 },
  );
  const pos = await projectToScreen(page, 1.4, 1.2, 2.6);
  expect(pos.behind).toBe(false);
  expect(pos.x).toBeGreaterThan(0);
  expect(pos.x).toBeLessThan(1280);
  expect(pos.y).toBeGreaterThan(0);
  expect(pos.y).toBeLessThan(720);
  expect(await isLocked(page)).toBe(false);
  await page.mouse.click(pos.x, pos.y);
  await expect(page.locator('#modal')).toContainText('Layani Pelanggan');
  await expect(page.locator('#modal')).toContainText('Tante Wati');
  // Panel layani bisa dipakai: klik "+ Tambah" di katalog tanpa pointer lock
  await page.locator('[data-serve-add="CAT_DRY"]').first().click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#hud-xp')).toContainText('8 / 120 XP');
  expect(await isLocked(page)).toBe(false);
});

test('pointer lock opt-in: toggle + tombol L aman, tidak menjeda, modal melepas kunci', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await startGame(page);
  await expect(page.locator('#btn-pointer-lock')).toBeVisible();
  await expect(page.locator('#btn-pointer-lock')).toContainText('Kunci Mouse');
  await expect(page.locator('#lock-hint')).toBeHidden();
  // Toggle via tombol HUD: headless boleh gagal mengunci (API tidak tersedia)
  // — yang diuji jalur state/UI-nya: tidak error, tidak jeda, HUD tetap jalan.
  await page.click('#btn-pointer-lock');
  await page.waitForTimeout(400);
  const lockedAfterToggle = await isLocked(page);
  if (lockedAfterToggle) {
    // Bila berhasil terkunci: label + hint berubah, Esc / L melepas tanpa jeda.
    await expect(page.locator('#btn-pointer-lock')).toContainText('Lepas Mouse');
    await expect(page.locator('#lock-hint')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    if (await isLocked(page)) {
      // Esc sintetis (CDP) tidak selalu memicu keluar-kunci browser seperti
      // Esc fisik — jalan lepas yang sama validnya: tombol L.
      await page.keyboard.press('l');
      await page.waitForTimeout(300);
    }
    expect(await isLocked(page)).toBe(false);
    await expect(page.locator('#overlay')).not.toHaveClass(/open/);
    await expect(page.locator('#lock-hint')).toBeHidden();
  } else {
    // Headless tanpa pointer lock: tetap bebas, tombol kembali ke label awal.
    await expect(page.locator('#btn-pointer-lock')).toContainText('Kunci Mouse');
    await expect(page.locator('#lock-hint')).toBeHidden();
  }
  // Tombol L (shortcut) juga aman di kedua kondisi.
  await page.keyboard.press('l');
  await page.waitForTimeout(400);
  const lockedAfterL = await isLocked(page);
  if (lockedAfterL) {
    // Buka modal saat terkunci → kunci dilepas otomatis, panel bisa diklik.
    // (Klik mouse tidak bisa dipakai di sini: saat terkunci, kursor memang
    // membeku di posisi kunci — jalan realistisnya keyboard H / Esc dulu.)
    await page.keyboard.press('h');
    await page.waitForTimeout(300);
    expect(await isLocked(page)).toBe(false);
    await expect(page.locator('#modal')).toContainText('PawPhone');
    await page.keyboard.press('Escape');
  } else {
    await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  }
  const paused = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { paused: boolean } } }).__vet;
    return v.game.paused;
  });
  expect(paused).toBe(false);
  expect(errors).toEqual([]);
});

test('HUD toggle terlihat + screenshot desktop 1280×720 tanpa console error', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await startGame(page);
  await page.waitForTimeout(1500);
  await expect(page.locator('#btn-pointer-lock')).toBeVisible();
  await expect(page.locator('#controls-hint')).toContainText('Drag mouse');
  await expect(page.locator('#controls-hint')).toContainText('Kunci/lepas mouse');
  await page.screenshot({ path: 'test-results/mouse-free-cursor.png' });
  expect(errors).toEqual([]);
});
