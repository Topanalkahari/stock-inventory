"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { buildOpeningTransactions, seedData } from "@/lib/seed";
import type {
  Activity,
  Category,
  Product,
  Role,
  StockInInput,
  StockOutInput,
  StockTransaction,
  StorageShape,
  User,
} from "@/lib/types";

const STORAGE_KEY = "stokku-pro:data:v2";
const LEGACY_STORAGE_KEY = "stokku-pro:data:v1";

type ProductInput = Omit<
  Product,
  "id" | "createdAt" | "updatedAt" | "active"
>;

type Result = { ok: true } | { ok: false; message: string };

interface StoreContextValue {
  ready: boolean;
  products: Product[];
  categories: Category[];
  users: User[];
  activities: Activity[];
  transactions: StockTransaction[];
  createProduct: (input: ProductInput, actorId: string) => Result;
  updateProduct: (
    id: string,
    input: ProductInput,
    actorId: string,
  ) => Result;
  archiveProduct: (id: string, actorId: string) => void;
  restoreProduct: (id: string, actorId: string) => void;
  createCategory: (
    name: string,
    description: string,
    actorId: string,
  ) => Result;
  updateCategory: (
    id: number,
    name: string,
    description: string,
    actorId: string,
  ) => Result;
  createUser: (
    input: Pick<User, "name" | "email" | "role">,
    actorId: string,
  ) => Result;
  updateUserRole: (id: string, role: Role, actorId: string) => void;
  toggleUserActive: (id: string, actorId: string) => Result;
  createStockIn: (input: StockInInput, actorId: string) => Result;
  createStockOut: (input: StockOutInput, actorId: string) => Result;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const createId = (prefix: string) => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const now = () => new Date().toISOString();

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const isValidDate = (iso: string) => !Number.isNaN(new Date(iso).getTime());

const activityMoney = (value: number) =>
  `Rp ${value.toLocaleString("id-ID")}`;

const pushActivity = (
  activities: Activity[],
  entry: Omit<Activity, "id" | "at">,
): Activity[] => [
  { ...entry, id: createId("act"), at: now() },
  ...activities,
].slice(0, 40);

const didPriceChange = (before: Product, after: ProductInput) =>
  before.costPrice !== after.costPrice ||
  before.sellingPrice !== after.sellingPrice;

const migrateLegacyData = (raw: unknown): StorageShape | null => {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Partial<StorageShape> & { version?: number };
  if (!Array.isArray(source.products)) return null;

  const products = source.products as Product[];
  const users = Array.isArray(source.users) ? (source.users as User[]) : [];
  const actorId =
    users.find((user) => user.role === "ADMIN")?.id ?? "usr-001";

  return {
    version: seedData.version,
    products,
    categories: Array.isArray(source.categories)
      ? (source.categories as Category[])
      : seedData.categories,
    users,
    activities: Array.isArray(source.activities)
      ? (source.activities as Activity[])
      : [],
    // Data Fase 1 belum punya ledger. Saldo berjalan dicatat sebagai saldo
    // awal agar riwayat tetap bisa direkonsiliasi tanpa mengubah stok.
    transactions: buildOpeningTransactions(products, actorId),
  };
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<StorageShape>(seedData);
  const [ready, setReady] = useState(false);
  // Ref menjadi "single writer" sinkron: validasi stok dan commit memakai
  // snapshot terbaru, sehingga dua stock-out beruntun tidak bisa oversell.
  const dataRef = useRef<StorageShape>(seedData);

  const commit = useCallback(
    (updater: (current: StorageShape) => StorageShape) => {
      const next = updater(dataRef.current);
      dataRef.current = next;
      setData(next);
      return next;
    },
    [],
  );

  useEffect(() => {
    try {
      let next: StorageShape | null = null;
      const stored = window.localStorage.getItem(STORAGE_KEY);

      if (stored) {
        const parsed = JSON.parse(stored) as StorageShape;
        if (
          parsed.version === seedData.version &&
          Array.isArray(parsed.products) &&
          Array.isArray(parsed.transactions)
        ) {
          next = parsed;
        }
      }

      if (!next) {
        const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy) {
          next = migrateLegacyData(JSON.parse(legacy));
        }
      }

      if (next) {
        dataRef.current = next;
        setData(next);
      }
    } catch {
      // Data demo tetap memakai seed bila penyimpanan lokal tidak tersedia.
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Abaikan kuota penyimpanan; sesi tetap berjalan di memori.
    }
  }, [data, ready]);

