// ── Orientasi landscape-only ───────────────────────────────────────────────
// Game dirancang untuk landscape. Potret = overlay + sim dijeda (bukan
// rotasi paksa dengan CSS). Semua fungsi di sini aman di lingkungan tanpa
// Screen Orientation API (headless / desktop lama).

/** Potret = tinggi viewport lebih besar dari lebar. */
export function isPortraitViewport(width: number, height: number): boolean {
  return height > width;
}

/**
 * Minta kunci orientasi landscape — best-effort setelah gestur pengguna.
 * Tidak pernah melempar: API tidak ada / ditolak / bukan fullscreen
 * (mis. iOS Safari) semuanya diabaikan diam-diam; overlay yang jadi fallback.
 */
export function tryLockLandscape(): void {
  try {
    const o = screen.orientation as unknown as
      | { lock?: (o: string) => Promise<void> }
      | undefined;
    const p = o?.lock?.('landscape');
    if (p && typeof p.catch === 'function') p.catch(() => { /* abaikan */ });
  } catch {
    /* abaikan */
  }
}
