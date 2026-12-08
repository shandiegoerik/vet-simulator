// ── Vet Simulator — titik masuk: wiring Game + Scene + Input + UI ─────────
import './styles/game.css';
import * as THREE from 'three';
import { Game, newGameState } from './core/Game';
import { ShopScene, type Interactable } from './world/Scene';
import { NpcRenderer, type NpcTarget } from './world/NpcRenderer';
import { loadNpcModel } from './world/NpcLoader';
import { Player } from './world/Player';
import { clampCameraPosition, clampPitch, desiredCameraPosition, CAM_TARGET_HEIGHT } from './world/ThirdPersonCamera';
import { InputManager } from './input/InputManager';
import { HUD } from './ui/HUD';
import { Menus } from './ui/Menus';
import { readSave, writeSave, parseSaveJson, SAVE_KEY } from './systems/Save';
import { fmtRp } from './data/customers';
import { isPortraitViewport, tryLockLandscape } from './systems/Orientation';
import { DEFAULT_LAYOUT, sanitizeLayout } from './systems/Layout';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudEl = document.getElementById('hud')!;
const compatEl = document.getElementById('compat')!;

// ── WebGL2 check ───────────────────────────────────────────────────────────
const gl2 = canvas.getContext('webgl2');
if (!gl2) {
  compatEl.classList.add('show');
  throw new Error('WebGL2 tidak tersedia');
}

// ── State ──────────────────────────────────────────────────────────────────
const game = new Game();
let saveLoaded = false;
const saved = readSave(localStorage);
if (saved.ok) {
  game.load(saved.save);
  saveLoaded = true;
}

const scene = new ShopScene(canvas);
const npcRenderer = new NpcRenderer(scene.scene, scene.camera, scene.colliders);
// Model pemain: diego.glb bila berhasil dimuat (primitif tetap fallback).
void loadNpcModel('diego').then((glb) => {
  if (glb) scene.setPlayerModel(glb);
});
const player = new Player(game.state.player.x, game.state.player.z, game.state.player.yaw, game.state.player.pitch);
const joyKeys = new Set<string>();
(window as unknown as { __joyKeys?: Set<string> }).__joyKeys = joyKeys;
const keyboardKeys = new Set<string>();

let context: 'title' | 'gameplay' | 'modal' | 'paused' = 'title';
let lastPhase = game.state.phase;
let levelUpQueued: number | null = null;

// ── Landscape-only ─────────────────────────────────────────────────────────
// Potret = overlay + sim dijeda (jalur jeda yang sama seperti Esc, jadi
// waktu/kesabaran/pengiriman membeku). Kembali landscape = lanjut otomatis
// bila jedanya memang karena potret (bukan karena jeda manual).
let portraitPaused = false;
// ── Ubah layout tombol ─────────────────────────────────────────────────────
let editingLayout = false;
let layoutReturn: 'title' | 'gameplay' = 'gameplay';

function checkOrientation(): void {
  const portrait = isPortraitViewport(window.innerWidth, window.innerHeight);
  hud.setRotateOverlayVisible(portrait && context !== 'title');
  if (portrait && context === 'gameplay' && !portraitPaused && !hud.layoutEditing) {
    portraitPaused = true;
    game.paused = true;
    input.releasePointer();
  } else if (!portrait && portraitPaused) {
    portraitPaused = false;
    if (context === 'gameplay') game.paused = false;
  }
}

// ── Save ───────────────────────────────────────────────────────────────────
// Jangan tulis save saat pengguna belum pernah bermain (mis. baru buka judul
// lalu reload): beforeunload tidak boleh "menciptakan" save dari state baru.
let hasStarted = saveLoaded;
let lastKnownRevision = game.state.revision;
let conflictWarned = false;

function persist(reason: string): void {
  const save = game.serialize();
  // Single-tab revision check: jangan timpa save yang lebih baru dari tab lain
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { revision?: number };
      if (typeof parsed.revision === 'number' && parsed.revision > lastKnownRevision + 1 && !conflictWarned) {
        conflictWarned = true;
        hud.toast('Save di tab lain lebih baru — autosave dijeda di tab ini.', 'bad');
        return;
      }
    }
  } catch { /* abaikan */ }
  const res = writeSave(localStorage, save);
  lastKnownRevision = save.revision;
  if (!res.ok) hud.toast(`Gagal menyimpan: ${res.error}`, 'bad');
  void reason;
}

