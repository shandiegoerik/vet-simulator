# ASSET_LICENSES.md

Semua aset visual dan data dalam proyek ini adalah **karya asli** yang dibuat
untuk Vet Simulator. Tidak ada aset hasil ekstraksi/salinan dari game lain,
tidak ada hotlink, tidak ada dependensi runtime CDN.

| Aset | Sumber | Lisensi |
|---|---|---|
| Model 3D toko, rak, kasir, NPC, kucing, tanaman | Primitif Three.js (Box/Cylinder/Sphere/Plane) yang disusun di `src/world/Scene.ts` | Buatan sendiri, bebas dipakai dalam proyek ini |
| Model GLB NPC (`public/assets/npc/models/*.glb`, 20) | NPC Starter Pack — dibuat prosedural khusus untuk pack ini (proxy humanoid statis, tanpa rig/animasi), bukan hasil ekstraksi game lain; tidak ada unduhan eksternal | Buatan untuk proyek ini (lihat `docs/NPC_IMPLEMENTATION.md`) |
| Portrait NPC (`public/assets/npc/portraits/*.webp`, 20) | NPC Starter Pack — di-crop dari gambar referensi `character-roster.png` yang dibuat dengan ChatGPT (AI-generated) | AI-generated, dibuat untuk proyek ini |
| Gambar referensi roster (`public/assets/npc/reference/character-roster.png`, `docs/npc-map.png`) | NPC Starter Pack — `character-roster.png` dibuat dengan ChatGPT; `npc-map.png` denah ilustratif dari pack | AI-generated / buatan pack, untuk referensi internal |
| Data NPC (`src/data/npcs.json`, `src/data/npc-placement.json`) | NPC Starter Pack — roster kanonis 20 NPC + anchor penempatan (koordinat room-local, sudah divalidasi/digeser terhadap collider nyata — lihat `PROGRESS.md`) | Buatan untuk proyek ini |
| Label & papan nama (canvas texture) | Digambar via Canvas 2D di runtime (`textSprite`) | Buatan sendiri |
| Ikon produk (emoji 🐱🥫🦴 dsb.) | Emoji sistem (Unicode) | Standar Unicode, tampil via font sistem |
| Font | Font sistem (`system-ui`) — tidak ada file font | — |
| Suara/musik | Belum ada di MVP | — |
| Data produk, harga, nama NPC/hewan | Fiktif, dibuat untuk game ini | Buatan sendiri |

Referensi yang dipakai hanya sebagai inspirasi desain (bukan aset):
- `ui-ux-preview.html` — mockup layout UI/UX milik proyek (disertakan di repo).
- `gameplay-preview.png` — tangkapan layar mockup tersebut.
- Warung Life Simulator — referensi genre (loop toko), bukan sumber aset.

Tidak ada atribusi pihak ketiga yang diperlukan.
