// ── HUD dalam game (sesuai ui-ux-preview.html) ────────────────────────────
import type { Game } from '../core/Game';
import { fmtRp, fmtClock, dayName } from '../data/customers';
import { PRODUCT_MAP } from '../data/products';
import { missionsForDay } from '../data/customers';
import { levelProgress } from '../core/Game';
import {
  DEFAULT_LAYOUT, LAYOUT_PRESETS, resolveLayout, sanitizeLayout,
} from '../systems/Layout';
import type { ControlId, ControlPos, LayoutMap } from '../systems/Layout';

export interface HudCallbacks {
  onOpenPhone: () => void;
  onOpenCheckout: () => void;
  onOpenServe: () => void;
  onOpenSettings: () => void;
  onInteract: () => void;
  onSelectSlot: (slot: number) => void;
  /** Toggle pointer lock opt-in (tombol 🎥 Kunci Mouse). */
  onTogglePointerLock: () => void;
}

export class HUD {
  private el: HTMLElement;
  private game: Game;
  private cb: HudCallbacks;
  private lastRender = '';
  selectedSlot = 1;
  private toastTimer: number | null = null;
  private lastOrderSig = '';
  // ── Layout tombol ──
  layoutEditing = false;
  private layoutDraft: Record<ControlId, ControlPos> = { ...DEFAULT_LAYOUT };
  private layoutSaved: LayoutMap = {};
  private layoutDrag: { id: ControlId; pointerId: number; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null = null;
  private layoutCallbacks: { onSave: (layout: LayoutMap) => void; onCancel: () => void } | null = null;

  /** Elemen HUD per id kontrol (ghost kartu pesanan ikut orderCard). */
  private layoutElements(): Array<{ id: ControlId; el: HTMLElement }> {
    const q = (id: string) => document.getElementById(id);
    const out: Array<{ id: ControlId; el: HTMLElement }> = [];
    const map: Array<[ControlId, string]> = [
      ['joystick', 'joystick'],
      ['interact', 'btn-touch-interact'],
      ['phone', 'btn-phone'],
      ['kasir', 'btn-checkout'],
      ['hotbar', 'hotbar'],
      ['settings', 'btn-settings'],
      ['orderCard', 'order-card'],
    ];
    for (const [id, domId] of map) {
      const el = q(domId);
      if (el) out.push({ id, el });
    }
    const ghost = q('order-card-ghost');
    if (ghost) out.push({ id: 'orderCard', el: ghost });
    return out;
  }

  /**
   * Terapkan layout tersimpan: setiap kontrol dipindah ke posisi % viewport
   * (pusat elemen). Tanpa entri tersimpan, posisi CSS bawaan dipakai.
   */
  applyLayout(saved: LayoutMap | undefined): void {
    this.layoutSaved = sanitizeLayout(saved);
    for (const { id, el } of this.layoutElements()) {
      const pos = this.layoutSaved[id];
      if (!pos) {
        // Kembali ke posisi CSS bawaan.
        el.style.removeProperty('left');
        el.style.removeProperty('top');
        el.style.removeProperty('right');
        el.style.removeProperty('bottom');
        el.style.removeProperty('transform');
        el.style.removeProperty('margin');
        continue;
      }
      el.style.position = 'absolute';
      el.style.left = `${pos.x}%`;
      el.style.top = `${pos.y}%`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.transform = 'translate(-50%, -50%)';
      el.style.margin = '0';
    }
  }

  /** Mulai mode ubah layout: game dijeda oleh main; di sini tampilkan toolbar. */
  startLayoutEdit(saved: LayoutMap | undefined, cb: { onSave: (layout: LayoutMap) => void; onCancel: () => void }): void {
    this.layoutCallbacks = cb;
    this.layoutSaved = sanitizeLayout(saved);
    this.layoutDraft = resolveLayout(saved);
    this.layoutEditing = true;
    this.el.classList.add('layout-edit');
    this.applyLayout(this.layoutDraft);
    // Kartu pesanan asli hanya tampil saat ada pesanan — di mode edit
    // tampilkan contohnya supaya posisinya tetap bisa diatur.
    const card = document.getElementById('order-card')!;
    const ghost = document.getElementById('order-card-ghost')!;
    if (card.style.display === 'none') {
      ghost.style.display = 'block';
      ghost.classList.add('draggable');
    }
    for (const { el } of this.layoutElements()) el.classList.add('draggable');
    document.getElementById('layout-toolbar')!.style.display = 'flex';
  }

  endLayoutEdit(): void {
    this.layoutEditing = false;
    this.layoutDrag = null;
    this.layoutCallbacks = null;
    this.el.classList.remove('layout-edit');
    document.getElementById('layout-toolbar')!.style.display = 'none';
    document.getElementById('order-card-ghost')!.style.display = 'none';
    for (const { el } of this.layoutElements()) el.classList.remove('draggable');
  }

  /** Terapkan preset ke draf (langsung terlihat, baru tersimpan via Simpan). */
  applyPreset(name: 'default' | 'kidal'): void {
    if (!this.layoutEditing) return;
    this.layoutDraft = { ...LAYOUT_PRESETS[name] };
    this.applyLayout(this.layoutDraft);
  }

  /** Reset draf ke posisi default (baru tersimpan via Simpan). */
  resetDraftToDefault(): void {
    this.applyPreset('default');
  }

  private setupLayoutDrag(): void {
    // Klik di mode edit tidak boleh memicu aksi tombol (HP, kasir, dsb.)
    // — kecuali tombol di toolbar layout itu sendiri.
    this.el.addEventListener('click', (e) => {
      if (!this.layoutEditing) return;
      if ((e.target as HTMLElement).closest('#layout-toolbar')) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);
    const start = (e: PointerEvent) => {
      if (!this.layoutEditing) return;
      const hit = (e.target as HTMLElement).closest<HTMLElement>('.draggable');
      if (!hit) return;
      const entry = this.layoutElements().find(({ el }) => el === hit || el.contains(hit));
      if (!entry) return;
      e.preventDefault();
      e.stopPropagation();
      const r = entry.el.getBoundingClientRect();
      const id = entry.id;
      this.layoutDrag = {
        id,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: ((r.left + r.width / 2) / window.innerWidth) * 100,
        origY: ((r.top + r.height / 2) / window.innerHeight) * 100,
        moved: false,
      };
      try { hit.setPointerCapture(e.pointerId); } catch { /* abaikan */ }
    };
    const move = (e: PointerEvent) => {
      const d = this.layoutDrag;
      if (!d || e.pointerId !== d.pointerId) return;
      const dx = ((e.clientX - d.startX) / window.innerWidth) * 100;
      const dy = ((e.clientY - d.startY) / window.innerHeight) * 100;
      if (Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) > 4) d.moved = true;
      const clamp = (n: number) => Math.min(98, Math.max(2, Math.round(n * 10) / 10));
      this.layoutDraft[d.id] = { x: clamp(d.origX + dx), y: clamp(d.origY + dy) };
      this.applyLayout(this.layoutDraft);
    };
    const end = (e: PointerEvent) => {
      if (this.layoutDrag && e.pointerId === this.layoutDrag.pointerId) this.layoutDrag = null;
    };
    this.el.addEventListener('pointerdown', start);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    // Toolbar
    document.getElementById('layout-preset-default')!.addEventListener('click', () => this.applyPreset('default'));
    document.getElementById('layout-preset-kidal')!.addEventListener('click', () => this.applyPreset('kidal'));
    document.getElementById('layout-reset')!.addEventListener('click', () => this.resetDraftToDefault());
    document.getElementById('layout-cancel')!.addEventListener('click', () => {
      const cb = this.layoutCallbacks;
      this.endLayoutEdit();
      this.applyLayout(this.layoutSaved);
      cb?.onCancel();
    });
    document.getElementById('layout-save')!.addEventListener('click', () => {
      const cb = this.layoutCallbacks;
      const draft = { ...this.layoutDraft };
      this.endLayoutEdit();
      cb?.onSave(draft);
    });
  }

  constructor(game: Game, cb: HudCallbacks) {
    this.game = game;
    this.cb = cb;
    this.el = document.getElementById('hud')!;
    this.el.innerHTML = `
      <div class="hud-top">
        <div class="cluster">
          <div class="pill"><div class="tiny" id="hud-day">HARI 1 · SENIN</div><div class="val"><span id="hud-clock">08:00</span> <span class="phase" id="hud-phase">● Persiapan</span></div></div>
          <div class="pill"><div class="tiny">Saldo kas</div><div class="val" id="hud-cash">Rp 0</div></div>
          <div class="pill"><div class="tiny">Reputasi</div><div class="val" id="hud-rep">★ 50</div></div>
        </div>
        <div class="cluster">
          <div class="pill"><div class="tiny" id="hud-level">Level 1 · Pet Shop Pemula</div><div class="val" id="hud-xp">0 / 120 XP</div><div class="xp"><i id="hud-xpbar"></i></div></div>
          <button class="tool" id="btn-pointer-lock" aria-label="Kunci mouse untuk mouse-look" title="Kunci mouse (L) — Esc untuk melepas">🎥<small>Kunci Mouse</small></button>
          <button class="tool" id="btn-settings" aria-label="Pengaturan">⚙</button>
        </div>
      </div>
      <div id="lock-hint" style="display:none">🔓 Mouse terkunci — tekan <b>Esc</b> untuk melepas · <b>L</b> juga bisa</div>
      <div class="hud-mid">
        <div class="panel mission" id="mission-panel"><div class="tiny">Misi hari ini</div><div id="mission-list"></div></div>
      </div>
      <div class="panel order" id="order-card" style="display:none"></div>
      <div class="panel order" id="order-card-ghost" style="display:none"><div class="tiny">Pesanan · contoh</div><h3>Pelanggan &amp; Hewan 🐾</h3><div class="itemline"><span>Barang contoh</span><b>0/1</b></div><div class="note">Kartu pesanan — seret untuk memindah</div></div>
      <div id="layout-toolbar" style="display:none">
        <span>✥ <b>Ubah Layout</b> — seret tombol ke posisi baru</span>
        <button id="layout-preset-default" type="button">Default</button>
        <button id="layout-preset-kidal" type="button">Kidal</button>
        <button id="layout-reset" type="button">Reset Default</button>
        <button id="layout-cancel" type="button">Batal</button>
        <button id="layout-save" type="button" class="primary">Simpan</button>
      </div>
      <div class="tpp-dot" aria-hidden="true"></div>
      <button class="prompt" id="interact-prompt" style="display:none"></button>
      <div class="hud-bottom">
        <div class="hint" id="controls-hint">Drag mouse · Putar kamera &nbsp;|&nbsp; L · Kunci/lepas mouse &nbsp;|&nbsp; Klik pelanggan / tombol Layani → klik katalog → otomatis terbayar &nbsp;|&nbsp; W A S D · Jalan &nbsp;|&nbsp; H · HP</div>
        <div class="slots" id="hotbar"></div>
        <div class="tools">
          <button class="tool" id="btn-phone">📱<small>HP · H</small></button>
          <button class="tool" id="btn-checkout">🛒<small>Kasir</small></button>
        </div>
      </div>
      <div id="touch-ui" style="display:none">
        <div id="joystick"><div id="joystick-knob"></div></div>
        <button id="btn-touch-interact">E</button>
      </div>
      <div id="rotate-overlay" style="display:none"><div><span class="rotate-icon">📱🔄</span>Putar HP ke <b>landscape</b> untuk bermain —<br>game ini dirancang untuk layar lebar</div></div>
      <div id="toast" role="status"></div>
      <div id="tutorial-bar" style="display:none"></div>
    `;
    document.getElementById('btn-settings')!.addEventListener('click', () => cb.onOpenSettings());
    document.getElementById('btn-pointer-lock')!.addEventListener('click', () => cb.onTogglePointerLock());
    document.getElementById('btn-phone')!.addEventListener('click', () => cb.onOpenPhone());
    document.getElementById('btn-checkout')!.addEventListener('click', () => cb.onOpenCheckout());
    document.getElementById('interact-prompt')!.addEventListener('click', () => cb.onInteract());
    document.getElementById('btn-touch-interact')!.addEventListener('click', () => cb.onInteract());
    this.buildHotbar();
    this.setupJoystick();
    this.setupRotateOverlay();
    this.applyLayout(this.game.state.settings.layout);
    this.setupLayoutDrag();
  }

  private buildHotbar(): void {
    const bar = document.getElementById('hotbar')!;
    bar.innerHTML = '';
    for (let i = 1; i <= 4; i++) {
      const b = document.createElement('button');
      b.className = 'slot' + (i === this.selectedSlot ? ' sel' : '');
      b.dataset.slot = String(i);
      b.setAttribute('aria-label', `Slot ${i}`);
      b.addEventListener('click', () => this.cb.onSelectSlot(i));
      bar.appendChild(b);
    }
  }

  /** Joystick virtual kiri: menulis ke player.keys lewat callback window. */
  private setupJoystick(): void {
    const joy = document.getElementById('joystick')!;
    const knob = document.getElementById('joystick-knob')!;
    let activeId: number | null = null;
    const update = (t: Touch) => {
      const r = joy.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = (t.clientX - cx) / (r.width / 2);
      let dy = (t.clientY - cy) / (r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
      const keys = (window as unknown as { __joyKeys?: Set<string> }).__joyKeys;
      if (keys) {
        keys.delete('KeyW'); keys.delete('KeyS'); keys.delete('KeyA'); keys.delete('KeyD');
        if (dy < -0.35) keys.add('KeyW');
        if (dy > 0.35) keys.add('KeyS');
        if (dx < -0.35) keys.add('KeyA');
        if (dx > 0.35) keys.add('KeyD');
      }
    };
    joy.addEventListener('touchstart', (e) => {
      if (this.layoutEditing) return; // di mode edit, joystick diseret, bukan dipakai jalan
      e.preventDefault();
      activeId = e.changedTouches[0].identifier;
      update(e.changedTouches[0]);
    }, { passive: false });
    joy.addEventListener('touchmove', (e) => {
      if (this.layoutEditing) return;
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) if (t.identifier === activeId) update(t);
    }, { passive: false });
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === activeId) {
          activeId = null;
          knob.style.transform = 'translate(0,0)';
          const keys = (window as unknown as { __joyKeys?: Set<string> }).__joyKeys;
          keys?.delete('KeyW'); keys?.delete('KeyS'); keys?.delete('KeyA'); keys?.delete('KeyD');
        }
      }
    };
    joy.addEventListener('touchend', end);
    joy.addEventListener('touchcancel', end);
  }

  private setupRotateOverlay(): void {
    // Overlay potret dikendalikan main.ts (setRotateOverlayVisible) supaya
    // tampilnya sinkron dengan jeda sim. Di sini hanya urusan touch-ui.
    const checkTouch = () => {
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const touchUi = document.getElementById('touch-ui')!;
      touchUi.style.display = isTouch || this.layoutEditing ? 'block' : 'none';
      document.getElementById('controls-hint')!.style.display = isTouch ? 'none' : 'block';
      // Pointer lock hanya untuk mouse desktop — di sentuh tombolnya disembunyikan.
      document.getElementById('btn-pointer-lock')!.style.display = isTouch ? 'none' : '';
    };
    window.addEventListener('resize', checkTouch);
    window.addEventListener('orientationchange', checkTouch);
    checkTouch();
  }

  /** Perbarui label tombol kunci mouse + hint lepas saat status lock berubah. */
  setPointerLocked(locked: boolean): void {
    const btn = document.getElementById('btn-pointer-lock')!;
    btn.innerHTML = locked ? '🔓<small>Lepas Mouse</small>' : '🎥<small>Kunci Mouse</small>';
    btn.classList.toggle('active', locked);
    btn.setAttribute('aria-label', locked ? 'Lepas kunci mouse' : 'Kunci mouse untuk mouse-look');
    document.getElementById('lock-hint')!.style.display = locked ? 'block' : 'none';
  }

  /** Tampilkan/sembunyikan overlay "putar ke landscape". */
  setRotateOverlayVisible(show: boolean): void {
    document.getElementById('rotate-overlay')!.style.display = show ? 'flex' : 'none';
  }

  toast(text: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
    const t = document.getElementById('toast')!;
    t.textContent = text;
    t.className = 'show ' + kind;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { t.className = ''; }, 3200);
  }

  setPrompt(text: string | null): void {
    const p = document.getElementById('interact-prompt')!;
    if (!text) { p.style.display = 'none'; return; }
    p.style.display = 'block';
    p.innerHTML = `<span class="key">E</span> ${text}`;
  }

  render(): void {
    const s = this.game.state;
    const key = JSON.stringify([
      s.day, Math.floor(s.minute), s.cash, s.reputation, s.xp, s.level, s.phase,
      s.inventory, s.customers.map((c) => [c.id, c.state, Math.round(c.patience), Math.round(c.waitPatience), c.order]),
      s.missionProgress, s.missionClaims, s.deliveries.map((d) => [d.id, d.status, Math.ceil(d.remainingSec)]),
      s.tutorial, this.selectedSlot,
    ]);
    if (key === this.lastRender) return;
    this.lastRender = key;

    document.getElementById('hud-day')!.textContent = `HARI ${s.day} · ${dayName(s.day).toUpperCase()}`;
    document.getElementById('hud-clock')!.textContent = fmtClock(s.minute);
    const phaseLabel: Record<string, string> = { PREP: '● Persiapan', OPEN: '● Buka', CLOSING: '● Tutup', REPORT: '● Laporan' };
    document.getElementById('hud-phase')!.textContent = phaseLabel[s.phase];
    document.getElementById('hud-cash')!.textContent = fmtRp(s.cash);
    document.getElementById('hud-rep')!.textContent = `★ ${Math.round(s.reputation)}`;
    const prog = levelProgress(s.xp, s.level);
    document.getElementById('hud-level')!.textContent = `Level ${s.level} · ${this.levelName()}`;
    document.getElementById('hud-xp')!.textContent = prog.next ? `${s.xp} / ${prog.next} XP` : `${s.xp} XP · Maks`;
    document.getElementById('hud-xpbar')!.style.width = `${Math.round(prog.pct * 100)}%`;

    // Misi
    const missions = missionsForDay(s.day);
    document.getElementById('mission-list')!.innerHTML = missions.map((m) => {
      const p = s.missionProgress[m.id] ?? 0;
      const claimed = s.missionClaims.includes(m.id);
      const done = p >= m.target;
      return `<div class="itemline"><span>${claimed ? '✓ ' : ''}${m.title}</span><b>${Math.min(p, m.target)}/${m.target}${done && !claimed ? ' · klaim di HP' : ''}</b></div>`;
    }).join('') + `<div class="note">Hadiah misi diklaim lewat HP → Misi</div>`;

    // Kartu pesanan (hanya saat ada pelanggan di kasir).
    // Isi kartu hanya dibangun ulang bila pesanannya berubah — tombol
    // "Layani" tidak boleh dicopot dari DOM tiap detik (kesabaran menipis)
    // karena klik pengguna/tes akan gagal.
    const cust = this.game.frontCustomer;
    const card = document.getElementById('order-card')!;
    if (cust && cust.state === 'request') {
      card.style.display = 'block';
      const total = Object.entries(cust.order).reduce((sum, [sku, q]) => sum + q * cust.quote[sku], 0);
      const sig = JSON.stringify([cust.id, cust.order, s.inventory.checkout, total]);
      if (sig !== this.lastOrderSig) {
        this.lastOrderSig = sig;
        card.innerHTML = `
          <div class="tiny">Pesanan · ${cust.name}</div>
          <h3>${cust.name} &amp; ${cust.petName} 🐾</h3>
          ${Object.entries(cust.order).map(([sku, q]) => {
            const have = s.inventory.checkout[sku] ?? 0;
            return `<div class="itemline"><span>${have >= q ? '✓ ' : ''}${PRODUCT_MAP[sku].icon} ${PRODUCT_MAP[sku].name}</span><b>${have}/${q} · ${fmtRp(cust.quote[sku] * q)}</b></div>`;
          }).join('')}
          <div class="itemline"><span><b>Total</b></span><b>${fmtRp(total)}</b></div>
          <div class="tiny" style="margin-top:8px">Kesabaran · <span id="order-patience-pct"></span></div>
          <div class="patience"><i id="order-patience-bar"></i></div>
          <button class="primary serve-pulse" id="btn-serve" style="width:100%;margin-top:10px">🛒 Layani — klik katalog, otomatis bayar</button>`;
        document.getElementById('btn-serve')?.addEventListener('click', () => this.cb.onOpenServe());
      }
      // Kesabaran diperbarui di tempat, tanpa membangun ulang kartu.
      const pct = Math.round((cust.patience / cust.patienceMax) * 100);
      const pctEl = document.getElementById('order-patience-pct');
      if (pctEl) pctEl.textContent = `${pct}%`;
      const barEl = document.getElementById('order-patience-bar') as HTMLElement | null;
      if (barEl) barEl.style.width = `${pct}%`;
    } else {
      card.style.display = 'none';
      this.lastOrderSig = '';
    }

    // Hotbar: 4 slot dari carry (urutan SKU)
    const carrySkus = Object.keys(s.inventory.carry);
    const slots = document.querySelectorAll('#hotbar .slot');
    slots.forEach((el, i) => {
      const sku = carrySkus[i];
      const btn = el as HTMLButtonElement;
      btn.classList.toggle('sel', i + 1 === this.selectedSlot);
      if (sku) {
        btn.innerHTML = `<small>${i + 1}</small>${PRODUCT_MAP[sku].icon}<b>${s.inventory.carry[sku]}</b>`;
      } else {
        btn.innerHTML = `<small>${i + 1}</small>·`;
      }
    });

    // Tutorial
    const bar = document.getElementById('tutorial-bar')!;
    if (!s.tutorial.complete) {
      const steps = [
        'Langkah 1/5: Klik pelanggan / tombol Layani — lalu klik barang di katalog sampai keranjang cocok, otomatis terbayar.',
        'Langkah 2/5: Penjualan selesai otomatis saat keranjang cocok persis — tanpa tombol bayar.',
        'Langkah 3/5: Buka HP (H) → Supplier — pesan stok.',
        'Langkah 4/5: Ambil kotak pengiriman di depan toko (E).',
        'Langkah 5/5: Buka toko lewat pintu / tombol Buka Toko.',
      ];
      bar.style.display = 'block';
      bar.innerHTML = `${steps[Math.min(s.tutorial.step, 4)]} <button id="tutorial-skip">Lewati</button>`;
      document.getElementById('tutorial-skip')!.addEventListener('click', () => this.game.skipTutorial());
    } else {
      bar.style.display = 'none';
    }
  }

  private levelName(): string {
    const names: Record<number, string> = { 1: 'Pet Shop Pemula', 2: 'Pet Shop Berkembang', 3: 'Basic Grooming', 4: 'Pet Care Center', 5: 'Mini Vet Clinic' };
    return names[this.game.state.level] ?? 'Pet Shop';
  }
}
