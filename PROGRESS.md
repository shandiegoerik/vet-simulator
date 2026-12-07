# PROGRESS — Vet Simulator

Checklist per fase (gate pass/fail). Diperbarui tiap fase selesai.

## P0 — Repo + Vite + TS + scene + input + HUD
- [x] Scaffold Vite vanilla-ts + Three.js + Vitest + Playwright, `package-lock.json` ter-commit
- [x] Scene 3D low-poly toko 8m × 10m: lantai, dinding cream, aksen sage, kayu, rak A/B/C, kasir, pintu, pintu Grooming (L3) & Klinik (L5) terkunci, gudang, titik pengiriman luar, kucing di karpet, lampu plafon, papan PAW & CARE
- [x] Player third-person (TPP): karakter terlihat dari belakang, kamera orbit ~4 m / FOV 60, jalan 2,5 m/s relatif kamera, WASD + mouse/drag putar kamera, E, 1–4, H, Tab, Esc, panah alternatif
- [x] Tabrakan AABB + geser; tidak bisa menembus dinding/kasir/rak
- [x] Prompt interaksi dalam 2,2m (nearest interactable + arah pandang)
- [x] HUD sesuai preview: hari/jam, kas, reputasi, level/XP, misi, kartu pesanan, penanda titik kecil, prompt E, hotbar 4 slot, tombol HP/Kasir, hint kontrol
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

## TPP — Kamera third-person (2026-12-07, atas permintaan Erik)
- [x] Kamera first-person diganti third-person: karakter pemain terlihat dari belakang (primitif asli: topi + celemek sage, ±1,7 m), kamera orbit ~4 m di belakang / ~2,3 m di atas, FOV 60, pitch orbit -0,15…0,6
- [x] Gerak WASD relatif arah kamera; badan berputar halus ke arah gerak + animasi jalan (ayun kaki/tangan, bob); spawn baru di tengah toko menghadap rak belakang supaya toko langsung terlihat keseluruhan
- [x] Kamera dijepit di dalam ruangan + ditarik mendekat bila dinding/rak menghalangi (cek seluruh segmen target→kamera); drag-orbit mouse sebagai fallback bila pointer lock ditolak; joystick mobile tetap relatif kamera
- [x] Crosshair diganti penanda titik kecil; semua teks FPS/first-person dihapus dari HUD, hint, pengaturan, index.html, README, PROGRESS (plan.md dibiarkan sebagai PRD awal)
- [x] Save lama tetap kompatibel (pitch lama dijepit ke rentang orbit)
- **Gate TPP: PASS** — typecheck bersih, Vitest 47/47 (17 baru di tests/tpp.test.ts), build OK (JS gzip 145,6 KB), e2e 17 lolos + 3 skip (Chromium + mobile-landscape), screenshot spawn terverifikasi: Rak A/B/C, kasir, pintu Grooming/Klinik, dan Mochi terlihat sekaligus, tanpa console error

## Perbaikan label pintu (2026-12-07, lanjutan TPP)
- [x] Label pintu Grooming/Klinik yang dari sudut kamera spawn terbaca "GROO…"/"KLIN…" sudah diperbaiki: penyebabnya sprite billboard yang menjulur ke dinding dan terpotong, plus teks "BUKA LEVEL 3/5" yang meluber dari kanvas 256px
- [x] Label pintu diganti jadi bidang datar menempel di pintu (`textPlane`), teks kanvas di-auto-fit supaya baris terpanjang muat; spawn digeser ke z 1,0 + yaw -0,10 supaya jarak kamera penuh ~4 m dan dinding kanan masuk frame
- [x] Verifikasi: screenshot spawn 1280×720 — "GROOMING / BUKA LEVEL 3" dan "KLINIK / BUKA LEVEL 5" terbaca utuh; dari depan juga utuh
- **Gate: PASS** — typecheck bersih, Vitest 48/48 (1 tes spawn baru), build OK, e2e 17 lolos + 3 skip (Chromium + mobile-landscape), tanpa console error
- Catatan: papan "PAW & CARE" di dinding belakang masih terpotong sebagian ("AW & CARE") dari sudut spawn — sudah ada sejak awal, bukan bagian perbaikan ini

