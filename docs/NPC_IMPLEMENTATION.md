# Vet Simulator — NPC implementation addendum
Version 1.0 | Roster final mengikuti gambar, bukan daftar draft awal.

## Tujuan
Integrasikan 20 karakter dengan Three.js + Vite + TypeScript di project yang sudah ada. Abang Diego adalah owner/player; drh. Hanun dokter hewan pertama, unlock L5. Jangan spawn Diego sebagai NPC duplikat di kamera first-person. Tampilkan avatar di profil/main menu. Implementasi bertahap sesuai plan.md; jangan membuka klinik sebelum MVP retail selesai.

## Isi paket & instalasi
- `public/assets/npc/portraits/*.webp`: 20 crop dari concept art untuk UI, bukan full-body sprites.
- `public/assets/npc/models/*.glb`: 20 model proxy low-poly statis, skala kira-kira 1.8 m, floor Y=0, muka +Z. Warna/pakaian terinspirasi roster; bukan replika presisi ilustrasi. Tidak ada skeleton, skinning, atau animation clips. Model prosedural ringan untuk blocking/plotting. Nama mesh anggota badan tersedia, namun pivot perlu dibuat jika ingin gerak anggota badan.
- `public/assets/npc/reference/character-roster.png`: roster visual asli.
- `src/data/npcs.json`: 20 definisi, dialog, quest, level, gaji, tipe, spawn trigger, asset path.
- `src/data/npc-placement.json`: anchor lokal ruangan, contoh origin, candidate waypoint edges dan batas NPC.
- `npc-map.png`: denah contoh nomor karakter sesuai roster. Anchor customer_entry dipakai bersama secara bergantian, bukan berdiri bertumpuk.

Merge folder public dan src ke repo existing; jangan overwrite file lain. Gunakan `import.meta.env.BASE_URL + npc.model` dan path portrait serupa; jangan hardcode `/assets/`, agar jalan di GitHub Pages subfolder maupun STB. Import JSON lewat TypeScript (resolveJsonModule jika perlu). Periksa plan.md dan existing systems dahulu; adaptasi, bukan mengganti logika ekonomi/save.

## Placement contract
Satuan meter, Y up, +X timur, +Z selatan, model menghadap +Z. Data ruangan bersifat **room-local**, bukan world-space; world anchor = transform room actual (localToWorld). OriginExample hanya jika map belum dibuat. Retail 8 x 10 m sesuai plan.md. Semua koordinat adalah usulan, tidak pernah dites dengan collider game user. Cek ground height, door, aisle, counter, furniture dan collision sebelum spawn. Pindahkan anchor atau buat waypoint baru jika terhalang. Gunakan radius capsule ~0.28 m, tinggi 1.8 m; jangan menghalangi jalur pemain. Anchor staff di luar furniture. Pastikan NPC tidak melintasi tembok maupun pintu locked.

## Spawn & level gates
- player: Diego satu player controller; tidak masuk budget NPC aktif.
- staff: level >= unlockLevel AND ruangan terbangun AND hired AND shift aktif. Gaji mulai saat bekerja, debit sekali per hari via existing DayCycle/ledger, unpaid balance ikut aturan plan.md. Satu staff per station awal. Hanun harus hired lebih dahulu sebelum Maya/layanan klinik aktif; Rio unlock L7, tidak menggantikan Hanun sebagai dokter pertama.
- customer: gunakan existing customer FSM `spawn -> enter -> queue -> request -> checkout -> leave`, maksimal 3 antre dan 5 NPC terlihat total di MVP. Tante Wati/Ibu Melly bisa muncul sejak L1; Zidan L3. Pelanggan generik tetap boleh dipakai; tidak spawn semua pelanggan tetap serentak. Satu instance aktif per ID bernama, queue slot reserved; bila penuh tunggu slot. Quest pelanggan filter customerId aktual dari transaksi.
- external: Budi hanya ketika delivery_ready; Ibu Rini ketika supplier offer; Doni ketika maintenance; Pak Arif ketika event mitra; Dinda ketika event adopsi. L1 supplier offer bisa via phone jika visual capacity penuh. Event hanya terjadi saat fitur/room relevan sudah aktif. Pak Arif bukan mekanisme pinjaman wajib; partnership fiktif setelah MVP.
- Kevin di L4 hanya saat staff hired; Pak Tono L6 di depan, Arga L8 di hospital. L5 klinik hanya dibuka jika ruangan, izin fiktif, dan dokter memenuhi gate. Lab/clinic cases abstract, no real medical instructions.

