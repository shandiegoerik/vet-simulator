import { test, expect } from '@playwright/test';

// Cek visual rendering: kamera tidak boleh runtuh ke kepala pemain saat
// pemain menempel dinding (dulu jarak kamera jatuh ke ~0,7 m dan topi
// memenuhi layar), dan tidak boleh ada error konsol dari sudut mana pun.
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#btn-newgame');
  await page.click('#btn-confirm-new');
  await expect(page.locator('#hud')).toBeVisible();
});

async function setView(page: any, x: number, z: number, yaw: number, pitch: number) {
  await page.evaluate(
    ([x, z, yaw, pitch]: number[]) => {
      const v = (window as unknown as { __vet: { player: { x: number; z: number; yaw: number; pitch: number } } }).__vet;
      v.player.x = x;
      v.player.z = z;
      v.player.yaw = yaw;
      v.player.pitch = pitch;
    },
    [x, z, yaw, pitch],
  );
  // Kamera dihaluskan (lerp) — tunggu sampai konvergen ke posisi hitungan.
  await page.waitForTimeout(600);
}

async function camDist(page: any) {
  return page.evaluate(() => {
    const v = (window as unknown as { __vet: {
      player: { x: number; z: number };
      scene: { camera: { position: { x: number; y: number; z: number } } };
    } }).__vet;
    const c = v.scene.camera.position;
    const p = v.player;
    return Math.hypot(c.x - p.x, c.y - 1.3, c.z - p.z);
  });
}

test('rendering: kamera tidak runtuh saat menempel dinding + tanpa error konsol', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shots: Array<[string, number, number, number, number]> = [
    ['spawn', 0, 1.0, -0.1, 0.32],
    ['dinding-belakang', 0, -4.3, Math.PI, 0.32],
    ['pintu-selatan', 0, 4.3, 0, 0.32],
    ['dinding-kanan', 3.4, 0, Math.PI / 2, 0.32],
    ['dinding-kiri-jendela', -3.4, 1.5, Math.PI / 2, 0.32],
    ['pintu-grooming-klinik', 2.0, -0.5, -Math.PI / 2, 0.32],
    ['pitch-max', 0, 0, 0, 0.6],
    ['pitch-min', 0, 0, 0, -0.15],
    ['dekat-rak-A', -2.8, -1.5, Math.PI / 2, 0.32],
    ['sudut-toko', -3.3, -3.8, Math.PI * 0.75, 0.32],
    ['dekat-kasir', 1.5, 1.0, -0.6, 0.32],
    ['belakang-rak-B', 0, -3.9, Math.PI, 0.32],
  ];
  for (const [name, x, z, yaw, pitch] of shots) {
    await setView(page, x, z, yaw, pitch);
    const d = await camDist(page);
    // ≥1,5 m (batas teori 1,6 m; toleransi 0,1 untuk lerp yang belum
    // 100% konvergen) — di bawah itu kepala karakter memenuhi layar.
    expect(d, `jarak kamera di sudut ${name}`).toBeGreaterThanOrEqual(1.5);
    await page.screenshot({ path: `test-results/render-${name}.png` });
  }
  expect(errors).toEqual([]);
});