## Gameplay simpel — layani dari katalog, bayar otomatis (2026-12-07, atas permintaan Erik)
- [x] Aliran baru: klik pelanggan di toko 3D / tombol **Layani** (berdenyut) di kartu pesanan → panel layani: keranjang di kiri, katalog di kanan. Klik barang di katalog (atau seret/drop ke keranjang, atau +/− per baris) untuk mengisi keranjang; stok diambil dari rak dulu, lalu gudang otomatis — tanpa jalan ke rak, tanpa batas tangan.
- [x] Begitu keranjang cocok persis dengan pesanan, penjualan selesai OTOMATIS & langsung: kas + total (harga quote), COGS/XP +8/rep +0,5 sekali, pelanggan pergi, toast "+Rp X · +8 XP · Selesai", panel tertutup. Tanpa tombol "Terima Pembayaran". Panggilan berulang tidak menagih dobel.
- [x] Kelebihan bisa terjadi (maks kebutuhan +1 / 1 barang tak dipesan): petunjuk inline "Kelebihan: … — klik ✕ / − untuk keluarkan", barang kembali ke rak/gudang tanpa hilang; mengeluarkan kelebihan bisa menyelesaikan penjualan. Stok 0 di rak+gudang → tombol "Stok habis" (disabled).
- [x] Jalur lama tetap jalan sebagai opsi: ambil dari rak (E) → letakkan di kasir → juga otomatis selesai saat cocok; tombol "Masukkan semua dari tangan" di panel layani. Satu sumber kebenaran: keranjang = inventory.checkout. Skema save tidak berubah (save lama kompatibel).
- [x] Tutorial Hari 1 & hint HUD diperbarui ke aliran baru ("Klik pelanggan / tombol Layani → klik barang di katalog → otomatis terbayar"); panel layani responsif, tombol ≥44px, bisa dipakai di mobile landscape.
- **Gate: PASS** — typecheck bersih, Vitest 56/56 (8 baru di tests/serve.test.ts, stabil 6× run), build OK (JS gzip 147,6 KB), e2e 19 lolos + 3 skip (Chromium + mobile-landscape; termasuk tes aliran baru via klik UI katalog → auto-bayar, tanpa console error). Screenshot panel layani terverifikasi terbaca. Bug nyata diperbaiki: tombol Layani sempat tidak bisa diklik karena kartu pesanan dibangun ulang tiap detik (kesabaran) — sekarang hanya dibangun ulang bila pesanan berubah, kesabaran diperbarui di tempat.

## Perbaiki tombol Permainan Baru tidak merespons (2026-12-07, bug dari cek live)
- Penyebab utama: `Menus.showTitle` memakai `window.confirm('Save lama akan ditimpa…')` saat save lama ada. Dialog native itu memblokir; di browser otomatis/harness ditolak otomatis (= Batal) sehingga klik "Mulai Berjualan" tampak tidak terjadi apa-apa, tanpa error konsol. Direproduksi headless: profil baru (tanpa save) berhasil, tapi dengan save yang ada klik "Mulai Berjualan" menggantung menunggu dialog (timeout 30 dtk).
- Perbaikan: konfirmasi timpa save jadi inline dua ketukan di dalam form (ketukan 1: tombol berubah jadi "⚠️ Yakin timpa save lama? Klik lagi", ketukan 2: game baru jalan) — tanpa dialog native; konfirmasi tetap ada, tidak ada timpa diam-diam. New game tetap init Day 1 Rp 1.000.000 / 0 XP / rep 50 + tutorial bila dicentang.
- Bug kedua dari laporan yang sama: tombol ✕ di judul menutup overlay dan meninggalkan scene 3D tanpa HUD dan tanpa jalan kembali. Perbaikan: judul tidak punya tombol ✕ lagi, dan `onModalClose` menampilkan lagi judul bila konteks masih 'title' (pengaman untuk semua jalur tutup: ✕ di Pengaturan/Kredit dari judul, klik latar overlay). `startGameplay` kini set konteks 'gameplay' dulu sebelum menutup modal supaya tidak memicu pengaman itu.
- **Gate: PASS** — typecheck bersih, Vitest 56/56, build OK (JS gzip 147,8 KB), e2e 23 lolos + 3 skip (Chromium + mobile-landscape; termasuk 2 tes baru: new game dengan save lama dua ketukan tanpa dialog native, dan judul tidak bisa ditutup ke scene kosong), tanpa console error. Direproduksi & diverifikasi ulang headless via vite preview: profil baru dan profil bersave sama-sama bisa mulai game baru; ✕/klik latar tidak lagi menutup judul.

