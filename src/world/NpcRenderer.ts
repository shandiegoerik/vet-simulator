// ── Renderer NPC: pelanggan bernama/generik, staf shift, kurir Budi ───────
// Satu-satunya tempat mesh NPC dibuat/diatur. GLB dimuat malas (lazy): hanya
// untuk NPC yang sedang tampil; gagal muat → fallback primitif warna outfit.
// Maks 5 NPC terlihat (MVP). Tidak ada alokasi per frame di jalur update
// (geometri/material/label dipakai ulang). Nameplate hanya ≤4 m & di depan
// kamera. GLB statis → idle hanya goyang halus (bob), bukan animasi rangka.
import * as THREE from 'three';
import type { Game } from '../core/Game';
import { NPC_BY_ID, npcLockedReason } from '../data/npcs';
import { MAX_VISIBLE_NPC, resolveAnchor } from '../systems/NpcSim';
import { type Collider } from '../world/Scene';
import { loadNpcModel } from './NpcLoader';

export type NpcPick =
  | { type: 'customer'; customerId: string; npcId?: string }
  | { type: 'npc'; npcId: string; kind: 'staff' | 'courier' };

export interface NpcTarget {
  id: string;
  name: string;
  kind: 'customer' | 'staff' | 'courier';
  npcId?: string;
  customerId?: string;
  x: number;
  z: number;
}

interface Instance {
  key: string;
  kind: 'customer' | 'staff' | 'courier';
  npcId?: string;
  customerId?: string;
  group: THREE.Group;
  holder: THREE.Group;
  label: THREE.Sprite;
  bobPhase: number;
  glbLoaded: boolean;
  glbLoading: boolean;
}

// Geometri + material fallback dipakai ulang semua instans.
const GEO_BODY = new THREE.CylinderGeometry(0.22, 0.26, 0.62, 10);
const GEO_HEAD = new THREE.SphereGeometry(0.2, 14, 12);
const GEO_HAIR = new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const GEO_LIMB = new THREE.BoxGeometry(0.13, 0.55, 0.13);
const GEO_ARM = new THREE.BoxGeometry(0.1, 0.5, 0.1);
const MAT_SKIN = new THREE.MeshLambertMaterial({ color: 0xe4b996 });
const MAT_HAIR = new THREE.MeshLambertMaterial({ color: 0x4d473b });
const MAT_PANTS = new THREE.MeshLambertMaterial({ color: 0x526e71 });
const shirtMats = new Map<number, THREE.MeshLambertMaterial>();
const labelTexCache = new Map<string, THREE.CanvasTexture>();

function shirtMat(color: number): THREE.MeshLambertMaterial {
  let m = shirtMats.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    shirtMats.set(color, m);
  }
  return m;
}

function buildFallbackPrimitive(shirtColor: number): THREE.Group {
  const g = new THREE.Group();
  const shirt = shirtMat(shirtColor);
  const body = new THREE.Mesh(GEO_BODY, shirt);
  body.position.y = 0.85;
  const head = new THREE.Mesh(GEO_HEAD, MAT_SKIN);
  head.position.y = 1.38;
  const hair = new THREE.Mesh(GEO_HAIR, MAT_HAIR);
  hair.position.y = 1.42;
  const legL = new THREE.Mesh(GEO_LIMB, MAT_PANTS);
  legL.position.set(-0.1, 0.28, 0);
  const legR = new THREE.Mesh(GEO_LIMB, MAT_PANTS);
  legR.position.set(0.1, 0.28, 0);
  const armL = new THREE.Mesh(GEO_ARM, shirt);
  armL.position.set(-0.3, 0.9, 0);
  const armR = new THREE.Mesh(GEO_ARM, shirt);
  armR.position.set(0.3, 0.9, 0);
  g.add(body, head, hair, legL, legR, armL, armR);
  return g;
}

