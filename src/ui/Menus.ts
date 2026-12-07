// ── Menu & modal: judul, HP, kasir, rak, laporan, pengaturan, jeda ───────
import type { Game } from '../core/Game';
import { fmtRp, fmtClock } from '../data/customers';
import { PRODUCT_MAP, PRODUCTS, priceBounds, unlockedProducts } from '../data/products';
import { UPGRADES, levelDef } from '../data/levels';
import { missionsForDay } from '../data/customers';
import { orderTotalWithFee } from '../systems/Economy';
import type { Stock } from '../types';

export interface MenuCallbacks {
  onModalOpen: () => void;
  onModalClose: () => void;
  onNewGame: (shopName: string, tutorial: boolean) => void;
  onContinue: () => void;
  onQuitToTitle: () => void;
  onExportSave: () => void;
  onImportSave: (file: File) => void;
  onQualityChange: (q: 'low' | 'medium' | 'high') => void;
  onEditLayout: (fromTitle: boolean) => void;
  onLayoutReset: () => void;
}

type PhoneTab = 'home' | 'supplier' | 'price' | 'upgrade' | 'ledger' | 'mission';

export class Menus {
  private game: Game;
  private cb: MenuCallbacks;
  private overlay: HTMLElement;
  private modal: HTMLElement;
  private supplierCart: Stock = {};

