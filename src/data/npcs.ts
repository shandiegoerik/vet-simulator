// ── Roster NPC (NPC Starter Pack) — definisi kanonis dari src/data/npcs.json.
//    Diego = pemain (tidak pernah di-spawn sebagai NPC). drh. Hanun = dokter
//    pertama (L5). Semua ID stabil supaya model bisa diganti belakangan.
import npcDefsJson from './npcs.json';
import placementJson from './npc-placement.json';

export type NpcKind = 'player' | 'staff' | 'customer' | 'external';
export type QuestStatus = 'mvp' | 'future';

export interface NpcDialogue {
  greeting: string;
  busy: string;
  locked: string;
}

export interface NpcQuestDef {
  id: string;
  title: string;
  event: string;
  target: number;
  rewardXP: number;
  repeatable: boolean;
  filter: { customerId?: string };
  status: QuestStatus;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  kind: NpcKind;
  unlockLevel: number;
  requiredRoom: string;
  anchorId: string;
  spawnTrigger: string;
  requiresHire: boolean;
  dailyWage: number;
  personality: string;
  ability: string;
  portrait: string; // relatif, mis. "assets/npc/portraits/wati.webp"
  model: string; // relatif, mis. "assets/npc/models/wati.glb"
  outfitColor: string; // hex, dipakai fallback primitif
  accessory: string;
  schedule: { start: string; end: string } | null;
  dialogue: NpcDialogue;
  quest: NpcQuestDef;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseQuest(raw: unknown): NpcQuestDef {
  if (!isRecord(raw)) throw new Error('Quest NPC tidak valid');
  const filter = isRecord(raw.filter) ? raw.filter : {};
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    event: String(raw.event ?? ''),
    target: typeof raw.target === 'number' ? raw.target : 0,
    rewardXP: typeof raw.rewardXP === 'number' ? raw.rewardXP : 0,
    repeatable: raw.repeatable === true,
    filter: typeof filter.customerId === 'string' ? { customerId: filter.customerId } : {},
    status: raw.status === 'future' ? 'future' : 'mvp',
  };
}

function parseDef(raw: unknown): NpcDef {
  if (!isRecord(raw)) throw new Error('Definisi NPC tidak valid');
  const visual = isRecord(raw.visual) ? raw.visual : {};
  const dialogue = isRecord(raw.dialogue) ? raw.dialogue : {};
  const schedule = isRecord(raw.schedule) ? raw.schedule : null;
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    role: String(raw.role ?? ''),
    kind: (['player', 'staff', 'customer', 'external'] as const).includes(raw.kind as NpcKind)
      ? (raw.kind as NpcKind)
      : 'external',
    unlockLevel: typeof raw.unlockLevel === 'number' ? raw.unlockLevel : 99,
    requiredRoom: String(raw.requiredRoom ?? ''),
    anchorId: String(raw.anchorId ?? ''),
    spawnTrigger: String(raw.spawnTrigger ?? ''),
    requiresHire: raw.requiresHire === true,
    dailyWage: typeof raw.dailyWage === 'number' ? raw.dailyWage : 0,
    personality: String(raw.personality ?? ''),
    ability: String(raw.ability ?? ''),
    portrait: String(raw.portrait ?? ''),
    model: String(raw.model ?? ''),
    outfitColor: typeof visual.outfitColor === 'string' ? visual.outfitColor : '#759c85',
    accessory: typeof visual.accessory === 'string' ? visual.accessory : '',
    schedule:
      schedule && typeof schedule.start === 'string' && typeof schedule.end === 'string'
        ? { start: schedule.start, end: schedule.end }
        : null,
    dialogue: {
      greeting: String(dialogue.greeting ?? ''),
      busy: String(dialogue.busy ?? ''),
      locked: String(dialogue.locked ?? ''),
    },
    quest: parseQuest(raw.quest),
  };
}