function makeLabelTexture(text: string): THREE.CanvasTexture {
  let tex = labelTexCache.get(text);
  if (tex) return tex;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffdf0';
  ctx.beginPath();
  ctx.roundRect(0, 0, 320, 72, 18);
  ctx.fill();
  ctx.fillStyle = '#3c6552';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fontPx = 30;
  ctx.font = `bold ${fontPx}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width;
  if (w > 304) fontPx = Math.max(10, Math.floor((fontPx * 304) / w));
  ctx.font = `bold ${fontPx}px system-ui, sans-serif`;
  ctx.fillText(text, 160, 38);
  tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  labelTexCache.set(text, tex);
  return tex;
}

export class NpcRenderer {
  private root = new THREE.Group();
  private instances = new Map<string, Instance>();
  private raycaster = new THREE.Raycaster();
  private time = 0;
  private camDir = new THREE.Vector3();
  private toNpc = new THREE.Vector3();
  /** Anchor stasiun yang sudah divalidasi terhadap collider (sekali). */
  private anchors = new Map<string, { x: number; z: number; yaw: number }>();

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    colliders: Collider[],
  ) {
    this.scene.add(this.root);
    for (const anchorId of ['restock_station', 'cashier_station', 'delivery_point']) {
      const r = resolveAnchor(anchorId, colliders);
      if (r) this.anchors.set(anchorId, { x: r.x, z: r.z, yaw: r.yaw });
    }
  }

  /** Daftar NPC yang sedang tampil (untuk tes/debug via __vet). */
  visibleIds(): string[] {
    return [...this.instances.keys()];
  }

  /** Target interaksi (E / ketuk) di sekitar pemain — staf shift, Budi, pelanggan. */
  interactTargets(game: Game): NpcTarget[] {
    const out: NpcTarget[] = [];
    const st = game.state;
    for (const c of st.customers) {
      if (c.state === 'queue' || c.state === 'request' || c.state === 'enter') {
        out.push({ id: `cust:${c.id}`, name: c.name, kind: 'customer', npcId: c.npcId, customerId: c.id, x: c.x, z: c.z });
      }
    }
    for (const id of game.staffOnShiftIds()) {
      const def = NPC_BY_ID.get(id);
      const a = this.anchors.get(def?.anchorId ?? '');
      if (def && a) out.push({ id: `npc:${id}`, name: def.name, kind: 'staff', npcId: id, x: a.x, z: a.z });
    }
    if (game.budiReady()) {
      const a = this.anchors.get('delivery_point');
      if (a) out.push({ id: 'npc:budi', name: 'Budi', kind: 'courier', npcId: 'budi', x: a.x, z: a.z });
    }
    return out;
  }

  /** Raycast klik/ketuk pada NPC 3D. */
  pickAt(clientX: number, clientY: number, canvas: HTMLCanvasElement): NpcPick | null {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = this.raycaster.intersectObjects(this.root.children, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        const inst = o.userData.instance as Instance | undefined;
        if (inst) {
          if (inst.kind === 'customer') {
            return { type: 'customer', customerId: inst.customerId!, npcId: inst.npcId };
          }
          return { type: 'npc', npcId: inst.npcId!, kind: inst.kind };
        }
        o = o.parent;
      }
    }
    return null;
  }

  private createInstance(
    key: string,
    kind: Instance['kind'],
    labelText: string,
    shirtColor: number,
    npcId?: string,
    customerId?: string,
  ): Instance {
    const group = new THREE.Group();
    const holder = new THREE.Group();
    holder.add(buildFallbackPrimitive(shirtColor));
    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeLabelTexture(labelText), transparent: true }),
    );
    label.position.set(0, 1.95, 0);
    label.scale.set(1.4, 0.32, 1);
    group.add(holder, label);
    const inst: Instance = {
      key, kind, npcId, customerId, group, holder, label,
      bobPhase: Math.random() * Math.PI * 2, glbLoaded: false, glbLoading: false,
    };
    group.userData.instance = inst;
    this.root.add(group);
    this.instances.set(key, inst);
    // Lazy-load GLB: hanya untuk NPC yang tampil. Gagal → tetap primitif.
    if (npcId) {
      inst.glbLoading = true;
      void loadNpcModel(npcId).then((glb) => {
        inst.glbLoading = false;
        if (!glb) return;
        const cur = this.instances.get(key);
        if (!cur || cur !== inst) return; // sudah dihapus sementara muat
        while (inst.holder.children.length) inst.holder.remove(inst.holder.children[0]);
        inst.holder.add(glb);
        inst.glbLoaded = true;
      });
    }
    return inst;
  }

  /** Sinkronisasi tampilan dari state game. `dt` = 0 saat jeda/modal.
   *  Jalur ini tidak membuat geometri/material/teks baru per frame:
   *  instance dibuat sekali saat muncul, lalu posisi/label saja yang diubah. */
  private _seen = new Set<string>();
  private _remove: string[] = [];

  sync(game: Game, dt: number): void {
    this.time += dt;
    const st = game.state;
    this._seen.clear();
    let visible = 0;

    // Pelanggan (maks 3, FSM yang sudah ada) — didahulukan.
    for (const c of st.customers) {
      if (c.state === 'abandoned') continue;
      if (visible >= MAX_VISIBLE_NPC) break;
      const key = `cust:${c.id}`;
      const inst = this.ensureInstance(key, 'customer', `${c.name} · ${c.petName}`, c.color, c.npcId, c.id);
      this.place(inst, c.x, c.z, c.yaw, c.state === 'enter' || c.state === 'leave' || c.state === 'spawn');
      this._seen.add(key);
      visible += 1;
    }
    // Staf yang sedang shift di stasiunnya.
    for (const id of game.staffOnShiftIds()) {
      if (visible >= MAX_VISIBLE_NPC) break;
      const def = NPC_BY_ID.get(id);
      const a = def ? this.anchors.get(def.anchorId) : undefined;
      if (!def || !a) continue;
      const key = `npc:${id}`;
      const inst = this.ensureInstance(key, 'staff', `${def.name} · ${def.role}`, parseInt(def.outfitColor.slice(1), 16), id);
      this.place(inst, a.x, a.z, a.yaw, false);
      this._seen.add(key);
      visible += 1;
    }
    // Budi (kurir) hanya saat ada pengiriman ready.
    if (game.budiReady() && visible < MAX_VISIBLE_NPC) {
      const def = NPC_BY_ID.get('budi');
      const a = this.anchors.get('delivery_point');
      if (def && a) {
        const inst = this.ensureInstance('npc:budi', 'courier', 'Budi · Kurir', parseInt(def.outfitColor.slice(1), 16), 'budi');
        this.place(inst, a.x, a.z, a.yaw, false);
        this._seen.add('npc:budi');
        visible += 1;
      }
    }

    this._remove.length = 0;
    for (const key of this.instances.keys()) if (!this._seen.has(key)) this._remove.push(key);
    for (const key of this._remove) {
      const inst = this.instances.get(key)!;
      this.root.remove(inst.group);
      this.instances.delete(key);
    }

    // Nameplate: hanya ≤4 m & di depan kamera (hemat draw + tidak berisik).
    this.camera.getWorldDirection(this.camDir);
    for (const inst of this.instances.values()) {
      inst.group.getWorldPosition(this.toNpc).sub(this.camera.position);
      const dist = this.toNpc.length();
      inst.label.visible = dist <= 4 && this.toNpc.dot(this.camDir) > 0.05;
    }
  }

  private place(inst: Instance, x: number, z: number, yaw: number, walking: boolean): void {
    inst.group.position.set(x, 0, z);
    inst.group.rotation.y = yaw;
    // Idle = goyang halus saja (GLB statis, tanpa animasi rangka);
    // jalan = goyang langkah ringan.
    inst.group.position.y = walking
      ? Math.abs(Math.sin(this.time * 8 + inst.bobPhase)) * 0.03
      : Math.sin(this.time * 1.5 + inst.bobPhase) * 0.015;
  }

  private ensureInstance(
    key: string,
    kind: Instance['kind'],
    labelText: string,
    shirtColor: number,
    npcId?: string,
    customerId?: string,
  ): Instance {
    const existing = this.instances.get(key);
    if (existing) return existing;
    return this.createInstance(key, kind, labelText, shirtColor, npcId, customerId);
  }

  /** Alasan terkunci untuk dialog staf L3+ (dipakai UI). */
  static lockedReason(npcId: string, level: number, hired: string[]): string | null {
    const def = NPC_BY_ID.get(npcId);
    return def ? npcLockedReason(def, level, hired) : 'NPC tidak dikenal.';
  }
}
