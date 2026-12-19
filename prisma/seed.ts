/**
 * Seed for development / staging. Never run it against production.
 *
 *   ALLOW_SEED=true npm run db:seed
 *
 * - Creates one Supabase Auth user + profile per staff member, all with SEED_STAFF_PASSWORD.
 *   SEED_SKIP_AUTH=true creates profiles only (for a local Postgres without Supabase).
 * - Master data is upserted by its code, so re-running is safe.
 * - Sample transactions are created once (skipped when sales orders already exist).
 * - Data is deterministic: a fixed PRNG seed gives the same quantities every run.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { createClient } from "@supabase/supabase-js";
import Decimal from "decimal.js";
import { PrismaClient, type Prisma, type Role } from "../generated/prisma/client";
import { nextDocumentNumber } from "../lib/document-number";
import { ACTIONS, MODULES, ROLES, can } from "../lib/permissions";
import { DEFAULT_PPN_RATE, calculateTotals } from "../lib/tax";

// ---------------------------------------------------------------------------
// Guards & clients
// ---------------------------------------------------------------------------

if (process.env.ALLOW_SEED !== "true" || process.env.NODE_ENV === "production") {
  console.error("Refusing to seed. Set ALLOW_SEED=true (never on production).");
  process.exit(1);
}

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DIRECT_URL (or DATABASE_URL) is not set.");
  process.exit(1);
}

const skipAuth = process.env.SEED_SKIP_AUTH === "true";
const staffPassword = process.env.SEED_STAFF_PASSWORD ?? "";
if (!skipAuth && staffPassword.length < 8) {
  console.error("SEED_STAFF_PASSWORD must be at least 8 characters.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1 }) });

type Tx = Prisma.TransactionClient;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** mulberry32: small deterministic PRNG. */
function prng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = prng(20261217);
const randInt = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];

