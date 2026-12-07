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
