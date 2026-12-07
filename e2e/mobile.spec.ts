import { test, expect } from '@playwright/test';

// Hanya relevan di proyek mobile-landscape (perangkat sentuh).
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-landscape', 'hanya mobile-landscape');
});

// Mobile landscape (844×390, sentuhan): HUD, joystick, tombol E, overlay portrait.

test('mobile landscape: HUD + joystick + tombol interaksi tampil', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.tap('#btn-newgame');
  await page.tap('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#touch-ui')).toBeVisible();
  await expect(page.locator('#joystick')).toBeVisible();
  await expect(page.locator('#btn-touch-interact')).toBeVisible();
  // Tidak ada scroll horizontal
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test('mobile portrait: overlay putar perangkat tampil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.tap('#btn-newgame');
  await page.tap('#btn-confirm-new');
  await expect(page.locator('#rotate-overlay')).toBeVisible();
});

test('mobile portrait: sim dijeda, kembali landscape lanjut lagi', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.tap('#btn-newgame');
  await page.tap('#btn-confirm-new');
  await expect(page.locator('#rotate-overlay')).toBeVisible();
  // Sim membeku di potret: menit & paused
  const m0 = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { state: { minute: number }, paused: boolean } } }).__vet;
    return { minute: v.game.state.minute, paused: v.game.paused };
  });
  expect(m0.paused).toBe(true);
  await page.waitForTimeout(2000);
  const m1 = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { state: { minute: number } } } }).__vet;
    return v.game.state.minute;
  });
  expect(m1).toBe(m0.minute);
  // Putar ke landscape: overlay hilang, sim jalan lagi
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('#rotate-overlay')).toBeHidden();
  const resumed = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { paused: boolean } } }).__vet;
    return v.game.paused;
  });
  expect(resumed).toBe(false);
});

test('mobile: ubah layout — seret tombol HP, simpan, tetap tersimpan setelah reload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.tap('#btn-newgame');
  await page.tap('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeVisible();
  // Buka Pengaturan → Ubah Layout Tombol
  await page.tap('#btn-settings');
  await expect(page.locator('#modal')).toContainText('Layout Tombol');
  await page.tap('[data-action="edit-layout"]');
  await expect(page.locator('#layout-toolbar')).toBeVisible();
  await expect(page.locator('#hud')).toHaveClass(/layout-edit/);
  // Sim dijeda saat mode edit
  const paused = await page.evaluate(() => {
    const v = (window as unknown as { __vet: { game: { paused: boolean } } }).__vet;
    return v.game.paused;
  });
  expect(paused).toBe(true);
  // Seret tombol HP ke kiri sejauh 100px (mouse = pointer events)
  const box = (await page.locator('#btn-phone').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 100, cy, { steps: 10 });
  await page.mouse.up();
  await page.tap('#layout-save');
  await expect(page.locator('#layout-toolbar')).toBeHidden();
  // Layout tersimpan langsung di localStorage (tanpa menunggu autosave)
  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem('vet-simulator.save.v1')!;
    return JSON.parse(raw).settings.layout;
  });
  expect(saved.phone).toBeDefined();
  expect(saved.phone.x).toBeLessThan(88);
  expect(saved.phone.x).toBeGreaterThan(50);
  // Setelah reload + lanjutkan, posisi HP tetap di tempat baru
  await page.reload();
  await page.tap('#btn-continue');
  const left = await page.locator('#btn-phone').evaluate((el) => (el as HTMLElement).style.left);
  expect(left).toBe(`${saved.phone.x}%`);
});

test('mobile: preset Kidal lalu Reset Default', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.tap('#btn-newgame');
  await page.tap('#btn-confirm-new');
  await page.tap('#btn-settings');
  await page.tap('[data-action="edit-layout"]');
  await page.tap('#layout-preset-kidal');
  await page.tap('#layout-save');
  const kidal = await page.evaluate(() => {
    const raw = localStorage.getItem('vet-simulator.save.v1')!;
    return JSON.parse(raw).settings.layout;
  });
  expect(kidal.joystick.x).toBeGreaterThan(50);
  expect(kidal.phone.x).toBeLessThan(50);
  // Reset Default dari Pengaturan
  await page.tap('#btn-settings');
  await page.tap('[data-action="reset-layout"]');
  const reset = await page.evaluate(() => {
    const raw = localStorage.getItem('vet-simulator.save.v1')!;
    return JSON.parse(raw).settings.layout;
  });
  expect(reset.joystick.x).toBe(8);
  expect(reset.phone.x).toBe(88);
  await expect(page.locator('#modal')).toContainText('Layout Tombol');
});

test('mobile: Batal membatalkan draf layout', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.tap('#btn-newgame');
  await page.tap('#btn-confirm-new');
  await page.tap('#btn-settings');
  await page.tap('[data-action="edit-layout"]');
  // Seret tombol Kasir, lalu Batal
  const box = (await page.locator('#btn-checkout').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 120, cy, { steps: 10 });
  await page.mouse.up();
  await page.tap('#layout-cancel');
  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem('vet-simulator.save.v1')!;
    return JSON.parse(raw).settings.layout;
  });
  // Tidak ada layout tersimpan (draf dibuang)
  expect(saved === undefined || saved.kasir === undefined).toBe(true);
});

test('mobile: HP bisa dibuka lewat tombol', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.tap('#btn-newgame');
  await page.tap('#btn-confirm-new');
  await page.tap('#btn-phone');
  await expect(page.locator('#modal')).toContainText('PawPhone');
  await expect(page.locator('.phonetabs')).toBeVisible();
});