function exportSave(): void {
  const text = JSON.stringify(game.serialize(), null, 2);
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vet-simulator-save-hari-${game.state.day}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function importSave(file: File): Promise<void> {
  const text = await file.text();
  const parsed = parseSaveJson(text);
  if (!parsed.ok) {
    hud.toast(`Impor ditolak: ${parsed.error}`, 'bad');
    return;
  }
  if (!window.confirm('Impor akan menimpa save saat ini. Lanjutkan?')) return;
  game.load(parsed.save);
  hasStarted = true;
  syncPlayerFromSave();
  hud.applyLayout(game.state.settings.layout);
  lastKnownRevision = game.state.revision;
  persist('import');
  hud.toast('Save berhasil diimpor.', 'good');
  menus.close();
}

function syncPlayerFromSave(): void {
  player.x = game.state.player.x;
  player.z = game.state.player.z;
  player.yaw = game.state.player.yaw;
  // Save lama menyimpan pitch kamera lama (±1,4) — jepit ke rentang orbit TPP.
  player.pitch = clampPitch(game.state.player.pitch);
  camSnap = true; // pemain "teleport" → kamera ikut langsung, tanpa lerp jauh
}

// ── UI ─────────────────────────────────────────────────────────────────────
const menus = new Menus(game, {
  onModalOpen: () => {
    context = 'modal';
    input.context = 'modal';
    input.releasePointer();
    game.paused = true;
  },
  onModalClose: () => {
    if (editingLayout) return; // mode ubah layout mengatur konteks sendiri
    if (context === 'title') {
      // Judul tidak boleh ditutup tanpa game aktif: menutupnya akan
      // meninggalkan scene 3D tanpa HUD dan tanpa jalan kembali.
      // Tampilkan lagi judulnya (info save dibaca ulang).
      const s = readSave(localStorage);
      menus.showTitle(s.ok, s.ok ? `Hari ${s.save.day} · ${fmtRp(s.save.cash)}` : '');
      return;
    }
    context = 'gameplay';
    input.context = 'gameplay';
    game.paused = false;
    // Jangan kunci pointer otomatis — tombol HUD harus tetap bisa diklik.
    // Mouse-look aktif saat pemain mengklik area dunia 3D.
  },
  onNewGame: (shopName, tutorial) => {
    game.load(newGameState(shopName, tutorial));
    hasStarted = true;
    lastPhase = game.state.phase;
    syncPlayerFromSave();
    hud.applyLayout(game.state.settings.layout);
    persist('new-game');
    startGameplay();
  },
  onContinue: () => {
    startGameplay();
  },
  onQuitToTitle: () => {
    persist('quit');
    context = 'title';
    input.context = 'title';
    game.paused = true;
    input.releasePointer();
    hudEl.style.display = 'none';
    const s = readSave(localStorage);
    menus.showTitle(s.ok, s.ok ? `Hari ${s.save.day} · ${fmtRp(s.save.cash)}` : '');
  },
  onExportSave: exportSave,
  onImportSave: (f) => { void importSave(f); },
  onQualityChange: (q) => scene.setQuality(q),
  onEditLayout: (fromTitle) => {
    // Tutup modal pengaturan dulu (onModalClose dilewati karena flag),
    // lalu masuk mode edit: HUD tampil, sim dijeda, input gameplay mati.
    layoutReturn = fromTitle ? 'title' : 'gameplay';
    editingLayout = true;
    menus.close();
    context = 'modal';
    input.context = 'modal';
    game.paused = true;
    input.releasePointer();
    hudEl.style.display = 'flex';
    hud.startLayoutEdit(game.state.settings.layout, {
      onSave: (layout) => {
        game.state.settings.layout = sanitizeLayout(layout);
        hud.applyLayout(game.state.settings.layout);
        persist('layout'); // simpan langsung ke localStorage
        endLayoutEdit();
      },
      onCancel: () => {
        hud.applyLayout(game.state.settings.layout);
        endLayoutEdit();
      },
    });
  },
  onLayoutReset: () => {
    game.state.settings.layout = { ...DEFAULT_LAYOUT };
    hud.applyLayout(game.state.settings.layout);
    persist('layout');
    hud.toast('Layout tombol kembali ke default.', 'good');
  },
});
menus.bindCommon();

const hud = new HUD(game, {
  onOpenPhone: () => menus.showPhone('home'),
  onOpenCheckout: () => menus.showCheckout(),
  onOpenServe: () => menus.showCheckout(),
  onOpenSettings: () => menus.showSettings(false),
  onInteract: () => doInteract(),
  onSelectSlot: (slot) => { hud.selectedSlot = slot; },
  onTogglePointerLock: () => input.togglePointerLock(),
});

const input = new InputManager(canvas, {
  onInteract: () => doInteract(),
  onPhone: () => menus.showPhone('home'),
  onInventory: () => menus.showPhone('ledger'),
  onPause: () => {
    if (context === 'gameplay') {
      context = 'paused';
      input.context = 'paused';
      game.paused = true;
      input.releasePointer();
      menus.showPause();
    } else if (context === 'paused' || context === 'modal') {
      menus.close();
    }
  },
  onHotbar: (slot) => { hud.selectedSlot = slot; },
  onReturnItem: () => {
    const carrySkus = Object.keys(game.state.inventory.carry);
    const sku = carrySkus[hud.selectedSlot - 1] ?? carrySkus[0];
    if (sku) {
      const res = game.returnItem(sku, 'carry');
      if (!res.ok) hud.toast(res.error, 'bad');
    }
  },
  onLook: (dx, dy) => {
    if (portraitPaused) return;
    player.look(dx, dy, game.state.settings.sensitivity);
  },
  onPointerLockChange: (locked) => hud.setPointerLocked(locked),
  onWorldClick: (x, y) => {
    if (context !== 'gameplay' || portraitPaused) return;
    const pick = npcRenderer.pickAt(x, y, canvas);
    if (!pick) return;
    if (pick.type === 'customer') {
      const cust = game.state.customers.find((c) => c.id === pick.customerId);
      if (cust && cust.state === 'request') menus.showCheckout();
      else if (cust) hud.toast(`${cust.name} sedang menunggu giliran.`);
    } else {
      menus.showDialogue(pick.npcId);
    }
  },
  onMoveKey: (code, down) => {
    if (down) keyboardKeys.add(code);
    else keyboardKeys.delete(code);
  },
});

function rewireGame(): void {
  // Game diganti (new game / import): sambungkan ulang listener UI
  game.on('toast', (p) => {
    const t = p as { text: string; kind?: 'info' | 'good' | 'bad' };
    hud.toast(t.text, t.kind);
  });
  game.on('levelup', (p) => {
    const lvl = (p as { level: number }).level;
    levelUpQueued = lvl;
  });
  game.on('autosave', () => persist('autosave'));
  game.on('change', () => {
    if (game.state.phase === 'REPORT' && lastPhase !== 'REPORT') {
      lastPhase = 'REPORT';
      menus.showReport();
    } else {
      lastPhase = game.state.phase;
    }
    if (levelUpQueued !== null && context === 'gameplay' && !menus.isOpen) {
      const lvl = levelUpQueued;
      levelUpQueued = null;
      menus.showLevelUp(lvl);
    }
  });
  scene.setQuality(game.state.settings.quality);
}
rewireGame();

function startGameplay(): void {
  hasStarted = true;
  // Konteks HARUS gameplay dulu sebelum menus.close(): onModalClose
  // menampilkan lagi judul bila konteks masih 'title'.
  context = 'gameplay';
  input.context = 'gameplay';
  menus.close();
  hudEl.style.display = 'flex';
  lastPhase = game.state.phase;
  game.paused = false;
  scene.setQuality(game.state.settings.quality);
  // Minta kunci landscape (best-effort, tidak melempar bila ditolak).
  tryLockLandscape();
  resize();
}

function endLayoutEdit(): void {
  editingLayout = false;
  if (layoutReturn === 'title') {
    context = 'title';
    input.context = 'title';
    game.paused = true;
    hudEl.style.display = 'none';
    const s = readSave(localStorage);
    menus.showTitle(s.ok, s.ok ? `Hari ${s.save.day} · ${fmtRp(s.save.cash)}` : '');
  } else {
    context = 'gameplay';
    input.context = 'gameplay';
    game.paused = false;
  }
}

// ── Interaksi ──────────────────────────────────────────────────────────────
type NpcInteractable = { id: string; kind: 'npc'; x: number; z: number; label: () => string; target: NpcTarget };

/** Semua target interaksi: furnitur + NPC (staf shift, Budi, pelanggan). */
function allInteractables(): Array<Interactable | NpcInteractable> {
  const npc: NpcInteractable[] = npcRenderer.interactTargets(game).map((t) => ({
    id: `npc:${t.id}`, kind: 'npc', x: t.x, z: t.z,
    label: () => `${t.name} · bicara (E)`,
    target: t,
  }));
  return [...scene.interactables, ...npc];
}

/** E di dekat NPC: pelanggan di kasir → layani; pelanggan antre → dialog;
 *  staf/kurir → dialog. */
function handleNpcInteract(t: NpcTarget): void {
  if (t.kind === 'customer') {
    const cust = game.state.customers.find((c) => c.id === t.customerId);
    if (cust && cust.state === 'request') {
      menus.showCheckout();
    } else if (t.npcId) {
      menus.showDialogue(t.npcId, { customerId: t.customerId });
    } else if (cust) {
      hud.toast(`${cust.name} sedang menunggu giliran.`);
    }
  } else if (t.npcId) {
    menus.showDialogue(t.npcId);
  }
}

function doInteract(): void {
  if (context !== 'gameplay' || portraitPaused) return;
  const it = player.nearestInteractable(allInteractables());
  if (!it) return;
  if (it.kind === 'npc') {
    handleNpcInteract(it.target);
    return;
  }
  switch (it.kind) {
    case 'shelf':
      menus.showShelf(it.shelf as 'A' | 'B' | 'C' | 'X');
      break;
    case 'counter': {
      const cust = game.frontCustomer;
      const carrySkus = Object.keys(game.state.inventory.carry);
      const selected = carrySkus[hud.selectedSlot - 1] ?? carrySkus[0];
      if (cust && cust.state === 'request' && selected) {
        const res = game.placeCheckout(selected);
        if (!res.ok) hud.toast(res.error, 'bad');
        else if ((res.data as { completed?: boolean } | undefined)?.completed) {
          // Penjualan selesai otomatis — toast sudah dikirim game.
        } else hud.toast(`${selected} diletakkan di kasir.`, 'good');
      } else {
        menus.showCheckout();
      }
      break;
    }
    case 'door': {
      if (game.state.phase === 'PREP') {
        const res = game.openShop();
        if (!res.ok) hud.toast(res.error, 'bad');
      } else if (game.state.phase === 'OPEN') {
        const res = game.closeShop();
        if (!res.ok) hud.toast(res.error, 'bad');
      } else {
        hud.toast('Toko sedang tutup — lihat laporan hari ini.');
      }
      break;
    }
    case 'delivery': {
      const d = game.state.deliveries.find((x) => x.status === 'ready');
      if (d) {
        const res = game.receiveDelivery(d.id);
        if (!res.ok) hud.toast(res.error, 'bad');
      }
      break;
    }
    case 'grooming':
      hud.toast('🔒 Grooming terbuka di Level 3 (Fase 3).');
      break;
    case 'clinic':
      hud.toast('🔒 Klinik hewan terbuka di Level 5 (Fase 4).');
      break;
    case 'warehouse': {
      const n = Object.values(game.state.inventory.warehouse).reduce((a, b) => a + b, 0);
      hud.toast(`Gudang: ${n} barang. Isi rak lewat menu rak (E di rak) atau HP.`);
      break;
    }
    case 'cat':
      hud.toast('Mochi mengeong~ 🐱');
      break;
  }
}

// ── Loop ───────────────────────────────────────────────────────────────────
function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  scene.resize(w, h);
  checkOrientation();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => checkOrientation());
