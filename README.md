# Vet Simulator — From Pet Shop to Animal Hospital

Game simulasi pet shop **third-person low-poly** yang berjalan sepenuhnya di browser.
Bahasa Indonesia, mata uang Rupiah, tanpa server/backend, save lokal.

> Status: **MVP Fase P0–P2 + NPC Starter Pack** — retail Level 1–2 lengkap
> (jualan, supplier, harga, misi, upgrade rak, save) plus NPC: pelanggan
> bernama, kurir, supplier, staf Level 2, dan quest MVP. Grooming (Level 3+)
> dan klinik (Level 5+) tampil terkunci dan belum diimplementasikan.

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
  **Drag mouse** di dunia 3D putar kamera · **Klik** pelanggan/NPC untuk bicara
  atau layani · **E** interaksi
- **Mouse PC bebas klik (default):** kursor tidak pernah terkunci sendiri —
  semua tombol HUD/menu/katalog/dialog selalu bisa diklik. Putar kamera
  dengan tahan + seret mouse di canvas (gerak ≤5 px dihitung klik, bukan drag).
  **Pointer lock itu opt-in:** tombol **🎥 Kunci Mouse** di HUD atau tombol
  **L** untuk mouse-look; **Esc** melepas kunci (Esc kedua = jeda), tombol
  **L** / tombol HUD lagi juga melepas. Saat terkunci tampil hint "Esc untuk
  melepas mouse"; membuka HP/dialog/panel apa pun melepas kunci otomatis,
  dan kunci tidak pernah aktif lagi sendiri saat panel ditutup.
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
              npcs.ts, npcs.json, npc-placement.json (roster NPC + anchor)
  systems/    Inventory.ts, Economy.ts, Save.ts (validasi skema v1)
              NpcSim.ts (anchor, antrean, rekrut, gaji — murni, tanpa Three.js)
  world/      Scene.ts (Three.js), Player.ts (karakter TPP + tabrakan AABB geser), ThirdPersonCamera.ts (matematika kamera)
              NpcLoader.ts (GLB malas + normalisasi), NpcRenderer.ts (mesh NPC, nameplate ≤4 m)
  input/      InputManager.ts (keyboard/mouse/sentuh)
  ui/         HUD.ts, Menus.ts (HP, kasir, rak, laporan, pengaturan, judul, staf, quest, dialog NPC)
  styles/     game.css
tests/        Vitest: inventory, economy, progression, save, daycycle, serve, tpp, npc
e2e/          Playwright: retail.spec.ts, mobile.spec.ts, npc.spec.ts, render.spec.ts
```

Simulasi dan renderer terpisah: `Game` tidak tahu apa-apa tentang Three.js,
sehingga seluruh ekonomi/siklus hari bisa diuji tanpa browser.

## NPC Starter Pack (2026-12-07)

Roster 20 NPC (`src/data/npcs.json`) dengan model GLB statis + portrait
(`public/assets/npc/`). Diego adalah pemain (tidak di-spawn sebagai NPC);
model `diego.glb` dipakai sebagai karakter pemain TPP bila berhasil dimuat
(primitif tetap fallback).

**Aktif di Level 1–2:**
- **Pelanggan bernama** — Tante Wati & Ibu Melly (L1) muncul sebagai instans
  pelanggan biasa (spawn → masuk lewat pintu → antre → dilayani → pergi,
  maks 3 antrean, satu instans per ID). Kedekatan +5 per transaksi yang dilayani.
- **Budi (kurir)** — muncul di titik pengiriman hanya saat ada pengiriman
  berstatus ready; dialognya punya tombol "Ambil pengiriman".
- **Ibu Rini (supplier)** — penawaran di tab Supplier HP: diskon 5% untuk
  pesanan supplier pertama tiap hari (sekali per hari, tercatat di save).
- **Staf Level 2** — Raka (asisten toko, stasiun restock, Rp25.000/hari) dan
  Nila (kasir, Rp25.000/hari), direkrut lewat HP → Staf (portrait + gaji +
  konfirmasi dua ketukan). Gaji ditagih sekali per hari saat laporan (tunggakan
  tercatat, kas tidak negatif, aman dari tagih ganda saat reload). Raka di
  shift 08.00–18.00 membantu isi rak otomatis (1 unit / ±25 detik dari
  gudang ke rak kosong); Nila berdiri di kasir.
- **Quest MVP** (HP → Quest, klaim sekali): Diego transaksi pertama (0 XP,
  otomatis), Raka restock 12 unit (+16), Nila 5 penjualan (+16), Budi 2
  pengiriman (+8), Wati 3 penjualan (+15), Melly 2 penjualan (+10), Rini
  beli supplier 5 unit (+8). Progres hanya dari kejadian nyata yang tervalidasi.

**Terkunci (L3+):** Sinta (grooming L3), Doni (maintenance L3), Zidan
(pelanggan L3), Lala (daycare L4), Kevin (retail L4), Dinda (event L4),
Hanun (klinik L5), Maya (klinik L5, butuh Hanun dulu), Tono (L6), Arif
(event L6), Fajar & Rio (lab L7), Arga (rumah sakit L8). Definisi mereka
dimuat & divalidasi, tapi tidak spawn, tidak ada mesh ruangan terkunci yang
dimuat, dan tombol rekrut/dialog menunjukkan alasan terkunci — tanpa tombol
palsu. Quest status "future" tidak pernah aktif atau membayar.

**Interaksi:** nameplate hanya ≤4 m; E / ketuk NPC dalam 2,2 m untuk bicara
(portrait + nama + peran + sapaan/sibuk/terkunci). NPC berjalan lewat
waypoint pintu → antrean (tidak menembus dinding/rak); idle hanya goyang
halus — GLB pack adalah proxy statis tanpa rig/animasi, jadi tidak ada
animasi rangka. Maks 5 NPC terlihat; model dimuat malas (lazy) hanya untuk
NPC yang tampil, gagal muat → fallback primitif warna outfit.

**Save:** skema v1 tetap (field `npc` opsional — save lama termuat tanpa
kehilangan progres): staf direkrut, hari gaji terakhir, progres + klaim
quest, kedekatan, flag. ID asing dibuang & nilai di-clamp saat load.
Detail penempatan & penyesuaian anchor: `PROGRESS.md`, `docs/NPC_IMPLEMENTATION.md`.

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

- JS gzip ~187 KB, total build < 1 MB. Tanpa CDN runtime.
- Instanced/shared geometry untuk produk rak, material bersama, ≤ 100 draw call
  (target), DPR dibatasi per kualitas (Low 1 / Medium 1.25 / High 1.5),
  bayangan hanya di High. WebGL2 wajib; bila tidak ada, tampil layar
  kompatibilitas (bukan canvas kosong).
- NPC: maks 5 terlihat, GLB dimuat malas + clone per instans (geometri/material
  dipakai bersama), fallback primitif bila GLB gagal, tanpa alokasi geometri/
  material baru per frame di update NPC.

## Lisensi aset

Semua model 3D adalah primitif asli Three.js (kotak, silinder, sphere) — lihat
`ASSET_LICENSES.md`. Tidak ada aset hasil salinan game lain, tidak ada hotlink.

## Peta jalan

- **P0** ✅ Repo + Vite + TS + scene + input + HUD
- **P1** ✅ Retail vertical slice Level 1
- **P2** ✅ MVP polish Level 1–2 (siklus hari, misi, upgrade, harga, save, touch)
- **P3** ⏳ Grooming L3–4 · **P4** ⏳ Klinik L5–6 · **P5** ⏳ L7–10
