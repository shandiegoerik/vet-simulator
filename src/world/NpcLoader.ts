// ── Loader model NPC (GLB statis) ─────────────────────────────────────────
// GLB pack adalah proxy humanoid STATIS (tanpa rig/animasi): tinggi ~1,84 m,
// menghadap +Z. Loader menormalisasi tiap model ke tinggi 1,8 m, alas di y=0,
// terpusat di x/z = 0, lalu clone per instans (geometri/material dipakai
// bersama — tidak ada duplikasi). Bila GLB gagal dimuat, kembalikan null dan
// pemanggil memakai fallback primitif (NPC tidak pernah kosong/tidak terlihat).
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { npcModelUrl } from '../data/npcs';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group | null>>();

/** Normalisasi: tinggi 1,8 m, alas y=0, pusat x/z = 0. */
function normalizeNpcGroup(scene: THREE.Group): THREE.Group {
  // Perbaikan material GLB pack: primitif pack tidak punya NORMAL dan tidak
  // punya material, sehingga GLTFLoader memakai material default glTF
  // (metalness 1, roughness 1). Tanpa environment map di scene, metalness 1
  // memantulkan ketiadaan → karakter tampil hampir hitam. Perbaiki sekali di
  // template yang di-cache (clone memakai geometri/material yang sama):
  // metalness 0 + normal dihitung bila belum ada.
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry as THREE.BufferGeometry;
    if (geo && !geo.getAttribute('normal')) geo.computeVertexNormals();
    const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[];
    const mats = Array.isArray(mat) ? mat : [mat];
    for (const m of mats) {
      if (m && 'metalness' in m) {
        m.metalness = 0;
        m.roughness = 0.85;
      }
    }
  });
  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);
  const scale = size.y > 0.01 ? 1.8 / size.y : 1;
  const inner = new THREE.Group();
  inner.add(scene);
  scene.position.set(-center.x, -box.min.y, -center.z);
  inner.scale.setScalar(scale);
  const wrapper = new THREE.Group();
  wrapper.add(inner);
  return wrapper;
}

/**
 * Muat model NPC (cached per path). Mengembalikan clone yang siap dipakai,
 * atau null bila gagal (fallback primitif). Tidak pernah throw.
 */
export function loadNpcModel(id: string): Promise<THREE.Group | null> {
  const url = npcModelUrl(id);
  if (!url) return Promise.resolve(null);
  let p = cache.get(url);
  if (!p) {
    p = loader
      .loadAsync(url)
      .then((g) => normalizeNpcGroup(g.scene))
      .catch(() => null);
    cache.set(url, p);
  }
  return p.then((g) => (g ? g.clone(true) : null));
}