  constructor(game: Game, cb: MenuCallbacks) {
    this.game = game;
    this.cb = cb;
    this.overlay = document.getElementById('overlay')!;
    this.modal = document.getElementById('modal')!;
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  get isOpen(): boolean {
    return this.overlay.classList.contains('open');
  }

  open(html: string, phone = false, silent = false): void {
    this.modal.className = 'modal' + (phone ? ' phone' : '');
    this.modal.innerHTML = html;
    this.overlay.classList.add('open');
    if (!silent) this.cb.onModalOpen();
    const first = this.modal.querySelector<HTMLElement>('button, input, select');
    first?.focus();
  }

  close(): void {
    this.overlay.classList.remove('open');
    this.modal.innerHTML = '';
    this.cb.onModalClose();
  }

  private header(sub: string, title: string, closable = true): string {
    return `<div class="modhead"><div><div class="tiny">${sub}</div><h2>${title}</h2></div>${closable ? '<button class="close" data-action="close" aria-label="Tutup">✕</button>' : ''}</div>`;
  }

  bindCommon(): void {
    this.modal.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!b) return;
      const a = b.dataset.action!;
      if (a === 'close') this.close();
    });
  }

  // ── Judul ───────────────────────────────────────────────────────────────
  showTitle(hasSave: boolean, saveInfo: string): void {
    // Judul tidak punya tombol ✕: menutup judul tanpa game aktif akan
    // meninggalkan scene 3D tanpa HUD dan tanpa jalan kembali.
    const html = this.header('Selamat datang', 'Vet Simulator', false) + `
      <div class="titlecard">
        <div style="font-size:56px">🐾</div>
        <h2>Vet<br>Simulator</h2>
        <p class="note">Dari Pet Shop menuju Rumah Sakit Hewan.<br>Bangun usaha. Rawat hewan. Tumbuh bersama.</p>
        ${hasSave ? `<button class="primary" id="btn-continue">Lanjutkan — ${saveInfo}</button>` : ''}
        <button id="btn-newgame" class="${hasSave ? '' : 'primary'}">Permainan Baru</button>
        <div id="newgame-form" style="display:none;margin-top:10px">
          <label class="tiny">Nama toko</label>
          <input id="input-shopname" type="text" maxlength="24" value="Paw &amp; Care" style="width:100%;padding:10px;border:1px solid #9eaf9e;border-radius:10px;margin:6px 0">
          <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:6px 0"><input type="checkbox" id="input-tutorial" checked> Ikuti tutorial Hari 1</label>
          <button class="primary" id="btn-confirm-new">Mulai Berjualan</button>
        </div>
        <button id="btn-title-settings">Pengaturan</button>
        <button id="btn-credits">Kredit</button>
        <p class="note" style="margin-top:12px">v0.2 · MVP Level 1–2 · Semua aset asli (primitif 3D), tanpa server.</p>
      </div>`;
    this.open(html, false, true);
    document.getElementById('btn-continue')?.addEventListener('click', () => this.cb.onContinue());
    // Konfirmasi timpa save dilakukan inline (dua ketukan), BUKAN
    // window.confirm: dialog native memblokir dan di lingkungan
    // otomatis / browser harness ditolak otomatis, sehingga klik
    // "Mulai Berjualan" tampak tidak merespons sama sekali.
    let armOverwrite = false;
    const confirmBtn = document.getElementById('btn-confirm-new')!;
    document.getElementById('btn-newgame')!.addEventListener('click', () => {
      const f = document.getElementById('newgame-form')!;
      f.style.display = f.style.display === 'none' ? 'block' : 'none';
      if (f.style.display === 'none') {
        armOverwrite = false;
        confirmBtn.textContent = 'Mulai Berjualan';
      }
    });
    confirmBtn.addEventListener('click', () => {
      const name = (document.getElementById('input-shopname') as HTMLInputElement).value.trim() || 'Paw & Care';
      const tut = (document.getElementById('input-tutorial') as HTMLInputElement).checked;
      if (hasSave && !armOverwrite) {
        armOverwrite = true;
        confirmBtn.textContent = '⚠️ Yakin timpa save lama? Klik lagi';
        return;
      }
      this.cb.onNewGame(name, tut);
    });
    document.getElementById('btn-title-settings')!.addEventListener('click', () => this.showSettings(true));
    document.getElementById('btn-credits')!.addEventListener('click', () => {
      this.open(this.header('Kredit', 'Tentang') + `<p class="note">Vet Simulator — game simulasi pet shop low-poly.<br>Desain &amp; kode: dibuat untuk Erik (Subaru Consultant) sebagai proyek game browser.<br>Semua model 3D adalah primitif asli Three.js — tidak ada aset hasil salinan game lain.<br>Musik/SFX: belum ada (MVP bisu, volume mengatur SFX masa depan).</p><button class="primary" data-action="close">Kembali</button>`);
    });
  }

  // ── HP ──────────────────────────────────────────────────────────────────
  showPhone(tab: PhoneTab = 'home'): void {
    const s = this.game.state;
    let body = '';
    const tabs: Array<[PhoneTab, string, string]> = [
      ['home', '🏠', 'Beranda'],
      ['supplier', '📦', 'Supplier'],
      ['price', '🏷️', 'Harga'],
      ['upgrade', '🏗️', 'Upgrade'],
      ['ledger', '📊', 'Buku Kas'],
      ['mission', '🎯', 'Misi'],
    ];
    const tabBar = `<div class="phonetabs">${tabs.map(([t, icon, label]) => `<button data-tab="${t}" class="${t === tab ? 'active' : ''}">${icon}<small>${label}</small></button>`).join('')}</div>`;
    if (tab === 'home') {
      const ready = s.deliveries.filter((d) => d.status === 'ready').length;
      const pending = s.deliveries.filter((d) => d.status === 'pending').length;
      body = `
        <div class="petcard"><div class="pet">🏪</div><div><b>${s.shopName}</b><div class="note">Hari ${s.day} · ${fmtClock(s.minute)} · ${s.phase === 'OPEN' ? 'Buka' : s.phase === 'PREP' ? 'Persiapan' : s.phase}</div><small>Level ${s.level} · ${s.xp} XP · ★ ${Math.round(s.reputation)}</small></div></div>
        <div class="statgrid">
          <div class="stat"><div class="tiny">Penjualan hari ini</div><b>${s.dayStats.sales}</b></div>
          <div class="stat"><div class="tiny">Pendapatan</div><b>${fmtRp(s.dayStats.revenue)}</b></div>
          <div class="stat"><div class="tiny">Pengiriman</div><b>${ready} siap · ${pending} jalan</b></div>
          <div class="stat"><div class="tiny">Tunggakan biaya</div><b>${fmtRp(s.unpaidExpense)}</b></div>
        </div>
        ${s.phase === 'PREP' ? `<button class="primary" data-action="open-shop" style="width:100%;margin-top:10px">🚪 Buka Toko (08.00)</button>` : ''}
        ${s.phase === 'OPEN' ? `<button data-action="close-shop" style="width:100%;margin-top:10px">🌙 Tutup Toko Lebih Awal</button>` : ''}
        ${this.emergencyHtml()}
        <p class="note">Grooming &amp; klinik terkunci sampai Level 3 / 5 — lihat tab Upgrade.</p>`;
    } else if (tab === 'supplier') {
      const unlocked = unlockedProducts(s.level, s.upgrades);
      body = unlocked.map((p) => {
        const q = this.supplierCart[p.sku] ?? 0;
        const wh = s.inventory.warehouse[p.sku] ?? 0;
        const sh = s.inventory.shelf[p.sku] ?? 0;
        return `<div class="product"><div class="emoji">${p.icon}</div><div class="name"><b>${p.name}</b><br><small>${fmtRp(p.cost)} · gudang ${wh} · rak ${sh}</small></div><button data-supplier="-" data-sku="${p.sku}" aria-label="Kurangi">−</button><b>${q}</b><button data-supplier="+" data-sku="${p.sku}" aria-label="Tambah">+</button></div>`;
      }).join('');
      const total = orderTotalWithFee(this.supplierCart);
      body += `<p class="note">Ongkir Rp 5.000 / pesanan · estimasi 20–35 detik aktif · dibayar sekali saat pesan.</p>
        <div class="foot"><div><div class="tiny">Total</div><b>${fmtRp(total)}</b></div><button class="primary" data-action="order-stock" ${total ? '' : 'disabled'}>Pesan</button></div>`;
    } else if (tab === 'price') {
      const unlocked = unlockedProducts(s.level, s.upgrades);
      body = unlocked.map((p) => {
        const { min, max } = priceBounds(p);
        const cur = s.prices[p.sku];
        const margin = Math.round(((cur - p.cost) / p.cost) * 100);
        return `<div class="product"><div class="emoji">${p.icon}</div><div class="name"><b>${p.name}</b><br><small>Modal ${fmtRp(p.cost)} · margin ${margin}% · batas ${fmtRp(min)}–${fmtRp(max)}</small></div><input type="number" data-price="${p.sku}" value="${cur}" min="${min}" max="${max}" step="500" style="width:100px;padding:8px;border:1px solid #9eaf9e;border-radius:8px"></div>`;
      }).join('') + `<p class="note">Harga pesanan yang sudah dibuat pelanggan tidak berubah.</p><button class="primary" data-action="save-prices">Simpan Harga</button>`;
    } else if (tab === 'upgrade') {
      body = `<div class="petcard"><div class="pet">🏪</div><div><b>Level ${s.level} · ${levelDef(s.level).name}</b><div class="note">${s.xp} XP · ${s.lifetime.sales} transaksi · ★ ${Math.round(s.reputation)}</div></div></div>` +
        UPGRADES.map((u) => {
          const owned = s.upgrades.includes(u.id);
          const lvlOk = s.level >= u.levelRequired;
          const afford = s.cash >= u.cost;
          const canBuy = u.implemented && lvlOk && !owned && afford;
          const reason = owned ? '✓ Sudah dibeli' : !u.implemented ? `🔒 Fase berikutnya (Level ${u.levelRequired}+)` : !lvlOk ? `🔒 Butuh Level ${u.levelRequired}` : !afford ? '💰 Saldo tidak cukup' : '';
          return `<div class="rows" style="margin-bottom:8px"><button data-action="buy-upgrade" data-id="${u.id}" ${canBuy ? '' : 'disabled'} style="width:100%">${u.implemented ? '🏗️' : '🔒'} ${u.name}<br><small>${u.description}<br>${fmtRp(u.cost)} · ${reason}</small></button></div>`;
        }).join('') + `<p class="note">Level membuka fitur; ruangan tetap harus dibeli.</p>`;
    } else if (tab === 'ledger') {
      const entries = [...s.ledger].reverse().slice(0, 30);
      body = entries.length === 0 ? '<p class="note">Belum ada transaksi.</p>' :
        entries.map((e) => `<div class="itemline"><span>H${e.day} · ${e.label}</span><b class="${e.amount >= 0 ? 'good' : 'danger'}">${e.amount >= 0 ? '+' : ''}${fmtRp(e.amount)}</b></div>`).join('');
    } else if (tab === 'mission') {
      const missions = missionsForDay(s.day);
      body = missions.map((m) => {
        const p = s.missionProgress[m.id] ?? 0;
        const claimed = s.missionClaims.includes(m.id);
        const done = p >= m.target;
        return `<div class="product"><div class="emoji">🎯</div><div class="name"><b>${m.title}</b><br><small>Hadiah +${m.xp} XP · ${Math.min(p, m.target)}/${m.target}</small></div><button data-action="claim-mission" data-id="${m.id}" ${done && !claimed ? '' : 'disabled'}>${claimed ? '✓ Diklaim' : 'Klaim'}</button></div>`;
      }).join('');
    }
    this.open(this.header('PawPhone', `HP · ${fmtClock(s.minute)} · Hari ${s.day}`) + tabBar + body, true);
    this.modal.querySelectorAll('[data-tab]').forEach((b) => {
      b.addEventListener('click', () => this.showPhone((b as HTMLElement).dataset.tab as PhoneTab));
    });
    this.modal.querySelectorAll('[data-supplier]').forEach((b) => {
      b.addEventListener('click', () => {
        const sku = (b as HTMLElement).dataset.sku!;
        const dir = (b as HTMLElement).dataset.supplier === '+' ? 1 : -1;
        this.supplierCart[sku] = Math.max(0, Math.min(50, (this.supplierCart[sku] ?? 0) + dir));
        if (this.supplierCart[sku] === 0) delete this.supplierCart[sku];
        this.showPhone('supplier');
      });
    });
    this.modal.querySelector('[data-action="order-stock"]')?.addEventListener('click', () => {
      const res = this.game.orderStock({ ...this.supplierCart });
      if (res.ok) {
        this.supplierCart = {};
        this.showPhone('supplier');
      } else {
        this.game.toast(res.error, 'bad');
      }
    });
    this.modal.querySelector('[data-action="save-prices"]')?.addEventListener('click', () => {
      let ok = true;
      this.modal.querySelectorAll<HTMLInputElement>('[data-price]').forEach((inp) => {
        const res = this.game.setPrice(inp.dataset.price!, Number(inp.value));
        if (!res.ok) { ok = false; this.game.toast(res.error, 'bad'); }
      });
      if (ok) { this.game.toast('Harga disimpan.', 'good'); this.showPhone('price'); }
    });
    this.modal.querySelector('[data-action="open-shop"]')?.addEventListener('click', () => {
      const res = this.game.openShop();
      if (res.ok) this.close(); else this.game.toast(res.error, 'bad');
    });
    this.modal.querySelector('[data-action="close-shop"]')?.addEventListener('click', () => {
      const res = this.game.closeShop();
      if (res.ok) this.close(); else this.game.toast(res.error, 'bad');
    });
    this.modal.querySelector('[data-action="buy-upgrade"]')?.addEventListener('click', (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.id!;
      const def = UPGRADES.find((u) => u.id === id)!;
      if (!window.confirm(`Beli ${def.name} seharga ${fmtRp(def.cost)}?`)) return;
      const res = this.game.purchaseUpgrade(id);
      if (!res.ok) this.game.toast(res.error, 'bad');
      this.showPhone('upgrade');
    });
    this.modal.querySelector('[data-action="claim-mission"]')?.addEventListener('click', (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.id!;
      const res = this.game.claimMission(id);
      if (!res.ok) this.game.toast(res.error, 'bad');
      this.showPhone('mission');
    });
    this.modal.querySelector('[data-action="emergency"]')?.addEventListener('click', () => {
      const res = this.game.emergencyOrder();
      if (!res.ok) this.game.toast(res.error, 'bad');
      this.showPhone('home');
    });
  }

  private emergencyHtml(): string {
    const s = this.game.state;
    const totalInv = Object.values(s.inventory.warehouse).reduce((a, b) => a + b, 0)
      + Object.values(s.inventory.shelf).reduce((a, b) => a + b, 0);
    if (s.cash < 30000 && totalInv === 0 && s.emergencyStockDay !== s.day) {
      return `<button class="primary" data-action="emergency" style="width:100%;margin-top:10px;background:#c66b61">🆘 Bantuan Darurat — stok awal gratis (1×/hari)</button>`;
    }
    return '';
  }

  // ── Layani pelanggan (aliran simpel) ────────────────────────────────────
  // Keranjang di kiri, katalog di kanan. Klik barang di katalog untuk
  // memasukkannya ke keranjang; begitu cocok persis dengan pesanan,
  // penjualan selesai OTOMATIS — tanpa tombol bayar terpisah.
  showCheckout(): void {
    const s = this.game.state;
    const cust = this.game.frontCustomer;
    if (!cust || cust.state !== 'request') {
      this.open(this.header('Kasir', 'Belum ada pesanan') + `<p class="note">Belum ada pelanggan di kasir. Pelanggan akan datang setelah toko dibuka.</p><button class="primary" data-action="close">Kembali</button>`);
      return;
    }
    const checkout = s.inventory.checkout;
    const total = Object.entries(cust.order).reduce((sum, [sku, q]) => sum + q * cust.quote[sku], 0);
    const extraSkus = Object.keys(checkout).filter((sku) => (cust.order[sku] ?? 0) < (checkout[sku] ?? 0));
    const missing = Object.entries(cust.order)
      .filter(([sku, q]) => (checkout[sku] ?? 0) < q)
      .map(([sku, q]) => `${PRODUCT_MAP[sku].name} ×${q - (checkout[sku] ?? 0)}`);

    // Keranjang: baris pesanan + baris kelebihan (bila ada)
    const basketLines = Object.entries(cust.order).map(([sku, q]) => {
      const have = checkout[sku] ?? 0;
      return `<div class="itemline"><span>${have >= q ? '✓ ' : ''}${PRODUCT_MAP[sku].icon} ${PRODUCT_MAP[sku].name}</span><span><button data-serve-remove="${sku}" aria-label="Keluarkan ${PRODUCT_MAP[sku].name}" ${have > 0 ? '' : 'disabled'}>−</button> <b>${have}/${q}</b> <button data-serve-add="${sku}" aria-label="Tambah ${PRODUCT_MAP[sku].name}">+</button></span></div>`;
    }).join('') + Object.keys(checkout).filter((sku) => cust.order[sku] === undefined).map((sku) => {
      const have = checkout[sku] ?? 0;
      return `<div class="itemline"><span>⚠️ ${PRODUCT_MAP[sku].icon} ${PRODUCT_MAP[sku].name} <small>(tidak dipesan)</small></span><span><button data-serve-remove="${sku}" aria-label="Keluarkan ${PRODUCT_MAP[sku].name}">✕ Keluarkan</button> <b>×${have}</b></span></div>`;
    }).join('');

    const hint = extraSkus.length > 0
      ? `<p class="danger">Kelebihan: ${extraSkus.map((sku) => `${PRODUCT_MAP[sku].name} ×${(checkout[sku] ?? 0) - (cust.order[sku] ?? 0)}`).join(', ')} — klik ✕ / − untuk keluarkan, lalu keranjang cocok lagi.</p>`
      : missing.length > 0
        ? `<p class="note">Masih kurang: ${missing.join(', ')}. Klik barang di katalog di bawah.</p>`
        : '';

    // Katalog: semua SKU terbuka, stok rak + gudang, harga quote pesanan
    const catalog = this.game.unlocked.map((p) => {
      const stock = (s.inventory.shelf[p.sku] ?? 0) + (s.inventory.warehouse[p.sku] ?? 0);
      const have = checkout[p.sku] ?? 0;
      const need = cust.order[p.sku] ?? 0;
      const cap = need + 1; // boleh 1 lebih supaya kelebihan terlihat & bisa dikeluarkan
      const outOfStock = stock < 1;
      const full = have >= cap;
      const price = cust.quote[p.sku] ?? s.prices[p.sku];
      const btnLabel = outOfStock ? 'Stok habis' : full ? 'Sudah cukup' : '+ Tambah';
      return `<div class="product serve-row" draggable="${!outOfStock && !full}" data-serve-sku="${p.sku}">
        <div class="emoji">${p.icon}</div>
        <div class="name"><b>${p.name}</b><br><small>Stok ${stock} (rak ${s.inventory.shelf[p.sku] ?? 0} · gudang ${s.inventory.warehouse[p.sku] ?? 0}) · ${fmtRp(price)}${need > 0 ? ` · pesan ×${need}` : ''}</small></div>
        <button class="serve-add" data-serve-add="${p.sku}" ${outOfStock || full ? 'disabled' : ''}>${btnLabel}</button>
      </div>`;
    }).join('');

    const carrySkus = Object.keys(s.inventory.carry);
    const carryMatch = carrySkus.some((sku) => (cust.order[sku] ?? 0) > (checkout[sku] ?? 0));

    this.open(this.header('Layani Pelanggan', `Pesanan · ${cust.name} & ${cust.petName}`) +
      `<div class="tiny">Keranjang ${cust.name}</div>${basketLines}
      <div class="itemline"><span><b>Total bayar</b></span><b style="font-size:20px">${fmtRp(total)}</b></div>
      ${hint}
      ${carryMatch ? `<button class="primary" data-action="serve-from-carry" style="width:100%;margin:8px 0">📥 Masukkan semua dari tangan (${carrySkus.map((sku) => `${PRODUCT_MAP[sku].icon}×${s.inventory.carry[sku]}`).join(' ')})</button>` : ''}
      <p class="note" style="margin-top:6px">💡 Begitu keranjang cocok persis, otomatis terbayar — tanpa tombol bayar. Stok diambil dari rak dulu, lalu gudang otomatis.</p>
      <div class="tiny" style="margin-top:10px">Katalog — klik / seret ke keranjang</div>
      <div id="serve-basket-drop">${catalog}</div>`, false);

    const afterAction = (res: { ok: boolean; error?: string; data?: unknown }): void => {
      if (!res.ok) {
        this.game.toast(res.error ?? 'Gagal.', 'bad');
        return;
      }
      // Penjualan selesai otomatis → tutup panel (toast sudah dikirim game).
      const done = (res.data as { completed?: boolean } | undefined)?.completed === true
        || !this.game.frontCustomer || this.game.frontCustomer.state !== 'request';
      if (done) this.close();
      else this.showCheckout();
    };

    this.modal.querySelectorAll('[data-serve-add]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        afterAction(this.game.serveAdd((b as HTMLElement).dataset.serveAdd!));
      });
    });
    this.modal.querySelectorAll('[data-serve-remove]').forEach((b) => {
      b.addEventListener('click', () => {
        afterAction(this.game.serveRemove((b as HTMLElement).dataset.serveRemove!));
      });
    });
    this.modal.querySelector('[data-action="serve-from-carry"]')?.addEventListener('click', () => {
      afterAction(this.game.serveAddFromCarry());
    });
    // Seret (drag & drop) dari katalog ke keranjang: drop di mana saja di
    // dalam panel layani akan memasukkan barang ke keranjang.
    this.modal.querySelectorAll<HTMLElement>('.serve-row[draggable="true"]').forEach((row) => {
      row.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData('text/plain', row.dataset.serveSku ?? '');
      });
    });
    // Drop target: area keranjang (bagian atas modal, di atas katalog)
    this.modal.addEventListener('dragover', (e) => { e.preventDefault(); });
    this.modal.addEventListener('drop', (e) => {
      const sku = e.dataTransfer?.getData('text/plain');
      if (sku) {
        e.preventDefault();
        afterAction(this.game.serveAdd(sku));
      }
    });
  }

  // ── Rak ─────────────────────────────────────────────────────────────────
  showShelf(shelf: 'A' | 'B' | 'C' | 'X'): void {
    const s = this.game.state;
    const skus = PRODUCTS.filter((p) => p.shelf === shelf || (shelf === 'X' && p.level === 2));
    const locked = shelf === 'X' && !s.upgrades.includes('extra_shelf');
    if (locked) {
      this.open(this.header('Rak Tambahan', 'Terkunci') + `<p class="note">Rak tambahan terbuka di Level 2 lewat upgrade Rp 200.000 (tab Upgrade di HP).</p><button class="primary" data-action="close">Kembali</button>`);
      return;
    }
    const rows = skus.map((p) => {
      const sh = s.inventory.shelf[p.sku] ?? 0;
      const wh = s.inventory.warehouse[p.sku] ?? 0;
      const carry = s.inventory.carry[p.sku] ?? 0;
      return `<div class="product"><div class="emoji">${p.icon}</div><div class="name"><b>${p.name}</b><br><small>Rak ${sh} · Gudang ${wh} · di tangan ${carry} · ${fmtRp(s.prices[p.sku])}</small></div><button data-action="pickup" data-sku="${p.sku}" ${sh > 0 ? '' : 'disabled'}>Ambil 1</button><button data-action="restock" data-sku="${p.sku}" ${wh > 0 ? '' : 'disabled'}>Isi +1</button></div>`;
    }).join('');
    this.open(this.header(`Rak ${shelf}`, 'Ambil / isi ulang') + rows + `<p class="note">Tangan muat maks 4 barang. Rak muat 12/SKU.</p>`);
    this.modal.querySelectorAll('[data-action="pickup"]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.game.pickup((b as HTMLElement).dataset.sku!);
        if (!res.ok) this.game.toast(res.error, 'bad');
        this.showShelf(shelf);
      });
    });
    this.modal.querySelectorAll('[data-action="restock"]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.game.restock((b as HTMLElement).dataset.sku!, 1);
        if (!res.ok) this.game.toast(res.error, 'bad');
        this.showShelf(shelf);
      });
    });
  }

  // ── Laporan harian ──────────────────────────────────────────────────────
  showReport(): void {
    const s = this.game.state;
    const d = s.dayStats;
    const net = this.game.netProfitToday();
    this.open(this.header('Laporan Harian', `Hari ${s.day} · ${s.shopName}`) + `
      <div class="statgrid">
        <div class="stat"><div class="tiny">Pendapatan</div><b>${fmtRp(d.revenue)}</b></div>
        <div class="stat"><div class="tiny">Laba bersih</div><b class="${net >= 0 ? 'good' : 'danger'}">${fmtRp(net)}</b></div>
        <div class="stat"><div class="tiny">Pelanggan</div><b>${d.sales} / ${d.sales + d.missed}</b></div>
        <div class="stat"><div class="tiny">XP didapat</div><b>+${d.xpEarned}</b></div>
      </div>
      <div class="itemline"><span>Harga pokok (COGS)</span><b>${fmtRp(d.cogs)}</b></div>
      <div class="itemline"><span>Biaya operasional</span><b>${fmtRp(d.operatingExpenses)}</b></div>
      <div class="itemline"><span>Pembelian stok</span><b>${fmtRp(d.purchasesOutflow)}</b></div>
      <div class="itemline"><span>Upgrade (modal)</span><b>${fmtRp(d.capitalOutflow)}</b></div>
      <div class="itemline"><span>Saldo kas saat ini</span><b>${fmtRp(s.cash)}</b></div>
      ${s.unpaidExpense > 0 ? `<p class="danger">Tunggakan biaya operasional: ${fmtRp(s.unpaidExpense)} — akan dilunasi dari kas sebelum upgrade.</p>` : ''}
      <div class="foot"><span class="note">Biaya harian Rp 20.000 sudah dibebankan sekali.</span><button class="primary" data-action="next-day">Hari Berikutnya →</button></div>`);
    this.modal.querySelector('[data-action="next-day"]')?.addEventListener('click', () => {
      const res = this.game.nextDay();
      if (res.ok) this.close(); else this.game.toast(res.error, 'bad');
    });
  }

  // ── Jeda ────────────────────────────────────────────────────────────────
  showPause(): void {
    this.open(this.header('Jeda', 'Istirahat sebentar') + `
      <div class="rows">
        <button class="primary" data-action="resume">▶ Lanjutkan Bermain</button>
        <button data-action="open-settings">⚙ Pengaturan</button>
        <button data-action="save-quit">💾 Simpan &amp; Menu Utama</button>
      </div>
      <p class="note">Simulasi dijeda: waktu, kesabaran pelanggan, dan pengiriman berhenti.</p>`);
    this.modal.querySelector('[data-action="resume"]')?.addEventListener('click', () => this.close());
    this.modal.querySelector('[data-action="open-settings"]')?.addEventListener('click', () => this.showSettings(false));
    this.modal.querySelector('[data-action="save-quit"]')?.addEventListener('click', () => {
      this.cb.onQuitToTitle();
    });
  }

  // ── Level up ────────────────────────────────────────────────────────────
  showLevelUp(level: number): void {
    const def = levelDef(level);
    this.open(this.header('Naik Level!', `Level ${level} · ${def.name}`) + `
      <div class="petcard"><div class="pet">🎉</div><div><b>${def.name}</b><div class="note">Syarat: ${def.xp} XP · ${def.sales} transaksi · ★ ${def.rep}</div></div></div>
      <p class="note">${level === 2 ? 'Rak tambahan + 6 SKU baru bisa dibeli (Rp 200.000) di HP → Upgrade.' : level === 3 ? 'Ruang Grooming akan tersedia di Fase 3.' : level === 5 ? 'Klinik hewan akan tersedia di Fase 4.' : 'Terus kembangkan tokomu!'}</p>
      <button class="primary" data-action="close">Lanjutkan</button>`);
  }

  // ── Pengaturan ──────────────────────────────────────────────────────────
  showSettings(fromTitle: boolean): void {
    const s = this.game.state.settings;
    this.open(this.header('Pengaturan', fromTitle ? 'Menu utama' : 'Jeda permainan') + `
      <div class="tiny">Kualitas grafik</div>
      <div class="switch">${(['low', 'medium', 'high'] as const).map((q) => `<button data-quality="${q}" class="${s.quality === q ? 'active' : ''}">${q === 'low' ? 'Rendah' : q === 'medium' ? 'Sedang' : 'Tinggi'}</button>`).join('')}</div>
      <label>Volume <input type="range" id="set-volume" min="0" max="100" value="${s.volume}" style="width:100%"></label>
      <label>Sensitivitas mouse <input type="range" id="set-sens" min="50" max="200" value="${Math.round(s.sensitivity * 100)}" style="width:100%"></label>
      <label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="set-motion" ${s.reducedMotion ? 'checked' : ''}> Kurangi gerakan (reduced motion)</label>
      <div class="tiny">Layout tombol</div>
      <p class="note">Pindah joystick, tombol E / HP / Kasir, hotbar, kartu pesanan &amp; tombol pengaturan. Posisi tersimpan di save dan berlaku di semua layar.</p>
      <div class="rows">
        <button data-action="edit-layout">✥ Ubah Layout Tombol</button>
        <button data-action="reset-layout">↺ Reset ke Default</button>
      </div>
      <div class="tiny">Save</div>
      <div class="rows">
        <button data-action="export-save">⬇ Ekspor Save (JSON)</button>
        <button data-action="import-save">⬆ Impor Save (JSON)</button>
        <input type="file" id="import-file" accept="application/json" style="display:none">
      </div>
      <p class="note">WASD jalan (relatif kamera) · Mouse/drag putar kamera · E interaksi · H HP · Tab tas · Q kembalikan barang · Esc jeda.<br>Mobile: joystick kiri, drag kanan untuk memutar kamera, tombol E.</p>
      <button class="primary" data-action="close">Selesai</button>`);
    this.modal.querySelectorAll('[data-quality]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = (b as HTMLElement).dataset.quality as 'low' | 'medium' | 'high';
        this.game.state.settings.quality = q;
        this.cb.onQualityChange(q);
        this.showSettings(fromTitle);
      });
    });
    (this.modal.querySelector('#set-volume') as HTMLInputElement)?.addEventListener('change', (e) => {
      this.game.state.settings.volume = Number((e.target as HTMLInputElement).value);
    });
    (this.modal.querySelector('#set-sens') as HTMLInputElement)?.addEventListener('change', (e) => {
      this.game.state.settings.sensitivity = Number((e.target as HTMLInputElement).value) / 100;
    });
    (this.modal.querySelector('#set-motion') as HTMLInputElement)?.addEventListener('change', (e) => {
      this.game.state.settings.reducedMotion = (e.target as HTMLInputElement).checked;
    });
    this.modal.querySelector('[data-action="export-save"]')?.addEventListener('click', () => this.cb.onExportSave());
    this.modal.querySelector('[data-action="edit-layout"]')?.addEventListener('click', () => this.cb.onEditLayout(fromTitle));
    this.modal.querySelector('[data-action="reset-layout"]')?.addEventListener('click', () => {
      this.cb.onLayoutReset();
      this.showSettings(fromTitle);
    });
    this.modal.querySelector('[data-action="import-save"]')?.addEventListener('click', () => {
      (document.getElementById('import-file') as HTMLInputElement).click();
    });
    (document.getElementById('import-file') as HTMLInputElement)?.addEventListener('change', (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (f) this.cb.onImportSave(f);
    });
  }
}