function validateDefs(defs: NpcDef[]): void {
  const ids = new Set<string>();
  const questIds = new Set<string>();
  for (const d of defs) {
    if (!d.id || ids.has(d.id)) throw new Error(`ID NPC duplikat/kosong: ${d.id}`);
    ids.add(d.id);
    if (!d.name) throw new Error(`NPC tanpa nama: ${d.id}`);
    if (!d.portrait.startsWith('assets/npc/portraits/') || !d.portrait.endsWith('.webp'))
      throw new Error(`Portrait tidak valid: ${d.id} (${d.portrait})`);
    if (!d.model.startsWith('assets/npc/models/') || !d.model.endsWith('.glb'))
      throw new Error(`Model tidak valid: ${d.id} (${d.model})`);
    if (d.unlockLevel < 1 || d.unlockLevel > 10) throw new Error(`Level unlock tidak valid: ${d.id}`);
    if (d.dailyWage < 0) throw new Error(`Gaji negatif: ${d.id}`);
    if (!d.quest.id || questIds.has(d.quest.id)) throw new Error(`ID quest duplikat/kosong: ${d.quest.id}`);
    questIds.add(d.quest.id);
    if (d.quest.target < 1) throw new Error(`Target quest tidak valid: ${d.quest.id}`);
  }
  if (defs.length !== 20) throw new Error(`Roster harus tepat 20 NPC, dapat ${defs.length}`);
}

export const NPC_DEFS: NpcDef[] = (npcDefsJson as unknown[]).map(parseDef);
validateDefs(NPC_DEFS);

export const NPC_BY_ID = new Map<string, NpcDef>(NPC_DEFS.map((d) => [d.id, d]));
export const STAFF_DEFS = NPC_DEFS.filter((d) => d.kind === 'staff');
export const CUSTOMER_DEFS = NPC_DEFS.filter((d) => d.kind === 'customer');
export const EXTERNAL_DEFS = NPC_DEFS.filter((d) => d.kind === 'external');
/** Quest yang aktif di MVP — quest status "future" TIDAK PERNAH aktif. */
export const MVP_QUESTS: NpcQuestDef[] = NPC_DEFS.map((d) => d.quest).filter((q) => q.status === 'mvp');
export const MVP_QUEST_BY_ID = new Map<string, NpcQuestDef>(MVP_QUESTS.map((q) => [q.id, q]));
export const NPC_BY_QUEST_ID = new Map<string, NpcDef>(
  NPC_DEFS.map((d) => [d.quest.id, d]),
);

export function npcById(id: string): NpcDef | undefined {
  return NPC_BY_ID.get(id);
}

/** URL aset relatif terhadap base Vite (GitHub Pages subfolder / STB). */
export function npcAssetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  return (base.endsWith('/') ? base : base + '/') + relPath;
}

export function npcPortraitUrl(id: string): string | null {
  const d = NPC_BY_ID.get(id);
  return d ? npcAssetUrl(d.portrait) : null;
}

export function npcModelUrl(id: string): string | null {
  const d = NPC_BY_ID.get(id);
  return d ? npcAssetUrl(d.model) : null;
}

/** Label ruangan berbahasa Indonesia untuk pesan terkunci. */
export const ROOM_LABELS: Record<string, string> = {
  retail: 'toko',
  exterior: 'area luar',
  grooming: 'grooming',
  daycare: 'daycare',
  clinic: 'klinik',
  lab: 'lab',
  hospital: 'rumah sakit',
};

export function roomLabel(room: string): string {
  return ROOM_LABELS[room] ?? room;
}

/** Alasan terkunci (untuk UI), atau null bila NPC tersedia. */
export function npcLockedReason(def: NpcDef, level: number, hired: string[]): string | null {
  if (level < def.unlockLevel) return def.dialogue.locked || `Tersedia mulai level ${def.unlockLevel}.`;
  if (def.id === 'maya' && !hired.includes('hanun'))
    return 'Butuh drh. Hanun direkrut dulu sebelum layanan klinik aktif.';
  if (def.requiredRoom !== 'retail' && def.requiredRoom !== 'exterior')
    return `Butuh ruangan ${roomLabel(def.requiredRoom)} (belum dibangun — fase berikutnya).`;
  return null;
}

