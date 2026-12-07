# Vet Simulator — From Pet Shop to Animal Hospital

Game simulasi pet shop **third-person low-poly** yang berjalan sepenuhnya di browser.
Bahasa Indonesia, mata uang Rupiah, tanpa server/backend, save lokal.

> Status: **MVP Fase P0–P2** — retail Level 1–2 lengkap (jualan, supplier, harga,
> misi, upgrade rak, save). Grooming (Level 3+) dan klinik (Level 5+) tampil
> terkunci dan belum diimplementasikan.

## Main

```bash
npm ci
npm run dev        # http://localhost:5173
npm run typecheck
npm test           # Vitest (unit)
npm run test:e2e   # Playwright (Chromium + mobile landscape)
npm run build      # output ke dist/
npm run preview    # sajikan build produksi
```

Node ≥ 20 (dikembangkan dengan Node 24.22.1). `package-lock.json` ikut di-commit.

## Cara bermain

- **Kamera third-person (TPP):** karakter terlihat dari belakang — kamera orbit
  ~4 m di belakang, ~2,3 m di atas. **WASD** jalan (relatif arah kamera) ·
  **Mouse / drag** putar kamera (klik canvas untuk pointer lock) · **E** interaksi
- **1–4** pilih slot tangan · **Q** kembalikan barang · **H** HP · **Tab** buku kas · **Esc** jeda
- Mobile landscape: joystick kiri jalan (relatif kamera), drag kanan untuk memutar kamera, tombol **E**.
- **Landscape saja:** game dirancang untuk layar lebar. Di layar potret (HP tegak) muncul overlay "Putar HP ke landscape" dan simulasi dijeda sampai kembali landscape.
- **Layout tombol:** Pengaturan → Layout Tombol → **Ubah Layout** — seret joystick, tombol E / HP / Kasir, hotbar, kartu pesanan & tombol pengaturan ke posisi baru, lalu **Simpan** (tersimpan di save). Preset **Default** dan **Kidal** (joystick + interaksi di kanan, HP/Kasir di kiri), **Batal** membuang perubahan, **Reset Default** mengembalikan posisi awal.
- **Melayani pelanggan (gampang):** buka toko (pintu / HP) → pelanggan datang & memesan → klik pelanggan di toko / tombol **Layani** di kartu pesanan → klik barang di katalog (atau seret ke keranjang) → begitu keranjang cocok persis dengan pesanan, **otomatis terbayar** (+Rp & +8 XP, tanpa tombol bayar). Stok diambil dari rak dulu, lalu gudang otomatis. Barang kelebihan bisa dikeluarkan 1 klik.
- Jalur lama tetap ada (opsional): ambil barang dari rak (E) → letakkan di kasir (E di kasir) → juga otomatis terbayar saat cocok; tombol "Masukkan semua dari tangan" di panel layani memindahkan barang tangan sekaligus.
- Tutup toko → laporan → hari berikutnya. Pesan stok lewat HP → Supplier; ambil kotak pengiriman di depan toko.

## Struktur

```
src/
  core/       Game.ts (simulasi murni, command atomik, fixed timestep 1/30)
  data/       products.ts, levels.ts, customers.ts (katalog, progresi, misi)
  systems/    Inventory.ts, Economy.ts, Save.ts (validasi skema v1)
  world/      Scene.ts (Three.js), Player.ts (karakter TPP + tabrakan AABB geser), ThirdPersonCamera.ts (matematika kamera)
  input/      InputManager.ts (keyboard/mouse/sentuh)
  ui/         HUD.ts, Menus.ts (HP, kasir, rak, laporan, pengaturan, judul)
  styles/     game.css
tests/        Vitest: inventory, economy, progression, save, daycycle, serve, tpp
e2e/          Playwright: retail.spec.ts, mobile.spec.ts
```

Simulasi dan renderer terpisah: `Game` tidak tahu apa-apa tentang Three.js,
sehingga seluruh ekonomi/siklus hari bisa diuji tanpa browser.

## Save

- `localStorage` key `vet-simulator.save.v1` (+ `.backup`), skema v1.
- Autosave setelah transaksi, pergantian fase, upgrade, tiap 30 detik aktif,
  dan saat tab disembunyikan. Ekspor/impor JSON dari Pengaturan (validasi skema,
  tolak versi masa depan / data rusak).
- GitHub Pages dan STB adalah origin berbeda — pindahkan save via ekspor/impor.

## Deploy — GitHub Pages

1. Buat repo `vet-simulator`, push kode ini.
2. Settings → Pages → Source: **GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` otomatis: `npm ci` → typecheck →
   test → build → deploy `dist/`.
4. URL: `https://<username>.github.io/vet-simulator/`

`vite.config.ts` memakai `base: './'` sehingga build yang sama bisa di-host di
subfolder mana pun tanpa rebuild.

## Deploy — STB (static hosting)

STB hanya menyajikan file statis; tidak perlu Node di STB.

```bash
npm run build
# Salin ISI dist/ ke direktori web STB, mis. /var/www/html/vet-simulator/
rsync -av --delete dist/ user@stb:/var/www/html/vet-simulator/
```

- Simpan `dist` lama untuk rollback.
- Pastikan MIME `.js` benar; HTML sebaiknya no-cache, aset hash bisa long-cache.
- Rendering terjadi di perangkat pemain, bukan di STB.

## Performa

- JS gzip ~145 KB, total build < 1 MB. Tanpa CDN runtime.
- Instanced/shared geometry untuk produk rak, material bersama, ≤ 100 draw call
  (target), DPR dibatasi per kualitas (Low 1 / Medium 1.25 / High 1.5),
  bayangan hanya di High. WebGL2 wajib; bila tidak ada, tampil layar
  kompatibilitas (bukan canvas kosong).

## Lisensi aset

Semua model 3D adalah primitif asli Three.js (kotak, silinder, sphere) — lihat
`ASSET_LICENSES.md`. Tidak ada aset hasil salinan game lain, tidak ada hotlink.

## Peta jalan

- **P0** ✅ Repo + Vite + TS + scene + input + HUD
- **P1** ✅ Retail vertical slice Level 1
- **P2** ✅ MVP polish Level 1–2 (siklus hari, misi, upgrade, harga, save, touch)
- **P3** ⏳ Grooming L3–4 · **P4** ⏳ Klinik L5–6 · **P5** ⏳ L7–10
