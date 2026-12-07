// ── Unit test layout tombol + orientasi landscape-only ─────────────────────
import { describe, it, expect } from 'vitest';
import {
  CONTROL_IDS, DEFAULT_LAYOUT, KIDAL_LAYOUT, resolveLayout, sanitizeLayout,
} from '../src/systems/Layout';
import { isPortraitViewport } from '../src/systems/Orientation';
import { Game, newGameState } from '../src/core/Game';
import { validateSave } from '../src/systems/Save';

describe('sanitizeLayout', () => {
  it('menerima posisi valid apa adanya', () => {
    const out = sanitizeLayout({ joystick: { x: 10, y: 70 }, phone: { x: 90, y: 20 } });
    expect(out).toEqual({ joystick: { x: 10, y: 70 }, phone: { x: 90, y: 20 } });
  });
  it('menjepit ke 2–98%', () => {
    const out = sanitizeLayout({ joystick: { x: -5, y: 250 }, phone: { x: 0, y: 100 } });
    expect(out.joystick).toEqual({ x: 2, y: 98 });
    expect(out.phone).toEqual({ x: 2, y: 98 });
  });
  it('membuang id tak dikenal & nilai bukan angka', () => {
    const out = sanitizeLayout({
      joystick: { x: 10, y: 10 },
      tombolRahasia: { x: 50, y: 50 },
      phone: { x: 'kanan', y: 20 },
      kasir: null,
      hotbar: { x: NaN, y: 50 },
    });
    expect(out).toEqual({ joystick: { x: 10, y: 10 } });
  });
  it('mengembalikan {} untuk input sampah', () => {
    expect(sanitizeLayout(null)).toEqual({});
    expect(sanitizeLayout('acak')).toEqual({});
    expect(sanitizeLayout([1, 2])).toEqual({});
    expect(sanitizeLayout(undefined)).toEqual({});
  });
});

describe('preset layout', () => {
  it('default & kidal mencakup semua kontrol', () => {
    for (const id of CONTROL_IDS) {
      expect(DEFAULT_LAYOUT[id]).toBeDefined();
      expect(KIDAL_LAYOUT[id]).toBeDefined();
    }
  });
  it('kidal: joystick & interaksi di kanan, HP/Kasir di kiri', () => {
    expect(KIDAL_LAYOUT.joystick.x).toBeGreaterThan(50);
    expect(KIDAL_LAYOUT.interact.x).toBeGreaterThan(50);
    expect(KIDAL_LAYOUT.phone.x).toBeLessThan(50);
    expect(KIDAL_LAYOUT.kasir.x).toBeLessThan(50);
  });
  it('default: joystick di kiri, HP/Kasir di kanan', () => {
    expect(DEFAULT_LAYOUT.joystick.x).toBeLessThan(50);
    expect(DEFAULT_LAYOUT.phone.x).toBeGreaterThan(50);
  });
  it('resolveLayout: tersimpan menimpa default, sisanya default', () => {
    const r = resolveLayout({ phone: { x: 20, y: 20 } });
    expect(r.phone).toEqual({ x: 20, y: 20 });
    expect(r.joystick).toEqual(DEFAULT_LAYOUT.joystick);
  });
});

describe('isPortraitViewport', () => {
  it('tinggi > lebar = potret', () => {
    expect(isPortraitViewport(390, 844)).toBe(true);
    expect(isPortraitViewport(844, 390)).toBe(false);
    expect(isPortraitViewport(720, 720)).toBe(false);
  });
});

describe('layout di save', () => {
  it('save lama tanpa layout tetap valid & load memberi layout kosong', () => {
    const s = newGameState('Paw & Care');
    expect(s.settings.layout).toBeUndefined();
    expect(validateSave(s).ok).toBe(true);
    const g = new Game(s);
    g.load(s);
    expect(g.state.settings.layout).toEqual({});
  });
  it('save dengan layout valid tetap valid', () => {
    const s = newGameState('Paw & Care');
    s.settings.layout = { joystick: { x: 20, y: 60 }, phone: { x: 80, y: 30 } };
    expect(validateSave(s).ok).toBe(true);
    const g = new Game(s);
    g.load(s);
    expect(g.state.settings.layout).toEqual({ joystick: { x: 20, y: 60 }, phone: { x: 80, y: 30 } });
  });
  it('save dengan layout rusak tidak ditolak, tapi dibersihkan saat load', () => {
    const s = newGameState('Paw & Care');
    (s.settings as unknown as Record<string, unknown>).layout = {
      joystick: { x: 500, y: -20 },
      tidakAda: { x: 1, y: 1 },
    };
    expect(validateSave(s).ok).toBe(true);
    const g = new Game(s);
    g.load(s);
    expect(g.state.settings.layout).toEqual({ joystick: { x: 98, y: 2 } });
  });
  it('save dengan layout bukan objek ditolak', () => {
    const s = newGameState('Paw & Care');
    (s.settings as unknown as Record<string, unknown>).layout = 'acak';
    expect(validateSave(s).ok).toBe(false);
  });
});

describe('potret menjeda sim (level Game)', () => {
  it('game.paused membekukan tick', () => {
    const g = new Game(newGameState('Paw & Care', false));
    g.openShop();
    const m0 = g.state.minute;
    g.paused = true;
    g.tick(10, true);
    expect(g.state.minute).toBe(m0);
    g.paused = false;
    g.tick(10, true);
    expect(g.state.minute).toBeGreaterThan(m0);
  });
});