/** Today's date in WIB, as UTC midnight (how Prisma stores DATE columns). */
function wibToday(): Date {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" })
    .format(new Date())
    .split("-")
    .map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
const TODAY = wibToday();
const daysAgo = (n: number) => new Date(TODAY.getTime() - n * 86_400_000);
const addDays = (date: Date, n: number) => new Date(date.getTime() + n * 86_400_000);
/** A timestamp on a business date, 09:00 WIB. */
const at9 = (date: Date) => new Date(date.getTime() + 2 * 3_600_000);

const dec = (v: Prisma.Decimal | Decimal.Value) => new Decimal(v.toString());

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

const STAFF: { email: string; fullName: string; role: Role; phone: string }[] = [
  { email: "owner@sjp.test", fullName: "Hendra Wijaya", role: "owner", phone: "081200000001" },
  { email: "admin@sjp.test", fullName: "Rina Kusuma", role: "admin", phone: "081200000002" },
  { email: "gudang@sjp.test", fullName: "Agus Santoso", role: "gudang", phone: "081200000003" },
  { email: "sales1@sjp.test", fullName: "Dewi Anggraini", role: "sales", phone: "081200000004" },
  { email: "sales2@sjp.test", fullName: "Fajar Nugroho", role: "sales", phone: "081200000005" },
  { email: "finance@sjp.test", fullName: "Sri Wahyuni", role: "finance", phone: "081200000006" },
  {
    email: "purchasing@sjp.test",
    fullName: "Yusuf Hidayat",
    role: "purchasing",
    phone: "081200000007",
  },
  { email: "driver1@sjp.test", fullName: "Joko Susilo", role: "driver", phone: "081200000008" },
  { email: "driver2@sjp.test", fullName: "Rudi Setiawan", role: "driver", phone: "081200000009" },
];

const CATEGORIES = [
  { name: "Kantong Kresek", description: "Kantong belanja HD berbagai warna dan ukuran." },
  { name: "Plastik PP", description: "Plastik polypropylene bening untuk kemasan makanan." },
  { name: "Plastik PE", description: "Plastik polyethylene lentur, tahan panas sedang." },
  { name: "Plastik HD", description: "Plastik high density, tipis dan kuat." },
  { name: "Plastik OPP", description: "Plastik OPP bening, dengan atau tanpa lem." },
  { name: "Standing Pouch", description: "Kemasan berdiri dengan zipper." },
  { name: "Plastik Roll", description: "Plastik gulungan dan stretch film." },
  { name: "Plastik Klip", description: "Plastik klip / ziplock." },
];

/** Same starting units as the 20261219200000_units migration; only Kg allows fractions. */
const UNITS = {
  pcs: "Pcs",
  pack: "Pack",
  bal: "Bal",
  roll: "Roll",
  kg: "Kg",
  lusin: "Lusin",
  rim: "Rim",
  karton: "Karton",
} as const;
type ProductUnit = keyof typeof UNITS;

/** The demo business sells plastics; these become the product's free-text specification. */
type Material = "pp" | "pe" | "hdpe" | "ldpe" | "opp" | "cpp" | "pet" | "lainnya";

/** Same wording as the 20261219100000_product_specification migration. */
function specification(material: Material, thickness?: number): string | null {
  const parts = [
    material === "lainnya" ? null : `Bahan ${material.toUpperCase()}`,
    thickness ? `tebal ${thickness} mikron` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
}

type ProductSeed = {
  sku: string;
  name: string;
  category: string;
  unit: ProductUnit;
  material: Material;
  size: string;
  thickness?: number;
  buy: number;
  sell: number;
  min: number;
};

const PRODUCTS: ProductSeed[] = [
  {
    sku: "KRS-HTM-24",
    name: "Kresek Hitam 24x40",
    category: "Kantong Kresek",
    unit: "bal",
    material: "hdpe",
    size: "24 x 40 cm",
    buy: 145000,
    sell: 165000,
    min: 20,
  },
  {
    sku: "KRS-HTM-35",
    name: "Kresek Hitam 35x55",
    category: "Kantong Kresek",
    unit: "bal",
    material: "hdpe",
    size: "35 x 55 cm",
    buy: 185000,
    sell: 210000,
    min: 15,
  },
  {
    sku: "KRS-PTH-28",
    name: "Kresek Putih 28x45",
    category: "Kantong Kresek",
    unit: "bal",
    material: "hdpe",
    size: "28 x 45 cm",
    buy: 160000,
    sell: 182000,
    min: 15,
  },
  {
    sku: "KRS-MRH-15",
    name: "Kresek Merah 15x30",
    category: "Kantong Kresek",
    unit: "bal",
    material: "hdpe",
    size: "15 x 30 cm",
    buy: 120000,
    sell: 138000,
    min: 10,
  },
  {
    sku: "KRS-TRS-40",
    name: "Kresek Transparan 40x60",
    category: "Kantong Kresek",
    unit: "bal",
    material: "hdpe",
    size: "40 x 60 cm",
    buy: 210000,
    sell: 240000,
    min: 10,
  },
  {
    sku: "PP-1020",
    name: "Plastik PP 10x20",
    category: "Plastik PP",
    unit: "pack",
    material: "pp",
    size: "10 x 20 cm",
    thickness: 50,
    buy: 9500,
    sell: 11500,
    min: 100,
  },
  {
    sku: "PP-1525",
    name: "Plastik PP 15x25",
    category: "Plastik PP",
    unit: "pack",
    material: "pp",
    size: "15 x 25 cm",
    thickness: 50,
    buy: 14500,
    sell: 17000,
    min: 100,
  },
  {
    sku: "PP-2035",
    name: "Plastik PP 20x35",
    category: "Plastik PP",
    unit: "pack",
    material: "pp",
    size: "20 x 35 cm",
    thickness: 60,
    buy: 22000,
    sell: 25500,
    min: 80,
  },
  {
    sku: "PE-1020",
    name: "Plastik PE 10x20",
    category: "Plastik PE",
    unit: "pack",
    material: "pe",
    size: "10 x 20 cm",
    thickness: 40,
    buy: 8500,
    sell: 10000,
    min: 100,
  },
  {
    sku: "PE-2030",
    name: "Plastik PE 20x30",
    category: "Plastik PE",
    unit: "pack",
    material: "pe",
    size: "20 x 30 cm",
    thickness: 40,
    buy: 15500,
    sell: 18000,
    min: 80,
  },
  {
    sku: "PE-3040",
    name: "Plastik PE 30x40",
    category: "Plastik PE",
    unit: "pack",
    material: "pe",
    size: "30 x 40 cm",
    thickness: 50,
    buy: 24000,
    sell: 28000,
    min: 60,
  },
  {
    sku: "HD-1530",
    name: "Plastik HD 15x30",
    category: "Plastik HD",
    unit: "pack",
    material: "hdpe",
    size: "15 x 30 cm",
    thickness: 15,
    buy: 7500,
    sell: 9000,
    min: 120,
  },
  {
    sku: "HD-2540",
    name: "Plastik HD 25x40",
    category: "Plastik HD",
    unit: "pack",
    material: "hdpe",
    size: "25 x 40 cm",
    thickness: 20,
    buy: 12000,
    sell: 14500,
    min: 100,
  },
  {
    sku: "OPP-1015",
    name: "Plastik OPP Lem 10x15",
    category: "Plastik OPP",
    unit: "pack",
    material: "opp",
    size: "10 x 15 cm",
    thickness: 30,
    buy: 6500,
    sell: 8000,
    min: 150,
  },
  {
    sku: "OPP-2030",
    name: "Plastik OPP Lem 20x30",
    category: "Plastik OPP",
    unit: "pack",
    material: "opp",
    size: "20 x 30 cm",
    thickness: 30,
    buy: 13000,
    sell: 15500,
    min: 100,
  },
  {
    sku: "SP-1220-KRF",
    name: "Standing Pouch Kraft 12x20",
    category: "Standing Pouch",
    unit: "pack",
    material: "lainnya",
    size: "12 x 20 cm",
    buy: 45000,
    sell: 55000,
    min: 40,
  },
  {
    sku: "SP-1422-SLV",
    name: "Standing Pouch Silver 14x22",
    category: "Standing Pouch",
    unit: "pack",
    material: "pet",
    size: "14 x 22 cm",
    buy: 52000,
    sell: 62000,
    min: 40,
  },
  {
    sku: "SP-1625-TRS",
    name: "Standing Pouch Transparan 16x25",
    category: "Standing Pouch",
    unit: "pack",
    material: "pet",
    size: "16 x 25 cm",
    buy: 48000,
    sell: 58000,
    min: 30,
  },
  {
    sku: "RL-PE-30",
    name: "Plastik Roll PE 30 cm",
    category: "Plastik Roll",
    unit: "roll",
    material: "pe",
    size: "Lebar 30 cm",
    thickness: 60,
    buy: 85000,
    sell: 98000,
    min: 25,
  },
  {
    sku: "RL-PE-50",
    name: "Plastik Roll PE 50 cm",
    category: "Plastik Roll",
    unit: "roll",
    material: "pe",
    size: "Lebar 50 cm",
    thickness: 60,
    buy: 135000,
    sell: 155000,
    min: 20,
  },
  {
    sku: "RL-STR-50",
    name: "Stretch Film 50 cm x 300 m",
    category: "Plastik Roll",
    unit: "roll",
    material: "ldpe",
    size: "50 cm x 300 m",
    thickness: 17,
    buy: 95000,
    sell: 112000,
    min: 30,
  },
  {
    sku: "KLP-0608",
    name: "Plastik Klip 6x8",
    category: "Plastik Klip",
    unit: "pack",
    material: "ldpe",
    size: "6 x 8 cm",
    thickness: 40,
    buy: 7000,
    sell: 8500,
    min: 120,
  },
  {
    sku: "KLP-1015",
    name: "Plastik Klip 10x15",
    category: "Plastik Klip",
    unit: "pack",
    material: "ldpe",
    size: "10 x 15 cm",
    thickness: 40,
    buy: 11000,
    sell: 13000,
    min: 100,
  },
  {
    sku: "KLP-1520",
    name: "Plastik Klip 15x20",
    category: "Plastik Klip",
    unit: "pack",
    material: "ldpe",
    size: "15 x 20 cm",
    thickness: 50,
    buy: 16500,
    sell: 19500,
    min: 80,
  },
];

const WAREHOUSES = [
  { code: "GDG-UTM", name: "Gudang Utama", address: "Kawasan Pergudangan Blok A-12, Tangerang" },
  { code: "GDG-BKS", name: "Gudang Cabang Bekasi", address: "Jl. Raya Industri No. 8, Bekasi" },
];

const SUPPLIERS = [
  { code: "SUP-001", name: "PT Sumber Plastik Abadi", city: "Tangerang", term: 30 },
  { code: "SUP-002", name: "PT Mega Polimer Nusantara", city: "Bekasi", term: 45 },
  { code: "SUP-003", name: "CV Kemasan Prima", city: "Surabaya", term: 30 },
  { code: "SUP-004", name: "PT Lentera Film Plastik", city: "Karawang", term: 60 },
  { code: "SUP-005", name: "CV Sinar Kresek Mandiri", city: "Bogor", term: 14 },
  { code: "SUP-006", name: "PT Duta Kemas Indonesia", city: "Cikarang", term: 30 },
  { code: "SUP-007", name: "UD Roll Plastik Sejahtera", city: "Semarang", term: 21 },
  { code: "SUP-008", name: "PT Pouch Kreasi Mandiri", city: "Sidoarjo", term: 30 },
];

/** Same starting segments as the 20261219210000_customer_segments migration. */
const SEGMENTS = [
  { code: "retail", name: "Retail", color: "info" },
  { code: "grosir", name: "Grosir", color: "success" },
  { code: "industri", name: "Industri", color: "warning" },
  { code: "horeka", name: "Horeka", color: "danger" },
  { code: "lainnya", name: "Lainnya", color: "secondary" },
] as const;
type CustomerSegment = (typeof SEGMENTS)[number]["code"];

const CUSTOMERS: {
  code: string;
  name: string;
  segment: CustomerSegment;
  city: string;
  limit: number;
  term: number;
  sales: 1 | 2;
}[] = [
  {
    code: "CUS-001",
    name: "Toko Berkah Plastik",
    segment: "retail",
    city: "Jakarta Barat",
    limit: 25_000_000,
    term: 14,
    sales: 1,
  },
  {
    code: "CUS-002",
    name: "Toko Sumber Rejeki",
    segment: "retail",
    city: "Tangerang",
    limit: 15_000_000,
    term: 7,
    sales: 1,
  },
  {
    code: "CUS-003",
    name: "Grosir Plastik Makmur",
    segment: "grosir",
    city: "Jakarta Utara",
    limit: 100_000_000,
    term: 30,
    sales: 1,
  },
  {
    code: "CUS-004",
    name: "UD Maju Bersama",
    segment: "grosir",
    city: "Bekasi",
    limit: 75_000_000,
    term: 30,
    sales: 2,
  },
  {
    code: "CUS-005",
    name: "CV Aneka Kemasan",
    segment: "grosir",
    city: "Depok",
    limit: 80_000_000,
    term: 30,
    sales: 2,
  },
  {
    code: "CUS-006",
    name: "PT Roti Lezat Sentosa",
    segment: "industri",
    city: "Bogor",
    limit: 150_000_000,
    term: 45,
    sales: 1,
  },
  {
    code: "CUS-007",
    name: "PT Camilan Gurih Abadi",
    segment: "industri",
    city: "Tangerang",
    limit: 120_000_000,
    term: 45,
    sales: 2,
  },
  {
    code: "CUS-008",
    name: "PT Beku Segar Pangan",
    segment: "industri",
    city: "Cikarang",
    limit: 200_000_000,
    term: 60,
    sales: 2,
  },
  {
    code: "CUS-009",
    name: "RM Minang Raya",
    segment: "horeka",
    city: "Jakarta Selatan",
    limit: 10_000_000,
    term: 7,
    sales: 1,
  },
  {
    code: "CUS-010",
    name: "Katering Ibu Sari",
    segment: "horeka",
    city: "Depok",
    limit: 12_000_000,
    term: 14,
    sales: 2,
  },
  {
    code: "CUS-011",
    name: "Hotel Melati Indah",
    segment: "horeka",
    city: "Bogor",
    limit: 20_000_000,
    term: 30,
    sales: 1,
  },
  {
    code: "CUS-012",
    name: "Toko Kue Manis",
    segment: "retail",
    city: "Bekasi",
    limit: 8_000_000,
    term: 0,
    sales: 2,
  },
  {
    code: "CUS-013",
    name: "Pasar Swalayan Sentosa",
    segment: "retail",
    city: "Tangerang Selatan",
    limit: 40_000_000,
    term: 21,
    sales: 1,
  },
  {
    code: "CUS-014",
    name: "Toko Plastik Jaya",
    segment: "retail",
    city: "Jakarta Timur",
    limit: 30_000_000,
    term: 14,
    sales: 2,
  },
  {
    code: "CUS-015",
    name: "Laundry Bersih Kilat",
    segment: "lainnya",
    city: "Jakarta Pusat",
    limit: 5_000_000,
    term: 0,
    sales: 1,
  },
];

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

async function seedPermissions() {
  const rows = ROLES.flatMap((role) =>
    MODULES.flatMap((module) =>
      ACTIONS.filter((action) => can(role, module, action)).map((action) => ({
        role,
        module,
        action,
      })),
    ),
  );
  await prisma.$transaction([
    prisma.rolePermission.deleteMany(),
    prisma.rolePermission.createMany({ data: rows }),
  ]);
  console.log(`✓ ${rows.length} role permissions`);
}

async function ensureAuthUser(email: string, fullName: string): Promise<string> {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === email);
    if (found) return found.id;
    if (data.users.length < 1000) break;
  }

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: staffPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  return data.user.id;
}