## Landscape saja + atur layout tombol (2026-12-07, atas permintaan Erik)
- [x] Landscape-only: layar potret (HP tegak / jendela sempit) menampilkan overlay layar penuh "Putar HP ke landscape" dan sim dijeda lewat jalur jeda yang sama seperti Esc (waktu, kesabaran, pengiriman membeku); kembali landscape = lanjut otomatis bila jedanya karena potret. Judul/pengaturan tetap bisa dibuka (modal di atas overlay). `screen.orientation.lock('landscape')` dicoba best-effort setelah gestur, tidak pernah melempar bila API tidak ada/ditolak. Tanpa rotasi paksa CSS.
- [x] Layout Tombol di Pengaturan: "Ubah Layout" masuk mode edit (game dijeda, toolbar Simpan/Batal/Reset Default + preset Default/Kidal), seret tiap kontrol (joystick, tombol E, HP, Kasir, hotbar, tombol pengaturan, kartu pesanan — kartu pesanan tampil sebagai contoh bila tidak ada pesanan) dengan mouse/touch; posisi disimpan % viewport. Preset Kidal: joystick + interaksi di kanan, HP/Kasir di kiri. Simpan langsung persist ke localStorage; Batal membuang draf; Reset Default mengembalikan posisi default. Di luar mode edit, tombol berperilaku persis seperti sebelumnya (tidak ada drag tak sengaja).
- [x] Layout tersimpan di `settings.layout` (skema v1, opsional — save lama tanpa layout tetap valid & memakai posisi CSS bawaan; nilai dibersihkan saat load: clamp 2–98%, buang id asing).
- **Gate: PASS** — typecheck bersih, Vitest 70/70 (14 baru di tests/layout.test.ts), build OK (JS gzip 149,9 KB), e2e 29 lolos + 7 skip (mobile-only tests skip di proyek chromium; termasuk seret-simpan-reload layout, preset Kidal/Reset, potret→jeda→landscape lanjut, jendela sempit potret). Screenshot terverifikasi: landscape 844×390 HUD lengkap tanpa scroll horizontal, portrait 390×844 overlay penuh, mode ubah layout dengan toolbar terbaca + garis putus-putus di semua kontrol. Bug nyata diperbaiki: tombol toolbar mode edit sempat teks putih di atas putih (tidak terbaca) — sekarang latar krem/teks ink; satu kegagalan e2e flaky (baca kas sekali sebelum frame render) diperbaiki jadi assertion retry.
- Isu kecil (sudah ada sebelum fitur ini): bar tutorial menutupi prompt interaksi "E Mochi…" di tengah bawah; papan "PAW & CARE" terpotong sebagian ("AW & CARE") dari sudut spawn.

