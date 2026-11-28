import type { Product, StockTransaction, StorageShape } from "./types";

// Fase 2 · seed master data + saldo awal + mutasi contoh.
// Total yang ditampilkan dihitung dari baris di bawah, tidak diketik terpisah.
// 17 SKU aktif · 519 unit · nilai modal Rp 8.718.700 · 5 perlu restock.

const baseData: Omit<StorageShape, "transactions"> = {
  version: 2,
  categories: [
    {
      id: 1,
      name: "Alat tulis",
      description: "Kertas, alat tulis, dan kebutuhan administrasi harian.",
      createdAt: "2026-10-02T09:00:00+07:00",
    },
    {
      id: 2,
      name: "Elektronik",
      description: "Aksesori perangkat, baterai, dan kebutuhan kasir.",
      createdAt: "2026-10-02T09:04:00+07:00",
    },
    {
      id: 3,
      name: "Kemasan",
      description: "Kardus, pelindung, dan perlengkapan pengiriman.",
      createdAt: "2026-10-04T13:25:00+07:00",
    },
    {
      id: 4,
      name: "Kebersihan",
      description: "Perlengkapan kebersihan ruang kerja dan gudang.",
      createdAt: "2026-10-11T10:12:00+07:00",
    },
    {
      id: 5,
      name: "Aksesori",
      description: "Barang pelengkap untuk pesanan dan merchandise.",
      createdAt: "2026-11-21T10:05:00+07:00",
    },
  ],
  products: [
    {
      id: "prd-001",
      sku: "ATK-001",
      name: "Kertas HVS A4 80 gsm",
      categoryId: 1,
      unit: "rim",
      stock: 42,
      minStock: 15,
      costPrice: 52000,
      sellingPrice: 62500,
      active: true,
      createdAt: "2026-10-02T09:12:00+07:00",
      updatedAt: "2026-11-18T14:10:00+07:00",
    },
    {
      id: "prd-002",
      sku: "ATK-002",
      name: "Pulpen gel hitam 0.5 mm",
      categoryId: 1,
      unit: "pcs",
      stock: 8,
      minStock: 12,
      costPrice: 3200,
      sellingPrice: 4500,
      active: true,
      createdAt: "2026-10-02T09:20:00+07:00",
      updatedAt: "2026-11-19T09:31:00+07:00",
    },
    {
      id: "prd-003",
      sku: "ATK-003",
      name: "Map plastik folio",
      categoryId: 1,
      unit: "pcs",
      stock: 0,
      minStock: 10,
      costPrice: 1900,
      sellingPrice: 2800,
      active: true,
      createdAt: "2026-10-02T09:24:00+07:00",
      updatedAt: "2026-11-20T16:02:00+07:00",
    },
    {
      id: "prd-004",
      sku: "ATK-004",
      name: "Spidol whiteboard set 4 warna",
      categoryId: 1,
      unit: "set",
      stock: 23,
      minStock: 8,
      costPrice: 28000,
      sellingPrice: 36000,
      active: true,
      createdAt: "2026-10-03T10:18:00+07:00",
      updatedAt: "2026-11-12T11:45:00+07:00",
    },
    {
      id: "prd-005",
      sku: "ELK-001",
      name: "Kabel USB-C 1 m",
      categoryId: 2,
      unit: "pcs",
      stock: 17,
      minStock: 10,
      costPrice: 36000,
      sellingPrice: 49000,
      active: true,
      createdAt: "2026-10-05T13:02:00+07:00",
      updatedAt: "2026-11-23T16:15:00+07:00",
    },
    {
      id: "prd-006",
      sku: "ELK-002",
      name: "Adaptor daya 20 W",
      categoryId: 2,
      unit: "pcs",
      stock: 6,
      minStock: 8,
      costPrice: 95000,
      sellingPrice: 129000,
      active: true,
      createdAt: "2026-10-05T13:08:00+07:00",
      updatedAt: "2026-11-20T10:22:00+07:00",
    },
    {
      id: "prd-007",
      sku: "ELK-003",
      name: "Baterai AA alkaline",
      categoryId: 2,
      unit: "pack",
      stock: 64,
      minStock: 20,
      costPrice: 12500,
      sellingPrice: 17000,
      active: true,
      createdAt: "2026-10-06T08:48:00+07:00",
      updatedAt: "2026-11-23T16:15:00+07:00",
    },
    {
      id: "prd-008",
      sku: "KMS-001",
      name: "Kardus 40 × 30 × 25 cm",
      categoryId: 3,
      unit: "pcs",
      stock: 120,
      minStock: 40,
      costPrice: 5800,
      sellingPrice: 8000,
      active: true,
      createdAt: "2026-10-04T13:30:00+07:00",
      updatedAt: "2026-11-17T14:38:00+07:00",
    },
    {
      id: "prd-009",
      sku: "KMS-002",
      name: "Bubble wrap 50 m",
      categoryId: 3,
      unit: "roll",
      stock: 9,
      minStock: 6,
      costPrice: 88000,
      sellingPrice: 112000,
      active: true,
      createdAt: "2026-10-04T13:36:00+07:00",
      updatedAt: "2026-11-11T15:04:00+07:00",
    },
    {
      id: "prd-010",
      sku: "KMS-003",
      name: "Lakban bening 2 inci",
      categoryId: 3,
      unit: "roll",
      stock: 31,
      minStock: 12,
      costPrice: 8700,
      sellingPrice: 12500,
      active: true,
      createdAt: "2026-10-04T13:42:00+07:00",
      updatedAt: "2026-11-08T09:55:00+07:00",
    },
    {
      id: "prd-011",
      sku: "KBR-001",
      name: "Pembersih lantai 5 L",
      categoryId: 4,
      unit: "jerigen",
      stock: 14,
      minStock: 10,
      costPrice: 41000,
      sellingPrice: 55000,
      active: true,
      createdAt: "2026-10-11T10:18:00+07:00",
      updatedAt: "2026-11-10T08:41:00+07:00",
    },
    {
      id: "prd-012",
      sku: "KBR-002",
      name: "Tisu gulung 250 lembar",
      categoryId: 4,
      unit: "pack",
      stock: 0,
      minStock: 18,
      costPrice: 8900,
      sellingPrice: 12000,
      active: true,
      createdAt: "2026-10-11T10:24:00+07:00",
      updatedAt: "2026-11-22T11:20:00+07:00",
    },
    {
      id: "prd-013",
      sku: "KBR-003",
      name: "Masker medis 50 pcs",
      categoryId: 4,
      unit: "box",
      stock: 22,
      minStock: 10,
      costPrice: 26000,
      sellingPrice: 34000,
      active: true,
      createdAt: "2026-10-11T10:30:00+07:00",
      updatedAt: "2026-11-09T12:14:00+07:00",
    },
    {
      id: "prd-014",
      sku: "KMS-004",
      name: "Standing pouch 500 g",
      categoryId: 3,
      unit: "pack",
      stock: 48,
      minStock: 15,
      costPrice: 14500,
      sellingPrice: 20000,
      active: true,
      createdAt: "2026-11-24T09:42:00+07:00",
      updatedAt: "2026-11-24T09:42:00+07:00",
    },
    {
      id: "prd-015",
      sku: "ELK-004",
      name: "Kertas thermal 57 mm",
      categoryId: 2,
      unit: "roll",
      stock: 5,
      minStock: 15,
      costPrice: 6100,
      sellingPrice: 9000,
      active: true,
      createdAt: "2026-10-12T15:10:00+07:00",
      updatedAt: "2026-11-23T11:08:00+07:00",
    },
    {
      id: "prd-016",
      sku: "AKS-001",
      name: "Gantungan kunci kustom",
      categoryId: 5,
      unit: "pcs",
      stock: 73,
      minStock: 25,
      costPrice: 2400,
      sellingPrice: 5000,
      active: true,
      createdAt: "2026-11-21T10:12:00+07:00",
      updatedAt: "2026-11-21T10:12:00+07:00",
    },
    {
      id: "prd-017",
      sku: "AKS-002",
      name: "Stiker label A4",
      categoryId: 5,
      unit: "lembar",
      stock: 37,
      minStock: 10,
      costPrice: 2100,
      sellingPrice: 3500,
      active: true,
      createdAt: "2026-11-21T10:18:00+07:00",
      updatedAt: "2026-11-21T10:18:00+07:00",
    },
    {
      id: "prd-018",
      sku: "ATK-018",
      name: "Map mika bening",
      categoryId: 1,
      unit: "pcs",
      stock: 12,
      minStock: 5,
      costPrice: 2500,
      sellingPrice: 4000,
      active: false,
      createdAt: "2026-10-02T09:28:00+07:00",
      updatedAt: "2026-11-22T14:20:00+07:00",
    },
  ],
  users: [
    {
      id: "usr-001",
      name: "Rina Prasetyo",
      email: "rina@stokku.id",
      role: "ADMIN",
      active: true,
      lastActive: "2026-11-24T09:38:00+07:00",
      tint: "teal",
    },
    {
      id: "usr-002",
      name: "Budi Santoso",
      email: "budi@stokku.id",
      role: "WAREHOUSE",
      active: true,
      lastActive: "2026-11-24T08:12:00+07:00",
      tint: "ochre",
    },
    {
      id: "usr-003",
      name: "Sari Wulandari",
      email: "sari@stokku.id",
      role: "SALES",
      active: true,
      lastActive: "2026-11-23T17:44:00+07:00",
      tint: "rose",
    },
  ],
  activities: [
    {
      id: "act-001",
      actorId: "usr-001",
      kind: "product",
      message: "Menambahkan Standing pouch 500 g",
      detail: "Kemasan · 48 pack",
      at: "2026-11-24T09:42:00+07:00",
    },
    {
      id: "act-002",
      actorId: "usr-002",
      kind: "price",
      message: "Memperbarui harga modal Kabel USB-C 1 m",
      detail: "Rp 34.000 → Rp 36.000",
      at: "2026-11-23T16:15:00+07:00",
    },
    {
      id: "act-003",
      actorId: "usr-002",
      kind: "product",
      message: "Mengubah batas minimum Kertas thermal 57 mm",
      detail: "10 → 15 roll",
      at: "2026-11-23T11:08:00+07:00",
    },
    {
      id: "act-004",
      actorId: "usr-001",
      kind: "product",
      message: "Mengarsipkan Map mika bening",
      detail: "Tidak lagi dihitung dalam stok aktif",
      at: "2026-11-22T14:20:00+07:00",
    },
    {
      id: "act-005",
      actorId: "usr-001",
      kind: "category",
      message: "Menambahkan kategori Aksesori",
      detail: "2 SKU baru",
      at: "2026-11-21T10:05:00+07:00",
    },
  ],
};