async function seedStaff() {
  const ids = new Map<string, string>();
  for (const s of STAFF) {
    const existing = await prisma.profile.findUnique({ where: { email: s.email } });
    const id = skipAuth
      ? (existing?.id ?? randomUUID())
      : await ensureAuthUser(s.email, s.fullName);
    await prisma.profile.upsert({
      where: { email: s.email },
      // Seeded accounts share a known dev password on purpose, so no forced change.
      create: {
        id,
        email: s.email,
        fullName: s.fullName,
        role: s.role,
        phone: s.phone,
        mustChangePassword: false,
      },
      update: { fullName: s.fullName, role: s.role, phone: s.phone, mustChangePassword: false },
    });
    ids.set(s.email, id);
  }
  console.log(`✓ ${STAFF.length} staff${skipAuth ? " (profiles only, SEED_SKIP_AUTH)" : ""}`);
  return ids;
}

async function seedSettings() {
  const settings: { key: string; value: Prisma.InputJsonValue }[] = [
    {
      key: "company",
      value: { name: "SJP Distributor Plastik", address: "", phone: "", email: "", npwp: "" },
    },
    { key: "tax", value: { ppnRate: DEFAULT_PPN_RATE, includeTaxByDefault: true } },
    { key: "notifications", value: { lowStock: true, overdueInvoices: true } },
  ];
  for (const s of settings) {
    await prisma.setting.upsert({ where: { key: s.key }, create: s, update: {} });
  }
  console.log(`✓ ${settings.length} settings`);
}

