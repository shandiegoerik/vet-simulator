// ── Layout tombol yang bisa diubah pengguna ────────────────────────────────
// Posisi disimpan sebagai persentase viewport (pusat elemen) supaya tahan
// di berbagai ukuran layar. Murni (tanpa DOM) — bisa diuji tanpa browser.
export type ControlId =
  | 'joystick'
  | 'interact'
  | 'phone'
  | 'kasir'
  | 'hotbar'
  | 'settings'
  | 'orderCard';

export interface ControlPos {
  x: number; // 0..100 (% lebar viewport, pusat elemen)
  y: number; // 0..100 (% tinggi viewport, pusat elemen)
}

export type LayoutMap = Partial<Record<ControlId, ControlPos>>;

export const CONTROL_IDS: ControlId[] = [
  'joystick',
  'interact',
  'phone',
  'kasir',
  'hotbar',
  'settings',
  'orderCard',
];

export const CONTROL_LABELS: Record<ControlId, string> = {
  joystick: 'Joystick',
  interact: 'Tombol interaksi (E)',
  phone: 'Tombol HP',
  kasir: 'Tombol Kasir',
  hotbar: 'Hotbar (slot 1–4)',
  settings: 'Tombol jeda / pengaturan',
  orderCard: 'Kartu pesanan',
};

// Posisi default ≈ posisi CSS bawaan (pusat elemen, diukur di 844×390).
export const DEFAULT_LAYOUT: Record<ControlId, ControlPos> = {
  joystick: { x: 8, y: 72 },
  interact: { x: 94, y: 74 },
  phone: { x: 88, y: 91 },
  kasir: { x: 95, y: 91 },
  hotbar: { x: 50, y: 93 },
  settings: { x: 97, y: 7 },
  orderCard: { x: 88, y: 38 },
};

// Kidal (left-handed): joystick + interaksi di kanan, HP/Kasir di kiri.
export const KIDAL_LAYOUT: Record<ControlId, ControlPos> = {
  ...DEFAULT_LAYOUT,
  joystick: { x: 93, y: 74 },
  interact: { x: 84, y: 74 },
  phone: { x: 7, y: 91 },
  kasir: { x: 14, y: 91 },
  settings: { x: 3, y: 7 },
};

export const LAYOUT_PRESETS: Record<'default' | 'kidal', Record<ControlId, ControlPos>> = {
  default: DEFAULT_LAYOUT,
  kidal: KIDAL_LAYOUT,
};

function isPos(v: unknown): v is ControlPos {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const p = v as Record<string, unknown>;
  return typeof p.x === 'number' && Number.isFinite(p.x)
    && typeof p.y === 'number' && Number.isFinite(p.y);
}

const clampPct = (n: number): number => Math.min(98, Math.max(2, Math.round(n * 10) / 10));

/**
 * Bersihkan layout dari save/impor: buang id tak dikenal & nilai bukan angka,
 * jepit ke 2–98%. Tidak pernah melempar; layout rusak → sebagian/diabaikan.
 */
export function sanitizeLayout(input: unknown): LayoutMap {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return {};
  const out: LayoutMap = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (!CONTROL_IDS.includes(k as ControlId)) continue;
    if (!isPos(v)) continue;
    out[k as ControlId] = { x: clampPct(v.x), y: clampPct(v.y) };
  }
  return out;
}

/** Gabungkan layout tersimpan di atas default (untuk pratinjau edit). */
export function resolveLayout(saved: LayoutMap | undefined): Record<ControlId, ControlPos> {
  return { ...DEFAULT_LAYOUT, ...sanitizeLayout(saved) };
}
