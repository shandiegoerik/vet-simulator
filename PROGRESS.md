# PROGRESS — Vet Simulator

Checklist per fase (gate pass/fail). Diperbarui tiap fase selesai.

## P0 — Repo + Vite + TS + scene + input + HUD
- [x] Scaffold Vite vanilla-ts + Three.js + Vitest + Playwright, `package-lock.json` ter-commit
- [x] Scene 3D low-poly toko 8m × 10m: lantai, dinding cream, aksen sage, kayu, rak A/B/C, kasir, pintu, pintu Grooming (L3) & Klinik (L5) terkunci, gudang, titik pengiriman luar, kucing di karpet, lampu plafon, papan PAW & CARE
- [x] Player first-person: mata 1,65m, FOV 70, jalan 2,5 m/s, WASD + mouse look pointer-lock, E, 1–4, H, Tab, Esc, panah alternatif
- [x] Tabrakan AABB + geser; tidak bisa menembus dinding/kasir/rak
- [x] Prompt interaksi dalam 2,2m (nearest interactable + arah pandang)
- [x] HUD sesuai preview: hari/jam, kas, reputasi, level/XP, misi, kartu pesanan, crosshair, prompt E, hotbar 4 slot, tombol HP/Kasir, hint kontrol
- [x] Mobile landscape: joystick virtual, drag lihat, tombol E, overlay portrait, safe-area, target ≥44px
- [x] Layar judul: Lanjutkan (hanya bila save valid), Permainan Baru (konfirmasi timpa, nama toko, opsi tutorial), Pengaturan, Kredit
- **Gate P0: PASS** — typecheck bersih, build berhasil, scene dirender (verifikasi e2e WebGL2)

## P1 — Retail vertical slice Level 1
- [x] Simulasi murni di `src/core` + `src/systems`, terpisah dari renderer; fixed timestep 1/30
- [x] Command atomik: openShop, pickup, placeCheckout, returnItem, restock, setPrice, orderStock, receiveDelivery, completeSale, closeShop, nextDay, purchaseUpgrade, claimMission, emergencyOrder
- [x] 6 SKU starter (§5.1), stok awal hibah, kapasitas rak 12/SKU, gudang 120, tangan 4
- [x] FSM pelanggan spawn→enter→queue→request→checkout→leave; kesabaran 45 dtk depan / 90 dtk tunggu; pelanggan pertama dijamin pesan stok tersedia; pesanan 1–2 SKU total ≤4; harga quote tetap saat spawn
- [x] Checkout modal: checklist wajib vs terpasok, total, konfirmasi hanya saat cocok persis; penjualan atomik (kas, COGS rata-rata tertimbang, rep +0,5, XP +8, tanpa double-submit)
- [x] Supplier via HP: subtotal + ongkir Rp5.000, ETA 20–35 detik aktif, debit sekali, kotak pengiriman di luar, terima sekali ke gudang; dana kurang ditolak; timer jeda saat modal/jeda/tab tersembunyi
- [x] Restock gudang→rak lewat E di rak
- [x] Siklus hari PREP→OPEN (08.00–18.00, 1 dtk = 1 mnt)→CLOSING (grace 45 dtk)→REPORT→PREP; biaya tetap Rp20.000 sekali di laporan (tunggakan tercatat, kas tidak negatif)
- **Gate P1: PASS** — 30 unit test Vitest lolos, alur retail e2e lolos

## P2 — MVP polish Level 1–2
- [x] Level: L2 butuh 120 XP + 15 penjualan + rep 55; upgrade Rak Tambahan Rp200.000 (konfirmasi, tagih sekali, rak + 6 SKU baru tampil); L3+ tampil terkunci eksplisit, tanpa tombol palsu
- [x] Edit harga per SKU (validasi 80%–200% modal referensi); pesanan yang sudah spawn memakai quote lama
- [x] Misi harian berputar (2 misi/hari), klaim sekali, +XP
- [x] Tutorial Hari 1 terpandu 5 langkah (ambil, checkout, pesan, terima, buka toko), bisa dilewati
- [x] Save localStorage `vet-simulator.save.v1` + `.backup`, schemaVersion 1; autosave (transaksi/fase/upgrade/30 dtk/tab hidden); ekspor/impor JSON + validasi (tolak skema masa depan/rusak); cek revisi antar-tab
- [x] Pengaturan: kualitas Low/Medium/High (DPR 1/1,25/1,5; bayangan hanya High), sensitivitas, volume, reduced motion
- [x] Jeda membekukan sim (waktu, kesabaran, pengiriman, gerakan); WebGL2 tidak ada → layar kompatibilitas
- [x] Bantuan darurat 1×/hari saat kas < Rp30rb dan inventaris kosong
- [x] Deploy prep: workflow GitHub Pages, README (run/deploy/STB), ASSET_LICENSES.md
- **Gate P2: PASS** — `npm ci`, typecheck, `npm test` (30 lolos), `npm run build`, e2e 15 lolos + 3 skip (Chromium + mobile landscape, headless Chrome 157 via vite preview)

## P3 — Grooming L3–4 — BELUM DIMULAI
## P4 — Klinik L5–6 — BELUM DIMULAI
## P5 — L7–10 — BELUM DIMULAI

## Isu yang diketahui
- Pointer lock hanya desktop; di e2e, interaksi lewat command/UI (bukan klik canvas).
- Belum ada audio/SFX (pengaturan volume disiapkan untuk masa depan).
- Belum diuji di perangkat fisik / STB — hanya Chromium headless.
- Belum di-deploy (tidak ada remote/credential; repo siap di-push Erik).