  const createProduct = useCallback(
    (input: ProductInput, actorId: string): Result => {
      const current = dataRef.current;
      const sku = input.sku.trim().toUpperCase();
      if (
        current.products.some(
          (product) => product.sku.toUpperCase() === sku,
        )
      ) {
        return { ok: false, message: "Kode SKU sudah dipakai produk lain." };
      }
      const category = current.categories.find(
        (item) => item.id === input.categoryId,
      );
      if (!category) {
        return { ok: false, message: "Kategori produk tidak ditemukan." };
      }

      const timestamp = now();
      const product: Product = {
        ...input,
        sku,
        name: input.name.trim(),
        id: createId("prd"),
        active: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const opening: StockTransaction | null =
        product.stock > 0
          ? {
              id: createId("trx"),
              type: "IN",
              refNumber: "SALDO-AWAL",
              productId: product.id,
              qty: product.stock,
              unitCostSnapshot: product.costPrice,
              totalCostAmount: roundMoney(
                product.stock * product.costPrice,
              ),
              unitInvoicePrice: null,
              totalInvoiceAmount: null,
              realizedProfit: null,
              notes: "Saldo awal produk baru.",
              actorId,
              transactionDate: timestamp,
              createdAt: timestamp,
            }
          : null;

      commit((currentData) => ({
        ...currentData,
        products: [product, ...currentData.products],
        transactions: opening
          ? [opening, ...currentData.transactions]
          : currentData.transactions,
        activities: pushActivity(currentData.activities, {
          actorId,
          kind: "product",
          message: `Menambahkan ${product.name}`,
          detail: `${category.name} · ${product.stock} ${product.unit}`,
        }),
      }));
      return { ok: true };
    },
    [commit],
  );

  const updateProduct = useCallback(
    (id: string, input: ProductInput, actorId: string): Result => {
      const current = dataRef.current;
      const existing = current.products.find((product) => product.id === id);
      if (!existing) {
        return { ok: false, message: "Produk tidak ditemukan." };
      }
      const sku = input.sku.trim().toUpperCase();
      if (
        current.products.some(
          (product) => product.id !== id && product.sku.toUpperCase() === sku,
        )
      ) {
        return { ok: false, message: "Kode SKU sudah dipakai produk lain." };
      }
      const category = current.categories.find(
        (item) => item.id === input.categoryId,
      );
      const updated: Product = {
        ...existing,
        ...input,
        sku,
        name: input.name.trim(),
        updatedAt: now(),
      };
      const priceChanged = didPriceChange(existing, input);

      commit((currentData) => ({
        ...currentData,
        products: currentData.products.map((product) =>
          product.id === id ? updated : product,
        ),
        activities: pushActivity(currentData.activities, {
          actorId,
          kind: priceChanged ? "price" : "product",
          message: priceChanged
            ? `Memperbarui harga ${updated.name}`
            : `Memperbarui ${updated.name}`,
          detail: priceChanged
            ? `Modal ${existing.costPrice.toLocaleString("id-ID")} → ${input.costPrice.toLocaleString("id-ID")}`
            : `${category?.name ?? "Tanpa kategori"} · min. ${input.minStock} ${input.unit}`,
        }),
      }));
      return { ok: true };
    },
    [commit],
  );

  const archiveProduct = useCallback(
    (id: string, actorId: string) => {
      commit((current) => {
        const product = current.products.find((item) => item.id === id);
        if (!product) return current;
        return {
          ...current,
          products: current.products.map((item) =>
            item.id === id
              ? { ...item, active: false, updatedAt: now() }
              : item,
          ),
          activities: pushActivity(current.activities, {
            actorId,
            kind: "product",
            message: `Mengarsipkan ${product.name}`,
            detail: "Tidak lagi dihitung dalam stok aktif",
          }),
        };
      });
    },
    [commit],
  );

  const restoreProduct = useCallback(
    (id: string, actorId: string) => {
      commit((current) => {
        const product = current.products.find((item) => item.id === id);
        if (!product) return current;
        return {
          ...current,
          products: current.products.map((item) =>
            item.id === id
              ? { ...item, active: true, updatedAt: now() }
              : item,
          ),
          activities: pushActivity(current.activities, {
            actorId,
            kind: "product",
            message: `Mengaktifkan kembali ${product.name}`,
            detail: "Produk kembali masuk daftar aktif",
          }),
        };
      });
    },
    [commit],
  );

  const createCategory = useCallback(
    (name: string, description: string, actorId: string): Result => {
      const current = dataRef.current;
      if (
        current.categories.some(
          (category) =>
            category.name.toLowerCase() === name.trim().toLowerCase(),
        )
      ) {
        return { ok: false, message: "Nama kategori sudah ada." };
      }
      const category: Category = {
        id: Math.max(0, ...current.categories.map((item) => item.id)) + 1,
        name: name.trim(),
        description: description.trim(),
        createdAt: now(),
      };
      commit((currentData) => ({
        ...currentData,
        categories: [...currentData.categories, category],
        activities: pushActivity(currentData.activities, {
          actorId,
          kind: "category",
          message: `Menambahkan kategori ${category.name}`,
          detail: "Kategori siap dipakai di master produk",
        }),
      }));
      return { ok: true };
    },
    [commit],
  );

  const updateCategory = useCallback(
    (
      id: number,
      name: string,
      description: string,
      actorId: string,
    ): Result => {
      const current = dataRef.current;
      if (
        current.categories.some(
          (category) =>
            category.id !== id &&
            category.name.toLowerCase() === name.trim().toLowerCase(),
        )
      ) {
        return { ok: false, message: "Nama kategori sudah ada." };
      }
      commit((currentData) => ({
        ...currentData,
        categories: currentData.categories.map((category) =>
          category.id === id
            ? {
                ...category,
                name: name.trim(),
                description: description.trim(),
              }
            : category,
        ),
        activities: pushActivity(currentData.activities, {
          actorId,
          kind: "category",
          message: `Memperbarui kategori ${name.trim()}`,
          detail: "Nama dan deskripsi kategori diperbarui",
        }),
      }));
      return { ok: true };
    },
    [commit],
  );

  const createUser = useCallback(
    (
      input: Pick<User, "name" | "email" | "role">,
      actorId: string,
    ): Result => {
      const current = dataRef.current;
      const email = input.email.trim().toLowerCase();
      if (current.users.some((user) => user.email === email)) {
        return { ok: false, message: "Email sudah terdaftar." };
      }
      const tints: User["tint"][] = ["teal", "ochre", "rose"];
      const user: User = {
        id: createId("usr"),
        name: input.name.trim(),
        email,
        role: input.role,
        active: true,
        lastActive: now(),
        tint: tints[current.users.length % tints.length],
      };
      commit((currentData) => ({
        ...currentData,
        users: [...currentData.users, user],
        activities: pushActivity(currentData.activities, {
          actorId,
          kind: "user",
          message: `Mengundang ${user.name}`,
          detail: `Peran ${user.role}`,
        }),
      }));
      return { ok: true };
    },
    [commit],
  );

  const updateUserRole = useCallback(
    (id: string, role: Role, actorId: string) => {
      commit((current) => {
        const user = current.users.find((item) => item.id === id);
        if (!user) return current;
        return {
          ...current,
          users: current.users.map((item) =>
            item.id === id ? { ...item, role } : item,
          ),
          activities: pushActivity(current.activities, {
            actorId,
            kind: "user",
            message: `Mengubah peran ${user.name}`,
            detail: `Peran baru ${role}`,
          }),
        };
      });
    },
    [commit],
  );

  const toggleUserActive = useCallback(
    (id: string, actorId: string): Result => {
      const current = dataRef.current;
      const user = current.users.find((item) => item.id === id);
      if (!user) {
        return { ok: false, message: "Pengguna tidak ditemukan." };
      }
      if (user.id === actorId && user.active) {
        return {
          ok: false,
          message: "Anda tidak bisa menonaktifkan akun yang sedang dipakai.",
        };
      }
      commit((currentData) => ({
        ...currentData,
        users: currentData.users.map((item) =>
          item.id === id ? { ...item, active: !item.active } : item,
        ),
        activities: pushActivity(currentData.activities, {
          actorId,
          kind: "user",
          message: `${user.active ? "Menonaktifkan" : "Mengaktifkan"} ${user.name}`,
          detail: user.active
            ? "Akses masuk dicabut"
            : "Akses masuk dipulihkan",
        }),
      }));
      return { ok: true };
    },
    [commit],
  );

  const createStockIn = useCallback(
    (input: StockInInput, actorId: string): Result => {
      const current = dataRef.current;
      const product = current.products.find(
        (item) => item.id === input.productId,
      );
      if (!product || !product.active) {
        return {
          ok: false,
          message: "Pilih produk aktif yang masih tersedia di master.",
        };
      }
      if (!Number.isInteger(input.qty) || input.qty < 1) {
        return {
          ok: false,
          message: "Jumlah masuk harus bilangan bulat minimal 1.",
        };
      }
      const unitCost = roundMoney(input.unitCost);
      if (!Number.isFinite(unitCost) || unitCost < 0) {
        return { ok: false, message: "Harga modal tidak boleh negatif." };
      }
      const refNumber = input.refNumber.trim();
      if (!refNumber) {
        return { ok: false, message: "Nomor PO atau referensi wajib diisi." };
      }
      if (!isValidDate(input.transactionDate)) {
        return { ok: false, message: "Tanggal transaksi tidak valid." };
      }

      const timestamp = now();
      const totalCostAmount = roundMoney(input.qty * unitCost);
      const transaction: StockTransaction = {
        id: createId("trx"),
        type: "IN",
        refNumber,
        productId: product.id,
        qty: input.qty,
        unitCostSnapshot: unitCost,
        totalCostAmount,
        unitInvoicePrice: null,
        totalInvoiceAmount: null,
        realizedProfit: null,
        notes: input.notes.trim(),
        actorId,
        transactionDate: input.transactionDate,
        createdAt: timestamp,
      };
      const nextMasterCost = input.updateMasterCost
        ? unitCost
        : product.costPrice;

      commit((currentData) => ({
        ...currentData,
        products: currentData.products.map((item) =>
          item.id === product.id
            ? {
                ...item,
                stock: item.stock + input.qty,
                costPrice: nextMasterCost,
                updatedAt: timestamp,
              }
            : item,
        ),
        transactions: [transaction, ...currentData.transactions],
        activities: pushActivity(currentData.activities, {
          actorId,
          kind: "stock",
          message: `Mencatat stok masuk ${product.name}`,
          detail: `${input.qty} ${product.unit} · ${refNumber} · modal ${activityMoney(unitCost)}`,
        }),
      }));
      return { ok: true };
    },
    [commit],
  );

  const createStockOut = useCallback(
    (input: StockOutInput, actorId: string): Result => {
      const current = dataRef.current;
      const product = current.products.find(
        (item) => item.id === input.productId,
      );
      if (!product || !product.active) {
        return {
          ok: false,
          message: "Pilih produk aktif yang masih tersedia di master.",
        };
      }
      if (!Number.isInteger(input.qty) || input.qty < 1) {
        return {
          ok: false,
          message: "Jumlah keluar harus bilangan bulat minimal 1.",
        };
      }
      // Padanan SELECT ... FOR UPDATE: baris produk dibaca dan diubah dalam
      // satu commit sinkron; stok pada dataRef adalah nilai terbaru.
      if (input.qty > product.stock) {
        return {
          ok: false,
          message: `Stok tersedia hanya ${product.stock} ${product.unit}.`,
        };
      }
      const unitInvoicePrice = roundMoney(input.unitInvoicePrice);
      if (!Number.isFinite(unitInvoicePrice) || unitInvoicePrice < 0) {
        return { ok: false, message: "Harga invoice tidak boleh negatif." };
      }
      const refNumber = input.refNumber.trim();
      if (!refNumber) {
        return { ok: false, message: "Nomor invoice wajib diisi." };
      }
      if (!isValidDate(input.transactionDate)) {
        return { ok: false, message: "Tanggal transaksi tidak valid." };
      }

      const timestamp = now();
      const unitCostSnapshot = product.costPrice;
      const totalCostAmount = roundMoney(input.qty * unitCostSnapshot);
      const totalInvoiceAmount = roundMoney(input.qty * unitInvoicePrice);
      const transaction: StockTransaction = {
        id: createId("trx"),
        type: "OUT",
        refNumber,
        productId: product.id,
        qty: input.qty,
        unitCostSnapshot,
        totalCostAmount,
        unitInvoicePrice,
        totalInvoiceAmount,
        realizedProfit: roundMoney(totalInvoiceAmount - totalCostAmount),
        notes: input.notes.trim(),
        actorId,
        transactionDate: input.transactionDate,
        createdAt: timestamp,
      };

      commit((currentData) => ({
        ...currentData,
        products: currentData.products.map((item) =>
          item.id === product.id
            ? {
                ...item,
                stock: item.stock - input.qty,
                updatedAt: timestamp,
              }
            : item,
        ),
        transactions: [transaction, ...currentData.transactions],
        activities: pushActivity(currentData.activities, {
          actorId,
          kind: "stock",
          message: `Mencatat stok keluar ${product.name}`,
          detail: `${input.qty} ${product.unit} · ${refNumber} · HPP ${activityMoney(totalCostAmount)}`,
        }),
      }));
      return { ok: true };
    },
    [commit],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      ready,
      products: data.products,
      categories: data.categories,
      users: data.users,
      activities: data.activities,
      transactions: data.transactions,
      createProduct,
      updateProduct,
      archiveProduct,
      restoreProduct,
      createCategory,
      updateCategory,
      createUser,
      updateUserRole,
      toggleUserActive,
      createStockIn,
      createStockOut,
    }),
    [
      ready,
      data,
      createProduct,
      updateProduct,
      archiveProduct,
      restoreProduct,
      createCategory,
      updateCategory,
      createUser,
      updateUserRole,
      toggleUserActive,
      createStockIn,
      createStockOut,
    ],
  );

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore harus dipakai di dalam StoreProvider");
  return context;
}