interface MovementSeed {
  id: string;
  type: "IN" | "OUT";
  refNumber: string;
  productId: string;
  qty: number;
  unitPrice: number;
  date: string;
  notes: string;
  actorId: string;
}

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const toTransaction = (
  product: Product,
  seed: MovementSeed,
): StockTransaction => {
  const unitCostSnapshot =
    seed.type === "IN" ? seed.unitPrice : product.costPrice;
  const totalCostAmount = roundMoney(seed.qty * unitCostSnapshot);
  const isOut = seed.type === "OUT";
  const unitInvoicePrice = isOut ? seed.unitPrice : null;
  const totalInvoiceAmount = isOut
    ? roundMoney(seed.qty * seed.unitPrice)
    : null;

  return {
    id: seed.id,
    type: seed.type,
    refNumber: seed.refNumber,
    productId: seed.productId,
    qty: seed.qty,
    unitCostSnapshot,
    totalCostAmount,
    unitInvoicePrice,
    totalInvoiceAmount,
    realizedProfit:
      isOut && totalInvoiceAmount !== null
        ? roundMoney(totalInvoiceAmount - totalCostAmount)
        : null,
    notes: seed.notes,
    actorId: seed.actorId,
    transactionDate: seed.date,
    createdAt: seed.date,
  };
};