## Rendering lebih halus — perbaiki glitch kamera & z-fighting (2026-12-07, atas permintaan Erik: "ngeglitch pas liat tembok")
- Glitch yang DITEMUKAN lewat screenshot 12 sudut (direpro dulu sebelum diperbaiki):
  1. **Kamera runtuh ke kepala pemain** saat pemain menempel dinding: fallback darurat lama menaruh kamera ~0,7 m dari karakter sehingga topi/kepala memenuhi SELURUH layar (shot dinding belakang/selatan/kanan/sudut). Penyebab: `clampCameraPosition` mengecilkan boom sepanjang sinar yang sama sampai 0,15× tanpa jarak minimum.
  2. **Papan PAW & CARE meledak jadi bidang hijau raksasa** saat kamera mendekati dinding belakang — sprite yang posisinya di belakang near plane kamera diraster menutupi setengah layar. Dibuktikan dengan menyembunyikan sprite (bidang hijau hilang) vs mesh sage (tetap ada).
  3. **Z-fighting kaca jendela kiri**: kaca tepat koplanar dengan permukaan dalam dinding (x=-4,0) → garis-garis berkedip.
  4. **Produk di rak saling tumpuk di posisi yang sama** (2 SKU/rak digambar di slot identik → permukaan koplanar berkedip) dan melayang 5–11 cm di atas papan.
  5. **Kamera menembus dinding depan** saat pemain keluar mengambil pengiriman (dinding tidak ada di collider kamera).
  6. **Alokasi per frame**: `Scene.update()` membuat `BoxGeometry`/`CylinderGeometry`/`Material` baru + `JSON.stringify` tiap frame; `main.ts` membuat `Set` baru tiap frame → GC stutter.
- Perbaikan: `resolveCameraPosition` baru — jarak minimum kamera 1,6 m (tidak pernah runtuh), kandidat alternatif berurutan (boom penuh → pitch naik → ayun 90° ke samping → ayun diagonal → darurat tinggi di atas karakter), halangan punya `top` (kamera boleh lewat di atas rak), kamera dihaluskan dengan lerp tak bergantung frame rate (snap bila teleport). Semua label dinding/rak/kasir + papan PAW & CARE diganti sprite → bidang datar; sisa sprite melayang (label NPC/pengiriman) disembunyikan bila di belakang kamera. Kaca jendela digeser 3 cm dari dinding. Produk: slot unik 6×3 per rak + duduk di atas papan. Geometri/material produk dipakai ulang + bandingkan jumlah tanpa `JSON.stringify`. Batas kamera mencakup trotoar + dinding depan sebagai halangan.
- **Gate: PASS** — typecheck bersih, Vitest 74/74 (4 tes kamera baru: jarak minimum di 5 posisi dinding, kamera di atas rak, kamera di luar tembok), build OK (JS gzip 150,5 KB), e2e render baru `e2e/render.spec.ts` (12 sudut, jarak kamera ≥1,5 m, tanpa console error) lolos; screenshot diperiksa langsung: bidang hijau hilang, kaca bersih, produk rapi di papan, label terbaca.
- Catatan: saat pemain terjepit di celah antara rak B/C dan dinding belakang, satu-satunya posisi kamera yang bebas adalah dari atas (top-down) — itu tampilan yang jujur secara geometri, bukan glitch; topi masih terlihat besar di tengah tapi toko di sekelilingnya terlihat. Lintel di atas pintu depan (y 2,3–3,2) belum dimodelkan sebagai halangan kamera — kamera yang sangat tinggi di ambang pintu bisa sedikit menembusnya (jarang).

## P3 — Grooming L3–4 — BELUM DIMULAI
## P4 — Klinik L5–6 — BELUM DIMULAI
## P5 — L7–10 — BELUM DIMULAI

## Deploy — GitHub Pages (2026-12-07)
- Repo `shandiegoerik/vet-simulator` (public, branch main), commit `5972850` pushed via SSH deploy key `vet-simulator-deploy` (`~/.ssh/vet_simulator_deploy`, port 443 via egress proxy — port 22 blocked on VM). MCP push_files/create_repository return 403 for this repo (GitHub App write not effective despite installation selection).
- Pages source: GitHub Actions. First workflow run failed at Setup Pages because push fired before Pages was enabled; re-run succeeded in 25s. Live and verified: https://shandiegoerik.github.io/vet-simulator/ (title screen + 3D canvas render, no console errors).

## Isu yang diketahui
- Pointer lock hanya desktop; di e2e, interaksi lewat command/UI (bukan klik canvas).
- Belum ada audio/SFX (pengaturan volume disiapkan untuk masa depan).
- Belum diuji di perangkat fisik / STB — hanya Chromium headless.
- Belum di-deploy (tidak ada remote/credential; repo siap di-push Erik).
