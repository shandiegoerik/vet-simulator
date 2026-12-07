import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    // Pakai Chrome sistem (cache Puppeteer) — unduhan Playwright diblokir proxy.
    launchOptions: {
      executablePath:
        process.env.CHROME_PATH ||
        '/home/hatch/.cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome',
    },
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    { name: 'chromium', use: { viewport: { width: 1280, height: 720 } } },
    {
      name: 'mobile-landscape',
      use: { ...devices['Pixel 5'], viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
    },
  ],
});