async function seedMasterData() {
  const categories = new Map<string, string>();
  for (const c of CATEGORIES) {
    const row = await prisma.category.upsert({ where: { name: c.name }, create: c, update: c });
    categories.set(c.name, row.id);
  }

  const units = new Map<string, string>();
  for (const [code, name] of Object.entries(UNITS)) {
    const allowsFraction = code === "kg";
    const row = await prisma.unit.upsert({
      where: { name },
      create: { name, allowsFraction },
      update: {},
    });
    units.set(code, row.id);
  }

  for (const p of PRODUCTS) {
    const data = {
      name: p.name,
      categoryId: categories.get(p.category)!,
      unitId: units.get(p.unit)!,
      size: p.size,
      specification: specification(p.material, p.thickness),
      purchasePrice: p.buy,
      sellingPrice: p.sell,
      minStock: p.min,
    };
    await prisma.product.upsert({
      where: { sku: p.sku },
      create: { sku: p.sku, ...data },
      update: data,
    });
  }

  for (const w of WAREHOUSES) {
    await prisma.warehouse.upsert({ where: { code: w.code }, create: w, update: w });
  }

  for (const s of SUPPLIERS) {
    const data = {
      name: s.name,
      city: s.city,
      paymentTermDays: s.term,
      contactName: "Bagian Penjualan",
      phone: `021${s.code.slice(-3)}5500`,
    };
    await prisma.supplier.upsert({
      where: { code: s.code },
      create: { code: s.code, ...data },
      update: data,
    });
  }

  const salesIds = await prisma.profile.findMany({
    where: { role: "sales" },
    orderBy: { email: "asc" },
    select: { id: true },
  });
  const segments = new Map<string, string>();
  for (const [i, s] of SEGMENTS.entries()) {
    const row = await prisma.customerSegment.upsert({
      where: { name: s.name },
      create: { name: s.name, color: s.color, sortOrder: i + 1 },
      update: {},
    });
    segments.set(s.code, row.id);
  }

  for (const c of CUSTOMERS) {
    const data = {
      name: c.name,
      segmentId: segments.get(c.segment)!,
      city: c.city,
      creditLimit: c.limit,
      paymentTermDays: c.term,
      salesId: salesIds[c.sales - 1]?.id ?? null,
      contactName: "Pemilik",
      phone: `0812${c.code.slice(-3)}77001`,
    };
    await prisma.customer.upsert({
      where: { code: c.code },
      create: { code: c.code, ...data },
      update: data,
    });
  }

  await prisma.vehicle.upsert({
    where: { plateNumber: "B 9123 KTA" },
    create: { plateNumber: "B 9123 KTA", name: "Mitsubishi Colt Diesel", capacityKg: 4000 },
    update: {},
  });
  await prisma.vehicle.upsert({
    where: { plateNumber: "B 9456 KTB" },
    create: { plateNumber: "B 9456 KTB", name: "Daihatsu Gran Max Pick Up", capacityKg: 1000 },
    update: {},
  });

  console.log(
    `✓ ${CATEGORIES.length} categories, ${PRODUCTS.length} products, ${WAREHOUSES.length} warehouses, ` +
      `${SUPPLIERS.length} suppliers, ${CUSTOMERS.length} customers, 2 vehicles`,
  );
}

