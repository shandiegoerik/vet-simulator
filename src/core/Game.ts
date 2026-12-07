// ── Game: simulasi murni (tanpa renderer). Semua aksi lewat command atomik.
//    Fixed timestep 1/30 dtk, catch-up dibatasi. (plan §11)
import { Rng } from './Rng';
import type {
  CommandResult, CustomerState, Delivery, LedgerEntry, SaveV1, Stock,
} from '../types';
import { emptyDayStats } from '../types';
import {
  DAILY_FIXED_COST, EMERGENCY_CASH_LIMIT,
  PRODUCT_MAP, PRODUCTS, unlockedProducts, priceBounds,
} from '../data/products';
import { computeLevel, UPGRADES, levelDef } from '../data/levels';
import { NPC_POOL, missionsForDay, dayName } from '../data/customers';
import {
  CUSTOMER_DEFS, MVP_QUESTS, MVP_QUEST_BY_ID, NPC_BY_ID, NPC_BY_QUEST_ID,
} from '../data/npcs';
import { canHire, staffOnShift, wagesDue } from '../systems/NpcSim';
import { allocateLandedCost, cogsForSale, orderSubtotal } from '../systems/Economy';
import {
  addStock, carryRoom, removeStock, shelfRoom, stockTotal, transfer, warehouseRoom,
} from '../systems/Inventory';
import { SCHEMA_VERSION } from '../systems/Save';
import { sanitizeLayout } from '../systems/Layout';
import type { NpcSaveState } from '../types';
import { emptyNpcState } from '../types';

export const OPEN_MINUTE = 480; // 08:00
export const CLOSE_MINUTE = 1080; // 18:00
export const CLOSING_GRACE_SEC = 45;
export const SPAWN_MIN_SEC = 30;
export const SPAWN_MAX_SEC = 55;
export const MAX_ACTIVE_CUSTOMERS = 3;
export const FRONT_PATIENCE = 45;
export const WAIT_PATIENCE = 90;

// Waypoint (meter, asal tengah toko; x -4..4, z -5..5; pintu selatan z=+5)
export const DOOR_POS = { x: 0, z: 5.2 };
export const QUEUE_SLOTS = [
  { x: 1.4, z: 2.6 }, // depan kasir
  { x: 0.2, z: 3.4 },
  { x: -1.0, z: 3.4 },
];
export const WALK_SPEED = 1.1; // m/dtk NPC

export type GameEvent =
  | 'change'
  | 'toast'
  | 'levelup'
  | 'sale'
  | 'delivery-ready'
  | 'day-ended'
  | 'customer-abandoned'
  | 'autosave';

export interface ToastPayload { text: string; kind?: 'info' | 'good' | 'bad' }

let uidCounter = 0;
export function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
}

export function newGameState(shopName: string, tutorial = true): SaveV1 {
  const warehouse: Stock = {};
  const shelf: Stock = {};
  const costBasis: Record<string, number> = {};
  const prices: Record<string, number> = {};
  for (const p of PRODUCTS) {
    prices[p.sku] = p.price;
    if (p.level === 1 && p.startUnits > 0) {
      shelf[p.sku] = p.startUnits;
      costBasis[p.sku] = p.startUnits * p.cost;
    }
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    revision: 1,
    savedAt: new Date().toISOString(),
    shopName,
    day: 1,
    minute: OPEN_MINUTE,
    phase: 'PREP',
    cash: 1000000,
    xp: 0,
    level: 1,
    reputation: 50,
    lifetime: { sales: 0, grooming: 0, clinic: 0 },
    inventory: { warehouse, shelf, carry: {}, checkout: {}, costBasis },
    prices,
    upgrades: [],
    deliveries: [],
    customers: [],
    activeOrderId: null,
    npc: emptyNpcState(),
    dayStats: emptyDayStats(1000000),
    ledger: [],
    reportChargedDay: null,
    unpaidExpense: 0,
    missionClaims: [],
    emergencyStockDay: null,
    tutorial: { step: tutorial ? 0 : 99, complete: !tutorial },
    rngState: (Math.random() * 0xffffffff) >>> 0,
    player: { x: 0, z: 1.0, yaw: -0.1, pitch: 0.32 },
    settings: { quality: 'medium', volume: 70, sensitivity: 1, reducedMotion: false },
    simTimeSec: 0,
    missionProgress: {},
    closingTimer: 0,
  };
}

export class Game {
  state: SaveV1;
  rng: Rng;
  paused = false;
  private listeners = new Map<GameEvent, Set<(payload?: unknown) => void>>();
  private spawnTimer = SPAWN_MIN_SEC;
  private stepAcc = 0;
  private autosaveTimer = 0;
  private lastSpawnedNpc = -1;
  private rakaAssistTimer = 0;

  constructor(state?: SaveV1) {
    this.state = state ?? newGameState('Paw & Care');
    this.npcState();
    this.rng = new Rng(this.state.rngState);
    this.spawnTimer = this.rng.int(SPAWN_MIN_SEC, SPAWN_MAX_SEC);
  }

  // ── NPC (staf, quest, kedekatan) ────────────────────────────────────────
  /** State yang terakhir disanitasi — sanitasi hanya sekali per objek state
   *  (npcState() dipanggil tiap frame oleh renderer; mutasi lewat method
   *  Game menjaga invarian, jadi jalur cepat aman). */
  private npcSanitizedState: SaveV1 | null = null;