const movementSeeds: MovementSeed[] = [
  {
    id: "trx-seed-01",
    type: "IN",
    refNumber: "PO-1184",
    productId: "prd-001",
    qty: 24,
    unitPrice: 52000,
    date: "2026-11-18T09:10:00+07:00",
    notes: "PT Sinar Kertas Nusantara",
    actorId: "usr-002",
  },
  {
    id: "trx-seed-02",
    type: "IN",
    refNumber: "PO-1185",
    productId: "prd-007",
    qty: 40,
    unitPrice: 12500,
    date: "2026-11-19T10:25:00+07:00",
    notes: "CV Sumber Daya Elektrik",
    actorId: "usr-002",
  },
  {
    id: "trx-seed-03",
    type: "IN",
    refNumber: "PO-1186",
    productId: "prd-008",
    qty: 60,
    unitPrice: 5800,
    date: "2026-11-20T08:55:00+07:00",
    notes: "Kemasan Jaya Abadi",
    actorId: "usr-002",
  },
  {
    id: "trx-seed-04",
    type: "IN",
    refNumber: "PO-1187",
    productId: "prd-016",
    qty: 50,
    unitPrice: 2400,
    date: "2026-11-21T13:30:00+07:00",
    notes: "Merchandise Cikini",
    actorId: "usr-001",
  },
  {
    id: "trx-seed-05",
    type: "IN",
    refNumber: "PO-1188",
    productId: "prd-011",
    qty: 10,
    unitPrice: 41000,
    date: "2026-11-22T09:05:00+07:00",
    notes: "PT Bersih Sentosa",
    actorId: "usr-002",
  },
  {
    id: "trx-seed-06",
    type: "IN",
    refNumber: "PO-1189",
    productId: "prd-014",
    qty: 30,
    unitPrice: 14500,
    date: "2026-11-24T10:30:00+07:00",
    notes: "Kemasan Jaya Abadi",
    actorId: "usr-002",
  },
  {
    id: "trx-seed-07",
    type: "OUT",
    refNumber: "INV-2026-0412",
    productId: "prd-008",
    qty: 20,
    unitPrice: 8000,
    date: "2026-11-18T14:20:00+07:00",
    notes: "Toko Merdeka",
    actorId: "usr-003",
  },
  {
    id: "trx-seed-08",
    type: "OUT",
    refNumber: "INV-2026-0413",
    productId: "prd-001",
    qty: 6,
    unitPrice: 62500,
    date: "2026-11-19T11:40:00+07:00",
    notes: "CV Karya Abadi",
    actorId: "usr-003",
  },
  {
    id: "trx-seed-09",
    type: "OUT",
    refNumber: "INV-2026-0414",
    productId: "prd-016",
    qty: 12,
    unitPrice: 5000,
    date: "2026-11-22T11:20:00+07:00",
    notes: "Butik Lestari",
    actorId: "usr-003",
  },
  {
    id: "trx-seed-10",
    type: "OUT",
    refNumber: "INV-2026-0415",
    productId: "prd-007",
    qty: 8,
    unitPrice: 17000,
    date: "2026-11-21T15:05:00+07:00",
    notes: "Warung Digital",
    actorId: "usr-003",
  },
  {
    id: "trx-seed-11",
    type: "OUT",
    refNumber: "INV-2026-0416",
    productId: "prd-009",
    qty: 2,
    unitPrice: 112000,
    date: "2026-11-22T14:35:00+07:00",
    notes: "PT Logistik Nusantara",
    actorId: "usr-001",
  },
  {
    id: "trx-seed-12",
    type: "OUT",
    refNumber: "INV-2026-0417",
    productId: "prd-002",
    qty: 4,
    unitPrice: 4500,
    date: "2026-11-23T10:15:00+07:00",
    notes: "Kantor Kelurahan Cikini",
    actorId: "usr-003",
  },
  {
    id: "trx-seed-13",
    type: "OUT",
    refNumber: "INV-2026-0418",
    productId: "prd-013",
    qty: 3,
    unitPrice: 34000,
    date: "2026-11-24T09:10:00+07:00",
    notes: "Klinik Sehat Bersama",
    actorId: "usr-003",
  },
];