## AI / state machine
Gunakan `LOCKED -> AVAILABLE -> SPAWNING -> WALKING -> IDLE -> WORKING/INTERACTING -> LEAVING -> DESPAWNED` sesuai jenis. Customer FSM existing tetap source of truth. Update movement delta time; simulation pause pada menu/phone/tab hidden. Gunakan waypoint graph + reservasi slot; jika graph belum valid, spawn staff langsung di anchor sebelum toko buka; jangan teleport NPC yang terlihat. Stop walk saat interaksi, face player, tampilkan prompt E / tap. Model static proxy: idle subtle root bob opsional, walk via translation + root facing; jangan klaim skeletal animation. Gunakan GLTFLoader asynchronous, cache by path, clone model; fallback capsule jika gagal. Prioritaskan model aktif, lazy load L3+, dispose resource saat scene teardown; shared geometry jangan dispose per instance. Nameplate hanya dekat pemain (mis. <=4 m), prompt <=2.2 m. Target <=5 visible NPC MVP, sesuai plan.md.

## Dialog / quest / save
UI portrait + nama + role + greeting; busy/locked dialog sesuai kondisi. Aksi (layani, rekrut, mulai quest) harus memanggil sistem asli, bukan tombol palsu. Quest one-time, progress dari event valid setelah transaksi berhasil; rewardXP sekali via command, ID unik. Event yang belum ada tidak boleh memicu reward palsu. Untuk STOK_RESTOCKED (data `STOCK_RESTOCKED`) dan SUPPLIER_PURCHASED hitung jumlah unit; `DAILY_SERVICE_TARGET` ukur total layanan per hari; customer quest hanya transaksi customer yang sesuai. Raka/Nila quest hanya jika direkrut, Budi hanya pengiriman diterima. Quest tutorial Diego reward 0 untuk mencegah double XP. Quest status future jangan diaktifkan sebelum fitur tersedia. Ibu Rini offer memakai supplier command yang sama dan validasi inventory/cash. Jadwal staff contoh 08:00–18:00 waktu game, biaya proposal balancing; Hanun Rp60.000 mengikuti contoh plan.md, menggantikan angka Rp150.000 pada mockup sebelumnya.
Persist hanya serializable data: hired IDs, friendship (0–100), skill, fatigue, quest progress/claimed IDs, event flags, staff paid day, stable ID references. Runtime object/mesh/waypoint transient; rekonstruksi setelah load. Migrasi save versi lama tanpa kehilangan progress. Gunakan command atomic, jangan menyimpan Three.js object.

## Implementation order
1. Audit repo, map, level gates, save schema. Import JSON dan mapping asset path.
2. Implement loader + anchor resolver + 3D proxy + nameplate + interaction. Diego player profile, Budi delivery, Wati/Melly recurring customer, Rini phone offer (visual optional).
3. Level 2: hiring Raka/Nila, work stations, wage ledger, staff NPC scheduling. Preserve manual checkout/restock option; prevent duplicate transaction.
4. Validate queue, navigation, performance, pause, save/load, relative paths. Only after P0-P2 acceptance implement future staff/events in original plan order.
5. Replace proxy models with rigged art matching concept roster when available; keep stable NPC IDs and asset mappings.

## Acceptance criteria
- Exactly 20 unique definitions, every asset and anchor resolves; no duplicate named NPCs.
- L1 cannot spawn clinical staff or load locked room meshes; no Diego duplicate.
- Raka/Nila can be hired only when eligible and charged once per day; max 5 visible NPCs including external/customers.
- Customer queue slots unique; exits free reservations; delivery NPC never duplicates pending order.
- No NPC clips through a collider, blocks entrance or spawns in furniture; validate actual map rather than assuming coordinates safe.
- Dialogue and portrait load, no 404 in deployment subpath; mobile tap/desktop E both work.
- Save/reload retains hire, paid day and quests without double payment/reward; menus pause timers.
- Test build, unit tests, game smoke test desktop/mobile, report actual results; do not claim animation or deployment until verified.

## Asset provenance / limitations
Reference image generated for this project in ChatGPT; portraits derived by cropping. GLB geometry procedurally created for this package, no external asset downloads. Record provenance in existing ASSET_LICENSES.md. No exact face likeness or rigging. The pack is data + asset + implementation spec, not a fully installed NPC system; integration and browser validation remain agent tasks. Numeric balance, role schedules, spawn positions and future events are proposed decisions.