  /** Kembalikan state NPC, migrasikan & bersihkan bila perlu (save lama). */
  npcState(): NpcSaveState {
    const st = this.state;
    if (!st.npc) st.npc = emptyNpcState();
    if (this.npcSanitizedState === st) return st.npc;
    this.npcSanitizedState = st;
    const n = st.npc;
    n.hired = Array.isArray(n.hired)
      ? [...new Set(n.hired.filter((id) => {
          const d = NPC_BY_ID.get(id);
          return d && d.kind === 'staff';
        }))]
      : [];
    const paid: Record<string, number> = {};
    if (n.staffPaidDay && typeof n.staffPaidDay === 'object') {
      for (const [id, day] of Object.entries(n.staffPaidDay)) {
        if (n.hired.includes(id) && Number.isInteger(day) && (day as number) >= 0) paid[id] = day as number;
      }
    }
    n.staffPaidDay = paid;
    const quests: Record<string, number> = {};
    if (n.quests && typeof n.quests === 'object') {
      for (const [id, v] of Object.entries(n.quests)) {
        const q = MVP_QUEST_BY_ID.get(id);
        if (q && Number.isInteger(v)) quests[id] = Math.max(0, Math.min(q.target, v as number));
      }
    }
    n.quests = quests;
    n.questClaimed = Array.isArray(n.questClaimed)
      ? [...new Set(n.questClaimed.filter((id) => MVP_QUEST_BY_ID.has(id)))]
      : [];
    const fr: Record<string, number> = {};
    if (n.friendship && typeof n.friendship === 'object') {
      for (const [id, v] of Object.entries(n.friendship)) {
        if (NPC_BY_ID.has(id) && Number.isFinite(v)) fr[id] = Math.max(0, Math.min(100, v as number));
      }
    }
    n.friendship = fr;
    if (!n.flags || typeof n.flags !== 'object') n.flags = {};
    return n;
  }

  /** ID staf yang sedang shift sekarang (08.00–18.00, fase OPEN/CLOSING). */
  staffOnShiftIds(): string[] {
    const n = this.npcState();
    return staffOnShift(n.hired, this.state.level, this.state.minute, this.state.phase);
  }

  /** Budi (kurir) tampil hanya bila ada pengiriman berstatus ready. */
  budiReady(): boolean {
    return this.state.deliveries.some((d) => d.status === 'ready');
  }

  /** Diskon Ibu Rini: 5% dari subtotal barang, 1× per hari, pesanan pertama. */
  riniOfferAvailable(): boolean {
    return (this.npcState().flags.riniOfferDay ?? 0) !== this.state.day;
  }
  riniDiscountFor(items: Stock): number {
    if (!this.riniOfferAvailable()) return 0;
    return Math.round(orderSubtotal(items) * 0.05);
  }
  supplierTotal(items: Stock): { goods: number; discount: number; fee: number; total: number } {
    const goods = orderSubtotal(items);
    const discount = this.riniDiscountFor(items);
    const fee = 5000;
    return { goods, discount, fee, total: goods - discount + fee };
  }

  /** Rekrut staf (Raka/Nila di L2; L3+ ditolak dengan alasan terkunci). */
  hireStaff(id: string): CommandResult {
    const npc = this.npcState();
    const def = NPC_BY_ID.get(id);
    if (!def) return { ok: false, error: 'NPC tidak dikenal.', code: 'NOT_FOUND' };
    const check = canHire(def, this.state.level, npc.hired, this.state.upgrades);
    if (!check.ok) return { ok: false, error: check.reason ?? 'Tidak bisa direkrut.', code: 'LOCKED' };
    npc.hired.push(id);
    this.toast(`${def.name} bergabung — ${def.role}, Rp ${def.dailyWage.toLocaleString('id-ID')}/hari.`, 'good');
    this.changed();
    return { ok: true };
  }

  /** Klaim hadiah quest MVP yang sudah selesai (sekali saja). */
  claimQuest(questId: string): CommandResult {
    const npc = this.npcState();
    const q = MVP_QUEST_BY_ID.get(questId);
    if (!q) return { ok: false, error: 'Quest tidak dikenal / belum tersedia di MVP.', code: 'NOT_FOUND' };
    const def = NPC_BY_QUEST_ID.get(questId);
    if (def?.kind === 'staff' && def.requiresHire && !npc.hired.includes(def.id))
      return { ok: false, error: `${def.name} belum direkrut.`, code: 'NOT_HIRED' };
    if (npc.questClaimed.includes(questId)) return { ok: false, error: 'Hadiah sudah diklaim.', code: 'ALREADY_CLAIMED' };
    if ((npc.quests[questId] ?? 0) < q.target) return { ok: false, error: 'Quest belum selesai.', code: 'NOT_DONE' };
    npc.questClaimed.push(questId);
    this.addXp(q.rewardXP);
    this.toast(`Quest selesai! +${q.rewardXP} XP — ${q.title}`, 'good');
    this.changed();
    return { ok: true };
  }

  /**
   * Catat progres quest MVP dari event nyata yang tervalidasi. Quest status
   * "future" tidak ada di MVP_QUESTS sehingga TIDAK PERNAH jalan di sini.
   * Quest staf hanya jalan bila stafnya direkrut; filter customerId hanya
   * untuk quest pelanggan bernama (Wati/Melly).
   */
  private recordQuestEvent(event: string, data: { customerId?: string; units?: number }): void {
    const npc = this.npcState();
    for (const q of MVP_QUESTS) {
      if (q.event !== event) continue;
      const def = NPC_BY_QUEST_ID.get(q.id);
      if (!def) continue;
      if (def.kind === 'staff' && def.requiresHire && !npc.hired.includes(def.id)) continue;
      if (q.filter.customerId && q.filter.customerId !== data.customerId) continue;
      const cur = npc.quests[q.id] ?? 0;
      if (cur >= q.target) continue;
      npc.quests[q.id] = Math.min(q.target, cur + (data.units ?? 1));
      if (npc.quests[q.id] >= q.target) {
        if (q.id === 'quest_diego_01') {
          // 0 XP, selesai otomatis (mencegah XP ganda di penjualan pertama).
          if (!npc.questClaimed.includes(q.id)) npc.questClaimed.push(q.id);
        } else if (!npc.flags[`questToast_${q.id}`]) {
          npc.flags[`questToast_${q.id}`] = true;
          this.toast(`Quest selesai: ${q.title} — klaim di HP → Quest.`, 'good');
        }
      }
    }
  }

  // ── Event ───────────────────────────────────────────────────────────────
  on(ev: GameEvent, cb: (payload?: unknown) => void): () => void {
    if (!this.listeners.has(ev)) this.listeners.set(ev, new Set());
    this.listeners.get(ev)!.add(cb);
    return () => this.listeners.get(ev)!.delete(cb);
  }
  emit(ev: GameEvent, payload?: unknown): void {
    this.listeners.get(ev)?.forEach((cb) => cb(payload));
  }
  toast(text: string, kind: ToastPayload['kind'] = 'info'): void {
    this.emit('toast', { text, kind } as ToastPayload);
  }