export function npcAvailable(def: NpcDef, level: number, hired: string[]): boolean {
  return npcLockedReason(def, level, hired) === null;
}

// ── Anchor placement ──────────────────────────────────────────────────────
// placement.json memakai koordinat ROOM-LOCAL (retail 0..8 × 0..10, sudut
// barat-laut = 0,0). Dunia game berpusat di tengah toko: retail world =
// local + (-4, -5); exterior (trotoar selatan) world = local + (-4, +5).
// Semua anchor di bawah SUDAH divalidasi terhadap collider Scene (lihat
// NpcSim.resolveAnchor + PROGRESS.md — ada yang digeser dari usulan awal).

export interface WorldAnchor {
  x: number;
  z: number;
  /** Arah hadap model (radian, 0 = menghadap +Z/selatan). */
  yaw: number;
  /** Bila anchor usulan placement.json digeser, catat di sini. */
  adjustedFrom?: { x: number; z: number; reason: string };
}

export interface PlacementRoom {
  minLevel: number;
  size: [number, number];
  originExample: [number, number, number];
  anchors: Record<string, [number, number, number]>;
}

export const PLACEMENT = placementJson as unknown as {
  version: number;
  maxVisibleNpcMvp: number;
  maxCustomerQueueMvp: number;
  rooms: Record<string, PlacementRoom>;
  retailCandidateEdges: Array<[string, string]>;
};

/** Anchor dunia yang sudah divalidasi (dipakai runtime). */
export const WORLD_ANCHORS: Record<string, WorldAnchor> = {
  // Retail — stasiun Raka: (1,5; 2,0) lokal → (-2,5; -3,0) dunia; lorong
  // antara Rak A dan Rak B, bebas dari collider. Menghadap selatan (+Z).
  restock_station: { x: -2.5, z: -3.0, yaw: 0 },
  // Retail — stasiun Nila: usulan (6,6; 7,3) lokal → (2,6; 2,3) dunia
  // ternyata BERADA DI DALAM collider kasir (x 1,5–3,7, z 1,7–3,1) — DIGESER
  // ke sisi utara kasir (2,6; 1,3), menghadap selatan ke arah antrean.
  cashier_station: {
    x: 2.6,
    z: 1.3,
    yaw: 0,
    adjustedFrom: { x: 2.6, z: 2.3, reason: 'Di dalam collider kasir — digeser ke sisi utara kasir' },
  },
  // Exterior — titik pengiriman: usulan (6,5; 2,0) lokal → (2,5; 7,0) dunia
  // terlalu jauh dari pintu (pemain tidak bisa melewati z=5, jangkauan
  // interaksi 2,2 m). DIGESER ke samping kotak pengiriman (0,6; 6,2).
  delivery_point: {
    x: 0.6,
    z: 6.2,
    yaw: Math.PI, // menghadap utara, ke arah pintu toko
    adjustedFrom: { x: 2.5, z: 7.0, reason: 'Di luar jangkauan interaksi pemain (pemain mentok z=5)' },
  },
  // Retail — pintu masuk pelanggan (jalur jalan): (4; 9,6) → (0; 4,6).
  customer_entry: { x: 0, z: 4.6, yaw: 0 },
  // Exterior — titik supplier (Ibu Rini): visual opsional, tidak di-spawn
  // (penawaran lewat HP) — anchor tercatat tapi tidak dipakai runtime.
  supplier_point: { x: -2.7, z: 7.8, yaw: Math.PI },
};

export function worldAnchor(id: string): WorldAnchor | undefined {
  return WORLD_ANCHORS[id];
}

/** Jalur jalan pelanggan: pintu luar → pintu masuk → slot antrean. */
export function customerWaypoints(slot: { x: number; z: number }): Array<{ x: number; z: number }> {
  return [
    { x: 0, z: 6.7 }, // spawn di trotoar, depan pintu
    { x: 0, z: 4.6 }, // lewat celah pintu (x -0,8..0,8)
    slot,
  ];
}
