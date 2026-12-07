// ── Katalog produk (plan §5.1) ────────────────────────────────────────────

export interface ProductDef {
  sku: string;
  name: string;
  cost: number; // modal referensi
  price: number; // harga jual default
  startUnits: number;
  shelf: 'A' | 'B' | 'C';
  icon: string;
  color: number; // warna kemasan (hex)
  level: 1 | 2;
}

export const PRODUCTS: ProductDef[] = [
  { sku: 'CAT_DRY', name: 'Dry food kucing', cost: 16000, price: 22000, startUnits: 8, shelf: 'A', icon: '🐱', color: 0x9aaf79, level: 1 },
  { sku: 'CAT_WET', name: 'Wet food kucing', cost: 7000, price: 10000, startUnits: 10, shelf: 'A', icon: '🥫', color: 0xe3b879, level: 1 },
  { sku: 'DOG_DRY', name: 'Dry food anjing', cost: 20000, price: 28000, startUnits: 6, shelf: 'B', icon: '🐶', color: 0x8baaa4, level: 1 },
  { sku: 'LITTER', name: 'Pasir kucing', cost: 18000, price: 25000, startUnits: 6, shelf: 'B', icon: '🧺', color: 0xcc8b76, level: 1 },
  { sku: 'TREAT', name: 'Snack hewan', cost: 5000, price: 8000, startUnits: 8, shelf: 'C', icon: '🦴', color: 0xd7c084, level: 1 },
  { sku: 'TOY', name: 'Mainan hewan', cost: 10000, price: 15000, startUnits: 4, shelf: 'C', icon: '🧸', color: 0x97b199, level: 1 },
  // Level 2 (terbuka lewat upgrade "Rak tambahan")
  { sku: 'SHAMPOO', name: 'Shampoo hewan', cost: 12000, price: 18000, startUnits: 0, shelf: 'C', icon: '🧴', color: 0x7fa8c9, level: 2 },
  { sku: 'BOWL', name: 'Mangkuk makan', cost: 9000, price: 14000, startUnits: 0, shelf: 'C', icon: '🥣', color: 0xc98b7b, level: 2 },
  { sku: 'LEASH', name: 'Tali tuntun', cost: 15000, price: 22000, startUnits: 0, shelf: 'B', icon: '🦮', color: 0xaab7cb, level: 2 },
  { sku: 'COLLAR', name: 'Kalung hewan', cost: 8000, price: 12000, startUnits: 0, shelf: 'B', icon: '🎀', color: 0xd29a87, level: 2 },
  { sku: 'BRUSH', name: 'Sikat bulu', cost: 7000, price: 11000, startUnits: 0, shelf: 'A', icon: '🪮', color: 0xb79c75, level: 2 },
  { sku: 'CARRIER', name: 'Tas carrier', cost: 45000, price: 65000, startUnits: 0, shelf: 'A', icon: '🎒', color: 0x8a9a7b, level: 2 },
];

export const PRODUCT_MAP: Record<string, ProductDef> = Object.fromEntries(
  PRODUCTS.map((p) => [p.sku, p]),
);

export const SHELF_CAPACITY = 12;
export const WAREHOUSE_CAPACITY = 120;
export const CARRY_CAPACITY = 4;
export const DELIVERY_FEE = 5000;
export const DAILY_FIXED_COST = 20000;
export const EMERGENCY_CASH_LIMIT = 30000;

export function unlockedProducts(level: number, upgrades: string[]): ProductDef[] {
  const extra = upgrades.includes('extra_shelf');
  return PRODUCTS.filter((p) => p.level === 1 || (p.level === 2 && extra && level >= 2));
}

export function priceBounds(p: ProductDef): { min: number; max: number } {
  return { min: Math.floor(p.cost * 0.8), max: Math.floor(p.cost * 2) };
}