  // ── Helpers ─────────────────────────────────────────────────────────────
  get s(): SaveV1 {
    return this.state;
  }
  get unlocked(): typeof PRODUCTS {
    return unlockedProducts(this.state.level, this.state.upgrades);
  }
  get dayName(): string {
    return dayName(this.state.day);
  }
  private ledger(label: string, amount: number, category: LedgerEntry['category']): void {
    this.state.ledger.push({ id: uid('tx'), day: this.state.day, label, amount, category });
    if (this.state.ledger.length > 300) this.state.ledger.splice(0, this.state.ledger.length - 300);
  }
  private addXp(n: number): void {
    if (n <= 0) return;
    this.state.xp += n;
    this.state.dayStats.xpEarned += n;
    const lvl = computeLevel(this.state.xp, this.state.lifetime.sales, this.state.reputation);
    if (lvl > this.state.level) {
      this.state.level = lvl;
      this.emit('levelup', levelDef(lvl));
      this.toast(`Naik ke Level ${lvl} — ${levelDef(lvl).name}!`, 'good');
    }
  }
  private bumpMission(kind: string, n = 1): void {
    for (const m of missionsForDay(this.state.day)) {
      if (m.kind === kind) {
        this.state.missionProgress[m.id] = (this.state.missionProgress[m.id] ?? 0) + n;
      }
    }
  }
  private changed(): void {
    this.state.rngState = this.rng.state;
    this.emit('change');
  }