const buildSeedTransactions = (
  products: Product[],
  movements: MovementSeed[],
): StockTransaction[] => {
  const recent = movements.map((seed) => {
    const product = products.find((item) => item.id === seed.productId);
    if (!product) {
      throw new Error(`Produk seed tidak ditemukan: ${seed.productId}`);
    }
    return toTransaction(product, seed);
  });

  const opening = products.flatMap((product) => {
    if (!product.active) return [];
    const net = recent.reduce(
      (sum, transaction) =>
        transaction.productId === product.id
          ? sum +
            (transaction.type === "IN" ? transaction.qty : -transaction.qty)
          : sum,
      0,
    );
    const qty = product.stock - net;
    if (qty <= 0) return [];

    return [
      {
        id: `trx-open-${product.id}`,
        type: "IN",
        refNumber: "SALDO-AWAL",
        productId: product.id,
        qty,
        unitCostSnapshot: product.costPrice,
        totalCostAmount: roundMoney(qty * product.costPrice),
        unitInvoicePrice: null,
        totalInvoiceAmount: null,
        realizedProfit: null,
        notes: "Saldo awal saat produk dibuat.",
        actorId: "usr-001",
        transactionDate: product.createdAt,
        createdAt: product.createdAt,
      } satisfies StockTransaction,
    ];
  });

  return [...recent, ...opening].sort(
    (a, b) =>
      new Date(b.transactionDate).getTime() -
        new Date(a.transactionDate).getTime() ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
};

export const buildOpeningTransactions = (
  products: Product[],
  actorId: string,
): StockTransaction[] =>
  products.flatMap((product) => {
    if (!product.active || product.stock <= 0) return [];
    return [
      {
        id: `trx-open-${product.id}`,
        type: "IN",
        refNumber: "SALDO-AWAL",
        productId: product.id,
        qty: product.stock,
        unitCostSnapshot: product.costPrice,
        totalCostAmount: roundMoney(product.stock * product.costPrice),
        unitInvoicePrice: null,
        totalInvoiceAmount: null,
        realizedProfit: null,
        notes: "Saldo awal saat produk dibuat.",
        actorId,
        transactionDate: product.createdAt,
        createdAt: product.createdAt,
      } satisfies StockTransaction,
    ];
  });

export const seedData: StorageShape = {
  ...baseData,
  transactions: buildSeedTransactions(baseData.products, movementSeeds),
};