/** Adds (positive) or removes (negative) stock and writes the ledger row, in one transaction. */
async function moveStock(
  tx: Tx,
  args: {
    productId: string;
    warehouseId: string;
    change: Decimal;
    type: "in" | "out" | "adjustment";
    referenceType: "sales_order" | "goods_receipt" | "adjustment";
    referenceId?: string;
    referenceItemId?: string;
    note?: string;
    createdById: string;
    createdAt: Date;
  },
) {
  const stock = await tx.stock.upsert({
    where: { productId_warehouseId: { productId: args.productId, warehouseId: args.warehouseId } },
    create: { productId: args.productId, warehouseId: args.warehouseId, quantity: args.change },
    update: { quantity: { increment: args.change } },
  });
  if (dec(stock.quantity).lt(0)) throw new Error(`Negative stock for product ${args.productId}`);
  await tx.stockMovement.create({
    data: {
      productId: args.productId,
      warehouseId: args.warehouseId,
      type: args.type,
      quantityChange: args.change,
      balanceAfter: stock.quantity,
      referenceType: args.referenceType,
      referenceId: args.referenceId,
      referenceItemId: args.referenceItemId,
      note: args.note,
      createdById: args.createdById,
      createdAt: args.createdAt,
    },
  });
}

/**
 * All sample transactions are written in ONE database transaction: if anything fails
 * (e.g. a timeout on a slow connection) nothing is left half-seeded, and a re-run
 * starts clean instead of skipping because some sales orders already exist.
 */
async function seedTransactions(staff: Map<string, string>) {
  if ((await prisma.salesOrder.count()) > 0 || (await prisma.stockMovement.count()) > 0) {
    console.log("• Sample transactions already exist, skipped");
    return;
  }
  await prisma.$transaction((tx) => seedTransactionsIn(tx, staff), {
    // Hundreds of queries; generous limits for a distant database.
    timeout: 10 * 60_000,
    maxWait: 60_000,
  });
}