  // ── Tick (fixed timestep 1/30) ──────────────────────────────────────────
  tick(dtReal: number, active: boolean): void {
    if (this.paused || !active) return;
    const dt = Math.min(dtReal, 0.25);
    this.stepAcc += dt;
    const STEP = 1 / 30;
    while (this.stepAcc >= STEP) {
      this.stepAcc -= STEP;
      this.step(STEP);
    }
    // autosave tiap 30 detik aktif
    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 30) {
      this.autosaveTimer = 0;
      this.emit('autosave');
    }
  }

  private step(dt: number): void {
    const st = this.state;
    // Timer pengiriman berjalan di PREP/OPEN/CLOSING
    if (st.phase !== 'REPORT') {
      for (const d of st.deliveries) {
        if (d.status === 'pending') {
          d.remainingSec -= dt;
          if (d.remainingSec <= 0) {
            d.remainingSec = 0;
            d.status = 'ready';
            this.emit('delivery-ready', d);
            this.toast('📦 Pengiriman tiba di depan toko!', 'good');
          }
        }
      }
    }
    if (st.phase === 'OPEN') {
      st.minute += dt; // 1 detik nyata = 1 menit sim
      st.simTimeSec += dt;
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = this.rng.int(SPAWN_MIN_SEC, SPAWN_MAX_SEC);
        this.trySpawnCustomer();
      }
      // Bantuan Raka (asisten toko, L2+): tiap ~25 detik sim, pindahkan 1
      // unit dari gudang ke rak bila ada rak kosong & gudang berisi.
      if (this.staffOnShiftIds().includes('raka')) {
        this.rakaAssistTimer += dt;
        if (this.rakaAssistTimer >= 25) {
          this.rakaAssistTimer = 0;
          const sku = this.unlocked.find(
            (p) => (st.inventory.shelf[p.sku] ?? 0) === 0 && (st.inventory.warehouse[p.sku] ?? 0) > 0,
          );
          if (sku) {
            transfer(st.inventory.warehouse, st.inventory.shelf, sku.sku, 1);
            st.dayStats.restocks += 1;
            this.bumpMission('restocks');
            this.recordQuestEvent('STOCK_RESTOCKED', { units: 1 });
          }
        }
      }
      if (st.minute >= CLOSE_MINUTE) this.enterClosing();
    }
    if (st.phase === 'CLOSING') {
      st.closingTimer -= dt;
      if (st.closingTimer <= 0 || st.customers.length === 0) this.enterReport();
    }
    this.updateCustomers(dt);
    this.changed();
  }

  // ── Pelanggan ───────────────────────────────────────────────────────────
  get activeCustomer(): CustomerState | null {
    const id = this.state.activeOrderId;
    return this.state.customers.find((c) => c.id === id) ?? null;
  }
  get frontCustomer(): CustomerState | null {
    // Pelanggan paling depan antrian (slot 0) yang sedang request
    const queued = this.state.customers.filter((c) => c.state === 'queue' || c.state === 'request');
    return queued[0] ?? null;
  }

  private trySpawnCustomer(): void {
    const st = this.state;
    if (st.customers.filter((c) => c.state !== 'leave').length >= MAX_ACTIVE_CUSTOMERS) return;
    // Pelanggan bernama (Wati/Melly L1, Zidan L3): satu instans aktif per ID,
    // tidak semua sekaligus — peluang ~45% bila tidak ada pelanggan bernama
    // yang sedang aktif. Sisanya pelanggan generik seperti biasa.
    const namedActive = st.customers.some((c) => c.npcId);
    const namedPool = namedActive
      ? []
      : CUSTOMER_DEFS.filter((d) => st.level >= d.unlockLevel);
    const spawnNamed = namedPool.length > 0 && this.rng.next() < 0.45;
    const namedDef = spawnNamed
      ? namedPool[this.rng.int(0, namedPool.length - 1)]
      : undefined;
    const npcIdx = this.rng.int(0, NPC_POOL.length - 1);
    const npc = NPC_POOL[npcIdx === this.lastSpawnedNpc ? (npcIdx + 1) % NPC_POOL.length : npcIdx];
    this.lastSpawnedNpc = NPC_POOL.indexOf(npc);
    const petByNpc: Record<string, { petName: string; petKind: 'kucing' | 'anjing' }> = {
      wati: { petName: 'Momo', petKind: 'kucing' },
      melly: { petName: 'Kiki', petKind: 'kucing' },
      zidan: { petName: 'Bimo', petKind: 'anjing' },
    };
    const unlocked = this.unlocked;
    const firstOfDay = st.dayStats.sales + st.dayStats.missed === 0 && st.customers.length === 0;
    const order: Stock = {};
    const quote: Record<string, number> = {};
    const pool = firstOfDay
      ? unlocked.filter((p) => (st.inventory.shelf[p.sku] ?? 0) > 0)
      : unlocked;
    const src = pool.length > 0 ? pool : unlocked;
    const nSkus = this.rng.int(1, 2);
    let total = 0;
    const shuffled = [...src].sort(() => this.rng.next() - 0.5);
    for (const p of shuffled) {
      if (total >= 4 || Object.keys(order).length >= nSkus) break;
      const maxQty = Math.min(2, 4 - total);
      const qty = this.rng.int(1, maxQty);
      order[p.sku] = qty;
      quote[p.sku] = st.prices[p.sku];
      total += qty;
    }
    if (total === 0) return;
    const c: CustomerState = {
      id: uid('cust'),
      name: namedDef ? namedDef.name : npc.name,
      petName: namedDef ? (petByNpc[namedDef.id]?.petName ?? npc.petName) : npc.petName,
      petKind: namedDef ? (petByNpc[namedDef.id]?.petKind ?? 'kucing') : npc.petKind,
      color: namedDef ? parseInt(namedDef.outfitColor.slice(1), 16) : npc.color,
      npcId: namedDef?.id,
      state: 'spawn',
      order,
      quote,
      patience: FRONT_PATIENCE,
      patienceMax: FRONT_PATIENCE,
      waitPatience: WAIT_PATIENCE,
      progress: 0,
      x: DOOR_POS.x,
      z: DOOR_POS.z + 1.5,
      yaw: Math.PI,
      served: false,
      spawnedDay: st.day,
    };
    st.customers.push(c);
    this.changed();
  }

  private queueIndex(c: CustomerState): number {
    const queued = this.state.customers.filter(
      (x) => (x.state === 'queue' || x.state === 'request') && x.id !== c.id,
    );
    return queued.length; // posisi di belakang yang sudah ada
  }

  private updateCustomers(dt: number): void {
    const st = this.state;
    const queued = st.customers.filter((c) => c.state === 'queue' || c.state === 'request');
    queued.forEach((c, i) => {
      if (i === 0 && c.state !== 'request') {
        c.state = 'request';
        st.activeOrderId = c.id;
        this.toast(`${c.name} memesan — cek kartu pesanan.`);
      }
      if (i > 0 && c.state === 'request') c.state = 'queue';
    });
    if (queued.length === 0 && st.activeOrderId) {
      // tidak ada antrian: activeOrderId hanya valid bila ada yang request
      const ac = st.customers.find((c) => c.id === st.activeOrderId);
      if (!ac || ac.state === 'leave' || ac.state === 'abandoned') st.activeOrderId = null;
    }
    for (const c of [...st.customers]) {
      if (c.state === 'spawn' || c.state === 'enter') {
        // Jalur masuk dua kaki: spawn di trotoar → lewat celah pintu
        // (x -0,8..0,8) → slot antrean. Jangan potong lewat dinding/rak.
        c.state = 'enter';
        const target =
          c.z > 4.75
            ? { x: 0, z: 4.6 }
            : QUEUE_SLOTS[Math.min(this.queueIndex(c), QUEUE_SLOTS.length - 1)];
        this.moveToward(c, target.x, target.z, dt);
        if (c.z <= 4.75 && Math.hypot(c.x - target.x, c.z - target.z) < 0.08) {
          c.state = 'queue';
        }
      } else if (c.state === 'queue' || c.state === 'request') {
        const idx = queued.indexOf(c);
        const target = QUEUE_SLOTS[Math.min(idx, QUEUE_SLOTS.length - 1)];
        this.moveToward(c, target.x, target.z, dt * 0.6);
        // Kesabaran: depan 45 dtk, menunggu 90 dtk
        if (idx === 0) {
          c.patience -= dt;
          if (c.patience <= 0) this.abandonCustomer(c, 'Kesabaran habis');
        } else {
          c.waitPatience -= dt;
          if (c.waitPatience <= 0) this.abandonCustomer(c, 'Kesabaran habis');
        }
      } else if (c.state === 'leave') {
        this.moveToward(c, DOOR_POS.x, DOOR_POS.z + 1.5, dt);
        if (Math.hypot(c.x - DOOR_POS.x, c.z - (DOOR_POS.z + 1.5)) < 0.1) {
          st.customers = st.customers.filter((x) => x.id !== c.id);
        }
      }
    }
  }

  private moveToward(c: CustomerState, tx: number, tz: number, dt: number): void {
    const dx = tx - c.x;
    const dz = tz - c.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) return;
    const step = Math.min(d, WALK_SPEED * dt);
    c.x += (dx / d) * step;
    c.z += (dz / d) * step;
    c.yaw = Math.atan2(dx, dz);
  }

  private abandonCustomer(c: CustomerState, reason: string): void {
    const st = this.state;
    c.state = 'abandoned';
    st.dayStats.missed += 1;
    st.reputation = Math.max(0, st.reputation - 1);
    if (st.activeOrderId === c.id) st.activeOrderId = null;
    // Kembalikan barang checkout ke rak/gudang tanpa kehilangan
    this.returnCheckoutItems();
    this.emit('customer-abandoned', c);
    this.toast(`${c.name} pergi — ${reason}. Reputasi -1.`, 'bad');
    c.state = 'leave';
    this.changed();
  }

  /** Kembalikan semua barang checkout ke rak (atau gudang bila rak penuh). */
  private returnCheckoutItems(): void {
    const st = this.state;
    for (const [sku, qty] of Object.entries(st.inventory.checkout)) {
      const room = shelfRoom(st.inventory.shelf, sku);
      const toShelf = Math.min(qty, room);
      if (toShelf > 0) transfer(st.inventory.checkout, st.inventory.shelf, sku, toShelf);
      const rest = st.inventory.checkout[sku] ?? 0;
      if (rest > 0) transfer(st.inventory.checkout, st.inventory.warehouse, sku, rest);
    }
  }

  // ── Commands (atomik: validasi dulu, baru mutasi) ───────────────────────
  openShop(): CommandResult {
    if (this.state.phase !== 'PREP') return { ok: false, error: 'Toko hanya bisa dibuka dari fase persiapan.', code: 'WRONG_PHASE' };
    this.state.phase = 'OPEN';
    this.state.minute = OPEN_MINUTE;
    this.spawnTimer = 8; // pelanggan pertama cepat datang
    this.toast('Toko dibuka! Selamat berjualan.', 'good');
    this.advanceTutorial('open');
    this.changed();
    return { ok: true };
  }

  closeShop(): CommandResult {
    if (this.state.phase !== 'OPEN') return { ok: false, error: 'Toko sedang tidak buka.', code: 'WRONG_PHASE' };
    this.enterClosing();
    this.changed();
    return { ok: true };
  }

  private enterClosing(): void {
    const st = this.state;
    st.phase = 'CLOSING';
    st.closingTimer = CLOSING_GRACE_SEC;
    this.toast('Toko tutup — selesaikan antrian yang ada.', 'info');
  }

  private chargeDailyCost(): void {
    const st = this.state;
    const due = st.unpaidExpense + DAILY_FIXED_COST;
    const pay = Math.min(st.cash, due);
    st.cash -= pay;
    st.unpaidExpense = due - pay;
    st.dayStats.operatingExpenses += DAILY_FIXED_COST;
    this.ledger('Biaya operasional harian', -DAILY_FIXED_COST, 'expense');
    // Gaji staf: sekali per hari (dicatat di npc.staffPaidDay — aman dari
    // tagih ganda saat reload). Kurang bayar masuk tunggakan, kas tidak
    // pernah negatif.
    const npc = this.npcState();
    for (const { id, wage } of wagesDue(npc.hired, st.level, st.day, npc.staffPaidDay)) {
      const def = NPC_BY_ID.get(id);
      const paid = Math.min(st.cash, wage);
      st.cash -= paid;
      st.unpaidExpense += wage - paid;
      st.dayStats.operatingExpenses += wage;
      this.ledger(`Gaji ${def?.name ?? id}`, -wage, 'expense');
      npc.staffPaidDay[id] = st.day;
    }
  }

  private enterReport(): void {
    const st = this.state;
    // Kembalikan barang checkout & pelanggan yang tersisa pergi
    this.returnCheckoutItems();
    for (const c of st.customers) if (c.state !== 'leave') c.state = 'leave';
    st.activeOrderId = null;
    if (st.reportChargedDay !== st.day) {
      this.chargeDailyCost();
      st.reportChargedDay = st.day;
    }
    st.phase = 'REPORT';
    this.emit('day-ended', st.dayStats);
    this.changed();
  }

  nextDay(): CommandResult {
    const st = this.state;
    if (st.phase !== 'REPORT') return { ok: false, error: 'Laporan belum tersedia.', code: 'WRONG_PHASE' };
    st.day += 1;
    st.minute = OPEN_MINUTE;
    st.phase = 'PREP';
    st.simTimeSec = 0;
    st.closingTimer = 0;
    st.customers = [];
    st.activeOrderId = null;
    st.dayStats = emptyDayStats(st.cash);
    st.missionProgress = {};
    st.reportChargedDay = null;
    this.spawnTimer = this.rng.int(SPAWN_MIN_SEC, SPAWN_MAX_SEC);
    this.advanceTutorial('nextday');
    this.changed();
    return { ok: true };
  }

  pickup(sku: string): CommandResult {
    const st = this.state;
    if (st.phase === 'REPORT') return { ok: false, error: 'Toko tutup, laporan sedang dibuka.', code: 'WRONG_PHASE' };
    if (!PRODUCT_MAP[sku]) return { ok: false, error: 'Produk tidak dikenal.', code: 'BAD_SKU' };
    if ((st.inventory.shelf[sku] ?? 0) < 1) return { ok: false, error: 'Stok rak habis — isi ulang dulu.', code: 'NO_STOCK' };
    if (carryRoom(st.inventory.carry) < 1) return { ok: false, error: 'Tangan penuh (maks 4 barang).', code: 'CARRY_FULL' };
    transfer(st.inventory.shelf, st.inventory.carry, sku, 1);
    this.advanceTutorial('pickup', sku);
    this.changed();
    return { ok: true };
  }

  placeCheckout(sku: string): CommandResult {
    const st = this.state;
    const cust = this.frontCustomer;
    if (!cust || cust.state !== 'request') return { ok: false, error: 'Belum ada pelanggan di kasir.', code: 'NO_CUSTOMER' };
    if ((st.inventory.carry[sku] ?? 0) < 1) return { ok: false, error: 'Barang tidak ada di tangan.', code: 'NOT_CARRYING' };
    const need = cust.order[sku] ?? 0;
    const have = st.inventory.checkout[sku] ?? 0;
    if (have + 1 > need) return { ok: false, error: 'Pelanggan tidak memesan sebanyak itu.', code: 'OVER_ORDER' };
    transfer(st.inventory.carry, st.inventory.checkout, sku, 1);
    this.changed();
    return this.maybeAutoComplete();
  }

  // ── Layani dari katalog (aliran simpel) ─────────────────────────────────
  // Keranjang pelanggan = inventory.checkout (satu sumber kebenaran).
  // Barang diambil dari rak dulu, lalu gudang otomatis bila rak kosong.
  // Begitu keranjang cocok persis dengan pesanan, penjualan selesai
  // OTOMATIS — tanpa tombol bayar terpisah.

  /** Apakah keranjang cocok persis dengan pesanan pelanggan di kasir? */
  private basketMatchesOrder(): boolean {
    const cust = this.frontCustomer;
    if (!cust || cust.state !== 'request') return false;
    const orderSkus = Object.keys(cust.order);
    const basketSkus = Object.keys(this.state.inventory.checkout);
    if (orderSkus.length !== basketSkus.length) return false;
    return orderSkus.every((sku) => (this.state.inventory.checkout[sku] ?? 0) === cust.order[sku]);
  }

  /**
   * Bila keranjang cocok persis, selesaikan penjualan otomatis.
   * Mengembalikan hasil completeSale bila selesai, atau { ok: true } bila
   * belum cocok. Aman dipanggil berulang — completeSale menolak bila
   * tidak ada pelanggan yang sedang request.
   */
  private maybeAutoComplete(): CommandResult {
    if (!this.basketMatchesOrder()) return { ok: true, data: { completed: false } };
    const res = this.completeSale();
    if (res.ok) return { ok: true, data: { completed: true, total: (res.data as { total: number } | undefined)?.total } };
    return res;
  }

  /** Tambah 1 unit ke keranjang pelanggan dari katalog (rak → gudang). */
  serveAdd(sku: string): CommandResult {
    const st = this.state;
    const cust = this.frontCustomer;
    if (!cust || cust.state !== 'request') return { ok: false, error: 'Belum ada pelanggan yang memesan.', code: 'NO_CUSTOMER' };
    if (st.phase === 'REPORT') return { ok: false, error: 'Toko tutup, laporan sedang dibuka.', code: 'WRONG_PHASE' };
    if (!PRODUCT_MAP[sku]) return { ok: false, error: 'Produk tidak dikenal.', code: 'BAD_SKU' };
    const need = cust.order[sku] ?? 0;
    const have = st.inventory.checkout[sku] ?? 0;
    // Batas: kebutuhan + 1, supaya kelebihan masih bisa terjadi & terlihat
    // (petunjuk "Kelebihan" + tombol keluarkan), tapi tidak bisa menumpuk.
    if (have + 1 > need + 1) return { ok: false, error: 'Keranjang sudah berisi cukup untuk barang ini.', code: 'OVER_ORDER' };
    const shelfQty = st.inventory.shelf[sku] ?? 0;
    const whQty = st.inventory.warehouse[sku] ?? 0;
    if (shelfQty < 1 && whQty < 1) return { ok: false, error: `${PRODUCT_MAP[sku].name} — stok habis.`, code: 'NO_STOCK' };
    if (shelfQty >= 1) transfer(st.inventory.shelf, st.inventory.checkout, sku, 1);
    else transfer(st.inventory.warehouse, st.inventory.checkout, sku, 1);
    this.advanceTutorial('serve', sku);
    this.changed();
    return this.maybeAutoComplete();
  }

  /** Keluarkan 1 unit dari keranjang pelanggan (kembali ke rak/gudang). */
  serveRemove(sku: string): CommandResult {
    const st = this.state;
    if ((st.inventory.checkout[sku] ?? 0) < 1) return { ok: false, error: 'Barang tidak ada di keranjang.', code: 'NOT_FOUND' };
    const res = this.returnItem(sku, 'checkout');
    if (!res.ok) return res;
    // Mengeluarkan kelebihan bisa membuat keranjang jadi cocok persis.
    return this.maybeAutoComplete();
  }

  /** Pindahkan semua barang di tangan yang cocok dengan pesanan ke keranjang. */
  serveAddFromCarry(): CommandResult {
    const st = this.state;
    const cust = this.frontCustomer;
    if (!cust || cust.state !== 'request') return { ok: false, error: 'Belum ada pelanggan yang memesan.', code: 'NO_CUSTOMER' };
    let moved = 0;
    for (const sku of Object.keys({ ...st.inventory.carry })) {
      const need = cust.order[sku] ?? 0;
      const have = st.inventory.checkout[sku] ?? 0;
      const canTake = Math.min(st.inventory.carry[sku] ?? 0, Math.max(0, need - have));
      for (let i = 0; i < canTake; i++) {
        if (transfer(st.inventory.carry, st.inventory.checkout, sku, 1)) moved += 1;
      }
    }
    if (moved === 0) return { ok: false, error: 'Tidak ada barang di tangan yang cocok dengan pesanan.', code: 'NOTHING_TO_MOVE' };
    this.changed();
    return this.maybeAutoComplete();
  }

  /** Kembalikan 1 unit dari checkout/keranjang ke rak (atau gudang bila penuh). */
  returnItem(sku: string, from: 'checkout' | 'carry' = 'checkout'): CommandResult {
    const st = this.state;
    const bucket = from === 'checkout' ? st.inventory.checkout : st.inventory.carry;
    if ((bucket[sku] ?? 0) < 1) return { ok: false, error: 'Barang tidak ada.', code: 'NOT_FOUND' };
    const room = shelfRoom(st.inventory.shelf, sku);
    if (room > 0) transfer(bucket, st.inventory.shelf, sku, 1);
    else if (warehouseRoom(st.inventory.warehouse) > 0) transfer(bucket, st.inventory.warehouse, sku, 1);
    else return { ok: false, error: 'Rak dan gudang penuh.', code: 'NO_ROOM' };
    this.changed();
    return { ok: true };
  }

  restock(sku: string, qty: number): CommandResult {
    const st = this.state;
    if (st.phase === 'REPORT') return { ok: false, error: 'Toko tutup.', code: 'WRONG_PHASE' };
    if (!PRODUCT_MAP[sku]) return { ok: false, error: 'Produk tidak dikenal.', code: 'BAD_SKU' };
    if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'Jumlah tidak valid.', code: 'BAD_QTY' };
    if ((st.inventory.warehouse[sku] ?? 0) < qty) return { ok: false, error: 'Stok gudang tidak cukup.', code: 'NO_STOCK' };
    if (shelfRoom(st.inventory.shelf, sku) < qty) return { ok: false, error: `Rak hanya muat ${shelfRoom(st.inventory.shelf, sku)} lagi.`, code: 'SHELF_FULL' };
    transfer(st.inventory.warehouse, st.inventory.shelf, sku, qty);
    st.dayStats.restocks += 1;
    this.bumpMission('restocks');
    this.recordQuestEvent('STOCK_RESTOCKED', { units: qty });
    this.changed();
    return { ok: true };
  }

  setPrice(sku: string, price: number): CommandResult {
    const st = this.state;
    const p = PRODUCT_MAP[sku];
    if (!p) return { ok: false, error: 'Produk tidak dikenal.', code: 'BAD_SKU' };
    if (!Number.isInteger(price)) return { ok: false, error: 'Harga harus bilangan bulat.', code: 'BAD_PRICE' };
    const { min, max } = priceBounds(p);
    if (price < min || price > max) return { ok: false, error: `Harga harus antara ${min.toLocaleString('id-ID')} dan ${max.toLocaleString('id-ID')}.`, code: 'PRICE_RANGE' };
    st.prices[sku] = price;
    this.changed();
    return { ok: true };
  }

  orderStock(items: Stock): CommandResult {
    const st = this.state;
    if (st.phase === 'REPORT') return { ok: false, error: 'Toko tutup.', code: 'WRONG_PHASE' };
    const clean: Stock = {};
    for (const [sku, qty] of Object.entries(items)) {
      if (!PRODUCT_MAP[sku]) return { ok: false, error: `Produk ${sku} tidak dikenal.`, code: 'BAD_SKU' };
      if (!Number.isInteger(qty) || qty < 0) return { ok: false, error: 'Jumlah tidak valid.', code: 'BAD_QTY' };
      if (qty > 0) clean[sku] = qty;
    }
    if (Object.keys(clean).length === 0) return { ok: false, error: 'Pilih minimal 1 barang.', code: 'EMPTY_ORDER' };
    // Kapasitas gabungan (gudang + rak) dikurangi pesanan yang sudah jalan
    const incoming = st.deliveries
      .filter((d) => d.status !== 'received')
      .reduce((sum, d) => sum + stockTotal(d.items), 0);
    const freeSpace =
      warehouseRoom(st.inventory.warehouse) +
      Object.keys(clean).reduce((sum, sku) => sum + shelfRoom(st.inventory.shelf, sku), 0) -
      incoming;
    const totalUnits = stockTotal(clean);
    if (totalUnits > freeSpace) return { ok: false, error: 'Kapasitas toko tidak cukup untuk pesanan ini.', code: 'NO_CAPACITY' };
    // Penawaran Ibu Rini (L1): diskon 5% subtotal barang, 1× per hari.
    const { total, discount } = this.supplierTotal(clean);
    if (st.cash < total) return { ok: false, error: 'Saldo tidak cukup.', code: 'INSUFFICIENT_FUNDS' };
    st.cash -= total;
    st.dayStats.purchasesOutflow += total;
    this.ledger('Pesan stok supplier', -total, 'purchase');
    const eta = this.rng.int(20, 35);
    const landed = allocateLandedCost(clean, total);
    const landedTotal = Object.values(landed).reduce((a, b) => a + b, 0);
    st.deliveries.push({ id: uid('del'), items: clean, landedCost: landedTotal, remainingSec: eta, status: 'pending' });
    // Simpan alokasi landed cost per SKU di delivery (dipakai saat receive)
    (st.deliveries[st.deliveries.length - 1] as Delivery & { landedBySku?: Record<string, number> }).landedBySku = landed;
    if (discount > 0) {
      this.npcState().flags.riniOfferDay = st.day;
      this.toast(`Diskon Ibu Rini −Rp ${discount.toLocaleString('id-ID')} untuk pesanan ini.`, 'good');
    }
    this.recordQuestEvent('SUPPLIER_PURCHASED', { units: totalUnits });
    this.toast(`Pesanan dibuat · tiba ±${eta} detik.`, 'good');
    this.advanceTutorial('order');
    this.changed();
    return { ok: true, data: { total, eta } };
  }

  receiveDelivery(id: string): CommandResult {
    const st = this.state;
    const d = st.deliveries.find((x) => x.id === id);
    if (!d) return { ok: false, error: 'Pengiriman tidak ditemukan.', code: 'NOT_FOUND' };
    if (d.status !== 'ready') return { ok: false, error: 'Pengiriman belum tiba.', code: 'NOT_READY' };
    if (warehouseRoom(st.inventory.warehouse) < stockTotal(d.items))
      return { ok: false, error: 'Gudang penuh — pindahkan stok ke rak dulu.', code: 'NO_ROOM' };
    const landed = (d as Delivery & { landedBySku?: Record<string, number> }).landedBySku
      ?? allocateLandedCost(d.items);
    for (const [sku, qty] of Object.entries(d.items)) {
      addStock(st.inventory.warehouse, sku, qty);
      st.inventory.costBasis[sku] = (st.inventory.costBasis[sku] ?? 0) + (landed[sku] ?? 0);
    }
    d.status = 'received';
    this.recordQuestEvent('DELIVERY_RECEIVED', { units: stockTotal(d.items) });
    this.toast('📦 Stok masuk gudang.', 'good');
    this.advanceTutorial('receive');
    this.changed();
    return { ok: true };
  }

  completeSale(): CommandResult {
    const st = this.state;
    const cust = this.frontCustomer;
    if (!cust || cust.state !== 'request') return { ok: false, error: 'Belum ada pelanggan di kasir.', code: 'NO_CUSTOMER' };
    // Validasi exact match — tanpa mutasi bila gagal
    const orderSkus = Object.keys(cust.order);
    const checkoutSkus = Object.keys(st.inventory.checkout);
    if (orderSkus.length !== checkoutSkus.length)
      return { ok: false, error: 'Pesanan belum lengkap.', code: 'MISMATCH' };
    for (const sku of orderSkus) {
      if ((st.inventory.checkout[sku] ?? 0) !== cust.order[sku])
        return { ok: false, error: `Jumlah ${PRODUCT_MAP[sku].name} belum sesuai.`, code: 'MISMATCH' };
    }
    // ── Apply atomik ──
    let total = 0;
    let cogsTotal = 0;
    for (const sku of orderSkus) {
      const qty = cust.order[sku];
      total += qty * cust.quote[sku];
      const unitsHeld =
        (st.inventory.shelf[sku] ?? 0) + (st.inventory.warehouse[sku] ?? 0) +
        (st.inventory.carry[sku] ?? 0) + qty; // qty masih di checkout
      const { cogs, newBasis } = cogsForSale(st.inventory.costBasis, sku, unitsHeld, qty);
      cogsTotal += cogs;
      st.inventory.costBasis[sku] = newBasis;
      removeStock(st.inventory.checkout, sku, qty);
    }
    st.cash += total;
    st.dayStats.revenue += total;
    st.dayStats.cogs += cogsTotal;
    st.dayStats.sales += 1;
    st.lifetime.sales += 1;
    st.reputation = Math.min(100, st.reputation + 0.5);
    this.ledger(`Penjualan ke ${cust.name}`, total, 'sale');
    this.bumpMission('sales');
    this.bumpMission('repeat');
    cust.served = true;
    cust.state = 'leave';
    if (st.activeOrderId === cust.id) st.activeOrderId = null;
    this.addXp(8);
    // Kedekatan pelanggan bernama + progres quest penjualan (Diego/Nila/
    // Wati/Melly — masing-masing lewat jalur event yang sama).
    if (cust.npcId) {
      const npc = this.npcState();
      npc.friendship[cust.npcId] = Math.min(100, (npc.friendship[cust.npcId] ?? 0) + 5);
    }
    this.recordQuestEvent('SALE_COMPLETED', { customerId: cust.npcId, units: 1 });
    this.emit('sale', { customer: cust, total });
    this.toast(`+Rp ${total.toLocaleString('id-ID')} · +8 XP · Terima kasih, ${cust.name}!`, 'good');
    this.advanceTutorial('sale');
    this.changed();
    return { ok: true, data: { total, cogs: cogsTotal } };
  }

  purchaseUpgrade(id: string): CommandResult {
    const st = this.state;
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return { ok: false, error: 'Upgrade tidak dikenal.', code: 'NOT_FOUND' };
    if (st.upgrades.includes(id)) return { ok: false, error: 'Upgrade sudah dibeli.', code: 'ALREADY_OWNED' };
    if (!def.implemented) return { ok: false, error: 'Fitur ini baru tersedia di fase berikutnya.', code: 'NOT_IMPLEMENTED' };
    if (st.level < def.levelRequired) return { ok: false, error: `Butuh Level ${def.levelRequired}.`, code: 'LEVEL_LOCKED' };
    // Lunasi tunggakan biaya operasional dulu
    if (st.unpaidExpense > 0) {
      const pay = Math.min(st.cash, st.unpaidExpense);
      st.cash -= pay;
      st.unpaidExpense -= pay;
      if (st.unpaidExpense > 0) return { ok: false, error: 'Lunasi tunggakan biaya operasional dulu.', code: 'UNPAID_EXPENSE' };
    }
    if (st.cash < def.cost) return { ok: false, error: 'Saldo tidak cukup.', code: 'INSUFFICIENT_FUNDS' };
    st.cash -= def.cost;
    st.dayStats.capitalOutflow += def.cost;
    st.upgrades.push(id);
    this.ledger(def.name, -def.cost, 'upgrade');
    this.toast(`${def.name} dibeli!`, 'good');
    this.changed();
    return { ok: true };
  }

  claimMission(missionId: string): CommandResult {
    const st = this.state;
    const def = missionsForDay(st.day).find((m) => m.id === missionId);
    if (!def) return { ok: false, error: 'Misi tidak tersedia hari ini.', code: 'NOT_FOUND' };
    if (st.missionClaims.includes(missionId)) return { ok: false, error: 'Hadiah sudah diklaim.', code: 'ALREADY_CLAIMED' };
    if ((st.missionProgress[missionId] ?? 0) < def.target)
      return { ok: false, error: 'Misi belum selesai.', code: 'NOT_DONE' };
    st.missionClaims.push(missionId);
    this.addXp(def.xp);
    this.toast(`Misi selesai! +${def.xp} XP`, 'good');
    this.changed();
    return { ok: true };
  }

  emergencyOrder(): CommandResult {
    const st = this.state;
    if (st.emergencyStockDay === st.day) return { ok: false, error: 'Bantuan darurat sudah dipakai hari ini.', code: 'ALREADY_USED' };
    if (st.cash >= EMERGENCY_CASH_LIMIT) return { ok: false, error: 'Saldo masih cukup.', code: 'NOT_ELIGIBLE' };
    const totalInv = stockTotal(st.inventory.warehouse) + stockTotal(st.inventory.shelf);
    if (totalInv > 0) return { ok: false, error: 'Masih ada stok di toko.', code: 'NOT_ELIGIBLE' };
    const grant: Stock = { CAT_DRY: 4, CAT_WET: 4, DOG_DRY: 2, TREAT: 2 };
    for (const [sku, qty] of Object.entries(grant)) {
      addStock(st.inventory.warehouse, sku, qty);
      st.inventory.costBasis[sku] = (st.inventory.costBasis[sku] ?? 0) + qty * PRODUCT_MAP[sku].cost;
    }
    st.emergencyStockDay = st.day;
    this.toast('Bantuan darurat: stok awal gratis masuk gudang.', 'good');
    this.changed();
    return { ok: true };
  }

  // ── Tutorial ────────────────────────────────────────────────────────────
  advanceTutorial(action: string, sku?: string): void {
    const t = this.state.tutorial;
    if (t.complete) return;
    const steps: Array<{ action: string; sku?: string }> = [
      { action: 'serve', sku: 'CAT_DRY' },
      { action: 'sale' },
      { action: 'order' },
      { action: 'receive' },
      { action: 'open' },
    ];
    const cur = steps[t.step];
    if (!cur) { t.complete = true; return; }
    // 'serve' juga terpenuhi lewat jalur lama (ambil dari rak) — keduanya
    // sama-sama mengisi keranjang pelanggan.
    const actionOk = cur.action === action || (cur.action === 'serve' && action === 'pickup');
    if (actionOk && (!cur.sku || cur.sku === sku)) {
      t.step += 1;
      if (t.step >= steps.length) t.complete = true;
    }
  }
  skipTutorial(): void {
    this.state.tutorial.complete = true;
    this.state.tutorial.step = 99;
    this.changed();
  }

  // ── Save ────────────────────────────────────────────────────────────────
  serialize(): SaveV1 {
    const st = this.state;
    st.revision += 1;
    st.savedAt = new Date().toISOString();
    st.rngState = this.rng.state;
    return JSON.parse(JSON.stringify(st)) as SaveV1;
  }
  load(save: SaveV1): void {
    this.state = JSON.parse(JSON.stringify(save)) as SaveV1;
    // Layout tombol dari save lama/impor: bersihkan (clamp 2–98%, buang id
    // asing). Save tanpa layout tetap memakai posisi CSS bawaan.
    this.state.settings.layout = sanitizeLayout(this.state.settings.layout);
    // Migrasi NPC: save lama tanpa field npc tetap bisa dimuat (default
    // kosong, tanpa progres hilang); ID asing dibuang.
    this.npcState();
    this.rng = new Rng(this.state.rngState);
    this.spawnTimer = this.rng.int(SPAWN_MIN_SEC, SPAWN_MAX_SEC);
    this.changed();
  }

  netProfitToday(): number {
    const d = this.state.dayStats;
    return d.revenue - d.cogs - d.operatingExpenses;
  }

  // Untuk tes: majukan sim tanpa render
  advance(seconds: number): void {
    const steps = Math.ceil(seconds / (1 / 30));
    for (let i = 0; i < steps; i++) this.step(1 / 30);
  }
}

export function levelProgress(xp: number, level: number): { cur: number; next: number | null; pct: number } {
  const cur = levelDef(level);
  const next = level < 10 ? levelDef(level + 1) : null;
  if (!next) return { cur: cur.xp, next: null, pct: 1 };
  const pct = Math.min(1, Math.max(0, (xp - cur.xp) / (next.xp - cur.xp)));
  return { cur: cur.xp, next: next.xp, pct };
}
