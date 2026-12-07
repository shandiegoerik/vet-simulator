// ── Dunia 3D: toko low-poly 8m × 10m (plan §9) ────────────────────────────
import * as THREE from 'three';
import type { SaveV1 } from '../types';
import { PRODUCTS } from '../data/products';
import type { Quality } from '../types';

export interface Collider { minX: number; maxX: number; minZ: number; maxZ: number; top?: number }
export interface Interactable {
  id: string;
  kind: 'shelf' | 'counter' | 'door' | 'delivery' | 'grooming' | 'clinic' | 'cat' | 'warehouse';
  shelf?: 'A' | 'B' | 'C' | 'X';
  x: number; z: number;
  label: (s: SaveV1) => string | null;
}

export const SHOP = { minX: -4, maxX: 4, minZ: -5, maxZ: 5 };

const SAGE = 0x759c85;
const INK = 0x213b34;
const GOLD = 0xeac17a;
const WOOD = 0xc9a06c;
const WOOD_DARK = 0xa98d67;
const WALL = 0xe9e6d3;

export class ShopScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  colliders: Collider[] = [];
  interactables: Interactable[] = [];
  private shelfGroups = new Map<string, THREE.Group>();
  private npcGroup = new THREE.Group();
  private npcMeshes = new Map<string, THREE.Group>();
  private deliveryGroup = new THREE.Group();
  private extraShelfGroup: THREE.Group | null = null;
  private catTail: THREE.Object3D | null = null;
  private catGroup = new THREE.Group();
  /** Sprite melayang (label NPC + pengiriman) — disembunyikan bila berada
   *  di belakang kamera (lihat update()). */
  private billboards: THREE.Sprite[] = [];
  /** Karakter pemain (TPP) + sendi untuk animasi jalan. */
  readonly playerGroup = new THREE.Group();
  private playerLegL = new THREE.Group();
  private playerLegR = new THREE.Group();
  private playerArmL = new THREE.Group();
  private playerArmR = new THREE.Group();
  private dirLight: THREE.DirectionalLight;
  private clock = 0;
  private _camDir = new THREE.Vector3();
  private _toSprite = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 60);
    this.camera.rotation.order = 'YXZ';
    this.scene.background = new THREE.Color(0xdfe8d8);
    this.scene.fog = new THREE.Fog(0xdfe8d8, 18, 40);

    const amb = new THREE.AmbientLight(0xfff6e0, 0.85);
    this.scene.add(amb);
    this.dirLight = new THREE.DirectionalLight(0xfff2d0, 1.6);
    this.dirLight.position.set(4, 8, 3);
    this.scene.add(this.dirLight);
    const hemi = new THREE.HemisphereLight(0xeaf2ff, 0xd8c9a8, 0.5);
    this.scene.add(hemi);

    this.buildRoom();
    this.buildShelves();
    this.buildCounter();
    this.buildDoors();
    this.buildWarehouse();
    this.buildCat();
    this.buildSigns();
    this.buildPlayerCharacter();
    this.scene.add(this.npcGroup);
    this.scene.add(this.deliveryGroup);
  }

  setQuality(q: Quality): void {
    const dpr = q === 'low' ? 1 : q === 'medium' ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 1.5);
    this.renderer.setPixelRatio(dpr);
    const shadows = q === 'high';
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.dirLight.castShadow = shadows;
    if (shadows) {
      this.dirLight.shadow.mapSize.set(1024, 1024);
      this.dirLight.shadow.camera.left = -6;
      this.dirLight.shadow.camera.right = 6;
      this.dirLight.shadow.camera.top = 6;
      this.dirLight.shadow.camera.bottom = -6;
    }
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  // ── Bangunan ────────────────────────────────────────────────────────────
  private buildRoom(): void {
    // Lantai
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 10),
      new THREE.MeshLambertMaterial({ color: 0xe3d6b9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    // Dinding: belakang, kiri, kanan, depan (dengan celah pintu)
    const wallMat = new THREE.MeshLambertMaterial({ color: WALL });
    const mkWall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z);
      this.scene.add(m);
    };
    mkWall(8, 3.2, 0.2, 0, 1.6, -5.1); // belakang
    mkWall(0.2, 3.2, 10, -4.1, 1.6, 0); // kiri
    mkWall(0.2, 3.2, 10, 4.1, 1.6, 0); // kanan
    mkWall(3.2, 3.2, 0.2, -2.4, 1.6, 5.1); // depan kiri pintu
    mkWall(3.2, 3.2, 0.2, 2.4, 1.6, 5.1); // depan kanan pintu
    mkWall(1.6, 0.9, 0.2, 0, 2.75, 5.1); // di atas pintu
    // Plafon tipis + lampu
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 10), new THREE.MeshLambertMaterial({ color: 0xefead9 }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 3.2;
    this.scene.add(ceil);
    for (const [lx, lz] of [[-1.5, -2], [1.5, -2], [-1.5, 2], [1.5, 2]] as const) {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.06, 0.45),
        new THREE.MeshBasicMaterial({ color: 0xfff8e0 }),
      );
      lamp.position.set(lx, 3.15, lz);
      this.scene.add(lamp);
    }
    // Trotoar luar (dekoratif)
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), new THREE.MeshLambertMaterial({ color: 0xcfc8b4 }));
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(0, 0.01, 6.6);
    this.scene.add(walk);
    // Jendela kiri (kaca)
    // Kaca jendela: 3 cm di dalam permukaan dinding (bukan tepat di
    // bidangnya) — kaca yang koplanar dengan dinding menyebabkan
    // z-fighting berupa garis-garis berkedip saat dilihat dari sudut miring.
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshLambertMaterial({ color: 0xb5d7d6, transparent: true, opacity: 0.7 }));
    glass.position.set(-3.97, 1.7, 1.5);
    glass.rotation.y = Math.PI / 2;
    this.scene.add(glass);
    // Tanaman
    this.plant(-3.5, -3.6);
    this.plant(3.6, 4.4);
    this.plant(-3.6, 3.8);
  }

  private plant(x: number, z: number): void {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 8), new THREE.MeshLambertMaterial({ color: 0xa87d61 }));
    pot.position.y = 0.14;
    g.add(pot);
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 6), new THREE.MeshLambertMaterial({ color: 0x6a9278 }));
    leaf.position.y = 0.6;
    g.add(leaf);
    g.position.set(x, 0, z);
    this.scene.add(g);
  }

  private buildShelves(): void {
    // Rak A: dinding kiri (makanan kucing), Rak B: belakang kiri, Rak C: belakang kanan
    this.makeShelf('A', -3.55, -1.5, Math.PI / 2);
    this.makeShelf('B', -1.6, -4.55, 0);
    this.makeShelf('C', 1.6, -4.55, 0);
    // Rak tambahan (Level 2) — dinding kanan, tersembunyi sampai upgrade
    this.extraShelfGroup = this.makeShelf('X', 3.55, -1.5, -Math.PI / 2);
    this.extraShelfGroup.visible = false;
  }

  private makeShelf(id: string, x: number, z: number, rotY: number): THREE.Group {
    const g = new THREE.Group();
    const frame = new THREE.MeshLambertMaterial({ color: WOOD_DARK });
    const shelf = new THREE.MeshLambertMaterial({ color: WOOD });
    // Tiang + papan (3 tingkat)
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.9, 0.55), new THREE.MeshLambertMaterial({ color: 0xe4cda5 }));
    body.position.y = 0.95;
    g.add(body);
    for (let i = 0; i < 3; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.6), shelf);
      plank.position.y = 0.55 + i * 0.6;
      g.add(plank);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.65), frame);
    top.position.y = 1.94;
    g.add(top);
    // Label rak sebagai bidang datar di depan rak (bukan sprite): sprite
    // yang posisinya sempat di belakang kamera meledak menutupi layar
    // (bug papan PAW & CARE) — bidang datar tidak punya masalah itu.
    const label = this.textPlane(`RAK ${id}`, '#ffffff', '#678e77', 220, 64);
    label.position.set(0, 2.15, 0.3);
    label.scale.set(1.6, 0.46, 1);
    g.add(label);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
    const stock = new THREE.Group();
    g.add(stock);
    this.shelfGroups.set(id, stock);
    // Collider + interactable (`top` = tinggi halangan untuk kamera:
    // kamera boleh lewat di atas rak, tapi tidak menembus badannya)
    const along = Math.abs(Math.sin(rotY)) > 0.5 ? 'x' : 'z';
    if (along === 'x') {
      this.colliders.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 1.3, maxZ: z + 1.3, top: 2.0 });
    } else {
      this.colliders.push({ minX: x - 1.3, maxX: x + 1.3, minZ: z - 0.4, maxZ: z + 0.4, top: 2.0 });
    }
    const shelfLetter = id as 'A' | 'B' | 'C' | 'X';
    this.interactables.push({
      id: `shelf-${id}`, kind: 'shelf', shelf: shelfLetter,
      x, z,
      label: (s) => {
        const skus = PRODUCTS.filter((p) => p.shelf === shelfLetter || (shelfLetter === 'X' && p.level === 2));
        const stocked = skus.filter((p) => (s.inventory.shelf[p.sku] ?? 0) > 0);
        if (stocked.length === 0) return `Rak ${id} · kosong — isi ulang lewat HP`;
        return `Rak ${id} · ${stocked[0].name} (${s.inventory.shelf[stocked[0].sku]})`;
      },
    });
    return g;
  }

  private buildCounter(): void {
    // Meja kasir kanan-depan
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.0), new THREE.MeshLambertMaterial({ color: 0xe7cba2 }));
    top.position.y = 1.0;
    g.add(top);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.0, 0.9), new THREE.MeshLambertMaterial({ color: SAGE }));
    body.position.y = 0.5;
    g.add(body);
    const label = this.textPlane('KASIR', '#f5f1df', '#789a82', 220, 64);
    label.position.set(0, 0.55, 0.48);
    label.scale.set(1.2, 0.35, 1);
    g.add(label);
    // Laptop kecil
    const lap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.28), new THREE.MeshLambertMaterial({ color: INK }));
    lap.position.set(0.7, 1.06, -0.2);
    lap.rotation.y = -0.4;
    g.add(lap);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.24), new THREE.MeshLambertMaterial({ color: 0xa8c6b0 }));
    screen.position.set(0.7, 1.2, -0.32);
    screen.rotation.x = -0.3;
    screen.rotation.y = -0.4;
    g.add(screen);
    g.position.set(2.6, 0, 2.4);
    g.rotation.y = -0.35;
    this.scene.add(g);
    this.colliders.push({ minX: 1.5, maxX: 3.7, minZ: 1.7, maxZ: 3.1, top: 1.1 });
    this.interactables.push({
      id: 'counter', kind: 'counter', x: 2.2, z: 2.0,
      label: (s) => (s.activeOrderId ? 'Kasir · selesaikan pesanan' : 'Kasir · belum ada pesanan'),
    });
  }

  private buildDoors(): void {
    // Pintu depan (masuk/keluar) — bingkai + pintu kaca
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, 0.15), new THREE.MeshLambertMaterial({ color: SAGE }));
    frame.position.set(0, 1.15, 5.05);
    this.scene.add(frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.0), new THREE.MeshLambertMaterial({ color: 0xb5d7d6, transparent: true, opacity: 0.55 }));
    glass.position.set(0, 1.15, 4.96);
    this.scene.add(glass);
    this.interactables.push({
      id: 'door', kind: 'door', x: 0, z: 4.6,
      label: (s) => (s.phase === 'PREP' ? 'Buka toko (08.00–18.00)' : s.phase === 'OPEN' ? 'Tutup toko' : 'Pintu toko'),
    });
    // Pintu Grooming (dinding kanan, terkunci L3)
    this.lockedDoor(3.95, -2.2, -Math.PI / 2, 'GROOMING', 'BUKA LEVEL 3', 'grooming');
    // Pintu Klinik (dinding kanan, terkunci L5)
    this.lockedDoor(3.95, 0.4, -Math.PI / 2, 'KLINIK', 'BUKA LEVEL 5', 'clinic');
  }

  private lockedDoor(x: number, z: number, rotY: number, title: string, sub: string, kind: 'grooming' | 'clinic'): void {
    const g = new THREE.Group();
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.1), new THREE.MeshLambertMaterial({ color: 0x698b78 }));
    door.position.y = 1.1;
    g.add(door);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.9), new THREE.MeshLambertMaterial({ color: 0xa9beab }));
    panel.position.set(0, 1.1, 0.06);
    g.add(panel);
    // Label sebagai bidang datar di permukaan pintu (bukan sprite): sprite
    // billboard menjulur ke arah dinding dan terpotong dinding saat dilihat
    // miring dari sudut kamera spawn TPP ("GROO…"/"KLIN…"). Bidang datar
    // menempel di pintu, jadi dari sudut mana pun tetap terbaca utuh.
    const label = this.textPlane(`${title}\n${sub}`, '#375b48', '#f7f0d9', 256, 96);
    label.position.set(0, 1.25, 0.075);
    label.scale.set(0.9, 0.34, 1);
    g.add(label);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshLambertMaterial({ color: 0x5e7366 }));
    knob.position.set(0.4, 1.05, 0.09);
    g.add(knob);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
    this.colliders.push({ minX: x - 0.15, maxX: x + 0.15, minZ: z - 0.7, maxZ: z + 0.7, top: 2.3 });
    this.interactables.push({
      id: kind, kind, x: x - 0.5, z,
      label: () => `${title} · terkunci — ${sub}`,
    });
  }

  private buildWarehouse(): void {
    // Sudut gudang belakang-kiri: beberapa kotak
    const g = new THREE.Group();
    const boxMat = new THREE.MeshLambertMaterial({ color: 0xc9a06c });
    const boxMat2 = new THREE.MeshLambertMaterial({ color: 0xb99e78 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), boxMat);
    b1.position.set(0, 0.35, 0);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), boxMat2);
    b2.position.set(0.75, 0.3, 0.2);
    const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), boxMat);
    b3.position.set(0.1, 0.98, 0);
    g.add(b1, b2, b3);
    g.position.set(-3.5, 0, -4.5);
    this.scene.add(g);
    this.colliders.push({ minX: -4, maxX: -2.9, minZ: -5, maxZ: -3.9, top: 1.6 });
    this.interactables.push({
      id: 'warehouse', kind: 'warehouse', x: -3.2, z: -4.2,
      label: (s) => {
        const n = Object.values(s.inventory.warehouse).reduce((a, b) => a + b, 0);
        return `Gudang · ${n} barang tersimpan`;
      },
    });
  }

  private buildCat(): void {
    // Kucing oranye di atas karpet
    const rug = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), new THREE.MeshLambertMaterial({ color: 0xa0b19a }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.3, 0.02, 0.6);
    this.scene.add(rug);
    const orange = new THREE.MeshLambertMaterial({ color: 0xd3a77d });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), orange);
    body.scale.set(1.3, 0.75, 0.9);
    body.position.y = 0.16;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), orange);
    head.position.set(0.3, 0.28, 0);
    const earGeo = new THREE.ConeGeometry(0.05, 0.09, 4);
    const e1 = new THREE.Mesh(earGeo, orange);
    e1.position.set(0.26, 0.4, 0.08);
    const e2 = new THREE.Mesh(earGeo, orange);
    e2.position.set(0.26, 0.4, -0.08);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.4, 6), orange);
    tail.position.set(-0.32, 0.25, 0);
    tail.rotation.z = 0.9;
    this.catTail = tail;
    this.catGroup.add(body, head, e1, e2, tail);
    this.catGroup.position.set(0.3, 0, 0.6);
    this.scene.add(this.catGroup);
    this.interactables.push({
      id: 'cat', kind: 'cat', x: 0.3, z: 0.6,
      label: () => 'Mochi · kucing toko (meong~)',
    });
  }

  private buildSigns(): void {
    // Papan PAW & CARE sebagai bidang datar menempel di dinding belakang
    // (bukan sprite): sprite yang berada di belakang kamera meledak jadi
    // bidang hijau raksasa menutupi layar saat kamera mendekati dinding
    // belakang — itulah glitch "pas liat tembok" yang dilaporkan.
    const sign = this.textPlane('PAW & CARE', '#fffdf0', '#759c85', 512, 128);
    sign.position.set(0, 2.6, -4.98);
    sign.scale.set(2.6, 0.65, 1);
    this.scene.add(sign);
  }

  // ── Karakter pemain (TPP): primitif asli, apron sage, tinggi ±1,7 m ────
  //    Model menghadap +z (depan = arah facing). Sendi kaki/tangan diputar
  //    dari pangkal (grup) agar ayunan jalan terlihat wajar.
  private buildPlayerCharacter(): void {
    const g = this.playerGroup;
    const skin = new THREE.MeshLambertMaterial({ color: 0xe4b996 });
    const ink = new THREE.MeshLambertMaterial({ color: INK });
    const sage = new THREE.MeshLambertMaterial({ color: SAGE });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x4d473b });
    const mkLimb = (w: number, h: number, d: number, mat: THREE.Material, px: number, py: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(px, py, 0);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.y = -h / 2;
      pivot.add(mesh);
      g.add(pivot);
      return pivot;
    };
    this.playerLegL = mkLimb(0.14, 0.55, 0.14, ink, -0.1, 0.55);
    this.playerLegR = mkLimb(0.14, 0.55, 0.14, ink, 0.1, 0.55);
    this.playerArmL = mkLimb(0.11, 0.5, 0.11, sage, -0.32, 1.3);
    this.playerArmR = mkLimb(0.11, 0.5, 0.11, sage, 0.32, 1.3);
    // Badan: kemeja ink + celemek sage di depan
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.6, 10), ink);
    torso.position.y = 0.85;
    g.add(torso);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.06), sage);
    apron.position.set(0, 0.88, 0.2);
    g.add(apron);
    // Kepala + rambut + topi sage
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skin);
    head.position.y = 1.42;
    g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), hairMat);
    hair.position.y = 1.46;
    g.add(hair);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 12), sage);
    cap.position.y = 1.58;
    g.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.14), sage);
    brim.position.set(0, 1.55, 0.2);
    g.add(brim);
    this.scene.add(g);
  }

  /** Perbarui posisi, arah hadap, dan animasi jalan karakter pemain. */
  updatePlayer(x: number, z: number, facing: number, moving: boolean, walkPhase: number, reducedMotion: boolean): void {
    const g = this.playerGroup;
    g.position.set(x, 0, z);
    g.rotation.y = facing;
    const swing = moving && !reducedMotion ? Math.sin(walkPhase) * 0.55 : 0;
    this.playerLegL.rotation.x = swing;
    this.playerLegR.rotation.x = -swing;
    this.playerArmL.rotation.x = -swing * 0.7;
    this.playerArmR.rotation.x = swing * 0.7;
    g.position.y = moving && !reducedMotion ? Math.abs(Math.cos(walkPhase)) * 0.04 : 0;
  }

  private textCanvas(text: string, fg: string, bg: string, w: number, h: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg;
    const r = 18;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, r);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = text.split('\n');
    // Kecilkan font otomatis supaya baris terpanjang muat di kanvas —
    // kalau tidak, teks kepotong di tepi (mis. "BUKA LEVEL 3" jadi "BUKA LE…").
    let fontPx = Math.floor(h * 0.42);
    ctx.font = `bold ${fontPx}px system-ui, sans-serif`;
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (maxW > w - 16) fontPx = Math.max(8, Math.floor((fontPx * (w - 16)) / maxW));
    ctx.font = `bold ${fontPx}px system-ui, sans-serif`;
    lines.forEach((line, i) => {
      ctx.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * h * 0.4);
    });
    return canvas;
  }

  private textSprite(text: string, fg: string, bg: string, w: number, h: number): THREE.Sprite {
    const tex = new THREE.CanvasTexture(this.textCanvas(text, fg, bg, w, h));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    return new THREE.Sprite(mat);
  }

  /** Label teks sebagai bidang datar (menempel di permukaan, ikut rotasi grup). */
  private textPlane(text: string, fg: string, bg: string, w: number, h: number): THREE.Mesh {
    const tex = new THREE.CanvasTexture(this.textCanvas(text, fg, bg, w, h));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  }

  private nameLabel(name: string, pet: string): THREE.Sprite {
    return this.textSprite(`${name} · ${pet}`, '#3c6552', '#fffdf0', 320, 72);
  }

  // ── Update dari state ───────────────────────────────────────────────────
  // Geometri + material produk dipakai ulang (dulu dibuat baru SETIAP FRAME
  // di update() — alokasi per frame = GC stutter / render tidak mulus).
  private static readonly productBoxGeo = new THREE.BoxGeometry(0.22, 0.3, 0.16);
  private static readonly productCanGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.18, 10);
  private static readonly productMats = new Map<number, THREE.MeshLambertMaterial>();

  update(state: SaveV1, dt: number): void {
    this.clock += dt;
    // Produk di rak: kotak kecil per SKU (maks 12/SKU, 2 SKU per rak).
    // Papan rak di y 0,55/1,15/1,75 (tebal 0,06) → permukaan atas 0,58/1,18/1,78;
    // produk DUDUK di atas papan (dulu y 0,78 + baris*0,6 → melayang 5–11 cm).
    const plankTops = [0.58, 1.18, 1.78];
    for (const [shelfId, group] of this.shelfGroups) {
      const skus = PRODUCTS.filter((p) => p.shelf === shelfId || (shelfId === 'X' && p.level === 2));
      const counts = skus.map((p) => Math.min(state.inventory.shelf[p.sku] ?? 0, 12));
      // Rebuild hanya bila jumlah berubah (bandingkan angka, tanpa
      // JSON.stringify + Map baru tiap frame).
      const prev = (group.userData as { counts?: number[] }).counts;
      if (prev && prev.length === counts.length && prev.every((n, i) => n === counts[i])) continue;
      (group.userData as { counts?: number[] }).counts = counts;
      while (group.children.length) {
        const child = group.children.pop()!;
        group.remove(child);
      }
      // Slot unik per barang (6 kolom × 3 papan = 18 slot): dulu kedua SKU
      // di satu rak digambar di posisi yang PERSIS SAMA → permukaan
      // koplanar yang berkedip (z-fighting) saat kamera bergerak.
      const slotX = [-0.85, -0.49, -0.13, 0.23, 0.59, 0.95];
      let g = 0;
      for (let si = 0; si < skus.length && g < 18; si++) {
        const p = skus[si];
        let mat = ShopScene.productMats.get(p.color);
        if (!mat) {
          mat = new THREE.MeshLambertMaterial({ color: p.color });
          ShopScene.productMats.set(p.color, mat);
        }
        for (let i = 0; i < counts[si] && g < 18; i++, g++) {
          const isCan = g % 3 === 0;
          const mesh = new THREE.Mesh(isCan ? ShopScene.productCanGeo : ShopScene.productBoxGeo, mat);
          const row = Math.floor(g / 6);
          const col = g % 6;
          mesh.position.set(slotX[col], plankTops[row] + (isCan ? 0.09 : 0.15), 0.32);
          group.add(mesh);
        }
      }
    }
    // Rak tambahan terlihat bila upgrade dibeli
    if (this.extraShelfGroup) {
      this.extraShelfGroup.visible = state.upgrades.includes('extra_shelf');
    }
    // Kotak pengiriman di luar pintu
    const ready = state.deliveries.find((d) => d.status === 'ready');
    if (ready && this.deliveryGroup.children.length === 0) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), new THREE.MeshLambertMaterial({ color: 0xc9a06c }));
      box.position.set(0, 0.28, 0);
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.2), new THREE.MeshLambertMaterial({ color: GOLD }));
      tape.position.set(0, 0.56, 0);
      const label = this.textSprite('📦 PENGIRIMAN', '#213b34', '#f5f1e6', 320, 72);
      label.position.set(0, 0.85, 0);
      label.scale.set(1.1, 0.25, 1);
      this.billboards.push(label);
      this.deliveryGroup.add(box, tape, label);
      this.deliveryGroup.position.set(1.6, 0, 6.4);
    } else if (!ready && this.deliveryGroup.children.length > 0) {
      for (const child of [...this.deliveryGroup.children]) {
        if (child.type === 'Sprite') this.billboards = this.billboards.filter((b) => b !== child);
      }
      while (this.deliveryGroup.children.length) this.deliveryGroup.remove(this.deliveryGroup.children[0]);
    }
    // Interactable pengiriman dinamis
    const delInt = this.interactables.find((i) => i.id === 'delivery');
    if (ready && !delInt) {
      this.interactables.push({
        id: 'delivery', kind: 'delivery', x: 1.6, z: 6.2,
        label: () => 'Kotak pengiriman · ambil stok',
      });
    } else if (!ready && delInt) {
      this.interactables = this.interactables.filter((i) => i.id !== 'delivery');
    }
    // NPC
    const seen = new Set<string>();
    for (const c of state.customers) {
      seen.add(c.id);
      let g = this.npcMeshes.get(c.id);
      if (!g) {
        g = this.makeNpc(c.color, c.name, c.petName);
        this.npcMeshes.set(c.id, g);
        this.npcGroup.add(g);
      }
      g.userData.customerId = c.id;
      g.position.set(c.x, 0, c.z);
      g.rotation.y = c.yaw;
      // Animasi jalan: goyang ringan
      const walking = c.state === 'enter' || c.state === 'leave' || c.state === 'spawn';
      g.position.y = walking ? Math.abs(Math.sin(this.clock * 8)) * 0.03 : 0;
    }
    for (const [id, g] of this.npcMeshes) {
      if (!seen.has(id)) {
        this.npcGroup.remove(g);
        this.npcMeshes.delete(id);
        const label = (g.userData as { label?: THREE.Sprite }).label;
        if (label) this.billboards = this.billboards.filter((b) => b !== label);
      }
    }
    // Sprite di belakang kamera disembunyikan: sprite three.js yang
    // posisinya di belakang near plane bisa meledak menutupi layar
    // (bug papan PAW & CARE). Label melayang hanya butuh billboard saat
    // terlihat dari depan.
    this.camera.getWorldDirection(this._camDir);
    for (const s of this.billboards) {
      s.getWorldPosition(this._toSprite).sub(this.camera.position);
      s.visible = this._toSprite.dot(this._camDir) > 0.05;
    }
    // Ekor kucing bergoyang
    if (this.catTail) this.catTail.rotation.z = 0.9 + Math.sin(this.clock * 1.5) * 0.25;
  }

  private makeNpc(shirtColor: number, name: string, pet: string): THREE.Group {
    const g = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: 0xe4b996 });
    const shirt = new THREE.MeshLambertMaterial({ color: shirtColor });
    const pants = new THREE.MeshLambertMaterial({ color: 0x526e71 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.62, 10), shirt);
    body.position.y = 0.85;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skin);
    head.position.y = 1.38;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4d473b }));
    hair.position.y = 1.42;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.55, 0.13), pants);
    legL.position.set(-0.1, 0.28, 0);
    const legR = legL.clone();
    legR.position.x = 0.1;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), shirt);
    armL.position.set(-0.3, 0.9, 0);
    const armR = armL.clone();
    armR.position.x = 0.3;
    const label = this.nameLabel(name, pet);
    label.position.set(0, 1.85, 0);
    label.scale.set(1.3, 0.3, 1);
    g.add(body, head, hair, legL, legR, armL, armR, label);
    g.userData.label = label;
    this.billboards.push(label);
    return g;
  }

  /** Batas & halangan khusus kamera: ruangan + trotoar luar (pemain bisa
   *  keluar mengambil pengiriman) — dinding depan jadi halangan supaya
   *  kamera tidak menembus tembok saat pemain di luar. */
  readonly cameraBounds = { minX: -4, maxX: 4, minZ: -5, maxZ: 8 };
  get cameraBoxes(): { minX: number; maxX: number; minZ: number; maxZ: number; top?: number }[] {
    return [
      ...this.colliders,
      // Dinding depan kiri/kanan pintu (celah pintu x -0,8..0,8 tetap terbuka)
      { minX: -4, maxX: -0.8, minZ: 5.0, maxZ: 5.2, top: 3.2 },
      { minX: 0.8, maxX: 4, minZ: 5.0, maxZ: 5.2, top: 3.2 },
    ];
  }

  /** Raycast klik/ketuk pada pelanggan 3D → id pelanggan atau null. */
  pickCustomerAt(clientX: number, clientY: number, canvas: HTMLCanvasElement): string | null {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = ray.intersectObjects(this.npcGroup.children, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        if (typeof o.userData.customerId === 'string') return o.userData.customerId as string;
        o = o.parent;
      }
    }
    return null;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
