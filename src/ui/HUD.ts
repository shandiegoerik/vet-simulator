// ── HUD dalam game (sesuai ui-ux-preview.html) ────────────────────────────
import type { Game } from '../core/Game';
import { fmtRp, fmtClock, dayName } from '../data/customers';
import { PRODUCT_MAP } from '../data/products';
import { missionsForDay } from '../data/customers';
import { levelProgress } from '../core/Game';

export interface HudCallbacks {
  onOpenPhone: () => void;
  onOpenCheckout: () => void;
  onOpenServe: () => void;
  onOpenSettings: () => void;
  onInteract: () => void;
  onSelectSlot: (slot: number) => void;
}

export class HUD {
  private el: HTMLElement;
  private game: Game;
  private cb: HudCallbacks;
  private lastRender = '';
  selectedSlot = 1;
  private toastTimer: number | null = null;
  private lastOrderSig = '';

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
          <button class="tool" id="btn-settings" aria-label="Pengaturan">⚙</button>
        </div>
      </div>
      <div class="hud-mid">
        <div class="panel mission" id="mission-panel"><div class="tiny">Misi hari ini</div><div id="mission-list"></div></div>
        <div class="panel order" id="order-card" style="display:none"></div>
      </div>
      <div class="tpp-dot" aria-hidden="true"></div>
      <button class="prompt" id="interact-prompt" style="display:none"></button>
      <div class="hud-bottom">
        <div class="hint" id="controls-hint">Klik pelanggan / tombol Layani → klik barang di katalog → otomatis terbayar &nbsp;|&nbsp; W A S D · Jalan &nbsp;|&nbsp; Mouse / Drag · Putar kamera &nbsp;|&nbsp; H · HP</div>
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
      <div id="rotate-overlay" style="display:none"><div>🔄 Putar perangkat ke <b>landscape</b> untuk bermain</div></div>
      <div id="toast" role="status"></div>
      <div id="tutorial-bar" style="display:none"></div>
    `;
    document.getElementById('btn-settings')!.addEventListener('click', () => cb.onOpenSettings());
    document.getElementById('btn-phone')!.addEventListener('click', () => cb.onOpenPhone());
    document.getElementById('btn-checkout')!.addEventListener('click', () => cb.onOpenCheckout());
    document.getElementById('interact-prompt')!.addEventListener('click', () => cb.onInteract());
    document.getElementById('btn-touch-interact')!.addEventListener('click', () => cb.onInteract());
    this.buildHotbar();
    this.setupJoystick();
    this.setupRotateOverlay();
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
      e.preventDefault();
      activeId = e.changedTouches[0].identifier;
      update(e.changedTouches[0]);
    }, { passive: false });
    joy.addEventListener('touchmove', (e) => {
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
    const check = () => {
      const ov = document.getElementById('rotate-overlay')!;
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const portrait = window.innerHeight > window.innerWidth;
      ov.style.display = isTouch && portrait && window.innerWidth < 700 ? 'flex' : 'none';
      const touchUi = document.getElementById('touch-ui')!;
      touchUi.style.display = isTouch ? 'block' : 'none';
      document.getElementById('controls-hint')!.style.display = isTouch ? 'none' : 'block';
    };
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    check();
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