resize();

// Esc menutup modal (bukan hanya jeda)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menus.isOpen && context === 'modal') menus.close();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && hasStarted) persist('hidden');
});
window.addEventListener('beforeunload', () => {
  if (hasStarted) persist('unload');
});

let lastT = performance.now();
// Cache target interaksi NPC untuk prompt (diperbarui 4 Hz di frame()).
let npcPromptIts: NpcInteractable[] = [];
let npcPromptAt = 0;
// Kamera: posisi aktual dihaluskan menuju posisi hitungan (damping tak
// bergantung frame rate) supaya tidak lompat saat boom kamera dijepit
// dinding/rak berubah — lompatan itu yang terasa "ngeglitch". Snap bila
// lompatannya besar (teleport: new game / load save).
const smoothedCam = new THREE.Vector3(0, 2.5, 5);
const _camVec = new THREE.Vector3();
let camSnap = true;
// Set tombol dipakai ulang tiap frame (dulu `new Set([...])` tiap frame).
const playerKeys = new Set<string>();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min((now - lastT) / 1000, 0.25);
  lastT = now;
  checkOrientation();

  const simActive = context === 'gameplay' && !document.hidden && !portraitPaused;
  if (simActive) {
    playerKeys.clear();
    for (const k of keyboardKeys) playerKeys.add(k);
    for (const k of joyKeys) playerKeys.add(k);
    player.keys = playerKeys;
    player.move(dt, scene.colliders);
    game.tick(dt, true);
    game.state.player.x = player.x;
    game.state.player.z = player.z;
    game.state.player.yaw = player.yaw;
    game.state.player.pitch = player.pitch;
  }

  // Kamera third-person: orbit di belakang + di atas karakter, dijepit
  // agar tidak menembus dinding/rak. Karakter selalu terlihat.
  // Batas kamera mencakup trotoar luar + dinding depan sebagai halangan
  // (kamera tidak boleh menembus tembok saat pemain mengambil pengiriman).
  const camTarget = { x: player.x, y: CAM_TARGET_HEIGHT, z: player.z };
  const desired = desiredCameraPosition(camTarget, player.yaw, player.pitch);
  const camPos = clampCameraPosition(desired, camTarget, scene.cameraBoxes, scene.cameraBounds);
  _camVec.set(camPos.x, camPos.y, camPos.z);
  if (camSnap || smoothedCam.distanceTo(_camVec) > 3) {
    smoothedCam.copy(_camVec);
    camSnap = false;
  } else {
    // 1 - exp(-dt*k): laju yang sama di 30 maupun 120 fps.
    smoothedCam.lerp(_camVec, 1 - Math.exp(-dt * 12));
  }
  scene.camera.position.copy(smoothedCam);
  scene.camera.lookAt(camTarget.x, camTarget.y, camTarget.z);
  scene.updatePlayer(player.x, player.z, player.facing, player.moving, player.walkPhase, game.state.settings.reducedMotion);

  // Prompt interaksi (target NPC di-cache 4 Hz — cukup untuk prompt,
  //  tanpa alokasi tiap frame; doInteract selalu pakai data segar).
  if (context === 'gameplay') {
    if (now - npcPromptAt > 250) {
      npcPromptIts = npcRenderer.interactTargets(game).map((t) => ({
        id: `npc:${t.id}`, kind: 'npc' as const, x: t.x, z: t.z,
        label: () => `${t.name} · bicara (E)`,
        target: t,
      }));
      npcPromptAt = now;
    }
    const itA = player.nearestInteractable(scene.interactables);
    const itB = player.nearestInteractable(npcPromptIts);
    let it: Interactable | NpcInteractable | null = itA;
    if (itB && (!itA || Math.hypot(itB.x - player.x, itB.z - player.z) < Math.hypot(itA.x - player.x, itA.z - player.z))) it = itB;
    hud.setPrompt(it ? it.label(game.state) : null);
  } else {
    hud.setPrompt(null);
  }

  scene.update(game.state, dt);
  npcRenderer.sync(game, simActive ? dt : 0);
  if (context !== 'title') hud.render();
  scene.render();
}
requestAnimationFrame(frame);

// ── Layar judul awal ───────────────────────────────────────────────────────
menus.showTitle(saveLoaded, saveLoaded ? `Hari ${game.state.day} · ${fmtRp(game.state.cash)}` : '');
input.context = 'title';
scene.setQuality(game.state.settings.quality);

// Hook untuk e2e / debugging (bukan backend — hanya akses lokal)
(window as unknown as { __vet?: unknown }).__vet = { game, player, scene, menus, hud, npcRenderer, input };