async function seedTransactionsIn(outer: Tx, staff: Map<string, string>) {
  /** Runs a step inside the outer transaction (keeps each step's code self-contained). */
  const run = <T>(fn: (tx: Tx) => Promise<T>) => fn(outer);

  const id = (email: string) => staff.get(email)!;
  const owner = id("owner@sjp.test");
  const gudang = id("gudang@sjp.test");
  const finance = id("finance@sjp.test");
  const purchasing = id("purchasing@sjp.test");
  const drivers = [id("driver1@sjp.test"), id("driver2@sjp.test")];

  const products = await outer.product.findMany({ orderBy: { sku: "asc" } });
  const productBySku = new Map(products.map((p) => [p.sku, p]));
  const [main, branch] = await Promise.all(
    WAREHOUSES.map((w) => outer.warehouse.findUniqueOrThrow({ where: { code: w.code } })),
  );
  const customers = await outer.customer.findMany({ orderBy: { code: "asc" } });
  const suppliers = await outer.supplier.findMany({ orderBy: { code: "asc" } });
  const vehicles = await outer.vehicle.findMany({ orderBy: { plateNumber: "asc" } });

  // Opening stock, 120 days ago. A few products start low to show "stok rendah".
  const lowSkus = new Set(["KRS-MRH-15", "SP-1625-TRS", "RL-PE-50"]);
  await run(async (tx) => {
    for (const p of products) {
      const min = dec(p.minStock).toNumber();
      const mainQty = lowSkus.has(p.sku) ? Math.ceil(min * 0.6) : randInt(min * 3, min * 6);
      // Low products are only stocked at the main warehouse, so their total stays below the minimum.
      const branchQty = lowSkus.has(p.sku) ? 0 : randInt(Math.ceil(min * 0.5), min * 2);
      for (const [warehouse, qty] of [
        [main, mainQty],
        [branch, branchQty],
      ] as const) {
        if (qty === 0) continue;
        await moveStock(tx, {
          productId: p.id,
          warehouseId: warehouse.id,
          change: new Decimal(qty),
          type: "adjustment",
          referenceType: "adjustment",
          note: "Stok awal",
          createdById: gudang,
          createdAt: at9(daysAgo(120)),
        });
      }
    }
  });
  console.log(`✓ Opening stock for ${products.length} products in 2 warehouses`);

  // Purchase orders: one fully received, one ordered, one draft.
  const poSpecs = [
    {
      supplier: 0,
      status: "completed",
      days: 40,
      items: [
        ["KRS-HTM-24", 40],
        ["KRS-HTM-35", 30],
        ["HD-1530", 200],
      ],
    },
    {
      supplier: 3,
      status: "ordered",
      days: 6,
      items: [
        ["RL-PE-30", 40],
        ["RL-PE-50", 30],
        ["RL-STR-50", 50],
      ],
    },
    {
      supplier: 7,
      status: "draft",
      days: 1,
      items: [
        ["SP-1625-TRS", 60],
        ["SP-1422-SLV", 40],
      ],
    },
  ] as const;
  for (const spec of poSpecs) {
    const orderDate = daysAgo(spec.days);
    await run(async (tx) => {
      const lines = spec.items.map(([sku, qty]) => ({ product: productBySku.get(sku)!, qty }));
      const totals = calculateTotals(
        lines.map((l) => ({ quantity: l.qty, unitPrice: dec(l.product.purchasePrice) })),
        { includeTax: true, taxRate: DEFAULT_PPN_RATE },
      );
      const po = await tx.purchaseOrder.create({
        data: {
          number: await nextDocumentNumber(tx, "purchase_order", orderDate),
          supplierId: suppliers[spec.supplier].id,
          warehouseId: main.id,
          status: spec.status,
          orderDate,
          expectedDate: addDays(orderDate, 7),
          includeTax: true,
          taxRate: totals.taxRate,
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          total: totals.total,
          createdById: purchasing,
          createdAt: at9(orderDate),
          items: {
            create: lines.map((l, i) => ({
              productId: l.product.id,
              quantity: l.qty,
              receivedQuantity: spec.status === "completed" ? l.qty : 0,
              unitPrice: totals.lines[i].unitPrice,
              lineTotal: totals.lines[i].lineTotal,
            })),
          },
        },
        include: { items: true },
      });

      if (spec.status === "completed") {
        const receivedDate = addDays(orderDate, 5);
        const receipt = await tx.goodsReceipt.create({
          data: {
            number: await nextDocumentNumber(tx, "goods_receipt", receivedDate),
            purchaseOrderId: po.id,
            warehouseId: main.id,
            receivedDate,
            receivedById: gudang,
            createdAt: at9(receivedDate),
            items: {
              create: po.items.map((item) => ({
                purchaseOrderItemId: item.id,
                productId: item.productId,
                quantity: item.quantity,
              })),
            },
          },
          include: { items: true },
        });
        for (const item of receipt.items) {
          await moveStock(tx, {
            productId: item.productId,
            warehouseId: main.id,
            change: dec(item.quantity),
            type: "in",
            referenceType: "goods_receipt",
            referenceId: receipt.id,
            referenceItemId: item.id,
            createdById: gudang,
            createdAt: at9(receivedDate),
          });
        }
      }
    });
  }
  console.log(`✓ ${poSpecs.length} purchase orders (1 received)`);

  // Sales orders across statuses. Completed ones get an invoice with different payment states,
  // so receivable aging has current, 1–30 and 31–60 day buckets.
  type Payment = "full" | "partial" | "none";
  const soSpecs: {
    customer: number;
    status: "draft" | "confirmed" | "shipping" | "completed";
    days: number;
    pay?: Payment;
    tax?: boolean;
  }[] = [
    { customer: 2, status: "completed", days: 75, pay: "none" },
    { customer: 5, status: "completed", days: 70, pay: "partial" },
    { customer: 0, status: "completed", days: 50, pay: "full" },
    { customer: 7, status: "completed", days: 45, pay: "full" },
    { customer: 3, status: "completed", days: 40, pay: "none" },
    { customer: 8, status: "completed", days: 20, pay: "full", tax: false },
    { customer: 6, status: "completed", days: 12, pay: "partial" },
    { customer: 12, status: "completed", days: 8, pay: "none" },
    { customer: 4, status: "completed", days: 5, pay: "none" },
    { customer: 1, status: "shipping", days: 2 },
    { customer: 10, status: "confirmed", days: 1 },
    { customer: 13, status: "draft", days: 0 },
  ];

  const completedOrderIds: string[] = [];
  for (const spec of soSpecs) {
    const customer = customers[spec.customer];
    const orderDate = daysAgo(spec.days);
    const includeTax = spec.tax ?? true;
    const lineCount = randInt(2, 4);
    const chosen = new Set<string>();
    while (chosen.size < lineCount) chosen.add(pick(products).sku);
    const lines = [...chosen].map((sku) => {
      const product = productBySku.get(sku)!;
      const min = dec(product.minStock).toNumber();
      return { product, qty: Math.max(1, Math.round(min * (0.1 + random() * 0.25))) };
    });

    await run(async (tx) => {
      const totals = calculateTotals(
        lines.map((l) => ({ quantity: l.qty, unitPrice: dec(l.product.sellingPrice) })),
        { includeTax, taxRate: DEFAULT_PPN_RATE },
      );
      const shipped = spec.status === "shipping" || spec.status === "completed";
      const shippedAt = at9(addDays(orderDate, 1));
      const so = await tx.salesOrder.create({
        data: {
          number: await nextDocumentNumber(tx, "sales_order", orderDate),
          customerId: customer.id,
          salesId: customer.salesId,
          warehouseId: main.id,
          status: spec.status,
          orderDate,
          includeTax,
          taxRate: totals.taxRate,
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          taxAmount: totals.taxAmount,
          total: totals.total,
          shippedAt: shipped ? shippedAt : null,
          completedAt: spec.status === "completed" ? at9(addDays(orderDate, 2)) : null,
          createdById: customer.salesId ?? owner,
          createdAt: at9(orderDate),
          items: {
            create: lines.map((l, i) => ({
              productId: l.product.id,
              quantity: l.qty,
              unitPrice: totals.lines[i].unitPrice,
              lineTotal: totals.lines[i].lineTotal,
            })),
          },
        },
        include: { items: true },
      });

      if (!shipped) return;

      for (const item of so.items) {
        await moveStock(tx, {
          productId: item.productId,
          warehouseId: main.id,
          change: dec(item.quantity).neg(),
          type: "out",
          referenceType: "sales_order",
          referenceId: so.id,
          referenceItemId: item.id,
          createdById: gudang,
          createdAt: shippedAt,
        });
      }

      const delivered = spec.status === "completed";
      await tx.delivery.create({
        data: {
          number: await nextDocumentNumber(tx, "delivery", orderDate),
          salesOrderId: so.id,
          driverId: pick(drivers),
          vehicleId: pick(vehicles).id,
          status: delivered ? "delivered" : "on_the_way",
          scheduledDate: addDays(orderDate, 1),
          departedAt: shippedAt,
          eta: new Date(shippedAt.getTime() + 4 * 3_600_000),
          deliveredAt: delivered ? new Date(shippedAt.getTime() + 3 * 3_600_000) : null,
          recipientName: delivered ? "Penerima toko" : null,
          address: customer.city,
          createdById: gudang,
          createdAt: shippedAt,
        },
      });

      if (!delivered) return;
      completedOrderIds.push(so.id);

      const issueDate = addDays(orderDate, 2);
      const total = dec(so.total);
      const paid =
        spec.pay === "full"
          ? total
          : spec.pay === "partial"
            ? total.mul(0.4).toDecimalPlaces(0)
            : new Decimal(0);
      const invoice = await tx.invoice.create({
        data: {
          number: await nextDocumentNumber(tx, "invoice", issueDate),
          salesOrderId: so.id,
          customerId: customer.id,
          status: paid.eq(total) ? "paid" : paid.gt(0) ? "partial" : "unpaid",
          issueDate,
          dueDate: addDays(issueDate, customer.paymentTermDays),
          subtotal: so.subtotal,
          taxAmount: so.taxAmount,
          total: so.total,
          paidAmount: paid,
          createdById: finance,
          createdAt: at9(issueDate),
        },
      });

      if (paid.gt(0)) {
        const paymentDate = addDays(issueDate, Math.min(customer.paymentTermDays, spec.days - 3));
        await tx.payment.create({
          data: {
            number: await nextDocumentNumber(tx, "payment", paymentDate),
            customerId: customer.id,
            paymentDate,
            amount: paid,
            method: pick(["transfer", "transfer", "cash", "giro"] as const),
            reference: `TRF-${randInt(100000, 999999)}`,
            createdById: finance,
            createdAt: at9(paymentDate),
            allocations: { create: { invoiceId: invoice.id, amount: paid } },
          },
        });
      }
    });
  }
  console.log(
    `✓ ${soSpecs.length} sales orders, ${completedOrderIds.length} invoices, deliveries and payments`,
  );

  // Preorders: one confirmed with a down payment, one draft.
  for (const spec of [
    {
      customer: 5,
      status: "confirmed",
      days: 10,
      dpShare: 0.3,
      eta: 14,
      items: [
        ["SP-1625-TRS", 40],
        ["SP-1220-KRF", 30],
      ],
    },
    { customer: 9, status: "draft", days: 3, dpShare: 0, eta: 21, items: [["RL-PE-50", 15]] },
  ] as const) {
    const orderDate = daysAgo(spec.days);
    const customer = customers[spec.customer];
    await run(async (tx) => {
      const lines = spec.items.map(([sku, qty]) => ({ product: productBySku.get(sku)!, qty }));
      const totals = calculateTotals(
        lines.map((l) => ({ quantity: l.qty, unitPrice: dec(l.product.sellingPrice) })),
        { includeTax: true, taxRate: DEFAULT_PPN_RATE },
      );
      // A confirmed preorder's down payment is a payment of its own, unallocated until
      // the converted order is invoiced. It is a share of the total, never more than it.
      const dp = totals.total.times(spec.dpShare).dividedBy(1000).floor().times(1000);
      const downPayment = dp.gt(0)
        ? await tx.payment.create({
            data: {
              number: await nextDocumentNumber(tx, "payment", orderDate),
              customerId: customer.id,
              paymentDate: orderDate,
              amount: dp,
              method: "transfer",
              reference: `DP-${randInt(100000, 999999)}`,
              createdById: finance,
              createdAt: at9(orderDate),
            },
          })
        : null;
      await tx.preOrder.create({
        data: {
          number: await nextDocumentNumber(tx, "pre_order", orderDate),
          customerId: customer.id,
          salesId: customer.salesId,
          warehouseId: main.id,
          downPaymentId: downPayment?.id,
          status: spec.status,
          orderDate,
          eta: addDays(TODAY, spec.eta),
          includeTax: true,
          taxRate: totals.taxRate,
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          total: totals.total,
          downPayment: dp,
          createdById: customer.salesId ?? owner,
          createdAt: at9(orderDate),
          items: {
            create: lines.map((l, i) => ({
              productId: l.product.id,
              quantity: l.qty,
              unitPrice: totals.lines[i].unitPrice,
              lineTotal: totals.lines[i].lineTotal,
            })),
          },
        },
      });
    });
  }
  console.log("✓ 2 preorders");

  // One customer return awaiting approval, on the most recent completed order.
  const returnedOrder = await outer.salesOrder.findUniqueOrThrow({
    where: { id: completedOrderIds[completedOrderIds.length - 1] },
    include: { items: { take: 1 } },
  });
  const returnDate = daysAgo(1);
  await run(async (tx) => {
    const item = returnedOrder.items[0];
    const qty = Decimal.max(1, dec(item.quantity).div(5).floor());
    const lineTotal = qty.mul(dec(item.unitPrice));
    await tx.return.create({
      data: {
        number: await nextDocumentNumber(tx, "customer_return", returnDate),
        type: "customer",
        customerId: returnedOrder.customerId,
        salesOrderId: returnedOrder.id,
        warehouseId: main.id,
        status: "draft",
        returnDate,
        reason: "Sebagian barang sobek saat pengiriman",
        totalAmount: lineTotal,
        createdById: gudang,
        items: {
          create: {
            productId: item.productId,
            quantity: qty,
            unitPrice: item.unitPrice,
            lineTotal,
            condition: "rusak",
          },
        },
      },
    });
  });
  console.log("✓ 1 customer return");

  // Sales targets for this month and last month.
  const salesStaff = [id("sales1@sjp.test"), id("sales2@sjp.test")];
  for (const offset of [0, 1]) {
    const d = new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - offset, 1));
    for (const [i, salesId] of salesStaff.entries()) {
      await outer.salesTarget.upsert({
        where: {
          salesId_year_month: { salesId, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 },
        },
        create: {
          salesId,
          year: d.getUTCFullYear(),
          month: d.getUTCMonth() + 1,
          targetAmount: i === 0 ? 25_000_000 : 20_000_000,
        },
        update: {},
      });
    }
  }
  console.log("✓ Sales targets for 2 months");
}

// ---------------------------------------------------------------------------

async function main() {
  console.log(`Seeding ${new URL(connectionString!).host} …`);
  await seedPermissions();
  const staff = await seedStaff();
  await seedSettings();
  await seedMasterData();
  await seedTransactions(staff);
  console.log("Done.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
